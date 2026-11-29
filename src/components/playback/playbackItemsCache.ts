/**
 * The songs of an album, an artist or a playlist, asked for ahead (when Play gets the focus or the mouse) and kept a
 * moment: pressing Play then starts at once instead of waiting for the server to list them.
 */

/** How long a list asked for ahead is used. */
export const PLAYBACK_ITEMS_TTL_MS = 60 * 1000;

interface Entry<T> {
    at: number;
    value: Promise<T>;
}

export const createItemsCache = <T>(ttl = PLAYBACK_ITEMS_TTL_MS) => {
    const entries = new Map<string, Entry<T>>();
    return {
        /** The list for `key`: the one asked for in the last `ttl`, else a new one (a failed one is asked again). */
        get: (key: string, load: () => Promise<T>, now = Date.now()): Promise<T> => {
            for (const [ k, entry ] of entries) {
                if (now - entry.at > ttl) entries.delete(k);
            }
            const known = entries.get(key);
            if (known) return known.value;
            const value = load();
            entries.set(key, { at: now, value });
            value.catch(() => entries.delete(key));
            return value;
        },
        clear: () => entries.clear()
    };
};

/** The key of a query: the same query in any order of its fields is the same list. */
export const queryKey = (serverId: string, query: Record<string, unknown>) =>
    serverId + '|' + Object.keys(query).sort().map(k => `${k}=${String(query[k])}`).join('&');
