import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { describe, expect, it, vi } from 'vitest';

import { onThisDay, yearsAgo } from './onThisDay';

vi.mock('lib/globalize', () => ({
    default: { translate: (key: string, ...args: unknown[]) => [ key, ...args ].join(' ') }
}));

const album = (name: string, date?: string): BaseItemDto => ({ Id: name, Name: name, PremiereDate: date });

describe('on this day', () => {
    const today = new Date(2026, 10, 30);

    it('finds the albums that came out a day like today', () => {
        const found = onThisDay([
            album('The Visitors', '1981-11-30T00:00:00Z'),
            album('Routine', '2016-11-30T00:00:00Z'),
            album('Other day', '2016-11-29T00:00:00Z')
        ], today);
        expect(found.map(f => [ f.album.Name, f.years ])).toEqual([ [ 'The Visitors', 45 ], [ 'Routine', 10 ] ]);
    });

    it('skips the albums with only a year and the ones of this year', () => {
        expect(onThisDay([ album('Only year', '1990-01-01T00:00:00Z'), album('Today', '2026-11-30T00:00:00Z'), album('No date') ], today)).toEqual([]);
    });

    it('says how long ago', () => {
        expect(yearsAgo(1)).toBe('MhYearAgo');
        expect(yearsAgo(10)).toBe('MhYearsAgo 10');
    });
});
