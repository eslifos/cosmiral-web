import { describe, expect, it, vi } from 'vitest';

import { opensHome } from './prefetch';

vi.mock('utils/query/queryClient', () => ({ queryClient: { prefetchQuery: vi.fn() } }));

describe('opensHome', () => {
    it('the addresses of the home', () => {
        expect(opensHome('')).toBe(true);
        expect(opensHome('#/')).toBe(true);
        expect(opensHome('#/home')).toBe(true);
        expect(opensHome('#/home?tab=1')).toBe(true);
    });

    it('not another screen', () => {
        expect(opensHome('#/movies?topParentId=1')).toBe(false);
        expect(opensHome('#/details?id=1')).toBe(false);
        expect(opensHome('#/homevideos')).toBe(false);
    });
});
