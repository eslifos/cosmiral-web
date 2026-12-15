import { describe, expect, it, vi } from 'vitest';

vi.mock('lib/globalize', () => ({ default: { translate: (key: string) => key } }));
vi.mock('assets/img/cosmic/dj.svg', () => ({ default: 'dj.svg' }));

import { DJ_TALK_TYPE, talksAhead } from './talks';

const song = (id: string) => ({ PlaylistItemId: id, Type: 'Audio' as const });
const talk = (id: string) => ({ PlaylistItemId: id, Type: DJ_TALK_TYPE as 'Audio' });

describe('talksAhead', () => {
    const queue = [ talk('t1'), song('s1'), song('s2'), talk('t2'), song('s3'), talk('t3') ];

    it('drops the talks after the song playing, not the ones already heard', () => {
        expect(talksAhead(queue, 's1')).toEqual({ ahead: [ 't2', 't3' ], playing: false });
    });

    it('says when the DJ is the one talking now', () => {
        expect(talksAhead(queue, 't2')).toEqual({ ahead: [ 't3' ], playing: true });
    });

    it('with nothing playing, every talk is ahead', () => {
        expect(talksAhead(queue, null)).toEqual({ ahead: [ 't1', 't2', 't3' ], playing: false });
    });
});
