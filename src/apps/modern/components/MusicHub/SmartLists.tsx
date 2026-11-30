/**
 * Smart lists of songs (/MusicHub/SmartLists): their rules are kept, not their songs, which the server chooses again
 * every time one is opened. They show with ✨ and are changed by their rules, never song by song.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import TextField from '@mui/material/TextField';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { type ChangeEvent, type FC, useCallback, useState } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import toast from 'components/toast/toast';
import globalize from 'lib/globalize';

import { get } from '../QuickHome/parts';

export type SmartOrder = 'Random' | 'MostPlayed' | 'Newest' | 'Oldest' | 'Energy';

export interface SmartRules {
    Genres?: string[] | null;
    YearFrom?: number | null;
    YearTo?: number | null;
    Moods?: string[] | null;
    EnergyMin?: number | null;
    EnergyMax?: number | null;
    BpmMin?: number | null;
    BpmMax?: number | null;
    PlaysMin?: number | null;
    PlaysMax?: number | null;
    AddedWithinDays?: number | null;
    Favorites?: boolean;
    FavoriteArtists?: boolean;
    Artists?: string[] | null;
    SecondsMin?: number | null;
    SecondsMax?: number | null;
}

export interface SmartList {
    Id: string;
    Name: string;
    Rules: SmartRules;
    Order: SmartOrder;
    Limit: number;
    Example?: string | null;
}

export interface SmartListInfo {
    List: SmartList;
    SongCount: number;
    CoverIds: string[];
}

const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const MOODS = [ 'party', 'workout', 'happy', 'romantic', 'chill', 'focus', 'melancholy', 'intense' ];
const ORDERS: SmartOrder[] = [ 'Random', 'MostPlayed', 'Newest', 'Oldest', 'Energy' ];
/** Energy as people say it: low, medium, high. */
// "High" is what the example for running asks: 0.6 or more
const ENERGY: Record<string, [ number | null, number | null ]> = { any: [ null, null ], low: [ null, 0.4 ], medium: [ 0.4, 0.6 ], high: [ 0.6, null ] };
const PLAYS: Record<string, [ number | null, number | null ]> = { any: [ null, null ], never: [ null, 0 ], played: [ 1, null ], often: [ 5, null ] };
const ADDED = [ 0, 7, 30, 90, 365 ];

const player = playbackManager as unknown as { play: (options: { ids: string[], serverId: string }) => Promise<void> };

/** The examples by their name in the language of the app; the lists of the user by theirs. */
export const smartListName = (list: SmartList) => (list.Example ? globalize.translate(`MhSmart_${list.Example}`) : list.Name);

const listKey = (userId?: string) => [ 'MusicHub', userId, 'smart-lists' ];

export const useSmartLists = (api: Api | undefined, userId: string | undefined) => useQuery({
    queryKey: listKey(userId),
    queryFn: ({ signal }) => get<SmartListInfo[]>(api!, '/MusicHub/SmartLists', signal),
    enabled: !!api && !!userId,
    staleTime: 5 * 60 * 1000
});

const send = async (api: Api, method: 'post' | 'delete', path: string, body?: unknown) => (await api.axiosInstance.request({
    method,
    url: `${api.basePath}${path}`,
    data: body,
    headers: { Authorization: api.authorizationHeader }
})).data as unknown;

/** Plays what the rules of the list choose today. */
const playSmartList = async (api: Api, list: SmartList, serverId?: string | null) => {
    // eslint-disable-next-line compat/compat
    const songs = await get<BaseItemDto[]>(api, `/MusicHub/SmartLists/${list.Id}/Songs`, new AbortController().signal).catch(() => []);
    const ids = songs.flatMap(s => (s.Id ? [ s.Id ] : []));
    if (!ids.length || !serverId) {
        toast(globalize.translate('MhSmartEmpty'));
        return;
    }
    await player.play({ ids, serverId });
};

const numberOrNull = (text: string) => (text.trim() === '' || Number.isNaN(Number(text)) ? null : Number(text));
const listOf = (text: string) => text.split(',').map(t => t.trim()).filter(Boolean);
const choiceOf = (table: Record<string, [ number | null, number | null ]>, min?: number | null, max?: number | null) =>
    Object.entries(table).find(([ , [ a, b ] ]) => a === (min ?? null) && b === (max ?? null))?.[0] ?? 'any';

interface Draft {
    name: string;
    genres: string;
    artists: string;
    yearFrom: string;
    yearTo: string;
    mood: string;
    energy: string;
    bpmMin: string;
    bpmMax: string;
    plays: string;
    added: string;
    favorites: boolean;
    favoriteArtists: boolean;
    minutesMax: string;
    limit: string;
    order: SmartOrder;
}

