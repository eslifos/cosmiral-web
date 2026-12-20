import { PluginType } from 'constants/pluginType';
import { MediaError } from 'types/mediaError';
import Events from 'utils/events.ts';
import loading from 'components/loading/loading';
import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';

/**
 * The video of the TV app, decoded by the TV itself (the app's NativeVideo, an ExoPlayer under the page): the server
 * sends every file as it is (HEVC, HDR, Dolby Vision, DTS...), nothing is converted, and the screen is the player of
 * the web with its details, controls, tracks and the remote. The page goes transparent over the picture.
 */

/** The bridge of the app (jellyfin-android, player/overlay/OverlayVideo). */
const native = () => window.NativeVideo;

const ACTIVE_CLASS = 'appVideoActive';

/** The page shows the picture under it: no background of its own while the video plays. */
const STYLE = `html.${ACTIVE_CLASS}, html.${ACTIVE_CLASS} body, html.${ACTIVE_CLASS} .backgroundContainer,
html.${ACTIVE_CLASS} #videoOsdPage, html.${ACTIVE_CLASS} .skinBody { background: transparent !important; }
html.${ACTIVE_CLASS} .backdropContainer { display: none !important; }
.appVideoPoster { position: fixed; inset: 0; z-index: 99999; background: #000 center / cover no-repeat; transition: opacity 300ms ease-out; }
.appVideoPoster::after { content: ''; position: absolute; inset: 0; background: linear-gradient(to top, rgba(0, 0, 0, 0.55), rgba(0, 0, 0, 0.15)); }
.appVideoPoster-out { opacity: 0; }`;

/**
 * While the app opens the video (a second or more on the TV), the picture of the program covers the screen, like the
 * web's player: without it the page behind stayed in front until the first frame.
 */
function showPoster(url) {
    hidePoster(true);
    const poster = document.createElement('div');
    poster.className = 'appVideoPoster';
    if (url) poster.style.backgroundImage = `url("${String(url).replace(/"/g, '%22')}")`;
    document.body.appendChild(poster);
}

function hidePoster(now = false) {
    const poster = document.querySelector('.appVideoPoster');
    if (!poster) return;
    if (now) {
        poster.remove();
        return;
    }
    poster.classList.add('appVideoPoster-out');
    setTimeout(() => poster.remove(), 350);
}

const SUBTITLE_MIME = {
    srt: 'application/x-subrip',
    subrip: 'application/x-subrip',
    vtt: 'text/vtt',
    webvtt: 'text/vtt',
    ass: 'text/x-ssa',
    ssa: 'text/x-ssa',
    ttml: 'application/ttml+xml'
};

/** The video player of the TV app, with the screen of the web. */
export class AppVideoPlayer {
    name = 'App Video Player';
    type = PluginType.MediaPlayer;
    id = 'appvideoplayer';
    // Before the web's own video player (1): it plays everything as it is
    priority = 0;
    isLocalPlayer = true;

    #options = null;
    #src = null;
    #position = 0;
    #duration = 0;
    #buffered = 0;
    #paused = true;
    #started = false;
    #rate = 1;
    #aspect = 'auto';
    #volume = 100;
    #muted = false;
    #profile = null;

    constructor() {
        window.__cosmicNativeVideo = (event) => this.#onEvent(event);
        if (!document.getElementById('appVideoPlayerStyle')) {
            const style = document.createElement('style');
            style.id = 'appVideoPlayerStyle';
            style.textContent = STYLE;
            document.head.appendChild(style);
        }
    }

    /** Only in the TV app with the bridge (a newer app), and for videos of the server. */
    static isAvailable() {
        return typeof native()?.play === 'function';
    }

    canPlayMediaType(mediaType) {
        return AppVideoPlayer.isAvailable() && (mediaType || '').toLowerCase() === 'video';
    }

    canPlayItem(item, playOptions) {
        return AppVideoPlayer.isAvailable() && playOptions?.fullscreen !== false && !playbackManager.syncPlayEnabled;
    }

    supportsPlayMethod() {
        return true;
    }

