/**
 * Endless radios (the server chooses with the analysis of the music: /MusicHub/Radio/{kind}): by song, artist,
 * album, the whole library, deep cuts, years, from one song to another, mood and genre. While a radio plays, the queue
 * fills itself when only a few songs are left; playing something else ends it. When the user hears the DJ, a talk of
 * it goes before each few songs (features/dj).
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useEffect, useRef, useSyncExternalStore } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import toast from 'components/toast/toast';
import globalize from 'lib/globalize';

import { djStatus, djVoiceStore, talksAhead, withTalks } from '../../features/dj/talks';

import { get } from '../QuickHome/parts';

export type RadioKind = 'track' | 'artist' | 'album' | 'library' | 'deepcuts' | 'timetravel' | 'adventure' | 'mood' | 'genre';
export type RadioDj = 'faithful' | 'explorer' | 'energy' | 'decades' | 'calm';

/** The DJ personalities, in the order they are offered, with the translation key of their name. */
export const RADIO_DJS: { id: RadioDj, label: string }[] = [
    { id: 'faithful', label: 'MhDjFaithful' },
    { id: 'explorer', label: 'MhDjExplorer' },
    { id: 'energy', label: 'MhDjEnergy' },
    { id: 'decades', label: 'MhDjDecades' },
    { id: 'calm', label: 'MhDjCalm' }
];

export interface RadioSeed {
    kind: RadioKind;
    /** The song, artist or album it starts from (the song an adventure starts from). */
    seedId?: string;
    /** The song an adventure goes to. */
    targetId?: string;
    decade?: number;
    mood?: string;
    genre?: string;
    /** What the player shows: "Radio of Ed Sheeran", "Deep cuts", "The 90s"… */
    title: string;
}

export interface RadioSession extends RadioSeed {
    dj: RadioDj;
    serverId: string;
    /** The songs the radio put in the queue: while one of them plays, the radio goes on. */
    ids: string[];
    /** When it started: until its first song plays, what plays is still the song before. */
    startedAt: number;
    /** Songs between two talks of the DJ; none when the DJ does not talk in this radio. */
    talkEvery?: number;
}

/** How long a radio that just started waits for its first song before what plays counts as something else. */
const START_GRACE_MS = 15_000;

/** With fewer songs than these left in the queue, the radio adds more. */
export const RADIO_SONGS_AHEAD = 3;
const BATCH = 20;
// The server keeps the artists apart with the last songs of the queue; more than these make a long address for nothing
const MAX_EXCLUDED = 120;

type QueueOptions = { ids: string[], serverId: string } | { items: BaseItemDto[] };

const queue = playbackManager as unknown as {
    play: (options: QueueOptions) => Promise<void>;
    queue: (options: QueueOptions) => Promise<void>;
};

// Blocks of songs a radio with the DJ asks at once: each block has a talk, and the machines of the DJ are small
const TALK_BLOCKS = 3;

/** The address of the next songs of a radio, the queue in order to keep it from coming back. */
export const radioPath = (seed: RadioSeed & { dj: RadioDj }, excludeIds: string[], limit = BATCH) => {
    const params = new URLSearchParams();
    if (seed.seedId) params.set('seedId', seed.seedId);
    if (seed.targetId) params.set('targetId', seed.targetId);
    if (seed.decade) params.set('decade', String(seed.decade));
    if (seed.mood) params.set('mood', seed.mood);
    if (seed.genre) params.set('genre', seed.genre);
    params.set('dj', seed.dj);
    const excluded = excludeIds.slice(-MAX_EXCLUDED);
    if (excluded.length) params.set('excludeIds', excluded.join(','));
    params.set('limit', String(limit));
    return `/MusicHub/Radio/${seed.kind}?${params.toString()}`;
};

// The radio playing; it lives while the app is open (a radio of yesterday is not resumed)
let session: RadioSession | null = null;
const listeners = new Set<() => void>();
const setSession = (next: RadioSession | null) => {
    session = next;
    for (const listen of listeners) listen();
};

