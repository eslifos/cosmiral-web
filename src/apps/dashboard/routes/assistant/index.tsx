/**
 * Dashboard: the assistant that recommends titles of this server. Which provider answers (Claude, Gemini or ChatGPT),
 * its key and model, how many questions each user can ask per day, and who can use it.
 */
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import KeyRounded from '@mui/icons-material/KeyRounded';
import PeopleRounded from '@mui/icons-material/PeopleRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Link from '@mui/material/Link';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { type FC, useCallback, useEffect, useState } from 'react';

import Loading from 'components/loading/LoadingComponent';
import Page from 'components/Page';
import { useUsers } from 'hooks/useUsers';
import globalize from 'lib/globalize';

import { PageHeader, SectionCard, ToggleRow } from '../../components/cosmic';
import {
    type AssistantProvider,
    type AssistantSettings,
    MODELS,
    useAssistantSettings,
    useSaveAssistantSettings,
    useTestAssistant,
    withCurrentModels
} from '../../features/assistant/api';

const ACCENT = '#a78bfa';

const PROVIDERS: { id: AssistantProvider, name: string, hintKey: string }[] = [
    { id: 'claude', name: 'Claude', hintKey: 'AiProviderClaudeHint' },
    { id: 'gemini', name: 'Gemini', hintKey: 'AiProviderGeminiHint' },
    { id: 'openai', name: 'ChatGPT', hintKey: 'AiProviderOpenAiHint' }
];

const KEY_FIELD: Record<AssistantProvider, 'ClaudeApiKey' | 'GeminiApiKey' | 'OpenAiApiKey'> = {
    claude: 'ClaudeApiKey', gemini: 'GeminiApiKey', openai: 'OpenAiApiKey'
};
const HAS_KEY: Record<AssistantProvider, 'HasClaudeKey' | 'HasGeminiKey' | 'HasOpenAiKey'> = {
    claude: 'HasClaudeKey', gemini: 'HasGeminiKey', openai: 'HasOpenAiKey'
};
const MODEL_FIELD: Record<AssistantProvider, 'ClaudeModel' | 'GeminiModel' | 'OpenAiModel'> = {
    claude: 'ClaudeModel', gemini: 'GeminiModel', openai: 'OpenAiModel'
};
const KEY_WHERE: Record<AssistantProvider, string> = {
    claude: 'AiKeyWhereClaude', gemini: 'AiKeyWhereGemini', openai: 'AiKeyWhereOpenAi'
};
// Where each provider makes the keys, opened in a new tab
const KEY_URL: Record<AssistantProvider, string> = {
    claude: 'https://platform.claude.com/settings/keys',
    gemini: 'https://aistudio.google.com/apikey',
    openai: 'https://platform.openai.com/api-keys'
};

const ProviderChoice: FC<{ provider: typeof PROVIDERS[number], selected: boolean, onPick: (id: AssistantProvider) => void }> = ({ provider, selected, onPick }) => {
    const onClick = useCallback(() => onPick(provider.id), [ onPick, provider.id ]);
    return (
        <ButtonBase
            onClick={onClick}
            role='radio'
            aria-checked={selected}
            sx={{
                flex: '1 1 180px', display: 'block', textAlign: 'left', p: 1.75, borderRadius: '14px',
                border: `1px solid ${selected ? ACCENT : 'rgba(255,255,255,0.1)'}`,
                background: selected ? 'rgba(167,139,250,0.14)' : 'rgba(255,255,255,0.03)'
            }}
        >
            <Typography sx={{ fontWeight: 900 }}>{selected ? '● ' : '○ '}{provider.name}</Typography>
            <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary', mt: 0.5 }}>{globalize.translate(provider.hintKey)}</Typography>
        </ButtonBase>
    );
};

