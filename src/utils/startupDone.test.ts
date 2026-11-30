import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AFTER_FIRST_SCREEN_MS, resetStartupDone, STARTUP_LIMIT_MS, whenStartupDone } from './startupDone';

const settled = async (promise: Promise<void>) => {
    let is = false;
    void promise.then(() => {
        is = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    return is;
};

describe('whenStartupDone', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        resetStartupDone();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('waits for the first screen and a moment more', async () => {
        const done = whenStartupDone();
        await vi.advanceTimersByTimeAsync(3000);
        expect(await settled(done)).toBe(false);

        const view = document.createElement('div');
        document.body.appendChild(view);
        view.dispatchEvent(new CustomEvent('viewshow'));
        await vi.advanceTimersByTimeAsync(AFTER_FIRST_SCREEN_MS - 1);
        expect(await settled(done)).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(await settled(done)).toBe(true);
        view.remove();
    });

    it('is over anyway when no screen is shown', async () => {
        const done = whenStartupDone();
        await vi.advanceTimersByTimeAsync(STARTUP_LIMIT_MS);
        expect(await settled(done)).toBe(true);
    });

    it('is the same promise for every caller', () => {
        expect(whenStartupDone()).toBe(whenStartupDone());
    });
});
