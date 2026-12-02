import { describe, expect, it, vi } from 'vitest';

import { isUpdate, workerToActivate } from './serviceWorkerUpdate';

vi.mock('lib/globalize', () => ({ default: { translate: (key: string) => key } }));

describe('isUpdate', () => {
    it('a new worker installed while a page is controlled is an update to offer', () => {
        expect(isUpdate(true, 'installed')).toBe(true);
    });

    it('the first worker (no page controlled yet) is not offered: it takes over by itself', () => {
        expect(isUpdate(false, 'installed')).toBe(false);
    });

    it('a worker still installing or already active is not offered', () => {
        expect(isUpdate(true, 'installing')).toBe(false);
        expect(isUpdate(true, 'activated')).toBe(false);
    });
});

describe('workerToActivate', () => {
    const worker = (state: string) => ({ state }) as ServiceWorker;

    it('activates the version waiting now, even if the notice was shown for an older one', () => {
        const newer = worker('installed');
        expect(workerToActivate(newer, worker('redundant'))).toBe(newer);
    });

    it('an older version replaced since is not used (it would never take over)', () => {
        expect(workerToActivate(null, worker('redundant'))).toBeNull();
    });

    it('without one waiting, the one shown if it is still alive', () => {
        const shown = worker('installed');
        expect(workerToActivate(null, shown)).toBe(shown);
        expect(workerToActivate(null, null)).toBeNull();
    });
});
