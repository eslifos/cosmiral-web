import { describe, expect, it } from 'vitest';

import { nextFittingTalk, nextPastTalks, previousPastTalks, talkFits } from './skipTalks';

const song = { Type: 'Audio' };
const talk = { Type: 'DjTalk' };
const linear = (length: number) => (i: number) => (i + 1 < length ? i + 1 : -1);

describe('nextPastTalks', () => {
    it('lands on the song after a talk', () => {
        const items = [ song, talk, song ];
        expect(nextPastTalks(items, 1, linear(items.length))).toBe(2);
    });

    it('keeps a song that is next', () => {
        const items = [ song, song, talk ];
        expect(nextPastTalks(items, 1, linear(items.length))).toBe(1);
    });

    it('plays the talk when no song follows it', () => {
        const items = [ song, talk ];
        expect(nextPastTalks(items, 1, linear(items.length))).toBe(1);
    });

    it('wraps around with repeat all', () => {
        const items = [ song, song, talk ];
        expect(nextPastTalks(items, 2, i => (i + 1) % items.length)).toBe(0);
    });

    it('stops on a queue of talks only on repeat', () => {
        const items = [ talk, talk ];
        expect(nextPastTalks(items, 0, i => (i + 1) % items.length)).toBe(0);
    });
});

describe('previousPastTalks', () => {
    it('goes back to the song before a talk', () => {
        expect(previousPastTalks([ song, talk, song ], 1)).toBe(0);
    });

    it('keeps a song that is before', () => {
        expect(previousPastTalks([ talk, song, song ], 1)).toBe(1);
    });

    it('plays the opening talk when nothing comes before it', () => {
        expect(previousPastTalks([ talk, song ], 0)).toBe(0);
    });
});

const s = (Id: string) => ({ Type: 'Audio', Id });
const placed = (after: string | null, before: string) => ({ Type: 'DjTalk', TalkAfter: after, TalkBefore: before });

describe('talkFits', () => {
    it('fits between the songs it was written for', () => {
        expect(talkFits([ s('a'), placed('a', 'b'), s('b') ], 1)).toBe(true);
    });

    it('does not fit once the next song changed (reordered or shuffled)', () => {
        expect(talkFits([ s('a'), placed('a', 'b'), s('c'), s('b') ], 1)).toBe(false);
    });

    it('does not fit after another song', () => {
        expect(talkFits([ s('c'), placed('a', 'b'), s('b') ], 1)).toBe(false);
    });

    it('opens the queue when nothing comes before it', () => {
        expect(talkFits([ placed('a', 'b'), s('b') ], 0)).toBe(true);
    });

    it('always fits when it does not know its place', () => {
        expect(talkFits([ s('x'), talk, s('y') ], 1)).toBe(true);
    });
});

describe('nextFittingTalk', () => {
    it('plays the talk in its place', () => {
        const items = [ s('a'), placed('a', 'b'), s('b') ];
        expect(nextFittingTalk(items, 1, linear(items.length))).toBe(1);
    });

    it('goes past a talk that no longer fits', () => {
        const items = [ s('c'), placed('a', 'b'), s('d'), s('b') ];
        expect(nextFittingTalk(items, 1, linear(items.length))).toBe(2);
    });

    it('keeps a song that is next', () => {
        const items = [ s('a'), s('b') ];
        expect(nextFittingTalk(items, 1, linear(items.length))).toBe(1);
    });
});
