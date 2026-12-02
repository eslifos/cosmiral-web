/**
 * The left stick of a game controller moves the focus like the arrows, when the system does not send it as keys.
 * The Xbox WebView2 usually sends it itself ("GamepadLeftThumbstickDown", translated in keyboardNavigation): then this
 * stays quiet. Otherwise it is read here from the controller (Gamepad API), only its axes, so the D-pad and the
 * buttons are never doubled.
 *
 * Tilting it moves one step; holding it repeats, a little faster the longer it is held. The first step waits a moment
 * to see whether the system sends the key itself, so it never moves twice.
 */
import { isSystemStickKey, markSystemStick, systemSendsStick } from './gamepadSystemStick';

/** How far the stick must lean to count, and how close to the middle to count as let go. */
const PRESS = 0.6;
const RELEASE = 0.35;
/** How long the system has to send the stick as a key itself, before it is moved from here. */
const SYSTEM_WAIT_MS = 120;
/** Wait before repeating, and the pace of the repeat (it speeds up to the fastest). */
const FIRST_REPEAT_MS = 550;
const REPEAT_MS = 240;
const FASTEST_REPEAT_MS = 140;
/** Buttons of the D-pad in a standard controller (up, down, left, right). */
const DPAD_BUTTONS = [ 12, 13, 14, 15 ];

type Direction = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

const KEY_CODES: Record<Direction, number> = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };

/** The direction the stick points to, or none (the larger axis decides; once held it needs less to stay). */
export function stickDirection(x: number, y: number, held: Direction | null): Direction | null {
    const threshold = held ? RELEASE : PRESS;
    if (Math.max(Math.abs(x), Math.abs(y)) < threshold) return null;
    if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'ArrowLeft' : 'ArrowRight';
    return y < 0 ? 'ArrowUp' : 'ArrowDown';
}

const sendKey = (type: 'keydown' | 'keyup', key: Direction, repeat: boolean) => {
    const event = new KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true, repeat });
    Object.defineProperty(event, 'keyCode', { get: () => KEY_CODES[key] });
    Object.defineProperty(event, 'which', { get: () => KEY_CODES[key] });
    (document.activeElement || document.body).dispatchEvent(event);
};

// eslint-disable-next-line compat/compat -- only called once getGamepads is known to be there
const pads = () => [ ...navigator.getGamepads() ].filter((pad): pad is Gamepad => !!pad?.connected);

let started = false;

/** Starts reading the stick (once). */
export function startGamepadStick() {
    if (started || typeof navigator.getGamepads !== 'function') return;
    started = true;

    /** The direction leaning, since when, and whether its key was sent (from here). */
    let leaning: Direction | null = null;
    let leaningSince = 0;
    let sent = false;
    let nextAt = 0;
    let repeats = 0;
    let frame = 0;

    // A real arrow while the stick leans and no D-pad button is down: the system sends the stick itself
    window.addEventListener('keydown', e => {
        if (!e.isTrusted || !leaning || systemSendsStick()) return;
        const dpadDown = pads().some(pad => DPAD_BUTTONS.some(i => pad.buttons[i]?.pressed));
        if (!dpadDown && (e.key.startsWith('Arrow') || isSystemStickKey(e))) markSystemStick();
    }, true);

    const release = () => {
        if (leaning && sent) sendKey('keyup', leaning, false);
        leaning = null;
        sent = false;
        repeats = 0;
    };

    const poll = (now: number) => {
        frame = requestAnimationFrame(poll);
        if (systemSendsStick()) {
            release();
            cancelAnimationFrame(frame);
            frame = 0;
            return;
        }
        if (document.hidden) {
            release();
            return;
        }
        // The stick of any controller that is leaning (the first one found)
        let direction: Direction | null = null;
        for (const pad of pads()) {
            if (pad.axes.length < 2) continue;
            direction = stickDirection(pad.axes[0], pad.axes[1], leaning);
            if (direction) break;
        }

        if (direction !== leaning) {
            release();
            leaning = direction;
            leaningSince = now;
            return;
        }
        if (!leaning) return;
        if (!sent) {
            if (now - leaningSince < SYSTEM_WAIT_MS) return;
            sent = true;
            sendKey('keydown', leaning, false);
            nextAt = leaningSince + FIRST_REPEAT_MS;
        } else if (now >= nextAt) {
            repeats++;
            sendKey('keydown', leaning, true);
            nextAt = now + Math.max(FASTEST_REPEAT_MS, REPEAT_MS - repeats * 15);
        }
    };

    // Reads only while a controller is there
    const update = () => {
        const any = pads().length > 0;
        if (any && !frame && !systemSendsStick()) frame = requestAnimationFrame(poll);
        if (!any && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
            release();
        }
    };
    window.addEventListener('gamepadconnected', update);
    window.addEventListener('gamepaddisconnected', update);
    update();
}
