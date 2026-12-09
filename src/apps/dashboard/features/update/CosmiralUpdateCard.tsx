/**
 * "A new version is available" at the top of the dashboard (administrators): what is installed, what was
 * published, and installing it from here when the kind of installation allows it (Windows installer, .deb
 * package with its update service). Docker and the portable folder get the steps to do it by hand.
 * While it installs the server restarts: the card keeps asking until the new version answers.
 */
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SystemUpdateAltRoundedIcon from '@mui/icons-material/SystemUpdateAltRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import React, { type FC, useCallback, useEffect, useState } from 'react';

import Widget from 'apps/dashboard/components/widgets/Widget';
import ConfirmDialog from 'components/ConfirmDialog';
import globalize from 'lib/globalize';
import { copy } from 'scripts/clipboard';
import { TEXT_SECONDARY } from 'themes/cosmic/textColors';

import { type CosmiralUpdateInfo, useCheckUpdate, useCosmiralUpdate, useInstallUpdate } from './api';

const ACCENT = '#22c55e';

const ERRORS: Record<string, string> = {
    ChecksumMismatch: 'UpdErrorChecksumMismatch',
    NoChecksum: 'UpdErrorNoChecksum',
    NoFile: 'UpdErrorNoFile',
    NotAvailable: 'UpdErrorNotAvailable',
    TaskFailed: 'UpdErrorTaskFailed',
    Timeout: 'UpdErrorTimeout'
};

const formatDate = (date?: string | null) => {
    if (!date) return '';
    try {
        return new Date(date).toLocaleDateString(globalize.getCurrentLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
    } catch {
        return '';
    }
};

/** The file name at the end of a download link. */
const fileName = (url?: string | null) => (url ? decodeURIComponent(url.split('/').pop() ?? '') : '');

/** A command with a button that copies it. */
const Command: FC<{ text: string }> = ({ text }) => {
    const [ copied, setCopied ] = useState(false);
    const onCopy = useCallback(() => {
        void copy(text).then(() => setCopied(true));
    }, [ text ]);
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1, p: 1, pl: 1.5, borderRadius: '8px', background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <Typography component='code' sx={{ flex: 1, fontFamily: 'monospace', fontSize: '0.8rem', wordBreak: 'break-all' }}>{text}</Typography>
            <Button size='small' startIcon={<ContentCopyRoundedIcon />} onClick={onCopy}>
                {globalize.translate(copied ? 'UpdCopied' : 'UpdCopy')}
            </Button>
        </Box>
    );
};

/** How to get the new version when it cannot be installed from here. */
const ManualSteps: FC<{ info: CosmiralUpdateInfo }> = ({ info }) => {
    if (info.InstallKind === 'Docker') {
        return (
            <>
                <Typography sx={{ fontSize: '0.88rem', color: TEXT_SECONDARY }}>{globalize.translate('UpdDockerHelp')}</Typography>
                <Command text='docker compose pull && docker compose up -d' />
            </>
        );
    }
    const file = fileName(info.DownloadUrl);
    const isDeb = info.InstallKind === 'Debian' && file.endsWith('.deb');
    return (
        <>
            <Typography sx={{ fontSize: '0.88rem', color: TEXT_SECONDARY }}>
                {globalize.translate(info.InstallKind === 'Debian' ? 'UpdDebianFirst' : 'UpdManualHelp')}
            </Typography>
            {isDeb && <Command text={`wget ${info.DownloadUrl} && sudo apt install ./${file}`} />}
            {!isDeb && info.DownloadUrl && (
                <Button
                    sx={{ mt: 1.5 }} variant='contained' color='success' startIcon={<DownloadRoundedIcon />}
                    href={info.DownloadUrl} target='_blank' rel='noopener noreferrer'
                >
                    {globalize.translate('UpdDownload')}
                </Button>
            )}
        </>
    );
};

/** The new version, the installed one, the date and the release notes. */
const Heading: FC<{ info: CosmiralUpdateInfo, version: string }> = ({ info, version }) => (
    <Box sx={{ mb: 1.5 }}>
        <Typography component='h4' sx={{ fontSize: '1.05rem', fontWeight: 800 }}>
            {globalize.translate('UpdAvailable', version)}
        </Typography>
        <Typography sx={{ fontSize: '0.82rem', color: TEXT_SECONDARY }}>
            {info.CurrentVersion && globalize.translate('UpdCurrentPublished', info.CurrentVersion, formatDate(info.PublishedAt))}
            {info.ReleaseUrl && (
                <>
                    {' '}
                    <Link href={info.ReleaseUrl} target='_blank' rel='noopener noreferrer' sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                        {globalize.translate('UpdWhatsNew')}<OpenInNewRoundedIcon sx={{ fontSize: '0.85rem' }} />
                    </Link>
                </>
            )}
        </Typography>
    </Box>
);

