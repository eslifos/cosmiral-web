/**
 * Looking for the lyrics of a song on LRCLIB and keeping the one chosen (administrators only): from the lyrics of the
 * player, and from the options of a song.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { type FC, type FormEvent, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import dialogHelper from 'components/dialogHelper/dialogHelper';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import toast from 'components/toast/toast';
import { useTargetValue } from 'hooks/useHandlers';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { toApi } from 'utils/jellyfin-apiclient/compat';
import { queryClient } from 'utils/query/queryClient';

import { get } from '../QuickHome/parts';

import './player.scss';

interface LyricOption {
    Id: number;
    Title: string;
    Artist: string;
    Album?: string | null;
    Seconds?: number | null;
    Synced: boolean;
    Preview: string;
}

export const lyricsKey = (itemId: string) => [ 'MusicHub', 'lyrics', itemId ];

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

interface Props {
    api: Api;
    itemId: string;
    /** What is looked for at first: the title and the artist of the song. */
    title?: string | null;
    artist?: string | null;
    /** Back without choosing. */
    onClose: () => void;
    /** Text of the button to go back. */
    closeLabel?: string;
    /** After keeping one: the lyrics are already in the cache of the player. */
    onChosen?: () => void;
}

/** The lyrics that could belong to the song, with the title and the artist to look for written by hand if needed. */
export const LyricOptions: FC<Props> = ({ api, itemId, title, artist, onClose, closeLabel, onChosen }) => {
    const client = useQueryClient();
    const [ saving, setSaving ] = useState(false);
    const [ typedTitle, setTypedTitle ] = useState(title ?? '');
    const [ typedArtist, setTypedArtist ] = useState(artist ?? '');
    // Empty: what the server takes from the song (the title without "(feat. …)" or "- Remastered")
    const [ search, setSearch ] = useState({ title: '', artist: '' });
    const onTitle = useTargetValue(setTypedTitle);
    const onArtist = useTargetValue(setTypedArtist);

    const params = new URLSearchParams();
    if (search.title) params.set('title', search.title);
    if (search.artist) params.set('artist', search.artist);
    const query = params.toString();
    const { data, isFetching, isError } = useQuery({
        queryKey: [ 'MusicHub', 'lyricOptions', itemId, query ],
        queryFn: ({ signal }) => get<LyricOption[]>(api, `/MusicHub/Songs/${itemId}/Lyrics/Options${query ? '?' + query : ''}`, signal),
        staleTime: 5 * 60 * 1000,
        retry: false
    });

    const onSearch = useCallback((e: FormEvent) => {
        e.preventDefault();
        setSearch({ title: typedTitle.trim(), artist: typedArtist.trim() });
    }, [ typedArtist, typedTitle ]);

    const onPick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        setSaving(true);
        api.axiosInstance.post(
            `${api.basePath}/MusicHub/Songs/${itemId}/Lyrics/Options/${e.currentTarget.dataset.id}`,
            null,
            { headers: { Authorization: api.authorizationHeader } }
        ).then(({ data: chosen }) => {
            client.setQueryData(lyricsKey(itemId), chosen);
            toast(globalize.translate('MhLyricsSaved'));
            (onChosen ?? onClose)();
        }).catch(() => toast(globalize.translate('MhLyricsError'))).finally(() => setSaving(false));
    }, [ api, client, itemId, onChosen, onClose ]);

    return (
        <div className='abp-lyric-options'>
            <button type='button' className='abp-chip' onClick={onClose}>← {closeLabel ?? globalize.translate('MhBackToLyrics')}</button>
            <form className='abp-lyric-search' onSubmit={onSearch}>
                <label>
                    <span>{globalize.translate('LabelTitle')}</span>
                    <input type='text' value={typedTitle} onChange={onTitle} autoComplete='off' />
                </label>
                <label>
                    <span>{globalize.translate('Artist')}</span>
                    <input type='text' value={typedArtist} onChange={onArtist} autoComplete='off' />
                </label>
                <button type='submit' className='abp-chip is-on' disabled={isFetching || !typedTitle.trim()}>🔎 {globalize.translate('Search')}</button>
            </form>
            {isFetching && <p className='abp-studio-empty'>{globalize.translate('MhLyricsSearching')}</p>}
            {!isFetching && isError && <p className='abp-studio-empty'>{globalize.translate('MhLyricsError')}</p>}
            {!isFetching && data?.length === 0 && <p className='abp-studio-empty'>{globalize.translate('MhNoOtherLyrics')}</p>}
            {!isFetching && data?.map(o => (
                <button key={o.Id} type='button' className='abp-lyric-option' data-id={o.Id} disabled={saving} onClick={onPick}>
                    <b>{o.Title}</b>
                    <small>{[ o.Artist, o.Album, o.Seconds ? clock(o.Seconds) : null ].filter(Boolean).join(' · ')}</small>
                    {o.Preview && <em>{o.Preview}</em>}
                    <span className={o.Synced ? 'is-synced' : ''}>{globalize.translate(o.Synced ? 'MhLyricsSynced' : 'MhLyricsPlain')}</span>
                </button>
            ))}
        </div>
    );
};

/** The window of the search, from the options of a song. */
const LyricDialog: FC<{ api: Api, item: BaseItemDto, itemId: string, dlg: HTMLElement }> = ({ api, item, itemId, dlg }) => {
    const close = useCallback(() => dialogHelper.close(dlg), [ dlg ]);
    useEffect(() => {
        // Drawn after the window opened: the focus goes into it now (the remote of the TV needs it)
        focusManager.autoFocus(dlg);
    }, [ dlg ]);
    useEffect(() => {
        // With a keyboard, Escape closes it (on the TV, "back" already does)
        if (layoutManager.tv) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            close();
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [ close, dlg ]);
    return (
        <div className='formDialogContent smoothScrollY'>
            <div className='dialogContentInner'>
                <h2>{globalize.translate('MhFindLyrics')}: {item.Name}</h2>
                <LyricOptions
                    api={api}
                    itemId={itemId}
                    title={item.Name}
                    artist={item.Artists?.[0] ?? item.AlbumArtist}
                    onClose={close}
                    closeLabel={globalize.translate('ButtonCancel')}
                />
            </div>
        </div>
    );
};

/** The search of lyrics of a song in a window of its own (from the options of the song). */
export const showLyricSearch = (item: BaseItemDto, serverId: string) => {
    const apiClient = ServerConnections.getApiClient(serverId);
    if (!item.Id || !apiClient) return Promise.resolve();
    const api = toApi(apiClient);
    const dlg = dialogHelper.createDialog({ removeOnClose: true, scrollY: false, size: layoutManager.tv ? 'fullscreen' : 'small' });
    dlg.classList.add('formDialog', 'abp-lyric-dialog');
    dlg.setAttribute('aria-label', globalize.translate('MhFindLyrics'));
    const root = createRoot(dlg);
    root.render(
        <QueryClientProvider client={queryClient}>
            <LyricDialog api={api} item={item} itemId={item.Id} dlg={dlg} />
        </QueryClientProvider>
    );
    return new Promise<void>(resolve => {
        dlg.addEventListener('close', () => {
            root.unmount();
            resolve();
        });
        void dialogHelper.open(dlg);
    });
};
