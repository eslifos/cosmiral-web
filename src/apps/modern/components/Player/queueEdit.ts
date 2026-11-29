/**
 * Changing the queue "Up next": where a song dragged in the list lands, and where the arrows move it.
 */

/**
 * The place a dragged song takes: as many places as the other songs whose middle is above the finger (or the mouse).
 * `middles` are the middles of all the rows, the dragged one included, top to bottom.
 */
export const dropIndex = (middles: number[], from: number, y: number) =>
    middles.filter((middle, i) => i !== from && middle < y).length;

/** One place up or down with the arrows, within the list; null at its ends. */
export const stepIndex = (index: number, count: number, step: -1 | 1) => {
    const next = index + step;
    return next < 0 || next >= count ? null : next;
};
