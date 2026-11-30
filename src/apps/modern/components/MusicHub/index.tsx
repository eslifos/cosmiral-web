/**
 * The start screen of a music library: the radio of the library, what was played lately, the mixes made for the
 * listener, moods, radios of their artists, on repeat, rediscover, new releases, time travel, playlists and genres.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback, useMemo, useState } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import toast from 'components/toast/toast';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';

import { GenreTile } from '../HomeFeed/FeedWidgets';
import { get, href } from '../QuickHome/parts';
import LikedSongs, { useLikedCount } from './LikedSongs';
import { Cover, imageOf, type Mood, MoodTile, Section } from './hubParts';
import { type Mix, type MixKind, MixCard, mixName, playMix, useMixes, useMixSongs } from './Mixes';
import { type RadioSeed, startRadio } from './radio';
import { ArtistRadio, TimeTravelChips, useRadioArtists } from './RadioHub';
import { NewSmartList, type SmartList, SmartListCard, SmartListEditor, useSmartLists } from './SmartLists';
import YearInMusic from './YearInMusic';

import './musicHub.scss';
import './mixes.scss';
import './smartLists.scss';

interface Items {
    Items?: BaseItemDto[];
}

const player = playbackManager as unknown as { play: (options: { ids: string[], serverId: string }) => Promise<void> };

const artistOf = (item: BaseItemDto) => item.AlbumArtist || item.Artists?.[0] || '';

const startPlaying = (ids: string[], serverId?: string | null) => {
    if (!ids.length || !serverId) {
        toast(globalize.translate('MhNothingToPlay'));
        return;
    }
    void player.play({ ids, serverId });
};

const useMusicItems = (parentId: string, name: string, query: string, enabled = true) => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'MusicHub', user?.Id, parentId, name ],
        queryFn: async ({ signal }) => (await get<Items>(api!, `/Items?userId=${user?.Id}&parentId=${parentId}&recursive=true&enableUserData=true&${query}`, signal)).Items ?? [],
        enabled: !!api && !!user?.Id && enabled,
        staleTime: 5 * 60 * 1000
    });
};

const PlayButton: FC<{ item: BaseItemDto, label?: string }> = ({ item, label }) => {
    const onPlay = useCallback(() => startPlaying(item.Id ? [ item.Id ] : [], item.ServerId), [ item ]);
    return (
        <button type='button' className='mh-play' onClick={onPlay} aria-label={`${globalize.translate('Play')} ${label ?? item.Name ?? ''}`}>
            <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M8 5v14l11-7z' /></svg>
        </button>
    );
};

const AlbumCard: FC<{ api: Api, item: BaseItemDto, serverId?: string }> = ({ api, item, serverId }) => (
    <div className='mh-card'>
        <div className='mh-cover'>
            <span className='mh-disc' aria-hidden='true' />
            <a href={href(item, serverId)} aria-label={item.Name ?? ''}><Cover api={api} item={item} /></a>
            <PlayButton item={item} />
        </div>
        <a className='mh-card-title' href={href(item, serverId)}>{item.Name}</a>
        <span className='mh-card-line'>{artistOf(item)}</span>
    </div>
);

const QuickTile: FC<{ api: Api, item: BaseItemDto, serverId?: string }> = ({ api, item, serverId }) => (
    <div className='mh-tile'>
        <a href={href(item, serverId)}>
            <Cover api={api} item={item} />
            <span>{item.Name}</span>
        </a>
        <PlayButton item={item} />
    </div>
);

const TopSongs: FC<{ api: Api, songs: BaseItemDto[] }> = ({ api, songs }) => {
    const onPlay = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const from = Number(e.currentTarget.dataset.index);
        startPlaying(songs.slice(from).flatMap(s => (s.Id ? [ s.Id ] : [])), songs[from]?.ServerId);
    }, [ songs ]);
    return (
        <ol className='mh-songs focuscontainer-x'>
            {songs.map((s, i) => (
                <li key={s.Id}>
                    <button type='button' data-index={i} onClick={onPlay}>
                        <span className='mh-song-n'>{i + 1}</span>
                        <Cover api={api} item={s} />
                        <span className='mh-song-text'><b>{s.Name}</b><small>{artistOf(s)}</small></span>
                    </button>
                </li>
            ))}
        </ol>
    );
};

/** Two lanes of album covers that drift behind the greeting. */
const HeroWall: FC<{ api: Api, items?: BaseItemDto[] }> = ({ api, items }) => {
    const covers = useMemo(() => (items ?? []).flatMap(i => {
        const image = imageOf(api, i, 200);
        return image && i.Id ? [ { id: i.Id, image } ] : [];
    }).slice(0, 18), [ api, items ]);
    if (covers.length < 4) return null;
    const lanes = [ covers, [ ...covers ].reverse() ];
    return (
        <div className='mh-wall' aria-hidden='true'>
            {lanes.map((lane, l) => (
                <div key={l === 0 ? 'one' : 'two'} className={l === 0 ? 'mh-lane' : 'mh-lane is-back'}>
                    {[ ...lane, ...lane ].map((c, i) => <img key={`${c.id}-${i < lane.length ? 'a' : 'b'}`} src={c.image} alt='' loading='lazy' />)}
                </div>
            ))}
        </div>
    );
};

