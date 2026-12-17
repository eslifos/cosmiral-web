/**
 * The start screen of a music library, in the order of a music app (see MusicHub below), its items in lists with
 * their options (MusicRows).
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback, useMemo, useState } from 'react';

import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import { shortRelativeTime } from 'utils/relativeTime';

import { GenreTile } from '../HomeFeed/FeedWidgets';
import { get } from '../QuickHome/parts';
import LikedSongs, { useLikedCount } from './LikedSongs';
import { ArtistOfTheDay, LibraryNumbers, Roulette } from './Featured';
import { type CardLook, imageOf, type Mood, MoodTile, Section, useLoneHalf } from './hubParts';
import { MusicRow, MusicRows, OnThisDayCard, playFrom } from './MusicRows';
import { onThisDay } from './onThisDay';
import { type Mix, type MixKind, MixCard, mixName, playMix, useMixes, useMixSongs } from './Mixes';
import { useDjStatus } from '../../features/dj/api';
import { type RadioSeed, startRadio } from './radio';
import { ArtistRadio, TimeTravelChips, useRadioArtists } from './RadioHub';
import { NewSmartList, type SmartList, SmartListCard, SmartListEditor, useSmartLists } from './SmartLists';
import YearInMusic from './YearInMusic';

import './musicHub.scss';
import './mixes.scss';
import './smartLists.scss';
import './cards.scss';

interface Items {
    Items?: BaseItemDto[];
}

/** The playlists of songs of the user, and the ones of other people they can play (MusicHub/Playlists). */
interface MusicPlaylists {
    Mine: BaseItemDto[];
    Recommended: { Item: BaseItemDto, OwnerName: string }[];
}

const artistOf = (item: BaseItemDto) => item.AlbumArtist || item.Artists?.[0] || '';

/** The rows of a list in a card of half the width: next to another card, both end about at the same height. */
const HALF_ROWS = 6;

const useMusicItems = (parentId: string, name: string, query: string, enabled = true, staleTime = 5 * 60 * 1000) => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'MusicHub', user?.Id, parentId, name ],
        queryFn: async ({ signal }) => (await get<Items>(api!, `/Items?userId=${user?.Id}&parentId=${parentId}&recursive=true&enableUserData=true&${query}`, signal)).Items ?? [],
        enabled: !!api && !!user?.Id && enabled,
        staleTime
    });
};

/** The albums of the songs played lately, each one once, with when it played. */
const latelyAlbums = (played: BaseItemDto[]) => {
    const seen = new Set<string>();
    const out: BaseItemDto[] = [];
    for (const song of played) {
        const id = song.AlbumId ?? song.Id ?? '';
        if (seen.has(id)) continue;
        seen.add(id);
        out.push(song.AlbumId ? { ...song, Id: song.AlbumId, Name: song.Album, Type: 'MusicAlbum', ImageTags: song.AlbumPrimaryImageTag ? { Primary: song.AlbumPrimaryImageTag } : {} } : song);
    }
    return out.slice(0, 8);
};

/** How long a playlist lasts. */
const minutesOf = (item: BaseItemDto) => (item.RunTimeTicks ? globalize.translate('ValueMinutes', Math.round(item.RunTimeTicks / 600000000)) : '');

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
const MixSongs: FC<{ api: Api, userId: string, mix?: Mix, serverId?: string | null, look: CardLook }> = ({ api, userId, mix, serverId, look }) => {
    const { data: songs } = useMixSongs(api, userId, mix?.Id);
    const onPlayAll = useCallback(() => {
        if (mix) playMix(mix, serverId);
    }, [ mix, serverId ]);
    const playSong = useCallback((song: BaseItemDto) => playFrom(songs ?? [], song, serverId), [ songs, serverId ]);
    if (!mix || !songs?.length) return null;
    return (
        <Section title={mixName(mix)} look={look} half>
            <button type='button' className='rh-chip mx-play-all' onClick={onPlayAll}>▶ {globalize.translate('HeaderPlayAll')}</button>
            <MusicRows>
                {songs.slice(0, HALF_ROWS).map(song => <MusicRow key={song.Id} api={api} item={song} serverId={serverId ?? undefined} lines={[ artistOf(song) ]} onPlay={playSong} />)}
            </MusicRows>
        </Section>
    );
};

