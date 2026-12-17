/**
 * The playful cards of the start of Music: the artist of the day (their best songs, their radio, everything shuffled),
 * the roulette that picks an album, and the library in numbers.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback, useMemo, useState } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import globalize from 'lib/globalize';
import { formatNumber } from 'utils/localeNumber';

import { get, href } from '../QuickHome/parts';
import { dayNumber, nonstopDays, pick } from './featuredParts';
import { Cover, imageOf, Section } from './hubParts';
import { songCount } from './LikedSongs';
import { MusicRow, MusicRows, playFrom } from './MusicRows';
import type { RadioSeed } from './radio';

interface Items {
    Items?: BaseItemDto[];
    TotalRecordCount?: number;
}

/** A request from a button: nothing cancels it (old televisions have no AbortController). */
const getOnce = <T,>(api: Api, path: string) => get<T>(api, path, undefined as unknown as AbortSignal);

const player = playbackManager as unknown as { play: (options: { ids: string[], serverId: string }) => Promise<void> };

const albumCount = (count: number) => (count === 1 ? globalize.translate('MhOneAlbum') : globalize.translate('MhAlbums', count));

/** How many songs of the day are tried to find an artist with a photo and at least three songs. */
const ARTIST_TRIES = 8;

interface ArtistDay {
    artist: BaseItemDto;
    songs: BaseItemDto[];
    songTotal: number;
    albumTotal: number;
    /** How their songs are asked for: as the artist of the song, or (when only the albums name them) of the album. */
    filter: 'artistIds' | 'albumArtistIds';
}

/** Their five most played songs: as the artist of the song, or else as the artist of the album. */
const topSongs = async (api: Api, songs: string, artistId: string, signal: AbortSignal) => {
    const top = 'sortBy=PlayCount,CommunityRating,SortName&sortOrder=Descending&limit=5&enableUserData=true';
    const asArtist = await get<Items>(api, `${songs}&artistIds=${artistId}&${top}`, signal);
    if ((asArtist.TotalRecordCount ?? 0) >= 3) return { songsOf: asArtist, filter: 'artistIds' as const };
    const asAlbumArtist = await get<Items>(api, `${songs}&albumArtistIds=${artistId}&${top}`, signal);
    return (asAlbumArtist.TotalRecordCount ?? 0) > (asArtist.TotalRecordCount ?? 0) ?
        { songsOf: asAlbumArtist, filter: 'albumArtistIds' as const } :
        { songsOf: asArtist, filter: 'artistIds' as const };
};

/**
 * The artist of the day: one with a photo and at least three songs, the same all day for each listener; "another"
 * moves to the next one. It comes from a song of the library picked for the day, not from the list of artists:
 * most album artists there have a single or two (or no song of their own), and five tries among them could all fail,
 * leaving no card; through a song, an artist with many songs is the likeliest.
 */
const useArtistOfTheDay = (api: Api, userId: string, parentId: string, turn: number) => useQuery({
    // "by-song": the way of picking changed, so what the old way kept for today is not reused
    queryKey: [ 'MusicHub', userId, parentId, 'artist-of-day', 'by-song', dayNumber(), turn ],
    queryFn: async ({ signal }): Promise<ArtistDay | null> => {
        const songs = `/Items?userId=${userId}&parentId=${parentId}&recursive=true&includeItemTypes=Audio`;
        const total = (await get<Items>(api, `${songs}&limit=0`, signal)).TotalRecordCount ?? 0;
        if (!total) return null;
        const start = pick(`${userId}-${dayNumber()}-${turn}`, total);
        const tried = new Set<string>();
        let fallback: ArtistDay | null = null;
        for (let attempt = 0; attempt < ARTIST_TRIES; attempt++) {
            const index = (start + attempt * 7919) % total;
            const song = (await get<Items>(api, `${songs}&sortBy=SortName&startIndex=${index}&limit=1`, signal)).Items?.[0];
            const artistId = song?.AlbumArtists?.[0]?.Id;
            if (!artistId || tried.has(artistId)) continue;
            tried.add(artistId);
            const artist = await get<BaseItemDto>(api, `/Items/${artistId}?userId=${userId}`, signal);
            if (!artist?.Id) continue;
            const { songsOf, filter } = await topSongs(api, songs, artist.Id, signal);
            const songTotal = songsOf.TotalRecordCount ?? 0;
            if (!songTotal) continue;
            const day: ArtistDay = { artist, songs: songsOf.Items ?? [], songTotal, albumTotal: artist.AlbumCount ?? 0, filter };
            if (songTotal >= 3 && artist.ImageTags?.Primary) {
                if (!day.albumTotal) {
                    const albums = await get<Items>(api, `/Items?userId=${userId}&parentId=${parentId}&recursive=true&includeItemTypes=MusicAlbum&albumArtistIds=${artist.Id}&limit=0`, signal);
                    day.albumTotal = albums.TotalRecordCount ?? 0;
                }
                return day;
            }
            // Without a photo or with few songs: kept in case no better one turns up
            fallback ??= day;
        }
        return fallback;
    },
    enabled: !!api && !!userId,
    // "Another artist" keeps the card (and the focus of the remote on its button) while the next one comes
    placeholderData: keepPreviousData,
    // Kept for the day only when there is an artist: with none (the server was busy) it is asked again next time
    staleTime: query => (query.state.data ? 6 * 60 * 60 * 1000 : 0)
});