const greetingKey = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'MhGoodMorning';
    return hour < 19 ? 'MhGoodAfternoon' : 'MhGoodEvening';
};

/** The names of the genres of the songs played, the most played first. */
export const topGenreNames = (played: BaseItemDto[], limit: number) => {
    const counts = new Map<string, { name: string, count: number }>();
    for (const song of played) {
        // A name with "/" cannot be asked by name (the server reads it as part of the address); the task that
        // unifies genres separates them
        for (const genre of (song.Genres ?? []).filter(g => !g.includes('/'))) {
            const key = genre.toLowerCase();
            const known = counts.get(key);
            counts.set(key, { name: known?.name ?? genre, count: (known?.count ?? 0) + 1 });
        }
    }
    return [ ...counts.values() ].sort((x, y) => y.count - x.count).slice(0, limit).map(g => g.name);
};

/** A mix shown by its songs: on repeat, rediscover, new releases. */
const MixSongs: FC<{ api: Api, userId: string, mix?: Mix, serverId?: string | null }> = ({ api, userId, mix, serverId }) => {
    const { data: songs } = useMixSongs(api, userId, mix?.Id);
    const onPlayAll = useCallback(() => {
        if (mix) playMix(mix, serverId);
    }, [ mix, serverId ]);
    if (!mix || !songs?.length) return null;
    return (
        <Section title={mixName(mix)}>
            <button type='button' className='rh-chip mx-play-all' onClick={onPlayAll}>▶ {globalize.translate('HeaderPlayAll')}</button>
            <TopSongs api={api} songs={songs.slice(0, 8)} />
        </Section>
    );
};

/**
 * The start of a music library, in the order the listener uses it: the greeting with the radio of the library,
 * what was played lately, the mixes made for them, moods, the radios of their artists, what is on repeat, favorites
 * to rediscover, new songs of their artists, time travel, their playlists and their main genres.
 */
