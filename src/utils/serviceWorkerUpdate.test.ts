import { describe, expect, it, vi } from 'vitest';

import { isUpdate } from './serviceWorkerUpdate';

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
