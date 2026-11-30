import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { useFieldSetters, useSetTo, useTargetChecked, useTargetValue } from './useHandlers';

// React checks this flag to run act() without warnings
Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);

/** Runs the hook inside a component and gives what it returned on each drawing. */
const run = <T, >(hook: () => T) => {
    const results: T[] = [];
    const Probe = () => {
        results.push(hook());
        return null;
    };
    const root = createRoot(document.createElement('div'));
    const draw = () => act(() => {
        root.render(<Probe />);
    });
    draw();
    return { results, draw, unmount: () => act(() => root.unmount()) };
};

describe('useHandlers', () => {
    it('writes the value of a field', () => {
        const set = vi.fn();
        const { results, unmount } = run(() => useTargetValue(set));
        results[0]({ target: { value: 'Jellyfin' } });
        expect(set).toHaveBeenCalledWith('Jellyfin');
        unmount();
    });

    it('writes whether a box is checked', () => {
        const set = vi.fn();
        const { results, unmount } = run(() => useTargetChecked(set));
        results[0]({ target: { checked: true } });
        expect(set).toHaveBeenCalledWith(true);
        unmount();
    });

    it('sets a value', () => {
        const set = vi.fn();
        const { results, unmount } = run(() => useSetTo(set, false));
        results[0]();
        expect(set).toHaveBeenCalledWith(false);
        unmount();
    });

    it('sets the fields of an object, each with its own function', () => {
        const update = vi.fn();
        const { results, draw, unmount } = run(() => useFieldSetters<{ Name: string; Count: number; Hidden: boolean }>(update));
        const fields = results[0];
        fields.value('Name')('Star Wars');
        fields.input('Count', Number)({ target: { value: '3' } });
        fields.checked('Hidden')({ target: { checked: true } });
        expect(update.mock.calls).toEqual([ [ { Name: 'Star Wars' } ], [ { Count: 3 } ], [ { Hidden: true } ] ]);
        // The same setter for the same field, also after drawing again
        expect(fields.value('Name')).toBe(fields.value('Name'));
        draw();
        expect(results[1].value('Name')).toBe(fields.value('Name'));
        unmount();
    });

    it('keeps the same function between drawings', () => {
        const set = vi.fn();
        const { results, draw, unmount } = run(() => useTargetValue(set));
        draw();
        expect(results).toHaveLength(2);
        expect(results[1]).toBe(results[0]);
        unmount();
    });
});
