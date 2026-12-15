import { describe, expect, it } from 'vitest';

import { planTalks } from './plan';

describe('planTalks', () => {
    it('talks before each block of songs', () => {
        expect(planTalks(7, 3)).toEqual([ { start: 0, end: 3 }, { start: 3, end: 6 }, { start: 6, end: 7 } ]);
    });

    it('has no talks without songs', () => {
        expect(planTalks(0, 3)).toEqual([]);
    });

    it('talks before every song with a block of one or less', () => {
        expect(planTalks(2, 0)).toEqual([ { start: 0, end: 1 }, { start: 1, end: 2 } ]);
    });
});
