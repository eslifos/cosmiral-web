/**
 * The Radio tab of a music library: the radio of the whole library, deep cuts, time travel by decade, a sound adventure
 * from one song to another, live stations on the internet, and the radios of moods, genres and of the artists the
 * listener plays most.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useQuery } from '@tanstack/react-query';
import React, { type ChangeEvent, type FC, useCallback, useMemo, useState } from 'react';

import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';

import { get } from '../QuickHome/parts';
import { Cover, type Mood, MoodTile, Section } from './hubParts';
import LiveRadio from './LiveRadio';
import { useDjStatus } from '../../features/dj/api';
import { type RadioSeed, startRadio } from './radio';

import './musicHub.scss';
import './radioHub.scss';

interface Items {
    Items?: BaseItemDto[];
}

const DECADES = [ 1960, 1970, 1980, 1990, 2000, 2010, 2020 ];
const SEARCH_MIN = 2;

/** "Los 90", "Los 2000" */
const decadeName = (decade: number) => globalize.translate('MhRadioDecade', decade < 2000 ? String(decade % 100) : String(decade));

/** The artists of the songs played most, each once (the radios a listener wants first). */
export const artistsOfSongs = (songs: BaseItemDto[], limit: number) => {
    const seen = new Set<string>();
    const artists: BaseItemDto[] = [];
    for (const song of songs) {
        const artist = song.AlbumArtists?.[0] ?? song.ArtistItems?.[0];
        if (!artist?.Id || seen.has(artist.Id)) continue;
        seen.add(artist.Id);
        artists.push({ Id: artist.Id, Name: artist.Name, Type: 'MusicArtist', ServerId: song.ServerId, ImageTags: {} });
        if (artists.length >= limit) break;
    }
    return artists;
};

const Chip: FC<{ seed: RadioSeed, label: string, busy: boolean, onStart: (seed: RadioSeed) => void }> = ({ seed, label, busy, onStart }) => {
    const onClick = useCallback(() => onStart(seed), [ seed, onStart ]);
    return <button type='button' className='rh-chip' onClick={onClick} disabled={busy}>{label}</button>;
};

/** The artists the listener plays most, with their pictures; with nothing played yet, artists that have a photo. */
export const useRadioArtists = (api: Api | undefined, userId: string | undefined, parentId: string) => useQuery({
    queryKey: [ 'MusicHub', userId, parentId, 'radio-artists' ],
    queryFn: async ({ signal }) => {
        const played = (await get<Items>(api!, `/Items?userId=${userId}&parentId=${parentId}&recursive=true&includeItemTypes=Audio&filters=IsPlayed&sortBy=PlayCount,DatePlayed&sortOrder=Descending&limit=200`, signal)).Items ?? [];
        const ids = artistsOfSongs(played, 12).flatMap(a => (a.Id ? [ a.Id ] : []));
        if (ids.length) {
            const found = (await get<Items>(api!, `/Items?userId=${userId}&ids=${ids.join(',')}`, signal)).Items ?? [];
            // The server does not keep the order asked: most played first
            return [ ...found ].sort((x, y) => ids.indexOf(x.Id ?? '') - ids.indexOf(y.Id ?? ''));
        }
        return (await get<Items>(api!, `/Artists/AlbumArtists?userId=${userId}&parentId=${parentId}&imageTypes=Primary&sortBy=Random&limit=12`, signal)).Items ?? [];
    },
    enabled: !!api && !!userId,
    staleTime: 15 * 60 * 1000
});

/** Time travel: every year or a decade. */
export const TimeTravelChips: FC<{ busy: boolean, onStart: (seed: RadioSeed) => void }> = ({ busy, onStart }) => {
    const all = useMemo<RadioSeed>(() => ({ kind: 'timetravel', title: globalize.translate('MhRadioTimeTravel') }), []);
    const decades = useMemo(() => DECADES.map(decade => ({ kind: 'timetravel' as const, decade, title: decadeName(decade) })), []);
    return (
        <div className='rh-chips focuscontainer-x'>
            <Chip seed={all} label={globalize.translate('MhRadioAllYears')} busy={busy} onStart={onStart} />
            {decades.map(d => <Chip key={d.decade} seed={d} label={d.title} busy={busy} onStart={onStart} />)}
        </div>
    );
};

const RadioCard: FC<{ seed: RadioSeed, icon: string, help?: string, big?: boolean, dj?: boolean, busy: boolean, onStart: (seed: RadioSeed) => void }> = ({
    seed, icon, help, big, dj, busy, onStart
}) => {
    const onClick = useCallback(() => onStart(seed), [ seed, onStart ]);
    return (
        <button type='button' className={[ 'rh-card', big && 'is-big', dj && 'is-dj' ].filter(Boolean).join(' ')} onClick={onClick} disabled={busy}>
            <span className='rh-card-icon' aria-hidden='true'>{icon}</span>
            <span className='rh-card-text'>
                <b>{seed.title}</b>
                {help && <small>{help}</small>}
            </span>
        </button>
    );
};