const draftOf = (list?: SmartList): Draft => {
    const r = list?.Rules ?? {};
    return {
        name: list ? smartListName(list) : '',
        genres: (r.Genres ?? []).join(', '),
        artists: (r.Artists ?? []).join(', '),
        yearFrom: r.YearFrom?.toString() ?? '',
        yearTo: r.YearTo?.toString() ?? '',
        mood: r.Moods?.[0] ?? '',
        energy: choiceOf(ENERGY, r.EnergyMin, r.EnergyMax),
        bpmMin: r.BpmMin?.toString() ?? '',
        bpmMax: r.BpmMax?.toString() ?? '',
        plays: choiceOf(PLAYS, r.PlaysMin, r.PlaysMax),
        added: String(r.AddedWithinDays ?? 0),
        favorites: !!r.Favorites,
        favoriteArtists: !!r.FavoriteArtists,
        minutesMax: r.SecondsMax ? String(Math.round(r.SecondsMax / 60)) : '',
        limit: String(list?.Limit ?? 100),
        order: list?.Order ?? 'Random'
    };
};

/** The list the server keeps, from what was written in the editor. */
export const listOfDraft = (draft: Draft, id = EMPTY_ID): SmartList => {
    const [ energyMin, energyMax ] = ENERGY[draft.energy] ?? ENERGY.any;
    const [ playsMin, playsMax ] = PLAYS[draft.plays] ?? PLAYS.any;
    const minutes = numberOrNull(draft.minutesMax);
    return {
        Id: id,
        Name: draft.name.trim(),
        Order: draft.order,
        Limit: Math.min(1000, Math.max(1, numberOrNull(draft.limit) ?? 100)),
        Rules: {
            Genres: listOf(draft.genres),
            Artists: listOf(draft.artists),
            YearFrom: numberOrNull(draft.yearFrom),
            YearTo: numberOrNull(draft.yearTo),
            Moods: draft.mood ? [ draft.mood ] : [],
            EnergyMin: energyMin,
            EnergyMax: energyMax,
            BpmMin: numberOrNull(draft.bpmMin),
            BpmMax: numberOrNull(draft.bpmMax),
            PlaysMin: playsMin,
            PlaysMax: playsMax,
            AddedWithinDays: Number(draft.added) || null,
            Favorites: draft.favorites,
            FavoriteArtists: draft.favoriteArtists,
            SecondsMax: minutes ? minutes * 60 : null
        }
    };
};

// Native lists (the remote of a TV moves through them); the label always up: their empty value is "Any"
const SELECT = { select: true, SelectProps: { native: true }, InputLabelProps: { shrink: true }, fullWidth: true, size: 'small' as const };

