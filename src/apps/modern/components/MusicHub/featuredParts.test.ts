import { describe, expect, it } from 'vitest';

import { dayNumber, nonstopDays, pick } from './featuredParts';

describe('the artist of the day', () => {
    it('is the same all day for a listener, and changes with the day or with "another"', () => {
        expect(pick('user-20000-0', 500)).toBe(pick('user-20000-0', 500));
        const days = new Set(Array.from({ length: 30 }, (_, d) => pick(`user-${20000 + d}-0`, 500)));
        expect(days.size).toBeGreaterThan(20);
        expect(pick('user-20000-1', 500)).not.toBe(pick('user-20000-0', 500));
    });

    it('is always one of the artists', () => {
        for (let d = 0; d < 200; d++) {
            const index = pick(`someone-${d}-0`, 7);
            expect(index).toBeGreaterThanOrEqual(0);
            expect(index).toBeLessThan(7);
        }
        expect(pick('x', 0)).toBe(0);
    });

    it('changes at the midnight of the listener', () => {
        const night = new Date(2026, 11, 17, 23, 59);
        const morning = new Date(2026, 11, 18, 0, 1);
        expect(dayNumber(morning) - dayNumber(night)).toBe(1);
        expect(dayNumber(new Date(2026, 11, 17, 0, 1))).toBe(dayNumber(night));
    });
});

describe('the library in numbers', () => {
    it('says how many days it takes to hear every song', () => {
        expect(nonstopDays(69670)).toBe(184);
        expect(nonstopDays(10)).toBe(1);
    });
});
