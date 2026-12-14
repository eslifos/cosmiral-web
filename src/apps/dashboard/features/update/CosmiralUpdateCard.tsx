/**
 * Updates of Cosmiral at the top of the dashboard (administrators): the installed version and looking for a new
 * one; when there is one, what changed and downloading and installing it from here, without leaving the app
 * (Windows installer, .deb package with its update service, and Docker and the portable folder through their
 * launcher). Only installations from before this existed get the steps to do it once by hand.
 * While it installs the server restarts: the card keeps asking until the new version answers.
 */
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SystemUpdateAltRoundedIcon from '@mui/icons-material/SystemUpdateAltRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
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
    BadPackage: 'UpdErrorBadPackage',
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

/** The new version, the installed one and the date it was published. */
const Heading: FC<{ info: CosmiralUpdateInfo, version: string }> = ({ info, version }) => (
    <Box sx={{ mb: 1.5 }}>
        <Typography component='h4' sx={{ fontSize: '1.05rem', fontWeight: 800 }}>
            {globalize.translate('UpdAvailable', version)}
        </Typography>
        <Typography sx={{ fontSize: '0.82rem', color: TEXT_SECONDARY }}>
            {info.CurrentVersion && globalize.translate('UpdCurrentPublished', info.CurrentVersion, formatDate(info.PublishedAt))}
        </Typography>
    </Box>
);

/** How many changes are shown before "see all". */
const CHANGES_SHOWN = 6;

/** What changed in every version after the installed one, inside the card. */
const WhatsNew: FC<{ info: CosmiralUpdateInfo }> = ({ info }) => {
    const [ all, setAll ] = useState(false);
    const onAll = useCallback(() => setAll(true), []);
    const versions = info.Changes ?? [];
    const total = versions.reduce((n, v) => n + v.Items.length, 0);
    if (!total) return null;

    let left = all ? Infinity : CHANGES_SHOWN;
    const grouped = versions.length > 1;
    return (
        <Box sx={{ mb: 2 }}>
            <Typography component='h5' sx={{ fontSize: '0.9rem', fontWeight: 700, mb: 0.5 }}>{globalize.translate('UpdWhatsNew')}</Typography>
            {versions.map(v => {
                if (left <= 0) return null;
                const items = v.Items.slice(0, left);
                left -= items.length;
                return (
                    <Box key={v.Version} sx={{ mb: grouped ? 1 : 0 }}>
                        {grouped && (
                            <Typography sx={{ fontSize: '0.8rem', fontWeight: 700, color: TEXT_SECONDARY }}>
                                {globalize.translate('UpdVersionOn', v.Version, formatDate(v.PublishedAt))}
                            </Typography>
                        )}
                        <Box component='ul' sx={{ m: 0, pl: 2.5, fontSize: '0.86rem', '& li': { mb: 0.25 } }}>
                            {items.map(item => <li key={item}>{item}</li>)}
                        </Box>
                    </Box>
                );
            })}
            {!all && total > CHANGES_SHOWN && (
                <Button size='small' onClick={onAll} sx={{ mt: 0.5 }}>{globalize.translate('UpdSeeAllChanges', total)}</Button>
            )}
        </Box>
    );
};

/** No new version: the installed one, when it was looked for, and looking again now. */
const UpToDate: FC<{ info: CosmiralUpdateInfo }> = ({ info }) => {
    const check = useCheckUpdate();
    const onCheck = useCallback(() => check.mutate(), [ check ]);
    let status = '';
    if (check.isPending) status = globalize.translate('UpdChecking');
    else if (info.CheckError) status = globalize.translate('UpdCheckFailed');
    else if (info.CheckedAt) status = globalize.translate('UpdCheckedOn', formatDate(info.CheckedAt));
    return (
        <Stack direction='row' spacing={1.5} alignItems='center' flexWrap='wrap' useFlexGap>
            <CheckCircleRoundedIcon sx={{ color: ACCENT }} />
            <Box sx={{ flex: 1, minWidth: 200 }}>
                <Typography sx={{ fontWeight: 700 }}>
                    {info.CurrentVersion ? globalize.translate('UpdUpToDate', info.CurrentVersion) : globalize.translate('UpdUpToDateUnknown')}
                </Typography>
                {status && <Typography sx={{ fontSize: '0.82rem', color: TEXT_SECONDARY }} aria-live='polite'>{status}</Typography>}
            </Box>
            <Button onClick={onCheck} disabled={check.isPending} startIcon={<RefreshRoundedIcon />}>{globalize.translate('UpdCheckNow')}</Button>
        </Stack>
    );
};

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
    const upToDate = !info.UpdateAvailable && !busy && !done && info.State !== 'Failed';

    let body: React.ReactNode;
    if (done) body = <Done version={target ?? ''} />;
    else if (busy) body = <Progress info={info} />;
    else if (upToDate) body = <UpToDate info={info} />;
    else body = <Actions info={info} onInstall={onAsk} installing={install.isPending} />;

    return (
        <Box sx={{ mb: 3 }}>
            <Widget title={globalize.translate('UpdTitle')} icon={<SystemUpdateAltRoundedIcon />} accentColor={ACCENT}>
                <Box sx={{ px: 1, pb: 1 }} aria-live='polite'>
                    {!done && !upToDate && <Heading info={info} version={info.LatestVersion ?? target ?? ''} />}
                    {!done && !upToDate && !busy && <WhatsNew info={info} />}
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
