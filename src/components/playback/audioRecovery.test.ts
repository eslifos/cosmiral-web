import { describe, expect, it } from 'vitest';

import { audioRecovery, isRetryableFailure, MAX_AUDIO_FAILURES } from './audioRecovery';

const song = { isTalk: false, retried: false, retryable: true, failures: 0, hasNext: true };

describe('audioRecovery', () => {
    it('tries a song once more, then goes on with the next one', () => {
        expect(audioRecovery(song)).toBe('retry');
        expect(audioRecovery({ ...song, retried: true, failures: 1 })).toBe('skip');
    });

    it('goes on right away after a talk of the DJ or a song that cannot work', () => {
        expect(audioRecovery({ ...song, isTalk: true })).toBe('skip');
        expect(audioRecovery({ ...song, retryable: false })).toBe('skip');
    });

    it('stops at the end of the queue and after several failures in a row', () => {
        expect(audioRecovery({ ...song, retried: true, hasNext: false })).toBe('stop');
        expect(audioRecovery({ ...song, failures: MAX_AUDIO_FAILURES - 1 })).toBe('stop');
    });
});

describe('isRetryableFailure', () => {
    it('retries server and network failures, not missing files or formats', () => {
        expect(isRetryableFailure(new Response(null, { status: 503 }))).toBe(true);
        expect(isRetryableFailure(new Response(null, { status: 404 }))).toBe(false);
        expect(isRetryableFailure(new TypeError('Failed to fetch'))).toBe(true);
        expect(isRetryableFailure(undefined)).toBe(true);
        expect(isRetryableFailure('.NETWORK_ERROR')).toBe(true);
        expect(isRetryableFailure('PlaybackError.MEDIA_NOT_SUPPORTED')).toBe(false);
    });
});
