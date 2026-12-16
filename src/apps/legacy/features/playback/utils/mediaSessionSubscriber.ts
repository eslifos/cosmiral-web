import { MediaType } from '@jellyfin/sdk/lib/generated-client/models/media-type';

import { getImageUrl } from 'apps/legacy/features/playback/utils/image';
import { getItemTextLines } from 'apps/legacy/features/playback/utils/itemText';
import { PlaybackSubscriber } from 'apps/legacy/features/playback/utils/playbackSubscriber';
import type { PlaybackManager } from 'components/playback/playbackmanager';
import { MILLISECONDS_PER_SECOND, TICKS_PER_MILLISECOND } from 'constants/time';
import browser from 'scripts/browser';
import shell from 'scripts/shell';
import type { ItemDto } from 'types/base/models/item-dto';
import type { PlayerState } from 'types/playbackStopInfo';
import type { Event } from 'utils/events';

/** The default image resolutions to provide to the media session.
 *
 * Highest-to-lowest order matters; Firefox on Linux seems to use the first
 * image in the artwork array for its MPRIS interface. (#7630)
 */
const DEFAULT_IMAGE_SIZES = [512, 384, 256, 192, 128, 96];

const hasNavigatorSession = 'mediaSession' in navigator;
const hasNativeShell = !!window.NativeShell;

/** A live station has no image of the server: its logo, through the server. */
const ownImage = (item: ItemDto) => (item as { ImageUrl?: string }).ImageUrl;

/** The lines of the item; a live station or a talk of the DJ: its name above, its country and genres (or the radio) below. */
const textLines = (item: ItemDto): string[] => {
    if ((item.Type as string) === 'LiveRadio' || (item.Type as string) === 'DjTalk') return [ item.Name ?? '', item.AlbumArtist || ' ' ];
    return getItemTextLines(item, false) || [];
};

const getArtwork = (item: ItemDto): MediaImage[] => {
    const artwork: MediaImage[] = [];
    const own = ownImage(item);
    if (own) return [ { src: own } ];

    DEFAULT_IMAGE_SIZES.forEach(height => {
        const src = getImageUrl(item, { height });
        if (src) {
            artwork.push({
                src,
                sizes: `${height}x${height}`
            });
        }
    });

    return artwork;
};

/** How often the position is told while it plays (the lock screen moves its bar on its own in between). */
const POSITION_EVERY_MS = 5000;

/** How long the notification waits for the next item of the queue before it goes anyway. */
const NEXT_ITEM_WAIT_MS = 120_000;

const resetMediaSession = () => {
    if (hasNavigatorSession) {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
    } else if (hasNativeShell) {
        shell.hideMediaSession();
    }
};

/** A PlaybackSubscriber that manages MediaSession state and events. */
class MediaSessionSubscriber extends PlaybackSubscriber {
    private positionToldAt = 0;
    /** When the queue went to its next item and it has not started yet (0: not waiting). */
    private waitingNextSince = 0;

    constructor(playbackManager: PlaybackManager) {
        super(playbackManager);

        resetMediaSession();
        if (hasNavigatorSession) this.bindNavigatorSession();
    }

    private bindNavigatorSession() {
        const actions: MediaSessionAction[] = ['pause', 'play', 'previoustrack', 'nexttrack', 'stop', 'seekto'];

        // iOS will only show next/prev track controls or seek controls
        if (!browser.iOS) actions.push('seekbackward', 'seekforward');

        for (const action of actions) {
            try {
                /* eslint-disable-next-line compat/compat */
                navigator.mediaSession.setActionHandler(action, this.onMediaSessionAction.bind(this));
            } catch (err) {
                // NOTE: Some legacy (TV) browsers lack support for the stop and seekto actions
                console.warn(`[MediaSessionSubscriber] Failed to add "${action}" action handler`, err);
            }
        }
    }

    private onMediaSessionAction(details: MediaSessionActionDetails) {
        switch (details.action) {
            case 'pause':
                return this.playbackManager.pause(this.player);
            case 'play':
                return this.playbackManager.unpause(this.player);
            case 'stop':
                return this.playbackManager.stop(this.player);
            case 'seekbackward':
                return this.playbackManager.rewind(this.player);
            case 'seekforward':
                return this.playbackManager.fastForward(this.player);
            case 'seekto':
                return this.playbackManager.seekMs((details.seekTime || 0) * MILLISECONDS_PER_SECOND, this.player);
            case 'previoustrack':
                return this.playbackManager.previousTrack(this.player);
            case 'nexttrack':
                return this.playbackManager.nextTrack(this.player);
            default:
                console.info('[MediaSessionSubscriber] Unhandled media session action', details);
        }
    }

    /** The state of the active player, or nothing when there is none. */
    private currentState(stateOverride?: PlayerState): PlayerState | undefined {
        if (!this.player) return undefined;
        return stateOverride || this.playbackManager.getPlayerState(this.player);
    }

