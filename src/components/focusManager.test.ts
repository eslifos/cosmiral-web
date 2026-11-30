import { afterEach, describe, expect, it, vi } from 'vitest';

import focusManager from './focusManager';

vi.mock('./scrollManager', () => ({ default: { isEnabled: () => false } }));

/** A button at a place of the screen (jsdom has no layout). */
const card = (name: string, left: number, top: number, size = 100) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.getBoundingClientRect = () => ({
        left, top, width: size, height: size, right: left + size, bottom: top + size, x: left, y: top, toJSON: () => ({})
    });
    document.body.appendChild(button);
    return button;
};

describe('focusManager', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('moves right along the row of a grid, though the focused card grows over the row above', () => {
        const above = card('above', 120, 0);
        const sameRow = card('same row', 120, 120);
        // Focused and scaled past its gap: it reaches the bottom of the row above
        const focused = card('focused', -10, 95, 125);

        focusManager.moveRight(focused, { focusableElements: [ above, sameRow ] });

        expect(document.activeElement).toBe(sameRow);
    });

    it('moves down along the column, though the focused card grows over the next column', () => {
        const belowRight = card('below right', 120, 120);
        const below = card('below', 0, 120);
        const focused = card('focused', -10, -10, 135);

        focusManager.moveDown(focused, { focusableElements: [ belowRight, below ] });

        expect(document.activeElement).toBe(below);
    });
});
