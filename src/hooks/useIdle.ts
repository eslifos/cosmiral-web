/**
 * Whether the app has finished opening: 2 s after the start (the browser is free while it waits for the server, so
 * that alone says nothing), then the first moment it is free (at most 2 s more), and from then on always. What is
 * not seen at first (the activity of the libraries, the groups of SyncPlay, Quick Connect) waits for it, so it does
 * not compete with the screen that opens for the server and the connections.
 */
import { useEffect, useState } from 'react';

/** The screen that opens asks the server for its data in this time. */
const FIRST_SCREEN_MS = 2000;
const MAX_WAIT_MS = 2000;

let idle = false;
let waiting: Promise<void> | null = null;

type IdleWindow = Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number };

const whenIdle = () => {
    waiting ??= new Promise<void>(resolve => {
        const done = () => {
            idle = true;
            resolve();
        };
        const w = window as IdleWindow;
        const elapsed = performance.now();
        setTimeout(() => {
            if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(done, { timeout: MAX_WAIT_MS });
            else done();
        }, Math.max(0, FIRST_SCREEN_MS - elapsed));
    });
    return waiting;
};

export const useIdle = () => {
    const [ ready, setReady ] = useState(idle);
    useEffect(() => {
        if (ready) return;
        let alive = true;
        void whenIdle().then(() => {
            if (alive) setReady(true);
        });
        return () => {
            alive = false;
        };
    }, [ ready ]);
    return ready;
};