    private onMediaSessionUpdate(
        { type: action }: Event,
        stateOverride?: PlayerState
    ) {
        const state = this.currentState(stateOverride);
        const item = state?.NowPlayingItem;

        if (!state || !item) return this.resetUnlessWaiting();

        const isVideo = item.MediaType === MediaType.Video;
        const isLocalPlayer = !!this.player?.isLocalPlayer;

        // Local players do their own notifications
        if (isLocalPlayer && isVideo) {
            console.debug('[MediaSessionSubscriber] ignoring local player update');
            return;
        }

        const album = item.Album || undefined;
        const [ line1, line2 ] = textLines(item);
        // The artist will be the second line if present or the first line otherwise
        const artist = line2 || line1;
        // The title will be the first line if there are two lines
        const title = line2 && line1;

        if (hasNavigatorSession) {
            if (
                !navigator.mediaSession.metadata
                || navigator.mediaSession.metadata.album !== album
                || navigator.mediaSession.metadata.artist !== artist
                || navigator.mediaSession.metadata.title !== title
            ) {
                navigator.mediaSession.metadata = new MediaMetadata({
                    title,
                    artist,
                    album,
                    artwork: getArtwork(item)
                });
            }
            // Playing or paused, and where: the lock screen, the headphones and the watch show the right button
            // and a bar that can be dragged
            navigator.mediaSession.playbackState = state.PlayState.IsPaused ? 'paused' : 'playing';
            this.tellPosition(state, item);
        } else {
            shell.updateMediaSession({
                action,
                isLocalPlayer,
                itemId: item.Id,
                title,
                artist,
                album,
                duration: item.RunTimeTicks ? Math.round(item.RunTimeTicks / TICKS_PER_MILLISECOND) : 0,
                position: state.PlayState.PositionTicks ? Math.round(state.PlayState.PositionTicks / TICKS_PER_MILLISECOND) : 0,
                imageUrl: ownImage(item) ?? getImageUrl(item, { maxHeight: 3_000 }),
                canSeek: !!state.PlayState.CanSeek,
                isPaused: !!state.PlayState.IsPaused
            });
        }
    }

    /** Where the song is, for the bar of the lock screen. Not every browser has it; a wrong value is skipped. */
    private tellPosition(state: PlayerState, item: ItemDto) {
        if (!('setPositionState' in navigator.mediaSession)) return;
        const duration = item.RunTimeTicks ? item.RunTimeTicks / TICKS_PER_MILLISECOND / MILLISECONDS_PER_SECOND : 0;
        if (!duration) return;
        const position = Math.min(duration, (state.PlayState.PositionTicks || 0) / TICKS_PER_MILLISECOND / MILLISECONDS_PER_SECOND);
        try {
            // eslint-disable-next-line compat/compat -- checked above
            navigator.mediaSession.setPositionState({ duration, position, playbackRate: state.PlayState.PlaybackRate || 1 });
            this.positionToldAt = Date.now();
        } catch (err) {
            console.debug('[MediaSessionSubscriber] position not told', err);
        }
    }

    onPlayerTimeUpdate() {
        if (!hasNavigatorSession || !this.player || Date.now() - this.positionToldAt < POSITION_EVERY_MS) return;

        const state = this.playbackManager.getPlayerState(this.player);
        if (state.NowPlayingItem) this.tellPosition(state, state.NowPlayingItem);
    }

    onPlayerChange() {
        this.onMediaSessionUpdate({ type: 'timeupdate' });
    }

    onPlayerPause(e: Event) {
        this.onMediaSessionUpdate(e);
    }

    onPlayerPlaybackStart(e: Event, state: PlayerState) {
        this.waitingNextSince = 0;
        this.onMediaSessionUpdate(e, state);
    }

    onPlayerPlaybackStop(_e: Event, state?: PlayerState) {
        // Between two items of the queue the notification stays: on Android, without it the app leaves the
        // foreground and, with the screen off, the system freezes it before the next song starts
        if (state?.NextItem) {
            this.waitingNextSince = Date.now();
            return;
        }
        this.waitingNextSince = 0;
        resetMediaSession();
    }

    onPlaybackCancelled() {
        // The next item did not start after all
        this.waitingNextSince = 0;
        resetMediaSession();
    }

    /**
     * Nothing plays: the notification goes, except between two items, when the player has nothing playing and still
     * tells it (pause, state). On Android without it the app leaves the foreground and, with the screen off, loses the
     * network before the next one
     */
    private resetUnlessWaiting() {
        if (this.isWaitingNext()) return;
        console.debug('[MediaSessionSubscriber] nothing playing; resetting media session');
        resetMediaSession();
    }

    /** Waiting for the next item of the queue, for a while: if it never starts, the notification goes. */
    private isWaitingNext() {
        return this.waitingNextSince > 0 && Date.now() - this.waitingNextSince < NEXT_ITEM_WAIT_MS;
    }

    onPlayerStateChange(e: Event, state: PlayerState) {
        this.onMediaSessionUpdate(e, state);
    }

    onPlayerUnpause(e: Event) {
        this.onMediaSessionUpdate(e);
    }
}

/** Bind a new MediaSessionSubscriber to the specified PlaybackManager */
export const bindMediaSessionSubscriber = (playbackManager: PlaybackManager) => {
    if (hasNativeShell || hasNavigatorSession) {
        return new MediaSessionSubscriber(playbackManager);
    }
};
