import { describe, expect, it } from 'vitest';

import { stickDirection } from './gamepadStick';

describe('stickDirection', () => {
    it('ignores a stick near the middle', () => {
        expect(stickDirection(0.2, -0.3, null)).toBeNull();
    });

    it('follows the larger axis', () => {
        expect(stickDirection(-0.9, 0.3, null)).toBe('ArrowLeft');
        expect(stickDirection(0.8, -0.2, null)).toBe('ArrowRight');
        expect(stickDirection(0.1, -0.7, null)).toBe('ArrowUp');
        expect(stickDirection(-0.2, 0.95, null)).toBe('ArrowDown');
    });

    it('needs less to keep a direction once held', () => {
        expect(stickDirection(0, 0.45, null)).toBeNull();
        expect(stickDirection(0, 0.45, 'ArrowDown')).toBe('ArrowDown');
        expect(stickDirection(0, 0.2, 'ArrowDown')).toBeNull();
    });
});
