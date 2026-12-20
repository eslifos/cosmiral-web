import type { MediaSegmentDto } from '@jellyfin/sdk/lib/generated-client/models/media-segment-dto';
import { MediaSegmentType } from '@jellyfin/sdk/lib/generated-client/models/media-segment-type';

import { TICKS_PER_SECOND } from 'constants/time';

/**
 * How each user wants the skip button and the next episode card. They are kept with the user's preferences on the
 * server (userSettings), so every app and device of the user behaves the same.
 */
interface SettingsStore {
    get(name: string, enableOnServer?: boolean): string | null | undefined;
    set(name: string, value: string, enableOnServer?: boolean): unknown;
}

/** Seconds the skip button stays on screen; 0 = while the segment lasts. */
export const SKIP_BUTTON_SECONDS = [ 5, 8, 10, 15, 0 ];
const DEFAULT_SKIP_BUTTON_SECONDS = 8;

/** Seconds counted on the button before a part is skipped automatically; 0 = at once. */
export const AUTO_SKIP_COUNTDOWNS = [ 0, 3, 5, 10 ];
const DEFAULT_AUTO_SKIP_COUNTDOWN = 5;

/** When the next episode card appears: when the final credits start, or a number of seconds before the end. */
export const NEXT_UP_TIMINGS = [ 'credits', '20', '30', '45', '60' ];
const DEFAULT_NEXT_UP_TIMING = 'credits';

/** Seconds the card counts down before the next episode starts; 0 = until the episode ends. */
export const NEXT_UP_COUNTDOWNS = [ 5, 10, 15, 20, 0 ];
const DEFAULT_NEXT_UP_COUNTDOWN = 10;

const KEY_BUTTON = 'skipButtonSeconds';
const KEY_AUTO = 'autoSkipCountdown';
const KEY_TIMING = 'nextUpTiming';
const KEY_COUNTDOWN = 'nextUpCountdown';

const readNumber = (store: SettingsStore, key: string, allowed: number[], fallback: number) => {
    const raw = store.get(key, false);
    const value = raw == null || raw === '' ? NaN : Number(raw);
    return allowed.includes(value) ? value : fallback;
};

export function skipButtonSeconds(store: SettingsStore, value?: number): number {
    if (value !== undefined) store.set(KEY_BUTTON, String(value), false);
    return readNumber(store, KEY_BUTTON, SKIP_BUTTON_SECONDS, DEFAULT_SKIP_BUTTON_SECONDS);
}

export function autoSkipCountdown(store: SettingsStore, value?: number): number {
    if (value !== undefined) store.set(KEY_AUTO, String(value), false);
    return readNumber(store, KEY_AUTO, AUTO_SKIP_COUNTDOWNS, DEFAULT_AUTO_SKIP_COUNTDOWN);
}

export function nextUpTiming(store: SettingsStore, value?: string): string {
    if (value !== undefined) store.set(KEY_TIMING, value, false);
    const raw = store.get(KEY_TIMING, false);
    return raw && NEXT_UP_TIMINGS.includes(raw) ? raw : DEFAULT_NEXT_UP_TIMING;
}

export function nextUpCountdown(store: SettingsStore, value?: number): number {
    if (value !== undefined) store.set(KEY_COUNTDOWN, String(value), false);
    return readNumber(store, KEY_COUNTDOWN, NEXT_UP_COUNTDOWNS, DEFAULT_NEXT_UP_COUNTDOWN);
}

/** Credits that run to (almost) the end of the video: after them there is only the next episode. */
const FINAL_CREDITS_MARGIN = 20 * TICKS_PER_SECOND;

export const isFinalCredits = (segment: MediaSegmentDto, runtimeTicks?: number | null) => (
    segment.Type === MediaSegmentType.Outro
    && segment.EndTicks != null
    && !!runtimeTicks
    && segment.EndTicks >= runtimeTicks - FINAL_CREDITS_MARGIN
);

/** Seconds before the end at which the card appears when there are no credits marked (by the length of the episode). */
export const fallbackSecondsBeforeEnd = (runtimeTicks: number) => {
    const minutes = runtimeTicks / (60 * TICKS_PER_SECOND);
    if (minutes >= 50) return 40;
    if (minutes >= 40) return 35;
    return 30;
};