export const radioStore = {
    get: () => session,
    subscribe: (listen: () => void) => {
        listeners.add(listen);
        return () => listeners.delete(listen);
    }
};

export const useRadio = () => useSyncExternalStore(radioStore.subscribe, radioStore.get);

const songsOf = (items: BaseItemDto[]) => items.flatMap(s => (s.Id && s.Type === 'Audio' ? [ s.Id ] : []));

const fetchItems = async (api: Api, radio: RadioSeed & { dj: RadioDj }, excludeIds: string[], limit = BATCH) => {
    // eslint-disable-next-line compat/compat
    const songs = await get<BaseItemDto[]>(api, radioPath(radio, excludeIds, limit), new AbortController().signal);
    return songs.filter(s => s.Id && s.Type === 'Audio');
};

const fetchSongs = async (api: Api, radio: RadioSeed & { dj: RadioDj }, excludeIds: string[]) => songsOf(await fetchItems(api, radio, excludeIds));

/** Songs between two talks when the DJ talks in a new radio (the user hears it and did not turn its voice off). */
const talkEveryFor = async (api: Api, voice?: boolean) => {
    if (voice === false || (voice === undefined && !djVoiceStore.get())) return undefined;
    const status = await djStatus(api);
    return status.Enabled ? Math.max(1, status.SongsPerTalk) : undefined;
};

/** A radio with the DJ: its first songs with the talks among them, the first one opening it. */
const startWithDj = async (api: Api, seed: RadioSeed, serverId: string, dj: RadioDj, talkEvery: number) => {
    // A song radio starts with its song
    let seedItem: BaseItemDto | null = null;
    if (seed.kind === 'track' && seed.seedId) {
        seedItem = await get<BaseItemDto>(api, `/Items/${seed.seedId}`, new AbortController().signal).catch(() => null);
    }
    const rest = await fetchItems(api, { ...seed, dj }, seedItem?.Id ? [ seedItem.Id ] : [], talkEvery * TALK_BLOCKS);
    const songs = seedItem?.Id ? [ seedItem, ...rest ] : rest;
    if (!songs.length) return null;
    const { NaturalVoice } = await djStatus(api);
    const items = await withTalks(api, { title: seed.title, dj, serverId }, songs, { every: talkEvery, intro: true, songFirst: !!NaturalVoice });
    return { ids: songsOf(songs), items };
};

/** Starts a radio: its first songs play now, and the queue goes on filling itself. Says why when it has nothing. */
export const startRadio = async (api: Api, seed: RadioSeed, serverId: string, dj: RadioDj = session?.dj ?? 'faithful', options: { voice?: boolean } = {}) => {
    try {
        const talkEvery = await talkEveryFor(api, options.voice);
        if (talkEvery) {
            const started = await startWithDj(api, seed, serverId, dj, talkEvery);
            if (!started) {
                toast(globalize.translate('MhRadioEmpty'));
                return false;
            }
            setSession({ ...seed, dj, serverId, ids: started.ids, startedAt: Date.now(), talkEvery });
            await queue.play({ items: started.items });
            return true;
        }

        const ids = await fetchSongs(api, { ...seed, dj }, seed.seedId && seed.kind === 'track' ? [ seed.seedId ] : []);
        // A song radio starts with its song
        const first = seed.kind === 'track' && seed.seedId ? [ seed.seedId, ...ids ] : ids;
        if (!first.length) {
            toast(globalize.translate('MhRadioEmpty'));
            return false;
        }
        setSession({ ...seed, dj, serverId, ids: first, startedAt: Date.now() });
        await queue.play({ ids: first, serverId });
        return true;
    } catch {
        toast(globalize.translate('MhRadioEmpty'));
        return false;
    }
};

/** Changes the DJ of the radio playing: the next songs it adds follow it. */
export const setRadioDj = (dj: RadioDj) => {
    if (session) setSession({ ...session, dj });
};

