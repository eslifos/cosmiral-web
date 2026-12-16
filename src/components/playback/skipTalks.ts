/**
 * A talk of the DJ is written for its place in the queue: it speaks of the song that just ended and the ones that
 * follow. When the listener jumps with next/previous that is no longer what was heard, so a jump lands on the song
 * past the talk instead (when there is one in that direction; otherwise on the talk, as before).
 */
interface QueueItem {
    Type?: string | null;
}

const isTalk = (item?: QueueItem | null) => item?.Type === 'DjTalk';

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
