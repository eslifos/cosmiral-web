/**
 * The assistant: the user asks in their own words ("something short for tonight", "like Dark") and gets titles of
 * this server as cards, with why each one fits. The conversation stays while the page is open, per library.
 * With the remote: the suggestions come first (typing on a TV is slow), Back closes it.
 */
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import SendRounded from '@mui/icons-material/SendRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import InputBase from '@mui/material/InputBase';
import Typography from '@mui/material/Typography';
import type { Api } from '@jellyfin/sdk';
import { useQueryClient } from '@tanstack/react-query';
import React, { type FC, useCallback, useEffect, useRef, useState } from 'react';

import layoutManager from 'components/layoutManager';
import globalize from 'lib/globalize';

import {
    ASSISTANT_STATUS_KEY,
    failureCode,
    type AssistantError,
    type AssistantMessage,
    type AssistantRecommendation,
    askAssistant
} from '../../features/assistant/api';
import { ERROR_KEYS, suggestionKeys } from '../../features/assistant/suggestions';
import { href, imageUrl, srcSet, POSTER_WIDTHS } from '../QuickHome/parts';

interface Entry {
    id: number;
    role: 'user' | 'assistant';
    text: string;
    items?: AssistantRecommendation[];
}

interface Conversation {
    entries: Entry[];
    remaining?: number | null;
}

/** The conversations of this visit, per library ('' = the whole server): reopening the assistant goes on where it was. */
const conversations = new Map<string, Conversation>();

const ACCENT = '#a78bfa';

let nextEntry = 0;

const ResultCard: FC<{ api: Api, item: AssistantRecommendation, serverId?: string, onOpen: () => void }> = ({ api, item, serverId, onOpen }) => {
    const card = item.Card;
    if (!card) return null;
    const square = card.Type === 'MusicAlbum' || card.Type === 'AudioBook';
    const facts = [ card.Year, card.Rating ? `★ ${card.Rating.toFixed(1)}` : null, card.Genres?.slice(0, 2).join(' · ') ].filter(Boolean).join('  ·  ');
    return (
        <Box
            component='a'
            href={href({ Id: card.Id, Type: card.Type as never }, serverId)}
            onClick={onOpen}
            className='ai-result'
            sx={{
                display: 'flex', gap: 1.5, p: 1, borderRadius: '14px', textDecoration: 'none', color: 'inherit',
                background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', outline: 'none',
                transition: 'background 0.15s, border-color 0.15s, transform 0.15s',
                '&:hover, &:focus-visible, &:focus': { background: 'rgba(167,139,250,0.14)', borderColor: ACCENT },
                '&:focus': layoutManager.tv ? { transform: 'scale(1.02)' } : undefined
            }}
        >
            <Box sx={{ flex: '0 0 auto', width: square ? 96 : 72, height: square ? 96 : 108, borderRadius: '10px', overflow: 'hidden', background: 'rgba(255,255,255,0.06)' }}>
                {card.PrimaryTag && (
                    <img
                        src={imageUrl(api, card.Id, 'Primary', card.PrimaryTag, 180)}
                        srcSet={srcSet(api, card.Id, 'Primary', card.PrimaryTag, POSTER_WIDTHS)}
                        sizes='72px'
                        alt=''
                        loading='lazy'
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                )}
            </Box>
            <Box sx={{ minWidth: 0, flex: 1, py: 0.25 }}>
                <Typography sx={{ fontWeight: 800, fontSize: layoutManager.tv ? '1.15rem' : '1rem', lineHeight: 1.25 }}>{card.Name}</Typography>
                {facts && <Typography sx={{ fontSize: '0.8rem', color: 'text.secondary', mt: 0.25 }}>{facts}</Typography>}
                {item.Reason && <Typography sx={{ fontSize: layoutManager.tv ? '1rem' : '0.9rem', mt: 0.5, lineHeight: 1.4 }}>{item.Reason}</Typography>}
            </Box>
        </Box>
    );
};

const Thinking: FC = () => (
    <Box role='status' sx={{ display: 'flex', alignItems: 'center', gap: 1, color: ACCENT, py: 1 }}>
        <AutoAwesomeRounded sx={{ animation: 'aiPulse 0.6s ease-in-out infinite alternate', '@keyframes aiPulse': { from: { opacity: 0.35 }, to: { opacity: 1 } } }} />
        <Typography sx={{ fontWeight: 700 }}>{globalize.translate('AiThinking')}</Typography>
    </Box>
);

export interface AssistantDialogProps {
    open: boolean;
    onClose: () => void;
    api: Api;
    serverId?: string;
    libraryId?: string;
    libraryName?: string;
    collectionType?: string | null;
    /** A question to ask as soon as it opens (a suggestion picked outside). */
    question?: string | null;
}

