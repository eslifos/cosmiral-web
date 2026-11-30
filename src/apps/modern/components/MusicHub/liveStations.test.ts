import type { Api } from '@jellyfin/sdk';
import { describe, expect, it, vi } from 'vitest';

import { countryOfLocale, isLiveRadio, type LiveStation, searchPath, stationItem, stationLine } from './liveStations';

vi.mock('components/playback/playbackmanager', () => ({ playbackManager: { play: vi.fn() } }));

const station: LiveStation = {
    Id: '0f5f1741-70a5-4075-8995-836d059fff8e',
    Name: 'Rock en español',
    Country: 'Mexico',
    CountryCode: 'MX',
    Tags: [ 'rock', '80s', 'clásicos' ],
    Codec: 'AAC+',
    Bitrate: 48,
    HasImage: true,
    IsFavorite: false
};

const api = { basePath: 'https://servidor', accessToken: 'llave/1' } as Api;

describe('countryOfLocale', () => {
    it('the country of the language, none without one', () => {
        expect(countryOfLocale('es-MX')).toBe('MX');
        expect(countryOfLocale('es_419')).toBe('');
        expect(countryOfLocale('es_DO')).toBe('DO');
        expect(countryOfLocale('es')).toBe('');
    });
});

describe('searchPath', () => {
    it('only what was chosen, the name without spaces around', () => {
        expect(searchPath({ country: 'MX', tag: '', name: '  ' })).toBe('/MusicHub/LiveRadio/Stations?limit=30&countryCode=MX');
        expect(searchPath({ country: '', tag: 'regional mexicano', name: ' La Z ' }, 10))
            .toBe('/MusicHub/LiveRadio/Stations?limit=10&tag=regional+mexicano&name=La+Z');
    });
});

describe('stationItem', () => {
    it('plays through the server with the key, with its logo and its line', () => {
        const item = stationItem(api, station, 'srv');
        expect(item.Url).toBe('https://servidor/MusicHub/LiveRadio/Stations/0f5f1741-70a5-4075-8995-836d059fff8e/Stream?ApiKey=llave%2F1');
        expect(item.ImageUrl).toContain('/Image?ApiKey=');
        expect(item.AlbumArtist).toBe('México · rock · 80s');
        expect(item.Id).toBeUndefined();
        expect(isLiveRadio(item)).toBe(true);
        expect(isLiveRadio({ Type: 'Audio' })).toBe(false);
    });

    it('without a logo there is no image', () => {
        expect(stationItem(api, { ...station, HasImage: false }, 'srv').ImageUrl).toBeUndefined();
        expect(stationLine({ ...station, Country: null, CountryCode: null, Tags: [] })).toBe('');
        expect(stationLine({ ...station, CountryCode: null, Tags: [] })).toBe('Mexico');
    });
});