/** Downloading (with how much) or installing while the server restarts. */
const Progress: FC<{ info: CosmiralUpdateInfo }> = ({ info }) => {
    const downloading = info.State === 'Downloading';
    const text = downloading ? globalize.translate('UpdDownloading', info.Progress) : globalize.translate('UpdInstalling');
    return (
        <Box>
            <Typography sx={{ fontSize: '0.88rem', color: TEXT_SECONDARY, mb: 1 }}>{text}</Typography>
            <LinearProgress variant={downloading ? 'determinate' : 'indeterminate'} value={info.Progress} color='success' aria-label={text} />
        </Box>
    );
};

/** The new version answers: reloading brings its web too. */
const Done: FC<{ version: string }> = ({ version }) => {
    const onReload = useCallback(() => window.location.reload(), []);
    return (
        <Stack direction='row' spacing={1.5} alignItems='center' flexWrap='wrap' useFlexGap>
            <CheckCircleRoundedIcon sx={{ color: ACCENT }} />
            <Typography sx={{ fontWeight: 700, flex: 1 }}>{globalize.translate('UpdDone', version)}</Typography>
            <Button variant='contained' color='success' startIcon={<RefreshRoundedIcon />} onClick={onReload}>{globalize.translate('UpdReload')}</Button>
        </Stack>
    );
};

/** What failed, then install (or try again) or the steps to do it by hand. */
const Actions: FC<{ info: CosmiralUpdateInfo, onInstall: () => void, installing: boolean }> = ({ info, onInstall, installing }) => {
    const check = useCheckUpdate();
    const onCheck = useCallback(() => check.mutate(), [ check ]);
    const failed = info.State === 'Failed';
    return (
        <>
            {failed && (
                <Alert severity='error' sx={{ mb: 1.5 }}>
                    {globalize.translate('UpdFailed')} {globalize.translate(ERRORS[info.Error ?? ''] ?? 'UpdErrorUnexpected')}
                </Alert>
            )}
            {info.CanInstall ? (
                <Stack direction='row' spacing={1} flexWrap='wrap' useFlexGap>
                    <Button variant='contained' color='success' startIcon={<SystemUpdateAltRoundedIcon />} onClick={onInstall} disabled={installing}>
                        {globalize.translate(failed ? 'UpdRetry' : 'UpdInstall')}
                    </Button>
                    <Button onClick={onCheck} disabled={check.isPending}>{globalize.translate('UpdCheck')}</Button>
                </Stack>
            ) : <ManualSteps info={info} />}
        </>
    );
};

const CosmiralUpdateCard: FC = () => {
    // The version being installed: the card waits for the server to come back with it
    const [ target, setTarget ] = useState<string | null>(null);
    const [ confirming, setConfirming ] = useState(false);
    const { data: info } = useCosmiralUpdate(!!target);
    const install = useInstallUpdate();
    const done = !!target && info?.CurrentVersion === target;

    // A failure ends the wait
    useEffect(() => {
        if (info?.State === 'Failed') setTarget(null);
    }, [ info?.State ]);

    const onAsk = useCallback(() => setConfirming(true), []);
    const onCancel = useCallback(() => setConfirming(false), []);
    const onConfirm = useCallback(() => {
        setConfirming(false);
        setTarget(info?.LatestVersion ?? null);
        install.mutate();
    }, [ info?.LatestVersion, install ]);

    if (!info) return null;
    const busy = info.State === 'Downloading' || info.State === 'Installing' || (!!target && !done);
    if (!info.UpdateAvailable && !busy && !done && info.State !== 'Failed') return null;

    let body: React.ReactNode;
    if (done) body = <Done version={target ?? ''} />;
    else if (busy) body = <Progress info={info} />;
    else body = <Actions info={info} onInstall={onAsk} installing={install.isPending} />;

    return (
        <Box sx={{ mb: 3 }}>
            <Widget title={globalize.translate('UpdTitle')} icon={<SystemUpdateAltRoundedIcon />} accentColor={ACCENT}>
                <Box sx={{ px: 1, pb: 1 }} aria-live='polite'>
                    {!done && <Heading info={info} version={info.LatestVersion ?? target ?? ''} />}
                    {body}
                </Box>
            </Widget>
            <ConfirmDialog
                open={confirming}
                title={globalize.translate('UpdConfirmTitle', info.LatestVersion ?? '')}
                text={globalize.translate('UpdConfirmText')}
                onConfirm={onConfirm}
                onCancel={onCancel}
                confirmButtonText={globalize.translate('UpdInstall')}
                confirmButtonColor='success'
            />
        </Box>
    );
};

export default CosmiralUpdateCard;
