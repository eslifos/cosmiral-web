import { describe, expect, it, vi } from 'vitest';

import { countsOf, sourceKey, yearsOf } from './summaryText';

vi.mock('lib/globalize', () => ({
    default: { translate: (key: string, ...args: unknown[]) => [ key, ...args ].join(' ') }
}));

describe('universe summary', () => {
    it('counts only what there is, one or many', () => {
        expect(countsOf({ MovieCount: 1, SeriesCount: 0, AlbumCount: 3 })).toEqual([ 'UniCountMovie 1', 'UniCountAlbums 3' ]);
    });

    it('gives the years as a range, or the only one', () => {
        expect(yearsOf({ FirstYear: 1977, LastYear: 2019 })).toBe('1977–2019');
        expect(yearsOf({ FirstYear: 2001, LastYear: 2001 })).toBe('2001');
        expect(yearsOf({ FirstYear: 2001 })).toBe('2001');
        expect(yearsOf({})).toBe('');
    });

    it('says where the universe comes from', () => {
        expect(sourceKey('auto')).toBe('UniSourceAuto');
        expect(sourceKey('custom')).toBe('UniSourceCustom');
        expect(sourceKey('builtin')).toBe('UniSourceBuiltin');
    });
});
