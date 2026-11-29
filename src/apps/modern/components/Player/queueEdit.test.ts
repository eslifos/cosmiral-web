import { describe, expect, it } from 'vitest';

import { dropIndex, stepIndex } from './queueEdit';

// Four rows of 50 px: their middles
const MIDDLES = [ 25, 75, 125, 175 ];

describe('queueEdit', () => {
    it('drops a song dragged down after the rows it passed', () => {
        expect(dropIndex(MIDDLES, 0, 80)).toBe(1);
        expect(dropIndex(MIDDLES, 0, 190)).toBe(3);
    });

    it('drops a song dragged up before the rows it passed', () => {
        expect(dropIndex(MIDDLES, 3, 100)).toBe(2);
        expect(dropIndex(MIDDLES, 3, 0)).toBe(0);
    });

    it('leaves a song that did not pass any middle where it was', () => {
        expect(dropIndex(MIDDLES, 1, 60)).toBe(1);
        expect(dropIndex(MIDDLES, 1, 110)).toBe(1);
    });

    it('moves one place with the arrows, not past the ends', () => {
        expect(stepIndex(1, 4, -1)).toBe(0);
        expect(stepIndex(1, 4, 1)).toBe(2);
        expect(stepIndex(0, 4, -1)).toBeNull();
        expect(stepIndex(3, 4, 1)).toBeNull();
    });
});
