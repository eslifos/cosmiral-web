/**
 * The personal mixes the server makes every morning (/MusicHub/Mixes): six daily mixes named after their artists,
 * what is on repeat, favorites to rediscover, new songs of the artists the listener plays and the weekly discovery.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import toast from 'components/toast/toast';
import globalize from 'lib/globalize';

import { get } from '../QuickHome/parts';

export type MixKind = 'Daily' | 'OnRepeat' | 'Rediscover' | 'NewReleases' | 'Weekly';

export interface Mix {
    Id: string;
    Kind: MixKind;
    Number: number;
    Artists: string[];
    SongIds: string[];
    CoverIds: string[];
}

const NAMES: Record<MixKind, string> = {
    Daily: 'MhMixDaily',
    OnRepeat: 'MhMixOnRepeat',
    Rediscover: 'MhMixRediscover',
    NewReleases: 'MhMixNewReleases',
    Weekly: 'MhMixWeekly'
};

const player = playbackManager as unknown as { play: (options: { ids: string[], serverId: string }) => Promise<void> };

/** "Daily mix 2", "On repeat"… */
export const mixName = (mix: Mix) => globalize.translate(NAMES[mix.Kind], mix.Number);

/** "Bad Bunny, Karol G and Feid" */
export const mixArtists = (mix: Mix) => {
    const names = mix.Artists.slice(0, 3);
    if (names.length < 2) return names[0] ?? '';
    return globalize.translate('MhMixArtists', names.slice(0, -1).join(', '), names[names.length - 1]);
};

export const useMixes = (api: Api | undefined, userId: string | undefined) => useQuery({
    queryKey: [ 'MusicHub', userId, 'mixes' ],
    queryFn: ({ signal }) => get<Mix[]>(api!, '/MusicHub/Mixes', signal),
    enabled: !!api && !!userId,
    staleTime: 30 * 60 * 1000
});

/** The songs of a mix the listener can see, in order. */
export const useMixSongs = (api: Api | undefined, userId: string | undefined, mixId: string | undefined) => useQuery({
    queryKey: [ 'MusicHub', userId, 'mix', mixId ],
    queryFn: ({ signal }) => get<BaseItemDto[]>(api!, `/MusicHub/Mixes/${mixId}`, signal),
    enabled: !!api && !!userId && !!mixId,
    staleTime: 30 * 60 * 1000
});

/** Plays a mix from its first song. */
export const playMix = (mix: Mix, serverId?: string | null) => {
    if (!mix.SongIds.length || !serverId) {
        toast(globalize.translate('MhNothingToPlay'));
        return;
    }
    void player.play({ ids: mix.SongIds, serverId });
};

/** Up to four covers of its albums, in a square (one cover fills it). */
const Collage: FC<{ api: Api, ids: string[] }> = ({ api, ids }) => {
    const covers = ids.length >= 4 ? ids.slice(0, 4) : ids.slice(0, 1);
    return (
        <span className={covers.length === 4 ? 'mx-collage is-four' : 'mx-collage'}>
            {covers.map(id => <img key={id} src={`${api.basePath}/Items/${id}/Images/Primary?maxWidth=200&quality=85`} alt='' loading='lazy' />)}
            {!covers.length && <span className='mh-empty' aria-hidden='true'>♪</span>}
        </span>
    );
};

export const MixCard: FC<{ api: Api, mix: Mix, serverId?: string | null }> = ({ api, mix, serverId }) => {
    const onPlay = useCallback(() => playMix(mix, serverId), [ mix, serverId ]);
    const name = mixName(mix);
    const artists = mixArtists(mix);
    return (
        <button type='button' className='mx-card' onClick={onPlay}>
            <span className='clipForScreenReader'>{globalize.translate('Play')} </span>
            <span className='mx-cover'>
                <Collage api={api} ids={mix.CoverIds} />
                {/* The name over the cover repeats the title below it */}
                <b className='mx-badge' aria-hidden='true'>{name}</b>
            </span>
            <span className='mx-title'>{name}</span>
            <span className='mx-artists'>{artists}</span>
        </button>
    );
};
