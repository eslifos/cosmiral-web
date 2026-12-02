/**
 * On the Xbox, what the controller sends (the keys as they come, before they are translated, with the stick's axes)
 * and where the focus goes, sent to the server's log (Dashboard > Logs, "upload_…") after a moment without input. To
 * check how the D-pad and the stick behave on the real console. At most a few logs each time the app opens.
 */
const MIN_EVENTS = 6;
const QUIET_MS = 12000;
const MAX_LOGS = 3;
const MAX_LINES = 400;

const describe = (el: Element | null) => {
    if (!el || el === document.body) return 'body';
    const label = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30);
    const where = el.closest('[data-tv-menu]') ? 'menú ' : '';
    const r = el.getBoundingClientRect();
    return `${where}${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} (${Math.round(r.left)},${Math.round(r.top)}) "${label}"`;
};

const stick = () => {
    try {
        // eslint-disable-next-line compat/compat -- checked
        const pad = typeof navigator.getGamepads === 'function' ? [ ...navigator.getGamepads() ].find(p => p?.connected) : null;
        if (!pad) return 'sin mando';
        const pressed = pad.buttons.map((b, i) => (b.pressed ? i : -1)).filter(i => i >= 0).join(',');
        return `ejes ${pad.axes.slice(0, 2).map(a => a.toFixed(2)).join(',')} botones[${pressed}]`;
    } catch {
        return 'getGamepads falló';
    }
};

/** Starts recording (call before any other key listener, so the keys are seen as they come). */
export function startGamepadLog() {
    const start = performance.now();
    let lines: string[] = [];
    let keys = 0;
    let logs = 0;
    let timer = 0;
    const t = () => `${((performance.now() - start) / 1000).toFixed(2)}s`;

    const send = () => {
        if (keys < MIN_EVENTS || logs >= MAX_LOGS) return;
        logs++;
        // eslint-disable-next-line compat/compat -- only its type, to know whether the console has it
        const text = [ 'Registro del mando (Cosmic, Xbox)', `Agente: ${navigator.userAgent}`, `getGamepads: ${typeof navigator.getGamepads}`, ...lines ].join('\n');
        lines = [];
        keys = 0;
        import('./capabilityReport').then(({ sendToServerLog }) => sendToServerLog(text)).catch(err => console.warn('[gamepadLog]', err));
    };

    const push = (line: string) => {
        if (lines.length < MAX_LINES) lines.push(`${t()} ${line}`);
        window.clearTimeout(timer);
        timer = window.setTimeout(send, QUIET_MS);
    };

    const onKey = (e: KeyboardEvent) => {
        if (!e.isTrusted) return;
        keys++;
        push(`${e.type} key=${e.key} code=${e.code} keyCode=${e.keyCode} repeat=${e.repeat} ${stick()} foco=${describe(document.activeElement)}`);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('focusin', e => push(`  foco → ${describe(e.target as Element)}`), true);
    window.addEventListener('gamepadconnected', () => push(`mando conectado: ${stick()}`));
}
