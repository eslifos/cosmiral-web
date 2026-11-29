import { describe, expect, it, vi } from 'vitest';

vi.mock('components/playback/playbackmanager', () => ({ playbackManager: {} }));
vi.mock('components/toast/toast', () => ({ default: vi.fn() }));
vi.mock('lib/globalize', () => ({
    default: { translate: (key: string, ...args: unknown[]) => [ key, ...args ].join(':') }
}));
vi.mock('../QuickHome/parts', () => ({ get: vi.fn() }));

import { type Mix, mixArtists, mixName } from './Mixes';

const mix = (overrides: Partial<Mix>): Mix => ({ Id: 'daily-2', Kind: 'Daily', Number: 2, Artists: [], SongIds: [], CoverIds: [], ...overrides });

describe('mixName', () => {
    it('names a daily mix with its number and the others by their kind', () => {
        expect(mixName(mix({}))).toBe('MhMixDaily:2');
        expect(mixName(mix({ Kind: 'OnRepeat', Number: 0 }))).toBe('MhMixOnRepeat:0');
    });
});

describe('mixArtists', () => {
    it('joins up to three artists, the last one with "and"', () => {
        expect(mixArtists(mix({ Artists: [ 'Bad Bunny', 'Karol G', 'Feid', 'Ozuna' ] }))).toBe('MhMixArtists:Bad Bunny, Karol G:Feid');
        expect(mixArtists(mix({ Artists: [ 'Bad Bunny', 'Karol G' ] }))).toBe('MhMixArtists:Bad Bunny:Karol G');
        expect(mixArtists(mix({ Artists: [ 'Bad Bunny' ] }))).toBe('Bad Bunny');
        expect(mixArtists(mix({ Artists: [] }))).toBe('');
    });
});