const AssistantDialog: FC<AssistantDialogProps> = ({ open, onClose, api, serverId, libraryId, libraryName, collectionType, question }) => {
    const scope = libraryId ?? '';
    const [ conversation, setConversation ] = useState<Conversation>(() => conversations.get(scope) ?? { entries: [] });
    const [ draft, setDraft ] = useState('');
    const [ busy, setBusy ] = useState(false);
    const [ error, setError ] = useState<{ code: AssistantError, question: string } | null>(null);
    const abort = useRef<AbortController | null>(null);
    const bottom = useRef<HTMLDivElement>(null);
    const asked = useRef<string | null>(null);
    const queryClient = useQueryClient();
    const tv = layoutManager.tv;

    useEffect(() => {
        conversations.set(scope, conversation);
    }, [ scope, conversation ]);

    // The scroll follows the conversation
    useEffect(() => {
        bottom.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
    }, [ conversation.entries.length, busy, error ]);

    // Closing stops the question on its way (the server stops when the page goes)
    useEffect(() => {
        if (!open) abort.current?.abort();
    }, [ open ]);
    useEffect(() => () => abort.current?.abort(), []);

    const ask = useCallback(async (text: string) => {
        const clean = text.trim();
        if (!clean || busy) return;
        setError(null);
        setDraft('');
        const entries: Entry[] = [ ...conversation.entries, { id: ++nextEntry, role: 'user', text: clean } ];
        setConversation(c => ({ ...c, entries }));
        setBusy(true);
        // eslint-disable-next-line compat/compat
        const controller = new AbortController();
        abort.current = controller;
        try {
            const messages: AssistantMessage[] = entries.map(e => ({ Role: e.role, Text: e.text }));
            const answer = await askAssistant(api, messages, libraryId, controller.signal);
            const items = answer.Items.filter(i => i.Card);
            const reply = answer.Text || (items.length ? globalize.translate('AiHereYouGo') : globalize.translate('AiNothingFound'));
            setConversation({ entries: [ ...entries, { id: ++nextEntry, role: 'assistant', text: reply, items } ], remaining: answer.Remaining });
        } catch (err) {
            if (controller.signal.aborted) {
                // Closed while it was thinking: the question goes away with it, to be asked again
                setConversation(c => ({ ...c, entries: c.entries.slice(0, -1) }));
                return;
            }
            const code = failureCode(err);
            setConversation(c => ({ ...c, entries: c.entries.slice(0, -1) }));
            setError({ code, question: clean });
            if (code === 'Disabled') void queryClient.invalidateQueries({ queryKey: ASSISTANT_STATUS_KEY });
        } finally {
            setBusy(false);
            if (abort.current === controller) abort.current = null;
        }
    }, [ api, busy, conversation.entries, libraryId, queryClient ]);

    // A suggestion picked from the bar on the page: asked when it opens, once
    useEffect(() => {
        if (open && question && asked.current !== question) {
            asked.current = question;
            void ask(question);
        }
        if (!open) asked.current = null;
    }, [ open, question, ask ]);

    const onSubmit = useCallback((e: React.FormEvent) => {
        e.preventDefault();
        void ask(draft);
    }, [ ask, draft ]);
    const onDraft = useCallback((e: React.ChangeEvent<HTMLInputElement>) => setDraft(e.target.value), []);
    const onRetry = useCallback(() => {
        if (error) void ask(error.question);
    }, [ ask, error ]);
    const onRestart = useCallback(() => {
        abort.current?.abort();
        setConversation({ entries: [], remaining: conversation.remaining });
        setError(null);
    }, [ conversation.remaining ]);
    const onChip = useCallback((e: React.MouseEvent<HTMLElement>) => {
        const text = e.currentTarget.dataset.question;
        if (text) void ask(text);
    }, [ ask ]);

    const followUp = conversation.entries.length > 0;
    const suggestions = suggestionKeys(collectionType, followUp).map(key => globalize.translate(key));
    const title = libraryName ? globalize.translate('AiTitleIn', libraryName) : globalize.translate('AiTitle');
    const remaining = conversation.remaining;
    const fullScreen = tv || layoutManager.mobile;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullScreen={fullScreen}
            fullWidth
            maxWidth='md'
            aria-labelledby='ai-title'
            slotProps={{
                paper: {
                    sx: {
                        background: 'linear-gradient(180deg, rgba(24,18,44,0.98) 0%, rgba(10,12,24,0.98) 60%)',
                        borderRadius: fullScreen ? 0 : '20px',
                        border: fullScreen ? 'none' : '1px solid rgba(167,139,250,0.25)',
                        height: fullScreen ? '100%' : 'min(88vh, 860px)',
                        display: 'flex',
                        flexDirection: 'column',
                        color: '#fff'
                    }
                }
            }}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: { xs: 2, sm: 3 }, py: 1.75, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                <AutoAwesomeRounded sx={{ color: ACCENT }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography id='ai-title' component='h2' sx={{ fontWeight: 900, fontSize: tv ? '1.5rem' : '1.2rem' }} noWrap>{title}</Typography>
                    {remaining != null && (
                        <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary' }}>{globalize.translate('AiRemaining', remaining)}</Typography>
                    )}
                </Box>
                {followUp && (
                    <Button onClick={onRestart} startIcon={<RestartAltRounded />} size='small' sx={{ color: '#ddd' }}>
                        {globalize.translate('AiNewChat')}
                    </Button>
                )}
                {!tv && (
                    <IconButton onClick={onClose} aria-label={globalize.translate('ButtonClose')} sx={{ color: '#fff' }}>
                        <CloseRounded />
                    </IconButton>
                )}
            </Box>

            <Box sx={{ flex: 1, overflowY: 'auto', px: { xs: 2, sm: 3 }, py: 2, display: 'flex', flexDirection: 'column', gap: 2 }} aria-live='polite'>
                {!followUp && !busy && (
                    <Box sx={{ textAlign: 'center', py: tv ? 4 : 3, maxWidth: 560, mx: 'auto' }}>
                        <AutoAwesomeRounded sx={{ fontSize: 48, color: ACCENT, mb: 1 }} />
                        <Typography sx={{ fontWeight: 900, fontSize: tv ? '1.6rem' : '1.3rem' }}>{globalize.translate('AiHello')}</Typography>
                        <Typography sx={{ color: 'text.secondary', mt: 1 }}>{globalize.translate('AiHelloHint')}</Typography>
                    </Box>
                )}
                {conversation.entries.map(entry => (entry.role === 'user' ? (
                    <Box key={entry.id} sx={{ alignSelf: 'flex-end', maxWidth: '80%', px: 2, py: 1.25, borderRadius: '16px 16px 4px 16px', background: 'rgba(167,139,250,0.22)' }}>
                        <Typography sx={{ fontSize: tv ? '1.1rem' : '0.95rem' }}>{entry.text}</Typography>
                    </Box>
                ) : (
                    <Box key={entry.id} sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                        <Typography sx={{ fontSize: tv ? '1.15rem' : '1rem', lineHeight: 1.5, whiteSpace: 'pre-line' }}>{entry.text}</Typography>
                        {entry.items && entry.items.length > 0 && (
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.25 }}>
                                {entry.items.map(item => <ResultCard key={item.Id} api={api} item={item} serverId={serverId} onOpen={onClose} />)}
                            </Box>
                        )}
                    </Box>
                )))}
                {busy && <Thinking />}
                {error && (
                    <Box role='alert' sx={{ p: 1.5, borderRadius: '12px', background: 'rgba(239,83,80,0.12)', border: '1px solid rgba(239,83,80,0.35)' }}>
                        <Typography>{globalize.translate(ERROR_KEYS[error.code])}</Typography>
                        {!([ 'Disabled', 'DailyLimit', 'Key', 'Model' ] as AssistantError[]).includes(error.code) && (
                            <Button onClick={onRetry} size='small' sx={{ mt: 1 }}>{globalize.translate('Retry')}</Button>
                        )}
                    </Box>
                )}
                <div ref={bottom} />
            </Box>

            <Box sx={{ px: { xs: 2, sm: 3 }, pt: 1.25, pb: 2, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.25 }}>
                    {suggestions.map((text, i) => (
                        <Chip
                            key={text}
                            label={text}
                            onClick={onChip}
                            disabled={busy}
                            data-question={text}
                            {...(tv && i === 0 ? { 'data-tv-autofocus': '' } : {})}
                            sx={{
                                fontSize: tv ? '1rem' : '0.85rem', height: tv ? 40 : 32, color: '#fff',
                                background: 'rgba(167,139,250,0.14)', border: '1px solid rgba(167,139,250,0.35)',
                                '&:hover, &.Mui-focusVisible, &:focus': { background: 'rgba(167,139,250,0.35)' }
                            }}
                        />
                    ))}
                </Box>
                <Box component='form' onSubmit={onSubmit} sx={{ display: 'flex', gap: 1, alignItems: 'center', background: 'rgba(255,255,255,0.06)', borderRadius: '999px', pl: 2, pr: 0.5, border: '1px solid rgba(255,255,255,0.12)', '&:focus-within': { borderColor: ACCENT } }}>
                    <InputBase
                        value={draft}
                        onChange={onDraft}
                        placeholder={globalize.translate('AiPlaceholder')}
                        inputProps={{ 'aria-label': globalize.translate('AiPlaceholder'), maxLength: 500, enterKeyHint: 'send' }}
                        sx={{ flex: 1, color: '#fff', fontSize: tv ? '1.1rem' : '1rem', py: 1 }}
                        disabled={busy}
                    />
                    <IconButton type='submit' disabled={busy || !draft.trim()} aria-label={globalize.translate('AiSend')} sx={{ color: ACCENT }}>
                        <SendRounded />
                    </IconButton>
                </Box>
                <Typography sx={{ fontSize: '0.7rem', color: 'text.secondary', mt: 0.75, textAlign: 'center' }}>{globalize.translate('AiDisclaimer')}</Typography>
            </Box>
        </Dialog>
    );
};

export default AssistantDialog;