/** The artist of the day, in a card as wide as the screen: their photo, their best songs and what to do with them. */
export const ArtistOfTheDay: FC<{
    api: Api, userId: string, parentId: string, serverId?: string | null, busy: boolean, onStart: (seed: RadioSeed) => void
}> = ({ api, userId, parentId, serverId, busy, onStart }) => {
    const [ turn, setTurn ] = useState(0);
    const { data } = useArtistOfTheDay(api, userId, parentId, turn);
    const [ shuffling, setShuffling ] = useState(false);
    const artist = data?.artist;
    const songs = data?.songs;
    const onAnother = useCallback(() => setTurn(t => t + 1), []);
    const onRadio = useCallback(() => {
        if (artist?.Id && !busy) onStart({ kind: 'artist', seedId: artist.Id, title: globalize.translate('MhRadioOf', artist.Name ?? '') });
    }, [ artist, busy, onStart ]);
    const onPlayTop = useCallback(() => {
        if (songs?.length) playFrom(songs, songs[0], serverId);
    }, [ songs, serverId ]);
    const onShuffle = useCallback(() => {
        if (!artist?.Id || !serverId || shuffling) return;
        setShuffling(true);
        getOnce<Items>(api, `/Items?userId=${userId}&parentId=${parentId}&recursive=true&includeItemTypes=Audio&${data?.filter ?? 'artistIds'}=${artist.Id}&sortBy=Random&limit=100`)
            .then(found => {
                const ids = (found.Items ?? []).flatMap(s => (s.Id ? [ s.Id ] : []));
                return ids.length ? player.play({ ids, serverId }) : undefined;
            })
            .catch(err => console.error('[MusicHub] could not shuffle the artist', err))
            .finally(() => setShuffling(false));
    }, [ api, userId, parentId, artist, serverId, data?.filter, shuffling ]);
    const playSong = useCallback((song: BaseItemDto) => playFrom(songs ?? [], song, serverId), [ songs, serverId ]);

    if (!artist || !songs?.length) return null;
    // A small picture, stretched, is the blurred background: no blur filter, which slows down televisions
    const backdrop = imageOf(api, artist, 60);
    const genres = (artist.Genres ?? []).slice(0, 2).join(' · ');
    return (
        <Section title={globalize.translate('MhArtistOfDay')} look='spotlight'>
            {backdrop && <img className='mh-aotd-bg' src={backdrop} alt='' aria-hidden='true' />}
            <div className='mh-aotd'>
                <div className='mh-aotd-who'>
                    <a className='mh-aotd-photo' href={href(artist, serverId ?? undefined)} aria-label={artist.Name ?? ''}>
                        <Cover api={api} item={artist} />
                    </a>
                    <div className='mh-aotd-text'>
                        <a className='mh-aotd-name' href={href(artist, serverId ?? undefined)}>{artist.Name}</a>
                        <span>{[ songCount(data.songTotal), albumCount(data.albumTotal), genres ].filter(Boolean).join(' · ')}</span>
                    </div>
                    {/* Busy buttons say so (aria-disabled) instead of disabled: a disabled button loses the focus of the remote */}
                    <div className='rh-chips mh-aotd-actions focuscontainer-x'>
                        <button type='button' className='rh-chip is-bright' onClick={onPlayTop}>▶ {globalize.translate('MhArtistPlayTop')}</button>
                        <button type='button' className='rh-chip' onClick={onRadio} aria-disabled={busy}>📻 {globalize.translate('MhRadioOf', artist.Name ?? '')}</button>
                        <button type='button' className='rh-chip' onClick={onShuffle} aria-disabled={shuffling}>🔀 {globalize.translate('Shuffle')}</button>
                        <button type='button' className='rh-chip' onClick={onAnother}>🎲 {globalize.translate('MhArtistAnother')}</button>
                    </div>
                </div>
                <MusicRows>
                    {songs.map(song => <MusicRow key={song.Id} api={api} item={song} serverId={serverId ?? undefined} lines={[ song.Album ?? '' ]} onPlay={playSong} />)}
                </MusicRows>
            </div>
        </Section>
    );
};

