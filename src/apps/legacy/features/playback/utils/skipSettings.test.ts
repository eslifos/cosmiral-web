import { MediaSegmentType } from '@jellyfin/sdk/lib/generated-client/models/media-segment-type';
import { describe, expect, it } from 'vitest';

import { TICKS_PER_SECOND } from 'constants/time';

import { autoSkipCountdown, fallbackSecondsBeforeEnd, isFinalCredits, nextUpCountdown, nextUpTiming, skipButtonSeconds } from './skipSettings';

const store = (initial: Record<string, string> = {}) => {
    const values = { ...initial };
    return {
        values,
        get: (name: string) => values[name],
        set: (name: string, value: string) => {
            values[name] = value;
        }
    };
};

const MINUTE = 60 * TICKS_PER_SECOND;

describe('skipSettings', () => {
    it('uses the defaults when the user has not chosen', () => {
        const s = store();
        expect(skipButtonSeconds(s)).toBe(8);
        expect(nextUpTiming(s)).toBe('credits');
        expect(nextUpCountdown(s)).toBe(10);
    });

    it('keeps what the user chose, including "while it lasts" and "until the end"', () => {
        const s = store();
        skipButtonSeconds(s, 0);
        nextUpTiming(s, '45');
        nextUpCountdown(s, 0);
        expect(s.values).toEqual({ skipButtonSeconds: '0', nextUpTiming: '45', nextUpCountdown: '0' });
        expect(skipButtonSeconds(s)).toBe(0);
        expect(nextUpTiming(s)).toBe('45');
        expect(nextUpCountdown(s)).toBe(0);
    });

    it('countdown before skipping by itself: 5 s unless the user chose another, 0 = at once', () => {
        const s = store();
        expect(autoSkipCountdown(s)).toBe(5);
        autoSkipCountdown(s, 0);
        expect(autoSkipCountdown(s)).toBe(0);
        expect(autoSkipCountdown(store({ autoSkipCountdown: '7' }))).toBe(5);
    });

    it('ignores values that are not offered', () => {
        const s = store({ skipButtonSeconds: '7', nextUpTiming: 'never', nextUpCountdown: 'x' });
        expect(skipButtonSeconds(s)).toBe(8);
        expect(nextUpTiming(s)).toBe('credits');
        expect(nextUpCountdown(s)).toBe(10);
    });

    it('final credits: credits that run to the end, not credits in the middle', () => {
        const runtime = 24 * MINUTE;
        const credits = (start: number, end: number, type: MediaSegmentType = MediaSegmentType.Outro) => ({ Type: type, StartTicks: start, EndTicks: end });
        expect(isFinalCredits(credits(runtime - 90 * TICKS_PER_SECOND, runtime), runtime)).toBe(true);
        // A short scene after the credits still counts
        expect(isFinalCredits(credits(runtime - 90 * TICKS_PER_SECOND, runtime - 15 * TICKS_PER_SECOND), runtime)).toBe(true);
        // Credits followed by a long scene
        expect(isFinalCredits(credits(runtime - 5 * MINUTE, runtime - 3 * MINUTE), runtime)).toBe(false);
        expect(isFinalCredits(credits(0, runtime, MediaSegmentType.Intro), runtime)).toBe(false);
        expect(isFinalCredits(credits(runtime - MINUTE, runtime), null)).toBe(false);
    });

    it('without marked credits the card comes by the length of the episode', () => {
        expect(fallbackSecondsBeforeEnd(7 * MINUTE)).toBe(30);
        expect(fallbackSecondsBeforeEnd(42 * MINUTE)).toBe(35);
        expect(fallbackSecondsBeforeEnd(55 * MINUTE)).toBe(40);
    });
});
