import { describe, expect, it } from 'vitest';

import { levelOutside } from './audioEngine';

describe('levelOutside', () => {
    it('a song lowered by its normalization sounds as low in the copy', () => {
        // -8 dB of normalization: the copy at the full volume was about 2.5 times louder
        expect(levelOutside(1, Math.pow(10, -8 / 20))).toBeCloseTo(0.398, 3);
        expect(levelOutside(0.5, 0.5)).toBe(0.25);
    });

    it('the equalizer lowers it as much as the song', () => {
        expect(levelOutside(1, 1, Math.pow(10, -7 / 20))).toBeCloseTo(0.447, 3);
    });

    it('never above the volume of an element, nor below silence', () => {
        expect(levelOutside(0.8, 2)).toBe(1);
        expect(levelOutside(-1)).toBe(0);
        expect(levelOutside(0.7)).toBe(0.7);
        expect(levelOutside(0.7, 0)).toBe(0.7);
    });
});
