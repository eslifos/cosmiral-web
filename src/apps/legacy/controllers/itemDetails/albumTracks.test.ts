import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { describe, expect, it, vi } from 'vitest';

import { oftenPlayed } from './albumTracks';

vi.mock('components/playback/playbackmanager', () => ({ playbackManager: {} }));
vi.mock('lib/globalize', () => ({ default: { translate: (key: string) => key } }));

const song = (Id: string, PlayCount: number) => ({ Id, UserData: { PlayCount } }) as BaseItemDto;

describe('oftenPlayed', () => {
    it('marks the 3 most played, the most played first', () => {
        expect(oftenPlayed([ song('a', 2), song('b', 9), song('c', 5), song('d', 4) ])).toEqual([ 'b', 'c', 'd' ]);
    });

    it('needs 2 plays: a song played once is not one of the most played', () => {
        expect(oftenPlayed([ song('a', 1), song('b', 0), song('c', 2) ])).toEqual([ 'c' ]);
        expect(oftenPlayed([ song('a', 1) ])).toEqual([]);
    });
});
