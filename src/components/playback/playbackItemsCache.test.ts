import { describe, expect, it, vi } from 'vitest';

import { createItemsCache, queryKey } from './playbackItemsCache';

describe('playbackItemsCache', () => {
    it('asks once for the same list in its time, and again after it', async () => {
        const cache = createItemsCache<string[]>(1000);
        const load = vi.fn(() => Promise.resolve([ 'a', 'b' ]));
        await cache.get('album', load, 0);
        await cache.get('album', load, 900);
        expect(load).toHaveBeenCalledTimes(1);
        await cache.get('album', load, 1500);
        expect(load).toHaveBeenCalledTimes(2);
    });

    it('asks again for a list that failed', async () => {
        const cache = createItemsCache<string[]>(1000);
        const fail = vi.fn(() => Promise.reject(new Error('server')));
        await expect(cache.get('album', fail, 0)).rejects.toThrow('server');
        const load = vi.fn(() => Promise.resolve([ 'a' ]));
        await expect(cache.get('album', load, 10)).resolves.toEqual([ 'a' ]);
    });

    it('keys a query by its server and fields, in any order', () => {
        expect(queryKey('s1', { ParentId: 'x', MediaTypes: 'Audio' })).toBe(queryKey('s1', { MediaTypes: 'Audio', ParentId: 'x' }));
        expect(queryKey('s1', { ParentId: 'x' })).not.toBe(queryKey('s2', { ParentId: 'x' }));
        expect(queryKey('s1', { ParentId: 'x' })).not.toBe(queryKey('s1', { ParentId: 'y' }));
    });
});
