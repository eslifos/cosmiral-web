import { describe, expect, it } from 'vitest';

import {
    baseAlbumName,
    groupDiscography,
    otherVersionsOf,
    releaseTypeOf,
    releaseTypesOfFilter,
    type ReleaseType
} from './releaseType';

const album = (Id: string, Name: string, ReleaseType?: ReleaseType) => ({ Id, Name, ReleaseType });

describe('baseAlbumName', () => {
    it.each([
        ['Delirium (Deluxe)', 'delirium'],
        ['Clancy\'s Tavern (Deluxe Edition)', 'clancy s tavern'],
        ['Breathe In. Breathe Out. (Deluxe Version)', 'breathe in breathe out'],
        ['Waiting For The Sun (50th Anniversary Deluxe Edition)', 'waiting for the sun'],
        ['The Best Of Simple Minds (Remastered)', 'the best of simple minds'],
        ['LIVESOS (Bonus Track Version)', 'livesos'],
        ['Britney: The Singles Collection (Deluxe Version) [Remastered]', 'britney the singles collection'],
        ['Trapology Deluxe', 'trapology'],
        ['Back To You (Deluxe Pack) - Ep', 'back to you'],
        ['Déjà Vu (En Vivo)', 'deja vu en vivo'],
        ['Deluxe', 'deluxe']
    ])('%s → %s', (name, base) => {
        expect(baseAlbumName(name)).toBe(base);
    });

    it('keeps what is not a version: a featuring, a remix, a volume', () => {
        expect(baseAlbumName('Hoy (Feat. Florencia Arenas)')).toBe('hoy feat florencia arenas');
        expect(baseAlbumName('Tim Mcgraw: Greatest Hits, Vol. 3')).toBe('tim mcgraw greatest hits vol 3');
    });
});

describe('releaseTypeOf', () => {
    it('counts an album not classified yet as an album', () => {
        expect(releaseTypeOf({ Name: 'x' })).toBe('Album');
        expect(releaseTypeOf({ Name: 'x', ReleaseType: null })).toBe('Album');
        expect(releaseTypeOf({ Name: 'x', ReleaseType: 'EP' })).toBe('EP');
    });
});

describe('releaseTypesOfFilter', () => {
    it('opens on the albums and asks for everything with "all"', () => {
        expect(releaseTypesOfFilter(undefined)).toEqual(['Album']);
        expect(releaseTypesOfFilter('singles')).toEqual(['Single', 'EP', 'Remix']);
        expect(releaseTypesOfFilter('all')).toEqual([]);
    });
});

describe('groupDiscography', () => {
    it('separates the kinds of release, in order, and leaves out the empty ones', () => {
        const sections = groupDiscography([
            album('1', 'Motor Sport', 'Single'),
            album('2', 'Culture'),
            album('3', 'Live In Paris', 'Live'),
            album('4', 'Dark - Ep', 'EP'),
            album('5', 'Greatest Hits', 'Compilation')
        ]);
        expect(sections.map(s => [s.label, s.items.map(i => i.Id)])).toEqual([
            ['Albums', ['2']],
            ['ReleaseSinglesEps', ['1', '4']],
            ['ReleaseLive', ['3']],
            ['ReleaseCompilations', ['5']]
        ]);
    });

    it('shows each album once and its other versions apart, the one not marked as a version first', () => {
        const sections = groupDiscography([
            album('d', 'Delirium (Deluxe)', 'Album'),
            album('o', 'Delirium', 'Album'),
            album('h', 'Halcyon', 'Album'),
            album('hd', 'Halcyon (Deluxe Edition)', 'Album'),
            album('s', 'Delirium', 'Single')
        ]);
        expect(sections.map(s => [s.label, s.items.map(i => i.Id)])).toEqual([
            ['Albums', ['o', 'h']],
            ['ReleaseSinglesEps', ['s']],
            ['ReleaseOtherVersions', ['d', 'hd']]
        ]);
    });

    it('keeps the newest when every version is marked', () => {
        const sections = groupDiscography([
            album('a', 'Forever (Deluxe)', 'Album'),
            album('b', 'Forever (Remastered)', 'Album')
        ]);
        expect(sections[0].items.map(i => i.Id)).toEqual(['a']);
        expect(sections[1]).toEqual({ label: 'ReleaseOtherVersions', items: [album('b', 'Forever (Remastered)', 'Album')] });
    });

    it('has nothing for an artist without albums', () => {
        expect(groupDiscography([])).toEqual([]);
    });
});

describe('otherVersionsOf', () => {
    it('finds the versions with the same name, of any kind, not the album itself', () => {
        const delirium = album('o', 'Delirium', 'Album');
        const albums = [
            delirium,
            album('d', 'Delirium (Deluxe)', 'Album'),
            album('s', 'Delirium - Single', 'Single'),
            album('h', 'Halcyon', 'Album')
        ];
        expect(otherVersionsOf(delirium, albums).map(a => a.Id)).toEqual(['d', 's']);
    });
});
