import { describe, expect, it, vi } from 'vitest';

vi.mock('components/playback/playbackmanager', () => ({ playbackManager: {} }));
vi.mock('components/toast/toast', () => ({ default: vi.fn() }));
vi.mock('lib/globalize', () => ({ default: { translate: (key: string) => key } }));
vi.mock('../QuickHome/parts', () => ({ get: vi.fn() }));

import { radioPath } from './radio';

describe('radioPath', () => {
    it('asks for the kind with its seed, the DJ and the queue in order', () => {
        const path = radioPath({ kind: 'artist', seedId: 'a1', title: 'x', dj: 'explorer' }, [ 's1', 's2' ], 20);
        expect(path.startsWith('/MusicHub/Radio/artist?')).toBe(true);
        const params = new URLSearchParams(path.split('?')[1]);
        expect(params.get('seedId')).toBe('a1');
        expect(params.get('dj')).toBe('explorer');
        expect(params.get('excludeIds')).toBe('s1,s2');
        expect(params.get('limit')).toBe('20');
    });

    it('sends what each radio needs and nothing it does not', () => {
        const adventure = new URLSearchParams(radioPath({ kind: 'adventure', seedId: 'a', targetId: 'b', title: 'x', dj: 'faithful' }, []).split('?')[1]);
        expect(adventure.get('targetId')).toBe('b');
        expect(adventure.has('excludeIds')).toBe(false);

        const decade = new URLSearchParams(radioPath({ kind: 'timetravel', decade: 1990, title: 'x', dj: 'faithful' }, []).split('?')[1]);
        expect(decade.get('decade')).toBe('1990');
        expect(decade.has('seedId')).toBe(false);

        const genre = new URLSearchParams(radioPath({ kind: 'genre', genre: 'R&B', title: 'x', dj: 'calm' }, []).split('?')[1]);
        expect(genre.get('genre')).toBe('R&B');
    });

    it('keeps only the last songs of a long queue (they are the ones that keep the artists apart)', () => {
        const queue = Array.from({ length: 300 }, (_, i) => `s${i}`);
        const sent = new URLSearchParams(radioPath({ kind: 'library', title: 'x', dj: 'faithful' }, queue).split('?')[1]).get('excludeIds')!.split(',');
        expect(sent).toHaveLength(120);
        expect(sent[0]).toBe('s180');
        expect(sent.at(-1)).toBe('s299');
    });
});
