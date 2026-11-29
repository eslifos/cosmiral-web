import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import QueuePanel, { type QueueEdit } from './QueuePanel';

vi.mock('lib/globalize', () => ({
    default: { translate: (key: string, ...args: unknown[]) => [ key, ...args ].join(' ') }
}));

// React checks this flag to run act() without warnings
Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);

const SONGS: BaseItemDto[] = [ 'Uno', 'Dos', 'Tres', 'Cuatro' ].map((Name, i) => ({ Id: `song-${i}`, PlaylistItemId: `pl-${i}`, Name, RunTimeTicks: 1800000000 }));

let host: HTMLDivElement;
let root: Root;
const edit = (): QueueEdit & Record<string, ReturnType<typeof vi.fn>> => ({ onMove: vi.fn(), onRemove: vi.fn(), onClear: vi.fn(), onSave: vi.fn() });
const show = (props: Partial<React.ComponentProps<typeof QueuePanel>>) => act(() => {
    root.render(<QueuePanel title='Up next' playlist={SONGS} index={0} playing onPick={vi.fn()} {...props} />);
});
const handles = () => [ ...host.querySelectorAll<HTMLButtonElement>('.abp-q-handle') ];
const press = (el: Element, key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    act(() => {
        el.dispatchEvent(event);
    });
    return event;
};
const click = (el: Element | null | undefined) => act(() => {
    (el as HTMLElement).click();
});
/** A pointer event as a finger or the mouse sends it (jsdom may not have PointerEvent). */
const pointer = (el: Element, type: string, pointerType: string, x: number, y: number) => act(() => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
    Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: pointerType } });
    el.dispatchEvent(event);
});
/** A swipe to the side on a row, ending as a tap does (the browser clicks it unless it was a swipe). */
const swipe = (el: HTMLElement, pointerType: string, dx: number) => {
    pointer(el, 'pointerdown', pointerType, 200, 10);
    pointer(el, 'pointermove', pointerType, 200 + (dx / 2), 12);
    pointer(el, 'pointermove', pointerType, 200 + dx, 12);
    pointer(el, 'pointerup', pointerType, 200 + dx, 12);
    click(el);
};

beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    // jsdom draws nothing: the list does not scroll
    Element.prototype.scrollTo ??= () => undefined;
    Element.prototype.scrollIntoView ??= () => undefined;
});

afterEach(() => {
    act(() => root.unmount());
    host.remove();
});

