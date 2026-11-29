/** Milliseconds in the ticks of the server (100 ns). */
export const TICKS_PER_MS = 10000;

/** A time as the player shows it: 3:05, or 1:02:09. */
export const clock = (ms: number) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = h ? String(m).padStart(2, '0') : String(m);
    const hours = h ? String(h) + ':' : '';
    return hours + mm + ':' + String(s).padStart(2, '0');
};