/** The rules of a list, in plain words; a list that exists can also be deleted. */
export const SmartListEditor: FC<{ api: Api, userId: string, list?: SmartList, onClose: () => void }> = ({ api, userId, list, onClose }) => {
    const queryClient = useQueryClient();
    const [ draft, setDraft ] = useState<Draft>(() => draftOf(list));
    const [ saving, setSaving ] = useState(false);
    const onField = useCallback((e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        const checked = type === 'checkbox' && (e.target as HTMLInputElement).checked;
        setDraft(d => ({ ...d, [name]: type === 'checkbox' ? checked : value }));
    }, []);
    const done = useCallback(async (change: Promise<unknown>) => {
        setSaving(true);
        try {
            await change;
            await queryClient.invalidateQueries({ queryKey: listKey(userId) });
            onClose();
        } catch {
            toast(globalize.translate('MhSmartSaveError'));
        } finally {
            setSaving(false);
        }
    }, [ onClose, queryClient, userId ]);
    const onSave = useCallback(() => {
        if (!draft.name.trim()) {
            toast(globalize.translate('MhSmartNeedsName'));
            return;
        }
        void done(send(api, 'post', '/MusicHub/SmartLists', listOfDraft(draft, list?.Id)));
    }, [ api, done, draft, list?.Id ]);
    const onDelete = useCallback(() => {
        if (list) void done(send(api, 'delete', `/MusicHub/SmartLists/${list.Id}`));
    }, [ api, done, list ]);

    return (
        <Dialog open onClose={onClose} fullWidth maxWidth='sm' aria-labelledby='smart-list-title'>
            <DialogTitle id='smart-list-title'>✨ {globalize.translate(list ? 'MhSmartEdit' : 'MhSmartNew')}</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                <TextField name='name' label={globalize.translate('MhSmartName')} value={draft.name} onChange={onField} size='small' sx={{ gridColumn: '1 / -1' }} />
                <TextField name='genres' label={globalize.translate('MhSmartGenres')} helperText={globalize.translate('MhSmartCommas')} value={draft.genres} onChange={onField} size='small' />
                <TextField name='artists' label={globalize.translate('MhSmartArtists')} helperText={globalize.translate('MhSmartCommas')} value={draft.artists} onChange={onField} size='small' />
                <TextField name='yearFrom' label={globalize.translate('MhSmartYearFrom')} type='number' value={draft.yearFrom} onChange={onField} size='small' />
                <TextField name='yearTo' label={globalize.translate('MhSmartYearTo')} type='number' value={draft.yearTo} onChange={onField} size='small' />
                <TextField name='mood' label={globalize.translate('MhSmartMood')} value={draft.mood} onChange={onField} {...SELECT}>
                    <option value=''>{globalize.translate('MhSmartAny')}</option>
                    {MOODS.map(m => <option key={m} value={m}>{globalize.translate(`MhMood_${m}`)}</option>)}
                </TextField>
                <TextField name='energy' label={globalize.translate('MhEnergy')} value={draft.energy} onChange={onField} {...SELECT}>
                    {Object.keys(ENERGY).map(e => <option key={e} value={e}>{globalize.translate(`MhSmartEnergy_${e}`)}</option>)}
                </TextField>
                <TextField name='bpmMin' label={globalize.translate('MhSmartBpmMin')} type='number' value={draft.bpmMin} onChange={onField} size='small' />
                <TextField name='bpmMax' label={globalize.translate('MhSmartBpmMax')} type='number' value={draft.bpmMax} onChange={onField} size='small' />
                <TextField name='plays' label={globalize.translate('MhSmartPlays')} value={draft.plays} onChange={onField} {...SELECT}>
                    {Object.keys(PLAYS).map(p => <option key={p} value={p}>{globalize.translate(`MhSmartPlays_${p}`)}</option>)}
                </TextField>
                <TextField name='added' label={globalize.translate('MhSmartAdded')} value={draft.added} onChange={onField} {...SELECT}>
                    {ADDED.map(d => <option key={d} value={String(d)}>{d ? globalize.translate('MhSmartAddedDays', d) : globalize.translate('MhSmartAny')}</option>)}
                </TextField>
                <TextField name='minutesMax' label={globalize.translate('MhSmartMinutesMax')} type='number' value={draft.minutesMax} onChange={onField} size='small' />
                <TextField name='limit' label={globalize.translate('MhSmartLimit')} type='number' value={draft.limit} onChange={onField} size='small' />
                <TextField name='order' label={globalize.translate('MhSmartOrder')} value={draft.order} onChange={onField} {...SELECT}>
                    {ORDERS.map(o => <option key={o} value={o}>{globalize.translate(`MhSmartOrder_${o}`)}</option>)}
                </TextField>
                <FormControlLabel control={<Checkbox name='favorites' checked={draft.favorites} onChange={onField} />} label={globalize.translate('MhSmartFavorites')} />
                <FormControlLabel control={<Checkbox name='favoriteArtists' checked={draft.favoriteArtists} onChange={onField} />} label={globalize.translate('MhSmartFavoriteArtists')} />
            </DialogContent>
            <DialogActions>
                {list && <Button color='error' onClick={onDelete} disabled={saving} sx={{ mr: 'auto' }}>{globalize.translate('Delete')}</Button>}
                <Button onClick={onClose} disabled={saving}>{globalize.translate('ButtonCancel')}</Button>
                <Button variant='contained' onClick={onSave} disabled={saving}>{globalize.translate('Save')}</Button>
            </DialogActions>
        </Dialog>
    );
};

/** A smart list: ✨ on its covers, plays on a tap; its rules are changed with "Edit". */
export const SmartListCard: FC<{ api: Api, info: SmartListInfo, serverId?: string | null, onEdit: (list: SmartList) => void }> = ({ api, info, serverId, onEdit }) => {
    const { List: list } = info;
    const name = smartListName(list);
    const onPlay = useCallback(() => {
        playSmartList(api, list, serverId).catch(() => undefined);
    }, [ api, list, serverId ]);
    const onEditClick = useCallback(() => onEdit(list), [ list, onEdit ]);
    const covers = info.CoverIds.length >= 4 ? info.CoverIds.slice(0, 4) : info.CoverIds.slice(0, 1);
    return (
        <div className='sl-card'>
            <button type='button' className='mx-card' onClick={onPlay}>
                <span className='clipForScreenReader'>{globalize.translate('Play')} </span>
                <span className='mx-cover'>
                    <span className={covers.length === 4 ? 'mx-collage is-four' : 'mx-collage'}>
                        {covers.map(id => <img key={id} src={`${api.basePath}/Items/${id}/Images/Primary?maxWidth=200&quality=85`} alt='' loading='lazy' />)}
                        {!covers.length && <span className='mh-empty' aria-hidden='true'>♪</span>}
                    </span>
                    <span className='sl-spark' aria-hidden='true'>✨</span>
                </span>
                <span className='mx-title'>{name}</span>
                <span className='mx-artists'>{globalize.translate('MhSongs', info.SongCount)}</span>
            </button>
            <button type='button' className='rh-chip sl-edit' onClick={onEditClick} aria-label={globalize.translate('MhSmartEditOf', name)}>
                {globalize.translate('Edit')}
            </button>
        </div>
    );
};

/** The button that creates one. */
export const NewSmartList: FC<{ onNew: () => void }> = ({ onNew }) => (
    <button type='button' className='sl-new' onClick={onNew}>
        <span aria-hidden='true'>✨</span>
        <b>{globalize.translate('MhSmartNew')}</b>
    </button>
);
