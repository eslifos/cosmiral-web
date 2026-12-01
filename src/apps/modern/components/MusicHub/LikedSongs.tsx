/**
 * "Liked songs": the automatic playlist of the songs marked as favorites (the heart of the player), first among the
 * playlists of music and in the Home of the music. It plays them in their order or shuffled.
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback, useState } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import toast from 'components/toast/toast';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';

import { get } from '../QuickHome/parts';

import './likedSongs.scss';

interface Items {
    Items?: BaseItemDto[];
    TotalRecordCount?: number;
}

/** "1 song", "20 songs". */
export const songCount = (count: number) => (count === 1 ? globalize.translate('MhOneSong') : globalize.translate('MhSongs', count));

/** The most songs that are put in the queue at once. */
const MAX_SONGS = 300;

const player = playbackManager as unknown as { play: (options: { ids: string[], serverId: string }) => Promise<void> };

const songsPath = (userId: string, order: string, limit: number) =>
    `/Items?userId=${userId}&includeItemTypes=Audio&recursive=true&filters=IsFavorite&sortBy=${order}&limit=${limit}&enableTotalRecordCount=${limit === 0}`;

/** How many songs are liked (it shows only with some). */
export const useLikedCount = () => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'User', user?.Id, 'Items', 'LikedSongs' ],
        queryFn: async ({ signal }) => (await get<Items>(api!, songsPath(user!.Id!, 'SortName', 0), signal)).TotalRecordCount ?? 0,
        enabled: !!api && !!user?.Id,
        staleTime: 60 * 1000
    });
};

const LikedSongs: FC<{ compact?: boolean }> = ({ compact }) => {
    const { api, user, __legacyApiClient__: legacy } = useApi();
    const { data: count } = useLikedCount();
    const [ busy, setBusy ] = useState(false);

    const play = useCallback((shuffle: boolean) => {
        if (!api || !user?.Id) return;
        setBusy(true);
        // eslint-disable-next-line compat/compat
        get<Items>(api, songsPath(user.Id, shuffle ? 'Random' : 'DateCreated', MAX_SONGS), new AbortController().signal).then(result => {
            const ids = (result.Items ?? []).flatMap(s => (s.Id ? [ s.Id ] : []));
            const serverId = result.Items?.[0]?.ServerId ?? legacy?.serverId();
            if (!ids.length || !serverId) {
                toast(globalize.translate('MhNothingToPlay'));
                return;
            }
            void player.play({ ids, serverId });
        }).catch(() => toast(globalize.translate('MhNothingToPlay'))).finally(() => setBusy(false));
    }, [ api, user?.Id, legacy ]);
    const onPlay = useCallback(() => play(false), [ play ]);
    const onShuffle = useCallback(() => play(true), [ play ]);

    if (!count) return null;
    if (compact) {
        // As the other playlists of the row: a square cover, its name and count; pressing it plays them in order
        return (
            <div className='sl-card liked-card'>
                <button type='button' className='mx-card' onClick={onPlay} disabled={busy}>
                    <span className='clipForScreenReader'>{globalize.translate('Play')} </span>
                    <span className='mx-cover'>
                        <span className='liked-cover' aria-hidden='true'>
                            <svg viewBox='0 0 24 24'><path d='M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z' /></svg>
                        </span>
                    </span>
                    <span className='mx-title'>{globalize.translate('LikedSongs')}</span>
                    <span className='mx-artists'>{songCount(count)}</span>
                </button>
                <button type='button' className='rh-chip sl-edit' onClick={onShuffle} disabled={busy} aria-label={`${globalize.translate('Shuffle')} ${globalize.translate('LikedSongs')}`}>
                    🔀 {globalize.translate('Shuffle')}
                </button>
            </div>
        );
    }
    return (
        <section className='liked' aria-label={globalize.translate('LikedSongs')}>
            <span className='liked-art' aria-hidden='true'>
                <svg viewBox='0 0 24 24'><path d='M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z' /></svg>
            </span>
            <span className='liked-text'>
                <strong>{globalize.translate('LikedSongs')}</strong>
                <span>{songCount(count)}</span>
            </span>
            <span className='liked-actions'>
                <button type='button' className='liked-play' onClick={onPlay} disabled={busy} aria-label={`${globalize.translate('Play')} ${globalize.translate('LikedSongs')}`}>
                    <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M8 5v14l11-7z' /></svg>
                </button>
                <button type='button' className='liked-shuffle' onClick={onShuffle} disabled={busy} aria-label={`${globalize.translate('Shuffle')} ${globalize.translate('LikedSongs')}`} title={globalize.translate('Shuffle')}>
                    🔀
                </button>
            </span>
        </section>
    );
};

export default LikedSongs;
