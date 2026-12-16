/**
 * Dashboard: the DJ that talks between the songs of the radios. A button finds and sets up what it uses; by hand, where
 * the model that writes (Ollama, or Gemini) and the voices are (a natural one, Piper that comes with Cosmiral), how
 * often it talks, and who hears it.
 */
import MicRounded from '@mui/icons-material/MicRounded';
import PeopleRounded from '@mui/icons-material/PeopleRounded';
import RecordVoiceOverRounded from '@mui/icons-material/RecordVoiceOverRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { type FC, useCallback, useEffect, useState } from 'react';

import Loading from 'components/loading/LoadingComponent';
import Page from 'components/Page';
import { useUsers } from 'hooks/useUsers';
import globalize from 'lib/globalize';

import { PageHeader, SectionCard, ToggleRow } from '../../components/cosmic';
import { AutoSetup } from './AutoSetup';
import { Guide } from './Guide';
import { type DjSettings, type DjTestResult, useDjSettings, useSaveDjSettings, useTalkAudioUrl, useTestDj } from '../../features/dj/api';

const ACCENT = '#22d3ee';

type TextKey = 'LlmUrl' | 'LlmModel' | 'VoiceUrl' | 'VoiceModel' | 'VoiceName' | 'FallbackUrl' | 'FallbackVoice';

const Field: FC<{ name: TextKey, value: string, label: string, hint: string, onChange: (name: TextKey, value: string) => void }> = ({ name, value, label, hint, onChange }) => {
    const onInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => onChange(name, e.target.value), [ name, onChange ]);
    return <TextField label={label} value={value} onChange={onInput} helperText={hint} autoComplete='off' />;
};

const UserToggle: FC<{ id: string, name: string, checked: boolean, onToggle: (id: string, on: boolean) => void }> = ({ id, name, checked, onToggle }) => {
    const onChange = useCallback((on: boolean) => onToggle(id, on), [ id, onToggle ]);
    return <ToggleRow label={name} checked={checked} onChange={onChange} color={ACCENT} />;
};

/** One piece of the test: what worked, or why not. */
const reasonText = (error?: string | null) => {
    if (!error) return '';
    if (error === 'NotSet') return globalize.translate('DjTestNotSet');
    if (error === 'Timeout') return globalize.translate('DjTestTimeout');
    if (error === 'Unreachable') return globalize.translate('DjTestUnreachable');
    if (error === 'Empty') return globalize.translate('DjTestEmpty');
    return globalize.translate('DjTestStatus', error);
};

const TestResult: FC<{ result: DjTestResult }> = ({ result }) => {
    const src = useTalkAudioUrl(result.Talk.Id);
    const line = (ok: boolean, okKey: string, failKey: string, error?: string | null) => (
        <Alert severity={ok ? 'success' : 'warning'} sx={{ py: 0 }}>
            {ok ? globalize.translate(okKey) : `${globalize.translate(failKey)} ${reasonText(error)}`}
        </Alert>
    );
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {line(result.LlmOk, 'DjTestLlmOk', 'DjTestLlmFail', result.LlmError)}
            {!result.VoiceOk && result.VoiceError === 'NotSet' ?
                <Alert severity='info' sx={{ py: 0 }}>{globalize.translate('DjTestVoiceNotSet')}</Alert> :
                line(result.VoiceOk, 'DjTestVoiceOk', 'DjTestVoiceFail', result.VoiceError)}
            {line(result.FallbackOk, 'DjTestFallbackOk', 'DjTestFallbackFail', result.FallbackError)}
            {result.Talk.Text && <Typography sx={{ fontStyle: 'italic' }}>“{result.Talk.Text}”</Typography>}
            {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the text it reads is right above */}
            {src && (result.VoiceOk || result.FallbackOk) && <audio controls autoPlay src={src} style={{ width: '100%' }} />}
        </Box>
    );
};

