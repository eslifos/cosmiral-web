/**
 * The app draws without waiting for its plugins (players, screensavers, SyncPlay): the home does not need them, and
 * on a phone they took two seconds of the start. What does need them waits here: playing something asked in the
 * first moments starts as soon as the players are there.
 */
let loading: Promise<unknown> = Promise.resolve();

/** The start tells how the plugins are loading. */
export const setPluginsLoading = (promise: Promise<unknown>) => {
    // A plugin that fails to load must not keep anything waiting
    loading = promise.catch(() => undefined);
};

/** Resolves when the plugins are loaded (at once once they are). */
export const whenPluginsReady = () => loading;