/** The roulette: spins a record and picks an album of the library at random. */
export const Roulette: FC<{ api: Api, userId: string, parentId: string, serverId?: string | null }> = ({ api, userId, parentId, serverId }) => {
    const [ album, setAlbum ] = useState<BaseItemDto | null>(null);
    const [ spinning, setSpinning ] = useState(false);
    const onSpin = useCallback(() => {
        if (spinning) return;
        setSpinning(true);
        // The record turns a moment even when the answer comes at once: the fun is in the wait
        const wait = new Promise(resolve => setTimeout(resolve, 1100));
        getOnce<Items>(api, `/Items?userId=${userId}&parentId=${parentId}&recursive=true&includeItemTypes=MusicAlbum&sortBy=Random&limit=1&fields=PrimaryImageAspectRatio`)
            .then(async found => {
                await wait;
                setAlbum(found.Items?.[0] ?? null);
            })
            .catch(err => console.error('[MusicHub] the roulette could not pick', err))
            .finally(() => setSpinning(false));
    }, [ api, userId, parentId, spinning ]);
    const onPlay = useCallback(() => {
        if (album?.Id && serverId) player.play({ ids: [ album.Id ], serverId }).catch(err => console.error('[MusicHub] could not play', err));
    }, [ album, serverId ]);
    const artist = album?.AlbumArtist || album?.Artists?.[0] || '';
    return (
        <Section title={globalize.translate('MhRoulette')} look='candy' half>
            <div className='mh-roulette'>
                <span className={spinning ? 'mh-roulette-disc is-spinning' : 'mh-roulette-disc'} aria-hidden='true'>
                    {album && !spinning ? <Cover api={api} item={album} /> : <span className='mh-roulette-label'>?</span>}
                </span>
                <div className='mh-roulette-text' aria-live='polite'>
                    {album && !spinning ? (
                        <>
                            <a className='mh-roulette-name' href={href(album, serverId ?? undefined)}>{album.Name}</a>
                            <span>{[ artist, album.ProductionYear ].filter(Boolean).join(' · ')}</span>
                        </>
                    ) : <span>{globalize.translate('MhRouletteHint')}</span>}
                    <div className='rh-chips focuscontainer-x'>
                        {album && !spinning && <button type='button' className='rh-chip is-bright' onClick={onPlay}>▶ {globalize.translate('Play')}</button>}
                        <button type='button' className='rh-chip' onClick={onSpin} aria-disabled={spinning}>
                            🎰 {globalize.translate(album ? 'MhRouletteAgain' : 'MhRouletteSpin')}
                        </button>
                    </div>
                </div>
            </div>
        </Section>
    );
};

/** The library in numbers, and how long it would take to hear it all. */
export const LibraryNumbers: FC<{ api: Api, userId: string, parentId: string }> = ({ api, userId, parentId }) => {
    const { data } = useQuery({
        queryKey: [ 'MusicHub', userId, parentId, 'numbers' ],
        queryFn: async ({ signal }) => {
            const count = async (path: string) => (await get<Items>(api, `${path}${path.includes('?') ? '&' : '?'}userId=${userId}&parentId=${parentId}&limit=0`, signal)).TotalRecordCount ?? 0;
            const [ songs, albums, artists, genres ] = await Promise.all([
                count('/Items?recursive=true&includeItemTypes=Audio'),
                count('/Items?recursive=true&includeItemTypes=MusicAlbum'),
                count('/Artists/AlbumArtists'),
                count('/MusicGenres')
            ]);
            return { songs, albums, artists, genres };
        },
        enabled: !!api && !!userId,
        staleTime: 6 * 60 * 60 * 1000
    });
    const numbers = useMemo(() => (data ? [
        { value: data.songs, label: 'MhNumbersSongs', icon: '🎵' },
        { value: data.albums, label: 'MhNumbersAlbums', icon: '💿' },
        { value: data.artists, label: 'MhNumbersArtists', icon: '🎤' },
        { value: data.genres, label: 'MhNumbersGenres', icon: '🎨' }
    ] : []), [ data ]);
    if (!data?.songs) return null;
    return (
        <Section title={globalize.translate('MhNumbers')} look='lime' half>
            <div className='mh-numbers'>
                {numbers.map(n => (
                    <div key={n.label} className='mh-number'>
                        <span aria-hidden='true'>{n.icon}</span>
                        <b>{formatNumber(n.value)}</b>
                        <small>{globalize.translate(n.label)}</small>
                    </div>
                ))}
            </div>
            <p className='mh-numbers-fun'>{globalize.translate('MhNumbersNonstop', formatNumber(nonstopDays(data.songs)))}</p>
        </Section>
    );
};
