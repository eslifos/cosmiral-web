/**
 * The moment the start is over: the first screen of the app is shown and had a moment to load what it draws (the
 * banner of the home, its images). What the first screen does not need (the players, the English dictionary)
 * waits for it, so it does not take the network of a phone while the home loads.
 */

/** After the first screen is shown, the time its images and data usually take. */
export const AFTER_FIRST_SCREEN_MS = 2000;
/** If no screen is shown (an error, a dialog), the start is over anyway after this. */
export const STARTUP_LIMIT_MS = 10000;

let done: Promise<void> | undefined;

const listen = () => new Promise<void>(resolve => {
    let finished = false;
    const finish = () => {
        if (finished) return;
        finished = true;
        document.removeEventListener('viewshow', onShown, true);
        resolve();
    };
    function onShown() {
        document.removeEventListener('viewshow', onShown, true);
        setTimeout(finish, AFTER_FIRST_SCREEN_MS);
    }
    document.addEventListener('viewshow', onShown, true);
    setTimeout(finish, STARTUP_LIMIT_MS);
});

/** Resolves once the start is over (at once once it is). */
export const whenStartupDone = (): Promise<void> => {
    done ??= listen();
    return done;
};

/** Only for the tests: the next call starts listening again. */
export const resetStartupDone = () => {
    done = undefined;
};