describe('QueuePanel', () => {
    it('shows only the list when it cannot be changed (another device, an audiobook)', () => {
        show({ edit: null });
        expect(host.querySelectorAll('li')).toHaveLength(4);
        expect(handles()).toHaveLength(0);
        expect(host.querySelector('.abp-q-actions')).toBeNull();
    });

    it('gives every song a handle, and ✕ to all but the one that plays', () => {
        show({ edit: edit() });
        expect(handles()).toHaveLength(4);
        const removable = [ ...host.querySelectorAll('li') ].filter(li => li.querySelector('.abp-q-remove')).map(li => li.dataset.id);
        expect(removable).toEqual([ 'pl-1', 'pl-2', 'pl-3' ]);
    });

    it('moves a song with OK and the arrows, and only while it is taken', () => {
        const actions = edit();
        show({ edit: actions });
        const handle = handles()[1];
        // Not taken: the arrows move the focus as always
        expect(press(handle, 'ArrowDown').defaultPrevented).toBe(false);
        expect(actions.onMove).not.toHaveBeenCalled();
        click(handle);
        expect(handle.getAttribute('aria-pressed')).toBe('true');
        expect(press(handle, 'ArrowDown').defaultPrevented).toBe(true);
        expect(actions.onMove).toHaveBeenLastCalledWith('pl-1', 2);
        press(handle, 'ArrowUp');
        expect(actions.onMove).toHaveBeenLastCalledWith('pl-1', 0);
        // OK again drops it
        click(handle);
        expect(handle.getAttribute('aria-pressed')).toBe('false');
        press(handle, 'ArrowDown');
        expect(actions.onMove).toHaveBeenCalledTimes(2);
    });

    it('does not move a song past the ends of the list', () => {
        const actions = edit();
        show({ edit: actions });
        click(handles()[0]);
        press(handles()[0], 'ArrowUp');
        expect(actions.onMove).not.toHaveBeenCalled();
    });

    it('keeps the song taken while the list puts it in its new place', () => {
        const actions = edit();
        show({ edit: actions });
        click(handles()[1]);
        handles()[1].focus();
        // The queue comes back with "Dos" one place down
        show({ edit: actions, playlist: [ SONGS[0], SONGS[2], SONGS[1], SONGS[3] ] });
        const moved = handles()[2];
        expect(moved.dataset.id).toBe('pl-1');
        expect(moved.getAttribute('aria-pressed')).toBe('true');
        expect(document.activeElement).toBe(moved);
    });

    it('takes a song out with ✕, the focus going on to the next one', () => {
        const actions = edit();
        show({ edit: actions });
        click(host.querySelector('li[data-id="pl-2"] .abp-q-remove'));
        expect(actions.onRemove).toHaveBeenCalledWith('pl-2');
        expect(document.activeElement).toBe(host.querySelector('li[data-id="pl-3"] .abp-q-pick'));
    });

    it('drags a song with the mouse to where it is dropped, without playing it', () => {
        const actions = edit();
        const onPick = vi.fn();
        show({ edit: actions, onPick });
        // Rows of 50 px, one under the other
        host.querySelectorAll('li').forEach((li, i) => {
            li.getBoundingClientRect = () => ({ top: i * 50, height: 50, bottom: (i * 50) + 50, left: 0, right: 300, width: 300, x: 0, y: i * 50, toJSON: () => null });
        });
        const handle = handles()[3];
        pointer(handle, 'pointerdown', 'mouse', 280, 175);
        pointer(handle, 'pointermove', 'mouse', 280, 120);
        pointer(handle, 'pointermove', 'mouse', 280, 60);
        pointer(handle, 'pointerup', 'mouse', 280, 60);
        click(handle);
        expect(actions.onMove).toHaveBeenCalledWith('pl-3', 1);
        // The click that ends the drag does not take the song for the arrows
        expect(handle.getAttribute('aria-pressed')).toBe('false');
        expect(onPick).not.toHaveBeenCalled();
    });

    it('takes a song out swiping it to the left with a finger; a short swipe or the mouse does not', () => {
        const actions = edit();
        const onPick = vi.fn();
        show({ edit: actions, onPick });
        const row = host.querySelector<HTMLElement>('li[data-id="pl-2"] .abp-q-pick')!;
        // A short swipe: nothing (not even playing it)
        swipe(row, 'touch', -40);
        expect(actions.onRemove).not.toHaveBeenCalled();
        expect(onPick).not.toHaveBeenCalled();
        // The mouse does not swipe: its click plays the song
        swipe(row, 'mouse', -150);
        expect(actions.onRemove).not.toHaveBeenCalled();
        expect(onPick).toHaveBeenCalledTimes(1);
        onPick.mockClear();
        swipe(row, 'touch', -150);
        expect(actions.onRemove).toHaveBeenCalledWith('pl-2');
        expect(onPick).not.toHaveBeenCalled();
        // The one that plays cannot go out
        swipe(host.querySelector<HTMLElement>('li[data-id="pl-0"] .abp-q-pick')!, 'touch', -150);
        expect(actions.onRemove).toHaveBeenCalledTimes(1);
    });

    it('clears the list and saves it as a playlist; nothing to clear with one song', () => {
        const actions = edit();
        show({ edit: actions });
        const [ clear, save ] = [ ...host.querySelectorAll('.abp-q-actions button') ];
        click(clear);
        click(save);
        expect(actions.onClear).toHaveBeenCalledTimes(1);
        expect(actions.onSave).toHaveBeenCalledTimes(1);
        show({ edit: actions, playlist: [ SONGS[0] ] });
        expect(host.querySelectorAll('.abp-q-actions button')).toHaveLength(1);
    });
});
