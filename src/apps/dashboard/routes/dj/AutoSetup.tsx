/**
 * The DJ set up with one button: the server looks for Ollama, a natural voice and Piper where they usually are, the
 * settings it suggests are saved, and the model Ollama lacks can be downloaded from here, with its progress.
 */
import AutoFixHighRounded from '@mui/icons-material/AutoFixHighRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import React, { type FC, useCallback, useEffect, useRef, useState } from 'react';

import globalize from 'lib/globalize';

import { SectionCard } from '../../components/cosmic';
import { type DjSettings, type DjSetup, useDetectDj, useDjDownload, useStartDjDownload } from '../../features/dj/api';

const ACCENT = '#22d3ee';

/** What was found, one line each: how the DJ writes, the natural voice, and Piper. */
export const setupLines = (found: DjSetup): { severity: 'success' | 'info' | 'warning', text: string }[] => {
    const lines: { severity: 'success' | 'info' | 'warning', text: string }[] = [];
    const writer = found.Suggested;
    if (found.OllamaUrl && writer.LlmUrl === found.OllamaUrl && !found.ModelToDownload) {
        lines.push({ severity: 'success', text: globalize.translate('DjSetupOllama', writer.LlmModel, found.OllamaUrl) });
    } else if (writer.LlmUrl === 'gemini') {
        lines.push({ severity: 'success', text: globalize.translate('DjSetupGemini') });
    } else if (found.OllamaUrl && found.ModelToDownload) {
        lines.push({ severity: 'warning', text: globalize.translate('DjSetupOllamaEmpty', found.OllamaUrl, found.ModelToDownload) });
    } else {
        lines.push({ severity: 'warning', text: globalize.translate('DjSetupNoWriter') });
    }

    if (writer.VoiceUrl) {
        lines.push({ severity: 'success', text: globalize.translate('DjSetupVoice', writer.VoiceName) });
    } else {
        lines.push({ severity: 'info', text: globalize.translate('DjSetupNoVoice') });
    }

    if (found.PiperUrl) {
        lines.push({ severity: 'success', text: globalize.translate('DjSetupPiper', found.PiperUrl) });
    } else if (found.PiperBundled) {
        lines.push({ severity: 'success', text: globalize.translate('DjSetupPiperBundled') });
    } else {
        lines.push({ severity: 'warning', text: globalize.translate('DjSetupNoPiper') });
    }
    return lines;
};

const gigabytes = (bytes: number) => (bytes / 1e9).toLocaleString(undefined, { maximumFractionDigits: 1 });

export const AutoSetup: FC<{ draft: DjSettings, disabled: boolean, onApply: (settings: DjSettings) => Promise<boolean> }> = ({ draft, disabled, onApply }) => {
    const detect = useDetectDj();
    const start = useStartDjDownload();
    const [ found, setFound ] = useState<DjSetup | null>(null);
    const [ failed, setFailed ] = useState<string | null>(null);
    const [ watching, setWatching ] = useState(false);
    const { data: download } = useDjDownload(watching);
    const draftRef = useRef(draft);
    draftRef.current = draft;

    const run = useCallback(async () => {
        setFailed(null);
        try {
            const result = await detect.mutateAsync();
            setFound(result);
            // Who hears the DJ and how often stay as they are
            const ok = await onApply({ ...result.Suggested, EnabledUserIds: draftRef.current.EnabledUserIds, SongsPerTalk: draftRef.current.SongsPerTalk });
            if (!ok) setFailed(globalize.translate('AiSaveFailed'));
        } catch {
            setFailed(globalize.translate('DjSetupFailed'));
        }
    }, [ detect, onApply ]);

    const onDownload = useCallback(async () => {
        if (!found?.OllamaUrl || !found.ModelToDownload) return;
        setFailed(null);
        try {
            await start.mutateAsync({ OllamaUrl: found.OllamaUrl, Model: found.ModelToDownload });
            setWatching(true);
        } catch {
            setFailed(globalize.translate('DjSetupDownloadFailed', ''));
        }
    }, [ found, start ]);

    // Downloaded: it looks again, so Ollama with its new model writes
    const finished = watching && download && !download.Running;
    useEffect(() => {
        if (!finished) return;
        setWatching(false);
        if (download.Done) void run();
        else setFailed(globalize.translate('DjSetupDownloadFailed', download.Error ?? ''));
    }, [ finished, download, run ]);

    const running = watching && (download?.Running ?? true);
    const percent = download && download.Total > 0 ? Math.round((download.Completed / download.Total) * 100) : null;

    return (
        <SectionCard title={globalize.translate('DjSetupTitle')} icon={<AutoFixHighRounded />} accentColor={ACCENT} description={globalize.translate('DjSetupHint')}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Box>
                    <Button variant='contained' onClick={run} disabled={disabled || detect.isPending || running}>
                        {detect.isPending ? globalize.translate('DjSetupLooking') : globalize.translate('DjSetupButton')}
                    </Button>
                </Box>
                {found && setupLines(found).map(line => (
                    <Alert key={line.text} severity={line.severity} sx={{ py: 0 }}>{line.text}</Alert>
                ))}
                {found?.OllamaUrl && found.ModelToDownload && !running && (
                    <Box>
                        <Button variant='outlined' onClick={onDownload} disabled={disabled || start.isPending}>
                            {globalize.translate('DjSetupDownload', found.ModelToDownload)}
                        </Button>
                    </Box>
                )}
                {running && (
                    <Box role='status' aria-live='polite'>
                        <Typography variant='body2' sx={{ mb: 0.5 }}>
                            {percent === null ?
                                globalize.translate('DjSetupDownloading', download?.Model ?? found?.ModelToDownload ?? '') :
                                globalize.translate('DjSetupDownloadingOf', download?.Model ?? '', gigabytes(download?.Completed ?? 0), gigabytes(download?.Total ?? 0), percent)}
                        </Typography>
                        <LinearProgress variant={percent === null ? 'indeterminate' : 'determinate'} value={percent ?? 0} />
                    </Box>
                )}
                {found && !failed && <Typography variant='body2' sx={{ color: 'text.secondary' }}>{globalize.translate('DjSetupSaved')}</Typography>}
                {failed && <Alert severity='error'>{failed}</Alert>}
            </Box>
        </SectionCard>
    );
};