export const ArtistRadio: FC<{ api: Api, artist: BaseItemDto, busy: boolean, onStart: (seed: RadioSeed) => void }> = ({ api, artist, busy, onStart }) => {
    const seed = useMemo<RadioSeed>(() => ({ kind: 'artist', seedId: artist.Id ?? '', title: globalize.translate('MhRadioOf', artist.Name ?? '') }), [ artist ]);
    const onClick = useCallback(() => onStart(seed), [ seed, onStart ]);
    return (
        <button type='button' className='mh-artist rh-artist' onClick={onClick} disabled={busy} aria-label={seed.title}>
            <span><Cover api={api} item={artist} /></span>
            <b>{artist.Name}</b>
        </button>
    );
};

/** A song chosen with the search: where an adventure starts or ends. */
const SongPick: FC<{ api: Api, userId: string, parentId: string, label: string, chosen: BaseItemDto | null, onChoose: (song: BaseItemDto | null) => void }> = ({
    api, userId, parentId, label, chosen, onChoose
}) => {
    const [ text, setText ] = useState('');
    const term = text.trim();
    const { data: found } = useQuery({
        queryKey: [ 'MusicHub', 'radio-search', parentId, term ],
        queryFn: async ({ signal }) => (await get<Items>(api, `/Items?userId=${userId}&parentId=${parentId}&recursive=true&includeItemTypes=Audio&searchTerm=${encodeURIComponent(term)}&limit=6`, signal)).Items ?? [],
        enabled: term.length >= SEARCH_MIN && !chosen,
        staleTime: 60 * 1000
    });
    const onText = useCallback((e: ChangeEvent<HTMLInputElement>) => setText(e.target.value), []);
    const onClear = useCallback(() => {
        onChoose(null);
        setText('');
    }, [ onChoose ]);

    if (chosen) {
        return (
            <div className='rh-pick is-chosen'>
                <span className='rh-pick-label'>{label}</span>
                <b>{chosen.Name}</b>
                <span className='rh-pick-artist'>{chosen.AlbumArtist ?? chosen.Artists?.[0]}</span>
                <button type='button' className='rh-chip' onClick={onClear}>{globalize.translate('MhRadioChange')}</button>
            </div>
        );
    }

    return (
        <div className='rh-pick'>
            <label>
                <span className='rh-pick-label'>{label}</span>
                <input type='search' value={text} onChange={onText} placeholder={globalize.translate('MhRadioSearchSong')} />
            </label>
            {!!found?.length && (
                <ul className='rh-found'>
                    {found.map(song => <FoundSong key={song.Id} song={song} onChoose={onChoose} />)}
                </ul>
            )}
        </div>
    );
};

const FoundSong: FC<{ song: BaseItemDto, onChoose: (song: BaseItemDto) => void }> = ({ song, onChoose }) => {
    const onClick = useCallback(() => onChoose(song), [ song, onChoose ]);
    return (
        <li>
            <button type='button' onClick={onClick}>
                <b>{song.Name}</b> <span>{song.AlbumArtist ?? song.Artists?.[0]}</span>
            </button>
        </li>
    );
};

const Adventure: FC<{ api: Api, userId: string, parentId: string, busy: boolean, onStart: (seed: RadioSeed) => void }> = ({ api, userId, parentId, busy, onStart }) => {
    const [ from, setFrom ] = useState<BaseItemDto | null>(null);
    const [ to, setTo ] = useState<BaseItemDto | null>(null);
    const onGo = useCallback(() => {
        if (!from?.Id || !to?.Id) return;
        onStart({ kind: 'adventure', seedId: from.Id, targetId: to.Id, title: globalize.translate('MhRadioAdventureOf', from.Name ?? '', to.Name ?? '') });
    }, [ from, to, onStart ]);
    return (
        <div className='rh-adventure'>
            <p>{globalize.translate('MhRadioAdventureHelp')}</p>
            <div className='rh-adventure-picks'>
                <SongPick api={api} userId={userId} parentId={parentId} label={globalize.translate('MhRadioFrom')} chosen={from} onChoose={setFrom} />
                <SongPick api={api} userId={userId} parentId={parentId} label={globalize.translate('MhRadioTo')} chosen={to} onChoose={setTo} />
            </div>
            <button type='button' className='mh-shuffle' onClick={onGo} disabled={busy || !from || !to}>🧭 {globalize.translate('MhRadioGo')}</button>
        </div>
    );
};