export const Component = () => {
    const { data: saved, isPending } = useDjSettings();
    const { data: users } = useUsers();
    const save = useSaveDjSettings();
    const test = useTestDj();
    const [ draft, setDraft ] = useState<DjSettings | null>(null);
    const [ notice, setNotice ] = useState<{ ok: boolean, text: string } | null>(null);
    const [ result, setResult ] = useState<DjTestResult | null>(null);

    useEffect(() => {
        if (saved && !draft) setDraft(saved);
    }, [ saved, draft ]);

    const onText = useCallback((name: TextKey, value: string) => setDraft(d => (d ? { ...d, [name]: value } : d)), []);
    const onEvery = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const value = Math.max(1, Math.min(10, Number(e.target.value) || 1));
        setDraft(d => (d ? { ...d, SongsPerTalk: value } : d));
    }, []);
    const [ userNotice, setUserNotice ] = useState<{ ok: boolean, text: string } | null>(null);
    // A user is turned on or off right away: there is no second step to forget
    const onToggleUser = useCallback(async (id: string, on: boolean) => {
        if (!saved) return;
        const before = draft?.EnabledUserIds ?? saved.EnabledUserIds;
        const ids = on ? [ ...before.filter(u => u !== id), id ] : before.filter(u => u !== id);
        setDraft(d => (d ? { ...d, EnabledUserIds: ids } : d));
        setUserNotice(null);
        try {
            const stored = await save.mutateAsync({ ...saved, EnabledUserIds: ids });
            setDraft(d => (d ? { ...d, EnabledUserIds: stored.EnabledUserIds } : d));
            setUserNotice({ ok: true, text: globalize.translate('AiSaved') });
        } catch {
            setDraft(d => (d ? { ...d, EnabledUserIds: before } : d));
            setUserNotice({ ok: false, text: globalize.translate('AiSaveFailed') });
        }
    }, [ draft, saved, save ]);

    const send = useCallback(async (settings?: DjSettings) => {
        const toSave = settings ?? draft;
        if (!toSave) return null;
        setNotice(null);
        try {
            const saved2 = await save.mutateAsync(toSave);
            setDraft(saved2);
            return saved2;
        } catch {
            setNotice({ ok: false, text: globalize.translate('AiSaveFailed') });
            return null;
        }
    }, [ draft, save ]);

    // The settings found by the automatic setup, saved right away
    const onApply = useCallback(async (settings: DjSettings) => !!await send(settings), [ send ]);

    const onSave = useCallback(async () => {
        if (await send()) setNotice({ ok: true, text: globalize.translate('AiSaved') });
    }, [ send ]);

    const onTest = useCallback(async () => {
        // What is on screen is saved first, so the test uses it
        if (!await send()) return;
        setResult(null);
        try {
            setResult(await test.mutateAsync());
        } catch {
            setNotice({ ok: false, text: globalize.translate('DjTestFailed') });
        }
    }, [ send, test ]);

    if (isPending || (saved && !draft)) return <Loading />;

    const title = globalize.translate('DjDashTitle');
    if (!saved || !draft) {
        return (
            <Page id='djPage' title={title} className='mainAnimatedPage type-interior'>
                <Box className='content-primary'>
                    <PageHeader title={title} />
                    <Alert severity='info'>{globalize.translate('AiDashUnavailable')}</Alert>
                </Box>
            </Page>
        );
    }

    const busy = save.isPending || test.isPending;
    const sortedUsers = [ ...(users ?? []) ].sort((a, b) => (a.Name ?? '').localeCompare(b.Name ?? ''));

    return (
        <Page id='djPage' title={title} className='mainAnimatedPage type-interior'>
            <Box className='content-primary' sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, maxWidth: 900 }}>
                <PageHeader title={title} subtitle={globalize.translate('DjDashSubtitle')} />

                <AutoSetup draft={draft} disabled={busy} onApply={onApply} />
                <Guide />

                <SectionCard title={globalize.translate('DjWriterTitle')} icon={<MicRounded />} accentColor={ACCENT} description={globalize.translate('DjWriterHint')}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <Field name='LlmUrl' value={draft.LlmUrl} label={globalize.translate('DjLlmUrl')} hint={globalize.translate('DjLlmUrlHint')} onChange={onText} />
                        <Field name='LlmModel' value={draft.LlmModel} label={globalize.translate('DjLlmModel')} hint={globalize.translate('DjLlmModelHint')} onChange={onText} />
                        <TextField
                            type='number'
                            label={globalize.translate('DjSongsPerTalk')}
                            value={draft.SongsPerTalk}
                            onChange={onEvery}
                            helperText={globalize.translate('DjSongsPerTalkHint')}
                            slotProps={{ htmlInput: { min: 1, max: 10 } }}
                            sx={{ maxWidth: 320 }}
                        />
                    </Box>
                </SectionCard>

                <SectionCard title={globalize.translate('DjVoiceTitle')} icon={<RecordVoiceOverRounded />} accentColor={ACCENT} description={globalize.translate('DjVoiceHint')}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <Field name='VoiceUrl' value={draft.VoiceUrl} label={globalize.translate('DjVoiceUrl')} hint={globalize.translate('DjVoiceUrlHint')} onChange={onText} />
                        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', '& > *': { flex: '1 1 220px' } }}>
                            <Field name='VoiceName' value={draft.VoiceName} label={globalize.translate('DjVoiceName')} hint={globalize.translate('DjVoiceNameHint')} onChange={onText} />
                            <Field name='VoiceModel' value={draft.VoiceModel} label={globalize.translate('DjVoiceModel')} hint={globalize.translate('DjVoiceModelHint')} onChange={onText} />
                        </Box>
                        <Field name='FallbackUrl' value={draft.FallbackUrl} label={globalize.translate('DjFallbackUrl')} hint={globalize.translate('DjFallbackUrlHint')} onChange={onText} />
                        <Field name='FallbackVoice' value={draft.FallbackVoice} label={globalize.translate('DjFallbackVoice')} hint={globalize.translate('DjFallbackVoiceHint')} onChange={onText} />
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                            <Button variant='contained' onClick={onSave} disabled={busy}>{globalize.translate('Save')}</Button>
                            <Button variant='outlined' onClick={onTest} disabled={busy}>
                                {test.isPending ? globalize.translate('DjTesting') : globalize.translate('DjTest')}
                            </Button>
                        </Box>
                        {notice && <Alert severity={notice.ok ? 'success' : 'error'}>{notice.text}</Alert>}
                        {result && <TestResult result={result} />}
                    </Box>
                </SectionCard>

                <SectionCard title={globalize.translate('DjUsers')} icon={<PeopleRounded />} accentColor={ACCENT} description={globalize.translate('DjUsersHint')}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        {sortedUsers.map(u => (
                            <UserToggle
                                key={u.Id}
                                id={u.Id ?? ''}
                                name={u.Name ?? ''}
                                checked={!!u.Id && draft.EnabledUserIds.includes(u.Id)}
                                onToggle={onToggleUser}
                            />
                        ))}
                        {userNotice && <Alert severity={userNotice.ok ? 'success' : 'error'}>{userNotice.text}</Alert>}
                    </Box>
                </SectionCard>

                <Typography sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>{globalize.translate('DjPrivacy')}</Typography>
            </Box>
        </Page>
    );
};

Component.displayName = 'DjSettingsPage';
