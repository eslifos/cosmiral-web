/**
 * A talk of the DJ is written for its place in the queue: it speaks of the song that just ended and the ones that
 * follow. When the listener jumps with next/previous that is no longer what was heard, so a jump lands on the song
 * past the talk instead (when there is one in that direction; otherwise on the talk, as before).
 */
interface QueueItem {
    Type?: string | null;
    Id?: string | null;
    /** A talk: the song it was written to follow, and the one to introduce. */
    TalkAfter?: string | null;
    TalkBefore?: string | null;
}

const isTalk = (item?: QueueItem | null) => item?.Type === 'DjTalk';

/**
 * Whether a talk still sits where it was written: after the song it speaks of and before the one it introduces. The
 * queue reordered, shuffled or with a song taken out leaves it speaking of other songs: then it does not play. A talk
 * that does not know its place (made before) always fits.
 */
export const talkFits = (items: QueueItem[], index: number) => {
    const talk = items[index];
    if (!isTalk(talk)) return true;
    let before = index - 1;
    while (before >= 0 && isTalk(items[before])) before--;
    let after = index + 1;
    while (after < items.length && isTalk(items[after])) after++;
    if (talk.TalkBefore && items[after]?.Id !== talk.TalkBefore) return false;
    return !talk.TalkAfter || before < 0 || items[before]?.Id === talk.TalkAfter;
};

/**
 * The index a song that ended goes on to: the next one, past the talks that no longer fit their place. `next(i)` gives
 * the index after `i` (or -1), as the queue counts it with its repeat mode.
 */
export const nextFittingTalk = (items: QueueItem[], index: number, next: (i: number) => number) => {
    let at = index;
    for (let seen = 0; at >= 0 && isTalk(items[at]) && !talkFits(items, at) && seen < items.length; seen++) {
        at = next(at);
    }
    return at >= 0 ? at : index;
};

/** The index a next lands on: `next(i)` gives the index after `i` (or -1), as the queue counts it with its repeat mode. */
export const nextPastTalks = (items: QueueItem[], index: number, next: (i: number) => number) => {
    let at = index;
    // Each item at most once: a queue on repeat made only of talks does not loop forever
    for (let seen = 0; at >= 0 && isTalk(items[at]) && seen < items.length; seen++) {
        at = next(at);
    }
    return at >= 0 && !isTalk(items[at]) ? at : index;
};

/** The index a previous lands on, going back over talks; the talk itself when nothing comes before it. */
export const previousPastTalks = (items: QueueItem[], index: number) => {
    let at = index;
    while (at >= 0 && isTalk(items[at])) at--;
    return at >= 0 ? at : index;
};
