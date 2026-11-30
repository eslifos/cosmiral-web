import { describe, expect, it, vi } from 'vitest';

import { artistsLine } from './MixedArtistAlbumsCard';

vi.mock('lib/globalize', () => ({ default: { translate: (key: string, n: number) => (key === 'HlthMixedMore' ? `y ${n} más` : key) } }));
vi.mock('hooks/useApi', () => ({ useApi: () => ({}) }));

describe('artistsLine', () => {
    it('the artists of the album, the one with most songs first', () => {
        expect(artistsLine([ 'B.O.B', 'Bob Dylan' ])).toBe('B.O.B · Bob Dylan');
    });

    it('beyond four, how many more', () => {
        expect(artistsLine([ 'A', 'B', 'C', 'D', 'E', 'F' ])).toBe('A · B · C · D y 2 más');
    });
});
