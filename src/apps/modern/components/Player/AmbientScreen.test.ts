import { describe, expect, it, vi } from 'vitest';

import { currentLines } from './AmbientScreen';

vi.mock('scripts/screensavermanager', () => ({ default: { block: vi.fn(), unblock: vi.fn(), restartIdle: vi.fn() } }));
vi.mock('../QuickHome/parts', () => ({ get: vi.fn() }));
vi.mock('./MusicVisual', () => ({ useCoverColors: () => [ '#fff', '#000', '#111' ] }));

// 1 s = 10,000,000 ticks
const at = (seconds: number) => seconds * 10_000_000;
const lines = [ { Text: 'Primera', Start: at(5) }, { Text: 'Segunda', Start: at(10) }, { Text: '', Start: at(15) } ];

describe('currentLines', () => {
    it('the line that sounds and the next one', () => {
        expect(currentLines(lines, 11_000)).toEqual([ 'Segunda', '' ]);
        expect(currentLines(lines, 6_000)).toEqual([ 'Primera', 'Segunda' ]);
    });

    it('before the first line, a note and what comes', () => {
        expect(currentLines(lines, 1_000)).toEqual([ '♪', 'Primera' ]);
    });

    it('an empty line is a note', () => {
        expect(currentLines(lines, 16_000)).toEqual([ '♪', '' ]);
    });

    it('lyrics without times: nothing (they cannot follow the song)', () => {
        expect(currentLines([ { Text: 'Sin tiempo' } ], 5_000)).toBeNull();
    });
});