/**
 * The start of a music library, in the order of a music app: the greeting with the radio of the library, the mixes made
 * for the listener, what was played lately, what came in lately, albums that came out a day like today, the recent
 * playlists, the stations (moods, artists, decades), more of their main genre, on repeat, to rediscover, new
 * releases, the history of songs and their main genres. Every item has its options (⋮).
 */
const MusicHub: FC<{ parentId: string, name: string }> = ({ parentId, name }) => {
    const { api, user, __legacyApiClient__: legacy } = useApi();
    const serverId = legacy?.serverId();
    const [ busy, setBusy ] = useState(false);
    const board = useLoneHalf();
    const album = 'includeItemTypes=MusicAlbum&fields=PrimaryImageAspectRatio';

    const { data: played } = useMusicItems(parentId, 'played', 'includeItemTypes=Audio&filters=IsPlayed&sortBy=DatePlayed&sortOrder=Descending&limit=200&fields=Genres');
    const { data: recent } = useMusicItems(parentId, 'recent', `${album}&sortBy=DateCreated&sortOrder=Descending&limit=20`);
    // Every album with its date, for "On this day" (only the fields needed; kept for hours)
    const { data: dated } = useMusicItems(parentId, 'dated', 'includeItemTypes=MusicAlbum&fields=PremiereDate,ProductionYear&enableImageTypes=Primary&imageTypeLimit=1', true, 12 * 60 * 60 * 1000);
    const { data: liked, isPending: likedPending } = useLikedCount();
    const { data: mixes, isPending: mixesPending } = useMixes(api, user?.Id);
    const { data: artists } = useRadioArtists(api, user?.Id, parentId);
    const { data: smartLists, isPending: smartPending } = useSmartLists(api, user?.Id);
    // The smart list being edited: null closed, 'new' a new one
    const [ editing, setEditing ] = useState<SmartList | 'new' | null>(null);
    const onNewSmart = useCallback(() => setEditing('new'), []);
    const onCloseSmart = useCallback(() => setEditing(null), []);
    // The playlists of songs: the ones of the user (changed last first) and the ones other people share or made public
    const { data: playlistsOf } = useQuery({
        queryKey: [ 'MusicHub', user?.Id, 'playlists' ],
        queryFn: ({ signal }) => get<MusicPlaylists>(api!, '/MusicHub/Playlists?limit=12', signal),
        enabled: !!api && !!user?.Id,
        staleTime: 5 * 60 * 1000
    });
    const playlists = playlistsOf?.Mine;
    const recommended = playlistsOf?.Recommended;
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
    // More of the genre played most: albums of it, a different few each time
    const topGenre = genreNames[0];
    const { data: moreOfGenre } = useMusicItems(parentId, `genre-${topGenre ?? ''}`, `${album}&genres=${encodeURIComponent(topGenre ?? '')}&sortBy=Random&limit=8`, !!topGenre);
    const { data: moods } = useQuery({
        queryKey: [ 'MusicHub', 'moods' ],
        queryFn: ({ signal }) => get<Mood[]>(api!, '/MusicHub/Moods', signal),
        enabled: !!api,
        staleTime: 15 * 60 * 1000
    });

    const lately = useMemo(() => latelyAlbums(played ?? []), [ played ]);
    const history = useMemo(() => (played ?? []).slice(0, 8), [ played ]);
    const anniversaries = useMemo(() => onThisDay(dated ?? []).slice(0, 4), [ dated ]);
    const ownMixes = useMemo(() => (mixes ?? []).filter(m => m.Kind === 'Daily' || m.Kind === 'Weekly'), [ mixes ]);
    const mixOf = useCallback((kind: MixKind) => mixes?.find(m => m.Kind === kind), [ mixes ]);

    const onStart = useCallback((seed: RadioSeed) => {
        if (!api || !serverId) return;
        setBusy(true);
        startRadio(api, seed, serverId)
            .catch(err => console.error('[MusicHub] could not start the radio', err))
            .finally(() => setBusy(false));
    }, [ api, serverId ]);
    const onLibraryRadio = useCallback(() => onStart({ kind: 'library', title: globalize.translate('MhRadioLibrary') }), [ onStart ]);
    // The DJ that talks between the songs: the radio of the library with its voice, even if it was turned off
    const { data: dj } = useDjStatus();
    const onDjRadio = useCallback(() => {
        if (!api || !serverId) return;
        setBusy(true);
        startRadio(api, { kind: 'library', title: globalize.translate('DjRadioTitle') }, serverId, 'faithful', { voice: true })
            .catch(err => console.error('[MusicHub] could not start the DJ', err))
            .finally(() => setBusy(false));
    }, [ api, serverId ]);
    const onMood = useCallback((key: string) => onStart({ kind: 'mood', mood: key, title: globalize.translate(`MhMood_${key}`) }), [ onStart ]);
    const playHistory = useCallback((song: BaseItemDto) => playFrom(history, song, serverId), [ history, serverId ]);

    if (!api || !user?.Id) return null;
    const ready = played !== undefined && recent !== undefined && !mixesPending;
    const tab = (index: number) => `#/music?topParentId=${encodeURIComponent(parentId)}&tab=${index}`;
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
                        {dj?.Enabled && <button type='button' className='mh-shuffle mh-dj' onClick={onDjRadio} disabled={busy}>🎙️ {globalize.translate('DjName')}</button>}
                        <button type='button' className='mh-shuffle' onClick={onLibraryRadio} disabled={busy}>📻 {globalize.translate('MhRadioLibrary')}</button>
                        <span className='mh-bars' aria-hidden='true'><i /><i /><i /><i /><i /><i /></span>
                    </div>
                </div>
            </header>

            {/* The cards: some as wide as the screen, others in two columns on wide screens (one on phones) */}
            <div className='mh-board' ref={board}>
                {/* The first cards wait for what they show: appearing one by one, they pushed down what was read */}
                {!ready && <div className='mh-wait' aria-busy='true' aria-label={globalize.translate('MhLoading')} role='status' />}
                {ready && ownMixes.length > 0 && (
                    <Section title={globalize.translate('MhMixesForYou')} look='disco'>
                        <div className='mh-row focuscontainer-x'>{ownMixes.map(m => <MixCard key={m.Id} api={api} mix={m} serverId={serverId} />)}</div>
                    </Section>
                )}

                {ready && <ArtistOfTheDay api={api} userId={user.Id} parentId={parentId} serverId={serverId} busy={busy} onStart={onStart} />}

                {ready && lately.length > 0 && (
                    <Section title={globalize.translate('MhRecentlyPlayed')} look='ocean' half>
                        <MusicRows>
                            {lately.slice(0, HALF_ROWS).map(i => <MusicRow key={i.Id} api={api} item={i} serverId={serverId} lines={[ artistOf(i), shortRelativeTime(i.UserData?.LastPlayedDate) ]} />)}
                        </MusicRows>
                    </Section>
                )}

                {ready && !!recent?.length && (
                    <Section title={globalize.translate('MhRecentlyAdded')} more={tab(0)} look='sunset' half>
                        <MusicRows>
                            {recent.slice(0, HALF_ROWS).map(i => <MusicRow key={i.Id} api={api} item={i} serverId={serverId} lines={[ artistOf(i) ]} />)}
                        </MusicRows>
                    </Section>
                )}

                {/* The year of the listener, once they played music this year */}
                <YearInMusic api={api} userId={user.Id} serverId={serverId} />

                <Roulette api={api} userId={user.Id} parentId={parentId} serverId={serverId} />
                <LibraryNumbers api={api} userId={user.Id} parentId={parentId} />

                {anniversaries.length > 0 && (
                    <Section title={globalize.translate('MhOnThisDay')} look='gold' half>
                        <div className='mh-otds focuscontainer-x'>
                            {anniversaries.map(a => <OnThisDayCard key={a.album.Id} api={api} item={a.album} serverId={serverId} years={a.years} />)}
                        </div>
                    </Section>
                )}

                {!!playlists?.length && (
                    <Section title={globalize.translate('MhRecentPlaylists')} more={tab(4)} look='grape' half>
                        <MusicRows>
                            {playlists.slice(0, HALF_ROWS).map(i => <MusicRow key={i.Id} api={api} item={i} serverId={serverId} lines={[ minutesOf(i) ]} />)}
                        </MusicRows>
                    </Section>
                )}

                {/* Drawn once its cards are known: added later, the browser would keep the row on its last card */}
                {!likedPending && !smartPending && (
                    <Section title={globalize.translate('MhSmartListsTitle')} look='night'>
                        <div className='mh-row focuscontainer-x'>
                            {!!liked && <LikedSongs compact />}
                            {smartLists?.map(i => <SmartListCard key={i.List.Id} api={api} info={i} serverId={serverId} onEdit={setEditing} />)}
                            <NewSmartList onNew={onNewSmart} />
                        </div>
                    </Section>
                )}

                {!!recommended?.length && (
                    <Section title={globalize.translate('MhRecommendedPlaylists')} look='berry' half>
                        <MusicRows>
                            {recommended.slice(0, HALF_ROWS).map(r => <MusicRow key={r.Item.Id} api={api} item={r.Item} serverId={serverId} lines={[ r.OwnerName ? globalize.translate('MhByOwner', r.OwnerName) : '', minutesOf(r.Item) ]} />)}
                        </MusicRows>
                    </Section>
                )}

                {!!topGenre && !!moreOfGenre?.length && (
                    <Section title={globalize.translate('MhMoreIn', topGenre)} look='fire' half>
                        <MusicRows>
                            {moreOfGenre.slice(0, HALF_ROWS).map(i => <MusicRow key={i.Id} api={api} item={i} serverId={serverId} lines={[ artistOf(i) ]} />)}
                        </MusicRows>
                    </Section>
                )}

                <Section title={globalize.translate('MhStations')} more={tab(8)} look='sky'>
                    {!!moods?.length && (
                        <div className='mh-moods focuscontainer-x'>{moods.map((m, i) => <MoodTile key={m.Key} mood={m} index={i} busy={busy} onPlay={onMood} />)}</div>
                    )}
                    {!!artists?.length && (
                        <>
                            <h3 className='mh-subhead'>{globalize.translate('MhArtistRadios')}</h3>
                            <div className='mh-row focuscontainer-x'>{artists.map(a => <ArtistRadio key={a.Id} api={api} artist={a} busy={busy} onStart={onStart} />)}</div>
                        </>
                    )}
                    <div className='mh-row-after'>
                        <TimeTravelChips busy={busy} onStart={onStart} />
                    </div>
                </Section>

                <MixSongs api={api} userId={user.Id} mix={mixOf('OnRepeat')} serverId={serverId} look='mint' />
                <MixSongs api={api} userId={user.Id} mix={mixOf('Rediscover')} serverId={serverId} look='sunset' />
                <MixSongs api={api} userId={user.Id} mix={mixOf('NewReleases')} serverId={serverId} look='ocean' />

                {history.length > 0 && (
                    <Section title={globalize.translate('MhHistory')} look='grape' half>
                        <MusicRows>
                            {history.slice(0, HALF_ROWS).map(s => <MusicRow key={s.Id} api={api} item={s} serverId={serverId} lines={[ artistOf(s) ]} onPlay={playHistory} />)}
                        </MusicRows>
                    </Section>
                )}

                {!!mainGenres?.length && (
                    <Section title={globalize.translate('MhTopGenres')} look='berry'>
                        <div className='mh-row mh-genres focuscontainer-x'>{mainGenres.map(g => <GenreTile key={g.Id} genre={g} parentId={parentId} />)}</div>
                    </Section>
                )}
            </div>
            {editing && <SmartListEditor api={api} userId={user.Id} list={editing === 'new' ? undefined : editing} onClose={onCloseSmart} />}
        </div>
    );
};

export default MusicHub;
