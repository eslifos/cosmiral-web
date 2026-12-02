/**
 * The left stick of a game controller moves the focus like the arrows. In the Xbox app (WebView2) the D-pad already
 * arrives as keys, but the stick sends nothing: it is read here from the controller itself (Gamepad API), only its
 * axes, so the D-pad and the buttons are never doubled.
 *
 * Tilting it moves one step; holding it repeats, a little faster the longer it is held. If the system ever sends the
 * stick as keys itself, this stops, so it never moves twice.
 */

/** How far the stick must lean to count, and how close to the middle to count as let go. */
const PRESS = 0.6;
const RELEASE = 0.35;
/** Wait before repeating, and the pace of the repeat (it speeds up to the fastest). */
const FIRST_REPEAT_MS = 420;
const REPEAT_MS = 170;
const FASTEST_REPEAT_MS = 90;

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

let started = false;
let systemSendsStick = false;

/** Starts reading the stick (once). */
export function startGamepadStick() {
    if (started || typeof navigator.getGamepads !== 'function') return;
    started = true;

    // The stick as keys from the system (GamepadLeftThumbstick…): then it already moves the focus
    window.addEventListener('keydown', e => {
        if (e.key.startsWith('GamepadLeftThumb')) systemSendsStick = true;
    }, true);

    let held: Direction | null = null;
    let nextAt = 0;
    let repeats = 0;
    let frame = 0;

    const release = () => {
        if (held) sendKey('keyup', held, false);
        held = null;
        repeats = 0;
    };

    const poll = (now: number) => {
        frame = requestAnimationFrame(poll);
        if (systemSendsStick || document.hidden) {
            release();
            return;
        }
        // The stick of any controller that is leaning (the first one found)
        let direction: Direction | null = null;
        // eslint-disable-next-line compat/compat -- checked when starting
        for (const pad of navigator.getGamepads()) {
            if (!pad?.connected || pad.axes.length < 2) continue;
            direction = stickDirection(pad.axes[0], pad.axes[1], held);
            if (direction) break;
        }

        if (direction !== held) {
            release();
            if (direction) {
                held = direction;
                sendKey('keydown', direction, false);
                nextAt = now + FIRST_REPEAT_MS;
            }
        } else if (held && now >= nextAt) {
            repeats++;
            sendKey('keydown', held, true);
            nextAt = now + Math.max(FASTEST_REPEAT_MS, REPEAT_MS - repeats * 10);
        }
    };

    // Reads only while a controller is there
    const update = () => {
        // eslint-disable-next-line compat/compat -- checked when starting
        const any = [ ...navigator.getGamepads() ].some(pad => pad?.connected);
        if (any && !frame) frame = requestAnimationFrame(poll);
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
