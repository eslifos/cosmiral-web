/**
 * Live radio on the internet: the stations of radio-browser.info, which the server searches, keeps as favorites of the
 * user and lets through (its sound and its logo), so any device plays them like a song of the server.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

import { playbackManager } from 'components/playback/playbackmanager';

export interface LiveStation {
    Id: string;
    Name: string;
    Country?: string | null;
    CountryCode?: string | null;
    Tags: string[];
    Codec?: string | null;
    Bitrate: number;
    HasImage: boolean;
    IsFavorite: boolean;
}

/** What the queue knows of a station: no id of the server, an address to play and its logo. */
export type LiveRadioItem = BaseItemDto & { Url: string, ImageUrl?: string, StationId: string };

export const LIVE_RADIO_TYPE = 'LiveRadio';

export const isLiveRadio = (item?: BaseItemDto | null) => (item?.Type as string | undefined) === LIVE_RADIO_TYPE;

/** The genres to search, as the directory writes them, and the key of their name. */
export const LIVE_GENRES = [
    [ 'pop', 'LrGenrePop' ],
    [ 'rock', 'LrGenreRock' ],
    [ 'news', 'LrGenreNews' ],
    [ 'talk', 'LrGenreTalk' ],
    [ 'latin', 'LrGenreLatin' ],
    [ 'regional mexicano', 'LrGenreRegional' ],
    [ 'electronic', 'LrGenreElectronic' ],
    [ 'jazz', 'LrGenreJazz' ],
    [ 'classical', 'LrGenreClassical' ],
    [ 'oldies', 'LrGenreOldies' ],
    [ 'chillout', 'LrGenreChill' ],
    [ 'sports', 'LrGenreSports' ]
] as const;

/** The countries offered first (where Spanish is spoken and the biggest directories); the rest by their code. */
export const LIVE_COUNTRIES = [ 'MX', 'US', 'ES', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC', 'GT', 'CU', 'DO', 'UY', 'PY', 'BO', 'CR', 'PA', 'SV', 'HN', 'NI', 'PR', 'CA', 'GB', 'FR', 'DE', 'IT', 'BR', 'JP' ];

/** The country of the language of the app ("es-MX" → "MX"); none when the language has no country. */
export const countryOfLocale = (locale: string) => {
    const region = /^[a-z]{2,3}[-_]([a-z]{2})\b/i.exec(locale)?.[1];
    return region ? region.toUpperCase() : '';
};

/** The name of a country in the language of the app, or its code when the browser does not know it. */
export const countryName = (code: string, locale: string) => {
    try {
        return new Intl.DisplayNames([ locale ], { type: 'region' }).of(code) ?? code;
    } catch {
        return code;
    }
};

const withKey = (api: Api, path: string) => `${api.basePath}${path}?ApiKey=${encodeURIComponent(api.accessToken)}`;

export const stationImage = (api: Api, station: LiveStation) => (station.HasImage ? withKey(api, `/MusicHub/LiveRadio/Stations/${station.Id}/Image`) : undefined);

/** The line under the name: the country (in the language of the app) and the first genres. */
export const stationLine = (station: LiveStation, locale = 'es-MX') => {
    const country = station.CountryCode ? countryName(station.CountryCode, locale) : station.Country;
    return [ country, ...station.Tags.slice(0, 2) ].filter(Boolean).join(' · ');
};

export const stationItem = (api: Api, station: LiveStation, serverId: string, locale?: string): LiveRadioItem => ({
    Name: station.Name,
    Type: LIVE_RADIO_TYPE as BaseItemDto['Type'],
    MediaType: 'Audio',
    ServerId: serverId,
    AlbumArtist: stationLine(station, locale),
    Url: withKey(api, `/MusicHub/LiveRadio/Stations/${station.Id}/Stream`),
    ImageUrl: stationImage(api, station),
    StationId: station.Id
});

const player = playbackManager as unknown as { play: (options: { items: BaseItemDto[] }) => Promise<void> };

/** Plays a station now, in place of the queue. */
export const playStation = (api: Api, station: LiveStation, serverId: string, locale?: string) => player.play({ items: [ stationItem(api, station, serverId, locale) ] });

/** The address to search stations. */
export const searchPath = (search: { country: string, tag: string, name: string }, limit = 30) => {
    const q = new URLSearchParams({ limit: String(limit) });
    if (search.country) q.set('countryCode', search.country);
    if (search.tag) q.set('tag', search.tag);
    if (search.name.trim()) q.set('name', search.name.trim());
    return `/MusicHub/LiveRadio/Stations?${q.toString()}`;
};
