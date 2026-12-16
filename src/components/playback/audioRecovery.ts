/**
 * What music does when a song (or a talk of the DJ) fails to start or stops with an error, so a radio keeps going
 * with the screen off instead of stopping on a dialog nobody sees:
 *  - a song is tried once more (a slow server or a dropped connection often work the second time);
 *  - after that, and right away for a talk of the DJ (only words), the queue goes on with the next one;
 *  - after a few failures in a row (the server is down, the internet is gone) it stops and says why.
 */

export type AudioRecovery = 'retry' | 'skip' | 'stop';

/** Failures in a row after which the queue stops trying. */
export const MAX_AUDIO_FAILURES = 3;

/** Pause before the second try of a song, in milliseconds. */
export const AUDIO_RETRY_MS = 3000;

export interface AudioFailure {
    /** The item is a talk of the DJ. */
    isTalk: boolean;
    /** The song was already tried a second time. */
    retried: boolean;
    /** Another try can work (not a missing file or a format the device cannot play). */
    retryable: boolean;
    /** Failures in a row before this one. */
    failures: number;
    /** There is another item after it in the queue (not the same one again). */
    hasNext: boolean;
}

export const audioRecovery = ({ isTalk, retried, retryable, failures, hasNext }: AudioFailure): AudioRecovery => {
    if (failures + 1 >= MAX_AUDIO_FAILURES) return 'stop';
    if (!isTalk && retryable && !retried) return 'retry';
    return hasNext ? 'skip' : 'stop';
};

/** A failure that another try can fix: anything but "not found"/"not allowed" answers and formats the device cannot play. */
export const isRetryableFailure = (error: unknown): boolean => {
    if (error instanceof Response) return error.status >= 500 || error.status === 408 || error.status === 429;
    if (typeof error === 'string') return !/NO_MEDIA_ERROR|MEDIA_NOT_SUPPORTED|MEDIA_DECODE_ERROR|NoCompatibleStream|PlaceHolder|PlayerNotFound/i.test(error);
    return true;
};
