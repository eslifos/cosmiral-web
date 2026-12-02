/**
 * Whether the system (the Xbox WebView2) already sends the left stick as keys. Then those keys move the focus and the
 * stick is not also read from the controller (gamepadStick), so it never moves twice.
 *
 * The WebView2 sends it with the code of an arrow (37 to 40) and a name that is not an arrow's
 * ("GamepadLeftThumbstickDown", or none), or with the codes 211 to 214.
 */
let seen = false;

const ARROW_BY_CODE: Record<number, string> = { 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };

/** The arrow a key with the code of an arrow but another name stands for (the stick of the Xbox), or undefined. */
export const arrowOfUnnamedKey = (event: { key?: string, keyCode?: number }) => {
    const arrow = event.keyCode ? ARROW_BY_CODE[event.keyCode] : undefined;
    if (!arrow) return undefined;
    const key = event.key ?? '';
    return key.startsWith('Arrow') || key.startsWith('GamepadDPad') ? undefined : arrow;
};

/** A key of the left stick, as the system sends it. */
export const isSystemStickKey = (event: { key?: string, keyCode?: number }) =>
    !!event.key?.startsWith('GamepadLeftThumb')
    || (!!event.keyCode && event.keyCode >= 211 && event.keyCode <= 214)
    || !!arrowOfUnnamedKey(event);

export const markSystemStick = () => {
    seen = true;
};

export const systemSendsStick = () => seen;
