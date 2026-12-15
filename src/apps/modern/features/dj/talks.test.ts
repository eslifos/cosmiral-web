import { describe, expect, it, vi } from 'vitest';

vi.mock('lib/globalize', () => ({ default: { translate: (key: string) => key } }));
vi.mock('assets/img/cosmic/dj.svg', () => ({ default: 'dj.svg' }));

import type { Api } from '@jellyfin/sdk';

import { DJ_TALK_TYPE, talksAhead, withTalks, type DjTalkRequest } from './talks';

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

describe('withTalks', () => {
    const fakeApi = () => {
        const asked: DjTalkRequest[] = [];
        const post = vi.fn((_url: string, request: DjTalkRequest) => {
            asked.push(request);
            return Promise.resolve({ data: { Id: `talk${asked.length}`, Ready: false } });
        });
        const api = { basePath: 'https://server', accessToken: 'x', authorizationHeader: 'h', axiosInstance: { post } } as unknown as Api;
        return { api, asked };
    };
    const songs = [ 'a', 'b', 'c', 'd', 'e' ].map(id => ({ Id: id, Type: 'Audio' as const }));
    const radio = { title: 'Radio', dj: 'faithful', serverId: 's' };
    const order = (items: { Id?: string | null, Type?: string | null }[]) => items.map(i => (i.Type === DJ_TALK_TYPE ? 'DJ' : i.Id));

    it('opens with the DJ (Piper reads at once)', async () => {
        const { api, asked } = fakeApi();
        const items = await withTalks(api, radio, songs, { every: 2, intro: true });
        expect(order(items)).toEqual([ 'DJ', 'a', 'b', 'DJ', 'c', 'd', 'DJ', 'e' ]);
        expect(asked[0]).toMatchObject({ Moment: 'intro', SongIds: [ 'a', 'b' ] });
    });

    it('with the natural voice opens with a song, and the DJ greets after it naming it', async () => {
        const { api, asked } = fakeApi();
        const items = await withTalks(api, radio, songs, { every: 2, intro: true, songFirst: true });
        expect(order(items)).toEqual([ 'a', 'DJ', 'b', 'c', 'DJ', 'd', 'e' ]);
        expect(asked[0]).toMatchObject({ Moment: 'intro', SongIds: [ 'b', 'c' ], PreviousId: 'a' });
        expect(asked[1]).toMatchObject({ Moment: 'next', PreviousId: 'c' });
    });
});
