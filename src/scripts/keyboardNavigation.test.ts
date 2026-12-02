import { describe, expect, it, vi } from 'vitest';

vi.mock('../components/layoutManager', () => ({ default: { tv: true } }));
vi.mock('./inputManager', () => ({ default: { handleCommand: vi.fn() } }));

import { remoteKeyOfGamepad } from './keyboardNavigation';

describe('remoteKeyOfGamepad', () => {
    it('the D-pad and the left stick of a game controller are the arrows of a remote', () => {
        expect(remoteKeyOfGamepad({ key: 'GamepadDPadDown', keyCode: 204 })).toBe('ArrowDown');
        expect(remoteKeyOfGamepad({ key: '', keyCode: 203 })).toBe('ArrowUp');
        expect(remoteKeyOfGamepad({ key: 'GamepadLeftThumbLeft', keyCode: 214 })).toBe('ArrowLeft');
        expect(remoteKeyOfGamepad({ key: 'GamepadDPadRight', keyCode: 0 })).toBe('ArrowRight');
    });

    it('the left stick of the Xbox WebView2: its own name with the code of an arrow', () => {
        expect(remoteKeyOfGamepad({ key: 'GamepadLeftThumbstickDown', keyCode: 40 })).toBe('ArrowDown');
        expect(remoteKeyOfGamepad({ key: 'GamepadLeftThumbstickUp', keyCode: 38 })).toBe('ArrowUp');
        expect(remoteKeyOfGamepad({ key: 'GamepadLeftThumbstickLeft', keyCode: 37 })).toBe('ArrowLeft');
        expect(remoteKeyOfGamepad({ key: 'GamepadLeftThumbstickRight', keyCode: 39 })).toBe('ArrowRight');
        expect(remoteKeyOfGamepad({ key: '', keyCode: 40 })).toBe('ArrowDown');
        expect(remoteKeyOfGamepad({ key: 'Unidentified', keyCode: 37 })).toBe('ArrowLeft');
    });

    it('the menu button is the menu key', () => {
        expect(remoteKeyOfGamepad({ key: 'GamepadMenu', keyCode: 207 })).toBe('ContextMenu');
    });

    it('A, B and the keys of a keyboard stay as they are', () => {
        expect(remoteKeyOfGamepad({ key: 'GamepadA', keyCode: 195 })).toBeUndefined();
        expect(remoteKeyOfGamepad({ key: 'GamepadB', keyCode: 196 })).toBeUndefined();
        expect(remoteKeyOfGamepad({ key: 'ArrowDown', keyCode: 40 })).toBeUndefined();
    });
});

describe('a key of the controller reaches the screens as the arrow', () => {
    it('a listener sees ArrowDown (with its code 40) for the D-pad, once', () => {
        const seen: string[] = [];
        const listener = (e: KeyboardEvent) => seen.push(`${e.key}/${e.keyCode}`);
        document.body.addEventListener('keydown', listener);
        const e = new KeyboardEvent('keydown', { key: 'GamepadDPadDown', bubbles: true, cancelable: true });
        document.body.dispatchEvent(e);
        document.body.removeEventListener('keydown', listener);
        expect(seen).toEqual(['ArrowDown/40']);
        expect(e.defaultPrevented).toBe(true);
    });

    it('the stick of the Xbox arrives once as ArrowDown, never as its own name', () => {
        const seen: string[] = [];
        const listener = (e: KeyboardEvent) => seen.push(`${e.key}/${e.keyCode}`);
        document.body.addEventListener('keydown', listener);
        const e = new KeyboardEvent('keydown', { key: 'GamepadLeftThumbstickDown', bubbles: true, cancelable: true });
        Object.defineProperty(e, 'keyCode', { get: () => 40 });
        document.body.dispatchEvent(e);
        document.body.removeEventListener('keydown', listener);
        expect(seen).toEqual(['ArrowDown/40']);
    });
});
