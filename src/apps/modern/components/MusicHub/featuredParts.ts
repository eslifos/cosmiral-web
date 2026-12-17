/** What the playful cards of the start of Music compute, apart from what they show (and testable alone). */

/** The day, counted in the time of the listener: the artist changes at their midnight. */
export const dayNumber = (now = new Date()) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);

/** A number from a text, always the same for the same text (the same artist all day for the same listener). */
export const pick = (text: string, count: number) => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return count > 0 ? (h >>> 0) % count : 0;
};

/** Days to hear every song without a stop (about 3.8 minutes a song). */
export const nonstopDays = (songs: number) => Math.max(1, Math.round(songs * 3.8 / 60 / 24));