    getDeviceProfile() {
        if (!this.#profile) {
            try {
                this.#profile = JSON.parse(native().getDeviceProfile());
            } catch (err) {
                console.error('[appVideoPlayer] the app gave no device profile', err);
                return Promise.reject(err);
            }
        }
        return Promise.resolve(this.#profile);
    }

    // The tracks are chosen in the player (direct play): the subtitles only need the file
    get useFullSubtitleUrls() {
        return true;
    }

    async play(options) {
        this.#options = options;
        this.#src = options.url;
        this.#started = false;
        this.#position = (options.playerStartPositionTicks || 0) / 10000;
        this.#duration = (options.mediaSource?.RunTimeTicks || 0) / 10000;
        this.#paused = false;
        this.#rate = 1;
        if (options.fullscreen) {
            showPoster(options.backdropUrl);
            loading.show();
        }
        document.documentElement.classList.add(ACTIVE_CLASS);

        const mediaSource = options.mediaSource || {};
        const streams = mediaSource.MediaStreams || [];
        const externalSubtitles = streams
            .filter(s => s.Type === 'Subtitle' && s.DeliveryMethod === 'External' && s.DeliveryUrl)
            .map(s => ({
                id: String(s.Index),
                url: playbackManager.getSubtitleUrl(s, options.item.ServerId),
                mimeType: SUBTITLE_MIME[(s.Codec || '').toLowerCase()] || '',
                language: s.Language || '',
                label: s.DisplayTitle || ''
            }));

        native().play(JSON.stringify({
            url: options.url,
            hls: (options.mimeType || '').toLowerCase().includes('mpegurl') || /\.m3u8/i.test(options.url || ''),
            startMs: Math.round(this.#position),
            audio: this.#trackRef(mediaSource, mediaSource.DefaultAudioStreamIndex),
            subtitle: this.#trackRef(mediaSource, mediaSource.DefaultSubtitleStreamIndex),
            externalSubtitles
        }));
        native().setAspectRatio(this.#aspect);
    }

    /** A stream for the app: its place among the embedded streams, or the id of an external subtitle. */
    #trackRef(mediaSource, index) {
        if (index == null || index < 0) return null;
        const streams = mediaSource?.MediaStreams || [];
        const stream = streams.find(s => s.Index === index);
        if (!stream) return null;
        if (stream.Type === 'Subtitle' && stream.DeliveryMethod === 'External') return { externalId: String(index) };
        if (stream.Type === 'Subtitle' && stream.DeliveryMethod === 'Encode') return null;
        const embedded = streams.filter(s => !s.IsExternal).sort((a, b) => a.Index - b.Index);
        return {
            position: embedded.indexOf(stream),
            positionOfType: embedded.filter(s => s.Type === stream.Type).indexOf(stream)
        };
    }

    #onEvent(event) {
        if (!event || !this.#src) return;
        switch (event.type) {
            case 'state':
                this.#onState(event);
                break;
            case 'ended':
                this.#ended();
                break;
            case 'error':
                console.error(`[appVideoPlayer] playback failed: ${event.code} ${event.message}`);
                loading.hide();
                hidePoster(true);
                Events.trigger(this, 'error', [{
                    type: /NETWORK|HTTP|IO_/.test(event.code || '') ? MediaError.NETWORK_ERROR : MediaError.MEDIA_DECODE_ERROR
                }]);
                break;
            default:
                break;
        }
    }

    #onState(state) {
        this.#position = state.position;
        if (state.duration > 0) this.#duration = state.duration;
        this.#buffered = state.buffered || 0;

        if (state.playing && !this.#started) {
            this.#started = true;
            loading.hide();
            if (this.#options?.fullscreen) {
                // The picture goes once the player's screen is in front
                Promise.resolve(appRouter.showVideoOsd()).finally(() => hidePoster());
            } else {
                hidePoster();
            }
            Events.trigger(this, 'playing');
        }

        if (state.paused !== this.#paused) {
            this.#paused = state.paused;
            Events.trigger(this, state.paused ? 'pause' : 'unpause');
        }

        if (this.#started) Events.trigger(this, 'timeupdate');
    }

    /** The end of the video (or a stop): the web goes on to the next one or leaves its player. */
    #ended() {
        hidePoster(true);
        const src = this.#src;
        this.#src = null;
        this.#options = null;
        Events.trigger(this, 'stopped', [{ src }]);
    }

    currentSrc() {
        return this.#src;
    }

    stop(destroyPlayer) {
        if (this.#src) {
            native().pause();
            this.#ended();
        }
        if (destroyPlayer) this.destroy();
        return Promise.resolve();
    }

    destroy() {
        document.documentElement.classList.remove(ACTIVE_CLASS);
        loading.hide();
        hidePoster(true);
        native()?.stop();
    }

    currentTime(ms) {
        if (ms != null) {
            this.#position = ms;
            native().seek(Math.round(ms));
            return;
        }
        return this.#position;
    }

    duration() {
        return this.#duration || null;
    }

    seekable() {
        return this.#duration > 0;
    }

    getBufferedRanges() {
        return this.#buffered > 0 ? [{ start: 0, end: this.#buffered * 10000 }] : [];
    }

    pause() {
        native().pause();
    }

    resume() {
        this.unpause();
    }

    unpause() {
        native().resume();
    }

    paused() {
        return this.#paused;
    }

    canSetAudioStreamIndex() {
        return true;
    }

    setAudioStreamIndex(index) {
        const ref = this.#trackRef(this.#options?.mediaSource, index);
        if (ref) native().setAudioTrack(JSON.stringify(ref));
    }

    setSubtitleStreamIndex(index) {
        const ref = this.#trackRef(this.#options?.mediaSource, index);
        native().setSubtitleTrack(ref ? JSON.stringify(ref) : '');
    }

    setSecondarySubtitleStreamIndex() {
        // One subtitle at a time in the TV's player
    }

    supports(feature) {
        return feature === 'PlaybackRate' || feature === 'SetAspectRatio';
    }

    setPlaybackRate(value) {
        this.#rate = value;
        native().setSpeed(value);
    }

    getPlaybackRate() {
        return this.#rate;
    }

    getSupportedPlaybackRates() {
        return [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(id => ({ name: `${id}x`, id }));
    }

    setAspectRatio(value) {
        this.#aspect = value;
        native()?.setAspectRatio(value);
    }

    getAspectRatio() {
        return this.#aspect;
    }

    getSupportedAspectRatios() {
        return [
            { name: 'Auto', id: 'auto' },
            { name: 'Cover', id: 'cover' },
            { name: 'Fill', id: 'fill' }
        ];
    }

    setVolume(value) {
        this.#volume = value;
        if (!this.#muted) native().setVolume(Math.round(value));
        Events.trigger(this, 'volumechange');
    }

    getVolume() {
        return this.#volume;
    }

    volumeUp() {
        this.setVolume(Math.min(this.#volume + 2, 100));
    }

    volumeDown() {
        this.setVolume(Math.max(this.#volume - 2, 0));
    }

    setMute(mute) {
        this.#muted = mute;
        native().setVolume(mute ? 0 : Math.round(this.#volume));
        Events.trigger(this, 'volumechange');
    }

    isMuted() {
        return this.#muted;
    }

    getStats() {
        return Promise.resolve({ categories: [] });
    }
}

export default AppVideoPlayer;
