/**
 * Songs found by their lyrics ("the song that says…"), in the searches: the song, its artist and the line that has
 * the words; choosing it plays it. The server keeps the lyrics found online (see /MusicHub/Lyrics/Search).
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';

import { imageOf } from '../MusicHub/hubParts';
import { get } from '../QuickHome/parts';

import './lyricsSearch.scss';

export interface LyricsFound {
    Item: BaseItemDto;
    Line?: string | null;
    Exact: boolean;
}

/** Fewer letters would find thousands of songs; the server asks for the same. */
const MIN_LETTERS = 5;
const LIMIT = 8;

export const lyricsSearchPath = (term: string, limit = LIMIT) => `/MusicHub/Lyrics/Search?query=${encodeURIComponent(term.trim())}&limit=${limit}`;

/** The songs whose lyrics have the words searched; none while the words are too few. */
export const useLyricsSearch = (term: string) => {
    const { api, user } = useApi();
    const words = term.trim().replace(/\s+/g, ' ');
    const { data } = useQuery({
        queryKey: [ 'LyricsSearch', user?.Id, words.toLowerCase() ],
        queryFn: ({ signal }) => get<LyricsFound[]>(api!, lyricsSearchPath(words), signal),
        enabled: !!api && !!user?.Id && words.length >= MIN_LETTERS,
        staleTime: 5 * 60 * 1000
    });
    return words.length >= MIN_LETTERS ? data ?? [] : [];
};

const player = playbackManager as unknown as { play: (options: { ids: string[], serverId: string }) => Promise<void> };

const Song: FC<{ found: LyricsFound, onPlayed?: () => void }> = ({ found, onPlayed }) => {
    const { api } = useApi();
    const song = found.Item;
    const onClick = useCallback(() => {
        if (!song.Id || !song.ServerId) return;
        void player.play({ ids: [ song.Id ], serverId: song.ServerId });
        onPlayed?.();
    }, [ song, onPlayed ]);
    const image = api ? imageOf(api, song, 96) : undefined;
    const artist = song.AlbumArtist || song.Artists?.[0] || '';
    return (
        <li>
            <button type='button' className='lys-song' onClick={onClick} aria-label={globalize.translate('LysPlay', song.Name ?? '', artist)}>
                {image ? <img src={image} alt='' loading='lazy' /> : <span className='lys-noimg' aria-hidden='true'>♪</span>}
                <span className='lys-text'>
                    <b>{song.Name}</b>
                    <small>{artist}</small>
                    {found.Line && <q>{found.Line}</q>}
                </span>
                <span className='lys-play' aria-hidden='true'>▶</span>
            </button>
        </li>
    );
};

/** The section with the songs found by their lyrics; nothing without them. */
const LyricsMatches: FC<{ found: LyricsFound[], compact?: boolean, onPlayed?: () => void }> = ({ found, compact, onPlayed }) => {
    if (!found.length) return null;
    return (
        <section className={compact ? 'lys is-compact' : 'lys'} data-focus-row=''>
            <h3 className='lys-title'>{globalize.translate('LysTitle')}</h3>
            <ul className='lys-list'>
                {found.map(f => <Song key={f.Item.Id} found={f} onPlayed={onPlayed} />)}
            </ul>
        </section>
    );
};

export default LyricsMatches;
