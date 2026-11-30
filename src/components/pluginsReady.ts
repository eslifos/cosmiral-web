/**
 * The app draws without waiting for its plugins (players, screensavers, SyncPlay): the home does not need them, and
 * on a phone they took two seconds of the start and the network of the home. They load once the start is over
 * (utils/startupDone), or at once when something needs them: playing something asked in the first moments starts as
 * soon as the players are there.
 */
let load: (() => Promise<unknown>) | undefined;
let loading: Promise<unknown> | undefined;

/** Loads the plugins now, once (a plugin that fails to load must not keep anything waiting). */
const start = () => {
    if (!loading && load) loading = load().catch(() => undefined);
    return loading ?? Promise.resolve();
};

/** The start tells how the plugins are loaded and from when: they load then, or before if something needs them. */
export const setPluginsLoader = (loader: () => Promise<unknown>, when: Promise<unknown>) => {
    load = loader;
    loading = undefined;
    when.then(start, start);
};

/** Resolves when the plugins are loaded, loading them now if they were not yet. */
export const whenPluginsReady = () => start();