const RadioHub: FC<{ parentId: string }> = ({ parentId }) => {
    const { api, user } = useApi();
    const [ busy, setBusy ] = useState(false);
    const serverId = user?.ServerId ?? '';

    const { data: moods } = useQuery({
        queryKey: [ 'MusicHub', 'moods' ],
        queryFn: ({ signal }) => get<Mood[]>(api!, '/MusicHub/Moods', signal),
        enabled: !!api,
        staleTime: 15 * 60 * 1000
    });
    const { data: genres } = useQuery({
        queryKey: [ 'MusicHub', user?.Id, parentId, 'radio-genres' ],
        queryFn: async ({ signal }) => (await get<Items>(api!, `/MusicGenres?userId=${user?.Id}&parentId=${parentId}&sortBy=SortName&limit=200`, signal)).Items ?? [],
        enabled: !!api && !!user?.Id,
        staleTime: 15 * 60 * 1000
    });
    const { data: artists } = useRadioArtists(api, user?.Id, parentId);
    const { data: dj } = useDjStatus();

    const onStart = useCallback((seed: RadioSeed) => {
        if (!api) return;
        setBusy(true);
        void startRadio(api, seed, serverId).finally(() => setBusy(false));
    }, [ api, serverId ]);
    const onMood = useCallback((key: string) => onStart({ kind: 'mood', mood: key, title: globalize.translate(`MhMood_${key}`) }), [ onStart ]);
    // The radio of the library with the voice of the DJ, even if it was turned off
    const onDj = useCallback((seed: RadioSeed) => {
        if (!api) return;
        setBusy(true);
        void startRadio(api, seed, serverId, 'faithful', { voice: true }).finally(() => setBusy(false));
    }, [ api, serverId ]);
    const djSeed = useMemo<RadioSeed>(() => ({ kind: 'library', title: globalize.translate('DjRadioTitle') }), []);

    const library = useMemo<RadioSeed>(() => ({ kind: 'library', title: globalize.translate('MhRadioLibrary') }), []);
    const deepCuts = useMemo<RadioSeed>(() => ({ kind: 'deepcuts', title: globalize.translate('MhRadioDeepCuts') }), []);
    // The genres with most music first are not known: the ones with a name that is not a mix of several
    const genreSeeds = useMemo(() => (genres ?? [])
        .filter(g => g.Name && !/[;/,]/.test(g.Name))
        .slice(0, 24)
        .map(g => ({ kind: 'genre' as const, genre: g.Name ?? '', title: g.Name ?? '' })), [ genres ]);

    if (!api || !user?.Id) return null;
    return (
        <div className='mh rh'>
            <div className='rh-top'>
                {dj?.Enabled && <RadioCard seed={djSeed} icon='🎙️' help={globalize.translate('DjRadioHelp')} big dj busy={busy} onStart={onDj} />}
                <RadioCard seed={library} icon='📻' help={globalize.translate('MhRadioLibraryHelp')} big busy={busy} onStart={onStart} />
                <RadioCard seed={deepCuts} icon='💎' help={globalize.translate('MhRadioDeepCutsHelp')} busy={busy} onStart={onStart} />
            </div>

            <Section title={globalize.translate('LrTitle')}>
                <LiveRadio api={api} userId={user.Id} serverId={serverId} />
            </Section>

            <Section title={globalize.translate('MhRadioTimeTravel')}>
                <TimeTravelChips busy={busy} onStart={onStart} />
            </Section>

            <Section title={globalize.translate('MhRadioAdventure')}>
                <Adventure api={api} userId={user.Id} parentId={parentId} busy={busy} onStart={onStart} />
            </Section>

            {!!artists?.length && (
                <Section title={globalize.translate('MhRadioArtists')}>
                    <div className='mh-row focuscontainer-x'>{artists.map(a => <ArtistRadio key={a.Id} api={api} artist={a} busy={busy} onStart={onStart} />)}</div>
                </Section>
            )}

            {!!moods?.length && (
                <Section title={globalize.translate('MhRadioMoods')}>
                    <div className='mh-moods focuscontainer-x'>{moods.map((m, i) => <MoodTile key={m.Key} mood={m} index={i} busy={busy} onPlay={onMood} />)}</div>
                </Section>
            )}

            {!!genreSeeds.length && (
                <Section title={globalize.translate('MhRadioGenres')}>
                    <div className='rh-chips focuscontainer-x'>{genreSeeds.map(g => <Chip key={g.genre} seed={g} label={g.title} busy={busy} onStart={onStart} />)}</div>
                </Section>
            )}
        </div>
    );
};

export default RadioHub;
