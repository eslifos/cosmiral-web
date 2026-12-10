import { describe, expect, it, vi } from 'vitest';

import { ORIGINAL_BITRATE, getVideoQualityOptions } from './qualityOptions';

vi.mock('../lib/globalize', () => ({ default: { translate: (key: string, ...args: string[]) => [ key, ...args ].join(' ') } }));

interface Option { name: string, bitrate: number, original?: boolean, selected?: boolean }

const options = (opts: Record<string, unknown>) => getVideoQualityOptions(opts) as Option[];

describe('video quality "Original"', () => {
    it('in the player: the entry just above the video plays it as it is', () => {
        const list = options({ enableAuto: true, videoBitRate: 2500000, currentMaxBitrate: 1500000, isAutomaticBitrateEnabled: true });
        const original = list.filter(o => o.original);
        expect(original).toHaveLength(1);
        expect(original[0].bitrate).toBeGreaterThan(2500000);
        // Right after "Auto", before the lower qualities
        expect(list[1]).toBe(original[0]);
    });

    it('in the settings: "Original" never limits the video', () => {
        const list = options({ enableAuto: true, enableOriginal: true, currentMaxBitrate: ORIGINAL_BITRATE, isAutomaticBitrateEnabled: false });
        expect(list[1]).toMatchObject({ bitrate: ORIGINAL_BITRATE, original: true, selected: true });
    });

    it('is not added where it was not asked for', () => {
        const list = options({ enableAuto: true, currentMaxBitrate: 8000000, isAutomaticBitrateEnabled: false });
        expect(list.some(o => o.original)).toBe(false);
    });
});
