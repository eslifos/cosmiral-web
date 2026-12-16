/**
 * The DJ that talks between the songs of a radio: the server writes what it says with a local model and reads it with
 * a local voice. Each talk goes in the queue like a song (its audio is an address of the server), so every player
 * plays it in its place without pausing anything.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useSyncExternalStore } from 'react';

import djImage from 'assets/img/cosmic/dj.svg';
import globalize from 'lib/globalize';

import { planTalks } from './plan';

export interface DjStatus {
    Enabled: boolean;
    SongsPerTalk: number;
    /** The natural voice reads the talks (each one takes a while): the radio opens with a song, then the DJ. */
    NaturalVoice?: boolean;
}

export interface DjTalk {
    Id: string;
    Text?: string | null;
    Ready: boolean;
    Voice?: 'natural' | 'fallback' | 'none' | null;
}

export interface DjTalkRequest {
    Moment: 'intro' | 'next';
    SongIds: string[];
    PreviousId?: string | null;
    RadioTitle?: string | null;
    Personality?: string | null;
}

/**
 * What the queue knows of a talk: no id of the server, the address of its audio, the picture of the DJ and the songs it
 * was written between (it speaks of them: if the queue changes around it, it no longer plays).
 */
export type DjTalkItem = BaseItemDto & { Url: string, ImageUrl: string, TalkId: string, TalkAfter?: string | null, TalkBefore?: string | null };

export const DJ_TALK_TYPE = 'DjTalk';

export const isDjTalk = (item?: BaseItemDto | null) => (item?.Type as string | undefined) === DJ_TALK_TYPE;

const DISABLED: DjStatus = { Enabled: false, SongsPerTalk: 3 };
export const STATUS_TTL_MS = 10 * 60 * 1000;
const VOICE_KEY = 'cosmiral-dj-voice';

const auth = (api: Api) => ({ headers: { Authorization: api.authorizationHeader } });

let cached: { at: number, server: string, status: DjStatus } | null = null;

/** Whether the user hears the DJ (asked once in a while); off when the server does not have it (old image). */
export const djStatus = async (api: Api): Promise<DjStatus> => {
    if (cached && cached.server === api.basePath && Date.now() - cached.at < STATUS_TTL_MS) return cached.status;
    let status = DISABLED;
    try {
        status = (await api.axiosInstance.get<DjStatus>(`${api.basePath}/Cosmiral/Dj/Status`, auth(api))).data;
    } catch {
        // A server without the DJ, or offline: radios without voice
    }
    cached = { at: Date.now(), server: api.basePath, status };
    return status;
};

// The listener may turn the voice off and keep the radio; remembered on this device
const voiceListeners = new Set<() => void>();
const readVoice = () => {
    try {
        return localStorage.getItem(VOICE_KEY) !== 'off';
    } catch {
        return true;
    }
};

export const djVoiceStore = {
    get: readVoice,
    set: (on: boolean) => {
        try {
            localStorage.setItem(VOICE_KEY, on ? 'on' : 'off');
        } catch {
            // Private mode: only for this time
        }
        for (const listen of voiceListeners) listen();
    },
    subscribe: (listen: () => void) => {
        voiceListeners.add(listen);
        return () => voiceListeners.delete(listen);
    }
};

export const useDjVoice = () => useSyncExternalStore(djVoiceStore.subscribe, djVoiceStore.get);

/** Asks for a talk; null when the server says no (DJ off for the user, too many at once) or does not answer. */
export const createTalk = async (api: Api, request: DjTalkRequest): Promise<DjTalk | null> => {
    try {
        return (await api.axiosInstance.post<DjTalk>(`${api.basePath}/Cosmiral/Dj/Talks`, request, auth(api))).data;
    } catch {
        return null;
    }
};

/** What the DJ says, once written (for the player, under its name). */
export const getTalk = async (api: Api, id: string, signal?: AbortSignal) =>
    (await api.axiosInstance.get<DjTalk>(`${api.basePath}/Cosmiral/Dj/Talks/${encodeURIComponent(id)}`, { ...auth(api), signal })).data;

export const talkItem = (api: Api, talk: DjTalk, serverId: string, radioTitle: string, place: { after?: string | null, before?: string | null } = {}): DjTalkItem => ({
    Name: globalize.translate('DjName'),
    Type: DJ_TALK_TYPE as BaseItemDto['Type'],
    MediaType: 'Audio',
    ServerId: serverId,
    AlbumArtist: radioTitle,
    Url: `${api.basePath}/Cosmiral/Dj/Talks/${encodeURIComponent(talk.Id)}/Audio?ApiKey=${encodeURIComponent(api.accessToken)}`,
    ImageUrl: djImage,
    TalkId: talk.Id,
    TalkAfter: place.after ?? null,
    TalkBefore: place.before ?? null
});

export interface DjRadio {
    title: string;
    dj: string;
    serverId: string;
}

/**
 * The songs of a radio with the talks of the DJ among them: one before each few songs (the first one opens the radio
 * when it starts). The talks are asked in order, so the server prepares first the one that plays first.
 * With `songFirst` (the natural voice, slow to read) the radio opens with its first song and the DJ greets after it,
 * so nothing waits in silence for the voice.
 */
export const withTalks = async (
    api: Api,
    radio: DjRadio,
    songs: BaseItemDto[],
    options: { every: number, intro: boolean, previousId?: string, songFirst?: boolean }
): Promise<BaseItemDto[]> => {
    if (options.intro && options.songFirst && songs.length > 1) {
        const [ first, ...rest ] = songs;
        const after = await withTalks(api, radio, rest, { ...options, songFirst: false, previousId: first.Id ?? options.previousId });
        return [ first, ...after ];
    }
    const items: BaseItemDto[] = [];
    for (const slot of planTalks(songs.length, options.every)) {
        const block = songs.slice(slot.start, slot.end);
        const previous = slot.start > 0 ? songs[slot.start - 1].Id : options.previousId;
        const talk = await createTalk(api, {
            Moment: options.intro && slot.start === 0 ? 'intro' : 'next',
            SongIds: block.flatMap(s => (s.Id ? [ s.Id ] : [])),
            PreviousId: previous ?? null,
            RadioTitle: radio.title,
            Personality: radio.dj
        });
        if (talk) items.push(talkItem(api, talk, radio.serverId, radio.title, { after: previous, before: block[0]?.Id }));
        items.push(...block);
    }
    return items;
};

/**
 * The talks still to come in a queue (after the item playing), to drop them when the voice of the DJ is turned off,
 * and whether the item playing is a talk (then it is skipped).
 */
export const talksAhead = (items: (BaseItemDto & { PlaylistItemId?: string | null })[], currentId?: string | null) => {
    const at = items.findIndex(i => i.PlaylistItemId === currentId);
    const ahead = items.slice(at + 1)
        .filter(isDjTalk)
        .map(i => i.PlaylistItemId)
        .filter((id): id is string => !!id);
    return { ahead, playing: at >= 0 && isDjTalk(items[at]) };
};