const MusicHub: FC<{ parentId: string, name: string }> = ({ parentId, name }) => {
    const { api, user, __legacyApiClient__: legacy } = useApi();
    const serverId = legacy?.serverId();
    const [ busy, setBusy ] = useState(false);
    const album = 'includeItemTypes=MusicAlbum&fields=PrimaryImageAspectRatio';

    const { data: played } = useMusicItems(parentId, 'played', 'includeItemTypes=Audio&filters=IsPlayed&sortBy=DatePlayed&sortOrder=Descending&limit=200&fields=Genres');
    const { data: recent } = useMusicItems(parentId, 'recent', `${album}&sortBy=DateCreated&sortOrder=Descending&limit=20`);
    const { data: liked } = useLikedCount();
    const { data: mixes } = useMixes(api, user?.Id);
    const { data: artists } = useRadioArtists(api, user?.Id, parentId);
    const { data: smartLists } = useSmartLists(api, user?.Id);
    // The smart list being edited: null closed, 'new' a new one
    const [ editing, setEditing ] = useState<SmartList | 'new' | null>(null);
    const onNewSmart = useCallback(() => setEditing('new'), []);
    const onCloseSmart = useCallback(() => setEditing(null), []);
    // The playlists of songs of the user, the ones changed last first (they are not inside the library)
    const { data: playlists } = useQuery({
        queryKey: [ 'MusicHub', user?.Id, 'playlists' ],
        queryFn: async ({ signal }) => (await get<Items>(api!, `/Items?userId=${user?.Id}&recursive=true&includeItemTypes=Playlist&mediaTypes=Audio&sortBy=DateLastContentAdded,SortName&sortOrder=Descending&limit=20`, signal)).Items ?? [],
        enabled: !!api && !!user?.Id,
        staleTime: 5 * 60 * 1000
    });
    // The genres played most; with nothing played, some genres of the library
    const genreNames = useMemo(() => topGenreNames(played ?? [], 12), [ played ]);
    const { data: mainGenres } = useQuery({
        queryKey: [ 'MusicHub', user?.Id, parentId, 'genres', genreNames ],
        queryFn: async ({ signal }) => {
            if (!genreNames.length) return (await get<Items>(api!, `/MusicGenres?userId=${user?.Id}&parentId=${parentId}&sortBy=Random&limit=12`, signal)).Items ?? [];
            const found = await Promise.all(genreNames.map(genre => get<BaseItemDto>(api!, `/MusicGenres/${encodeURIComponent(genre)}?userId=${user?.Id}`, signal).catch(() => null)));
            return found.filter((g): g is BaseItemDto => !!g?.Id);
        },
        enabled: !!api && !!user?.Id && played !== undefined,
        staleTime: 15 * 60 * 1000
    });
    const { data: moods } = useQuery({
        queryKey: [ 'MusicHub', 'moods' ],
        queryFn: ({ signal }) => get<Mood[]>(api!, '/MusicHub/Moods', signal),
        enabled: !!api,
        staleTime: 15 * 60 * 1000
    });

    // The albums of the songs played lately, each one once
    const lately = useMemo(() => {
        const seen = new Set<string>();
        const out: BaseItemDto[] = [];
        for (const song of played ?? []) {
            const id = song.AlbumId ?? song.Id ?? '';
            if (seen.has(id)) continue;
            seen.add(id);
            out.push(song.AlbumId ? { ...song, Id: song.AlbumId, Name: song.Album, Type: 'MusicAlbum', ImageTags: song.AlbumPrimaryImageTag ? { Primary: song.AlbumPrimaryImageTag } : {} } : song);
        }
        return out.slice(0, 8);
    }, [ played ]);
    const ownMixes = useMemo(() => (mixes ?? []).filter(m => m.Kind === 'Daily' || m.Kind === 'Weekly'), [ mixes ]);
    const mixOf = useCallback((kind: MixKind) => mixes?.find(m => m.Kind === kind), [ mixes ]);

    const onStart = useCallback((seed: RadioSeed) => {
        if (!api || !serverId) return;
        setBusy(true);
        void startRadio(api, seed, serverId).finally(() => setBusy(false));
    }, [ api, serverId ]);
    const onLibraryRadio = useCallback(() => onStart({ kind: 'library', title: globalize.translate('MhRadioLibrary') }), [ onStart ]);
    const onMood = useCallback((key: string) => onStart({ kind: 'mood', mood: key, title: globalize.translate(`MhMood_${key}`) }), [ onStart ]);

    if (!api || !user?.Id) return null;
    return (
        <div className='mh'>
            <header className='mh-hero'>
                <HeroWall api={api} items={recent} />
                <span className='mh-aurora' aria-hidden='true' />
                <span className='mh-aurora is-two' aria-hidden='true' />
                <span className='mh-aurora is-three' aria-hidden='true' />
                <span className='mh-floating' aria-hidden='true'><i>♪</i><i>♫</i><i>♩</i><i>♬</i><i>♪</i><i>♫</i></span>
                <div className='mh-hero-text'>
                    <p>{name}</p>
                    <h1>{globalize.translate(greetingKey())}</h1>
                    <div className='mh-hero-actions'>
                        <button type='button' className='mh-shuffle' onClick={onLibraryRadio} disabled={busy}>📻 {globalize.translate('MhRadioLibrary')}</button>
                        <span className='mh-bars' aria-hidden='true'><i /><i /><i /><i /><i /><i /></span>
                    </div>
                </div>
            </header>

            {lately.length > 0 && (
                <Section title={globalize.translate('MhPlayedLately')}>
                    <div className='mh-tiles focuscontainer-x'>{lately.map(i => <QuickTile key={i.Id} api={api} item={i} serverId={serverId} />)}</div>
                </Section>
            )}

            {/* The year of the listener, once they played music this year */}
            <YearInMusic api={api} userId={user.Id} serverId={serverId} />

            {ownMixes.length > 0 && (
                <Section title={globalize.translate('MhMixes')}>
                    <div className='mh-row focuscontainer-x'>{ownMixes.map(m => <MixCard key={m.Id} api={api} mix={m} serverId={serverId} />)}</div>
                </Section>
            )}

            {!!moods?.length && (
                <Section title={globalize.translate('MhMoods')}>
                    <div className='mh-moods focuscontainer-x'>{moods.map((m, i) => <MoodTile key={m.Key} mood={m} index={i} busy={busy} onPlay={onMood} />)}</div>
                </Section>
            )}

            {!!artists?.length && (
                <Section title={globalize.translate('MhRadioArtists')}>
                    <div className='mh-row focuscontainer-x'>{artists.map(a => <ArtistRadio key={a.Id} api={api} artist={a} busy={busy} onStart={onStart} />)}</div>
                </Section>
            )}

            <MixSongs api={api} userId={user.Id} mix={mixOf('OnRepeat')} serverId={serverId} />
            <MixSongs api={api} userId={user.Id} mix={mixOf('Rediscover')} serverId={serverId} />
            <MixSongs api={api} userId={user.Id} mix={mixOf('NewReleases')} serverId={serverId} />

            <Section title={globalize.translate('MhRadioTimeTravel')}>
                <TimeTravelChips busy={busy} onStart={onStart} />
            </Section>

            <Section title={globalize.translate('MhYourPlaylists')}>
                <div className='mh-row focuscontainer-x'>
                    {!!liked && <LikedSongs compact />}
                    {smartLists?.map(i => <SmartListCard key={i.List.Id} api={api} info={i} serverId={serverId} onEdit={setEditing} />)}
                    {playlists?.map(i => <AlbumCard key={i.Id} api={api} item={i} serverId={serverId} />)}
                    <NewSmartList onNew={onNewSmart} />
                </div>
            </Section>
            {editing && <SmartListEditor api={api} userId={user.Id} list={editing === 'new' ? undefined : editing} onClose={onCloseSmart} />}

            {!!mainGenres?.length && (
                <Section title={globalize.translate('MhTopGenres')}>
                    <div className='mh-row mh-genres focuscontainer-x'>{mainGenres.map(g => <GenreTile key={g.Id} genre={g} parentId={parentId} />)}</div>
                </Section>
            )}
        </div>
    );
};

export default MusicHub;
