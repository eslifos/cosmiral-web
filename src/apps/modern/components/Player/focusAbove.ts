interface Box {
    left: number;
    top: number;
    width: number;
    bottom: number;
}

/** How close two rows may be (px) to count as the same row. */
const SAME_ROW = 4;

/**
 * Which of `candidates` is above `from` for the remote: the nearest row up, and in it the one nearest across.
 * Null when nothing is above.
 */
export const above = <T>(from: Box, candidates: { rect: Box, el: T }[]) => {
    const middle = from.left + (from.width / 2);
    let best: { el: T, dy: number, dx: number } | null = null;
    for (const { rect, el } of candidates) {
        if (rect.width === 0 || rect.bottom > from.top + 1) continue;
        const dy = from.top - rect.bottom;
        const dx = Math.abs(rect.left + (rect.width / 2) - middle);
        if (!best || dy < best.dy - SAME_ROW || (Math.abs(dy - best.dy) <= SAME_ROW && dx < best.dx)) best = { el, dy, dx };
    }
    return best?.el ?? null;
};
