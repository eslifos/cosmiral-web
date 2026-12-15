/** Where the DJ talks among some songs: before each block of `every` songs; the blocks, as [start, end) of the songs. */
export const planTalks = (count: number, every: number) => {
    const size = Math.max(1, Math.floor(every));
    const slots: { start: number, end: number }[] = [];
    for (let start = 0; start < count; start += size) slots.push({ start, end: Math.min(count, start + size) });
    return slots;
};