export const stopRadio = () => setSession(null);

/** Turns the voice of the DJ on or off for the next songs of the radio playing (and of the next radios). */
type QueueItem = BaseItemDto & { PlaylistItemId?: string | null };
const playing = playbackManager as unknown as {
    getPlaylist: () => Promise<QueueItem[]>;
    getCurrentPlaylistItemId: () => string | null;
    removeFromPlaylist: (ids: string[]) => unknown;
    nextTrack: () => void;
};

/** Without the voice: the talks already in the queue go too, and if the DJ is talking, the next song plays. */
const dropTalks = async () => {
    try {
        const { ahead, playing: talking } = talksAhead(await playing.getPlaylist(), playing.getCurrentPlaylistItemId());
        if (ahead.length) await playing.removeFromPlaylist(ahead);
        if (talking) playing.nextTrack();
    } catch {
        // Another player (a cast): its queue keeps them, the new songs come without talks
    }
};

export const setRadioVoice = async (api: Api, on: boolean) => {
    djVoiceStore.set(on);
    const radio = session;
    if (!radio) return;
    if (!on) await dropTalks();
    const talkEvery = on ? await talkEveryFor(api, true) : undefined;
    if (session === radio) setSession({ ...radio, talkEvery });
};

/** The next songs of a radio with the DJ, with its talks among them. */
const refillWithDj = async (api: Api, radio: RadioSession, talkEvery: number, playlistIds: string[]) => {
    const fresh = (await fetchItems(api, radio, playlistIds, talkEvery * TALK_BLOCKS)).filter(s => !playlistIds.includes(s.Id ?? ''));
    if (!fresh.length || session !== radio) return;
    const items = await withTalks(api, { title: radio.title, dj: radio.dj, serverId: radio.serverId }, fresh, {
        every: talkEvery,
        intro: false,
        previousId: playlistIds[playlistIds.length - 1]
    });
    if (session !== radio) return;
    setSession({ ...radio, ids: [ ...radio.ids, ...songsOf(fresh) ] });
    await queue.queue({ items });
};

let filling: Promise<void> | null = null;

/** Adds the next songs of the radio, keeping out those already in the queue. */
const refill = (api: Api, playlistIds: string[]) => {
    const radio = session;
    if (!radio) return Promise.resolve();
    filling ??= (radio.talkEvery ? refillWithDj(api, radio, radio.talkEvery, playlistIds) : fetchSongs(api, radio, playlistIds)
        .then(async ids => {
            const fresh = ids.filter(id => !playlistIds.includes(id));
            // The radio may have ended or changed while it was asked
            if (!fresh.length || session !== radio) return;
            setSession({ ...radio, ids: [ ...radio.ids, ...fresh ] });
            await queue.queue({ ids: fresh, serverId: radio.serverId });
        }))
        .catch(() => undefined)
        .finally(() => {
            filling = null;
        });
    return filling;
};

/**
 * Keeps the radio going while one of its songs plays (the queue never runs out) and ends it when something else is
 * played. For the player.
 */
export const useRadioRefill = (api: Api | undefined, currentId: string | null | undefined, playlistIds: string[], songsAhead: number) => {
    const radio = useRadio();
    const asked = useRef<string | null>(null);
    const playlistKey = playlistIds.join(',');

    useEffect(() => {
        if (!radio || !currentId) return;
        if (!radio.ids.includes(currentId)) {
            // An album, a playlist or another song was played: that is not the radio any more
            if (Date.now() - radio.startedAt > START_GRACE_MS) stopRadio();
            return;
        }
        if (!api || songsAhead >= RADIO_SONGS_AHEAD || asked.current === currentId) return;
        asked.current = currentId;
        void refill(api, playlistKey ? playlistKey.split(',') : []);
    }, [ api, currentId, playlistKey, radio, songsAhead ]);

    return radio && currentId && radio.ids.includes(currentId) ? radio : null;
};
