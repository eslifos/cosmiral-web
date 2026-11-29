import { describe, expect, it } from 'vitest';

import { above } from './focusAbove';

const box = (left: number, top: number, width = 40, height = 40) => ({ left, top, width, bottom: top + height });

describe('focusAbove', () => {
    it('goes to the nearest row up, the one nearest across in it', () => {
        const heart = box(400, 300);
        const candidates = [
            { el: 'menu', rect: box(20, 10) },
            { el: 'more', rect: box(800, 10) },
            { el: 'left', rect: box(100, 200) },
            { el: 'right', rect: box(420, 200) }
        ];
        expect(above(heart, candidates)).toBe('right');
    });

    it('goes to the header when nothing else is above', () => {
        const heart = box(400, 300);
        expect(above(heart, [ { el: 'menu', rect: box(20, 10) }, { el: 'more', rect: box(380, 10) } ])).toBe('more');
    });

    it('leaves out what is beside or below, and hidden things', () => {
        const play = box(400, 300);
        expect(above(play, [ { el: 'next', rect: box(460, 300) }, { el: 'chip', rect: box(400, 400) }, { el: 'hidden', rect: box(400, 100, 0) } ])).toBeNull();
    });
});