const UserToggle: FC<{ id: string, name: string, admin: boolean, checked: boolean, onToggle: (id: string, on: boolean) => void }> = ({ id, name, admin, checked, onToggle }) => {
    const onChange = useCallback((on: boolean) => onToggle(id, on), [ id, onToggle ]);
    return (
        <ToggleRow
            label={name}
            description={admin ? globalize.translate('AiUserAdmin') : undefined}
            checked={checked}
            onChange={onChange}
            color={ACCENT}
        />
    );
};

export const Component = () => {
    const { data: saved, isPending } = useAssistantSettings();
    const { data: users } = useUsers();
    const save = useSaveAssistantSettings();
    const test = useTestAssistant();
    const [ draft, setDraft ] = useState<AssistantSettings | null>(null);
    const [ newKey, setNewKey ] = useState('');
    const [ notice, setNotice ] = useState<{ ok: boolean, text: string } | null>(null);

    useEffect(() => {
        if (saved && !draft) setDraft(withCurrentModels(saved));
    }, [ saved, draft ]);

    const provider = draft?.Provider ?? 'claude';
    const hasKey = !!saved?.[HAS_KEY[provider]];

    const onProvider = useCallback((id: AssistantProvider) => {
        setDraft(d => (d ? { ...d, Provider: id } : d));
        setNewKey('');
        setNotice(null);
    }, []);
    const onModel = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setDraft(d => (d ? { ...d, [MODEL_FIELD[d.Provider]]: value } : d));
    }, []);
    const onKey = useCallback((e: React.ChangeEvent<HTMLInputElement>) => setNewKey(e.target.value), []);
    const onLimit = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const value = Math.max(0, Math.min(1000, Number(e.target.value) || 0));
        setDraft(d => (d ? { ...d, DailyLimit: value } : d));
    }, []);
    const onToggleUser = useCallback((id: string, on: boolean) => {
        setDraft(d => (d ? { ...d, EnabledUserIds: on ? [ ...d.EnabledUserIds, id ] : d.EnabledUserIds.filter(u => u !== id) } : d));
    }, []);

    const send = useCallback(async (extra: Partial<AssistantSettings>) => {
        if (!draft) return null;
        setNotice(null);
        try {
            const result = await save.mutateAsync({ ...draft, ...extra });
            setDraft(result);
            setNewKey('');
            return result;
        } catch {
            setNotice({ ok: false, text: globalize.translate('AiSaveFailed') });
            return null;
        }
    }, [ draft, save ]);

    const onSave = useCallback(async () => {
        const result = await send(newKey.trim() ? { [KEY_FIELD[provider]]: newKey.trim() } : {});
        if (result) setNotice({ ok: true, text: globalize.translate('AiSaved') });
    }, [ newKey, provider, send ]);

    const onRemoveKey = useCallback(async () => {
        const result = await send({ [KEY_FIELD[provider]]: '' });
        if (result) setNotice({ ok: true, text: globalize.translate('AiKeyRemoved') });
    }, [ provider, send ]);

    const onTest = useCallback(async () => {
        // What is on screen is saved first, so the test uses it
        const result = await send(newKey.trim() ? { [KEY_FIELD[provider]]: newKey.trim() } : {});
        if (!result) return;
        try {
            const code = await test.mutateAsync();
            setNotice(code ? { ok: false, text: globalize.translate(`AiTest${code}`) } : { ok: true, text: globalize.translate('AiTestOk') });
        } catch {
            setNotice({ ok: false, text: globalize.translate('AiTestProvider') });
        }
    }, [ newKey, provider, send, test ]);

    if (isPending || (saved && !draft)) return <Loading />;

    const title = globalize.translate('AiDashTitle');
    if (!saved || !draft) {
        return (
            <Page id='assistantPage' title={title} className='mainAnimatedPage type-interior'>
                <Box className='content-primary'>
                    <PageHeader title={title} />
                    <Alert severity='info'>{globalize.translate('AiDashUnavailable')}</Alert>
                </Box>
            </Page>
        );
    }

    const models = MODELS[provider];
    const model = draft[MODEL_FIELD[provider]];
    const busy = save.isPending || test.isPending;
    const sortedUsers = [ ...(users ?? []) ].sort((a, b) => (a.Name ?? '').localeCompare(b.Name ?? ''));

    return (
        <Page id='assistantPage' title={title} className='mainAnimatedPage type-interior'>
            <Box className='content-primary' sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, maxWidth: 900 }}>
                <PageHeader title={title} subtitle={globalize.translate('AiDashSubtitle')} />

                <SectionCard title={globalize.translate('AiProvider')} icon={<AutoAwesomeRounded />} accentColor={ACCENT} description={globalize.translate('AiProviderHint')}>
                    <Box role='radiogroup' sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
                        {PROVIDERS.map(p => <ProviderChoice key={p.id} provider={p} selected={p.id === provider} onPick={onProvider} />)}
                    </Box>
                </SectionCard>

                <SectionCard title={globalize.translate('AiKeyAndModel')} icon={<KeyRounded />} accentColor={ACCENT} description={globalize.translate(KEY_WHERE[provider])}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <Link href={KEY_URL[provider]} target='_blank' rel='noopener noreferrer' sx={{ alignSelf: 'flex-start' }}>
                            {globalize.translate('AiKeyOpen', PROVIDERS.find(p => p.id === provider)?.name ?? '')}
                        </Link>
                        <TextField
                            type='password'
                            label={globalize.translate('AiKey')}
                            value={newKey}
                            onChange={onKey}
                            autoComplete='off'
                            placeholder={hasKey ? globalize.translate('AiKeySaved') : ''}
                            helperText={hasKey ? globalize.translate('AiKeySavedHint') : globalize.translate('AiKeyMissing')}
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                        <TextField
                            select={models.some(m => m.id === model)}
                            label={globalize.translate('AiModel')}
                            value={model}
                            onChange={onModel}
                            helperText={globalize.translate('AiModelHint')}
                        >
                            {models.map(m => <MenuItem key={m.id} value={m.id}>{globalize.translate(m.labelKey)} ({m.id})</MenuItem>)}
                        </TextField>
                        <TextField
                            type='number'
                            label={globalize.translate('AiDailyLimit')}
                            value={draft.DailyLimit}
                            onChange={onLimit}
                            helperText={globalize.translate('AiDailyLimitHint')}
                            slotProps={{ htmlInput: { min: 0, max: 1000 } }}
                            sx={{ maxWidth: 320 }}
                        />
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                            <Button variant='contained' onClick={onSave} disabled={busy}>{globalize.translate('Save')}</Button>
                            <Button variant='outlined' onClick={onTest} disabled={busy || (!hasKey && !newKey.trim())}>
                                {test.isPending ? globalize.translate('AiTesting') : globalize.translate('AiTest')}
                            </Button>
                            {hasKey && <Button color='error' onClick={onRemoveKey} disabled={busy}>{globalize.translate('AiKeyRemove')}</Button>}
                        </Box>
                        {notice && <Alert severity={notice.ok ? 'success' : 'error'}>{notice.text}</Alert>}
                    </Box>
                </SectionCard>

                <SectionCard title={globalize.translate('AiUsers')} icon={<PeopleRounded />} accentColor={ACCENT} description={globalize.translate('AiUsersHint')}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        {sortedUsers.map(u => (
                            <UserToggle
                                key={u.Id}
                                id={u.Id ?? ''}
                                name={u.Name ?? ''}
                                admin={!!u.Policy?.IsAdministrator}
                                checked={!!u.Id && draft.EnabledUserIds.includes(u.Id)}
                                onToggle={onToggleUser}
                            />
                        ))}
                        <Box>
                            <Button variant='contained' onClick={onSave} disabled={busy} sx={{ mt: 1 }}>{globalize.translate('Save')}</Button>
                        </Box>
                    </Box>
                </SectionCard>

                <Typography sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>{globalize.translate('AiPrivacy')}</Typography>
            </Box>
        </Page>
    );
};

Component.displayName = 'AssistantSettingsPage';
