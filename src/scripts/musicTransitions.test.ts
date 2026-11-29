import { afterEach, describe, expect, it } from 'vitest';

import { fadesInto, getTransitions, normalizationFor, playsWithoutGap, sameAlbum, setTransitions } from './musicTransitions';

const album = (AlbumId: string) => ({ AlbumId });

afterEach(() => localStorage.clear());

describe('musicTransitions', () => {
    it('starts without gaps and remembers what is chosen; a wrong saved value goes back to the default', () => {
        expect(getTransitions()).toEqual({ mode: 'gapless', seconds: 6 });
        setTransitions({ mode: 'smooth', seconds: 9 });
        expect(getTransitions()).toEqual({ mode: 'smooth', seconds: 9 });
        localStorage.setItem('cosmic-music-transitions', '{"mode":"loud","seconds":99}');
        expect(getTransitions()).toEqual({ mode: 'gapless', seconds: 6 });
        localStorage.setItem('cosmic-music-transitions', 'not json');
        expect(getTransitions()).toEqual({ mode: 'gapless', seconds: 6 });
    });

    it('fades only with smooth transitions, and never between songs of the same album', () => {
        const smooth = { mode: 'smooth' as const, seconds: 6 };
        expect(fadesInto(smooth, album('a'), album('b'))).toBe(true);
        expect(fadesInto(smooth, album('a'), album('a'))).toBe(false);
        expect(fadesInto(smooth, album('a'), null)).toBe(false);
        expect(fadesInto({ mode: 'gapless', seconds: 6 }, album('a'), album('b'))).toBe(false);
        expect(sameAlbum({}, {})).toBe(false);
    });

    it('plays the next song without a gap unless transitions are off', () => {
        expect(playsWithoutGap({ mode: 'gapless', seconds: 6 })).toBe(true);
        expect(playsWithoutGap({ mode: 'smooth', seconds: 6 })).toBe(true);
        expect(playsWithoutGap({ mode: 'none', seconds: 6 })).toBe(false);
    });

    it('levels by album when the song plays with its album and by song in a mix', () => {
        const queue = [ album('a'), album('a'), album('b'), album('c') ];
        expect(normalizationFor('Auto', queue, 0)).toBe('AlbumGain');
        expect(normalizationFor('Auto', queue, 1)).toBe('AlbumGain');
        expect(normalizationFor('Auto', queue, 2)).toBe('TrackGain');
        expect(normalizationFor('Auto', [ album('a') ], 0)).toBe('TrackGain');
        expect(normalizationFor('Off', queue, 0)).toBe('Off');
        expect(normalizationFor('TrackGain', queue, 0)).toBe('TrackGain');
    });
});
