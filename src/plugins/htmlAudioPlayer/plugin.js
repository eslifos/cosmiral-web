import { AppFeature } from 'constants/appFeature';
import { PluginType } from 'constants/pluginType';
import { MediaError } from 'types/mediaError';

import browser from '../../scripts/browser';
import { appHost } from '../../components/apphost';
import { appRouter } from '../../components/router/appRouter';
import * as htmlMediaHelper from '../../components/htmlMediaHelper';
import profileBuilder from '../../scripts/browserDeviceProfile';
import { getTransitions, normalizationFor, playsWithoutGap } from '../../scripts/musicTransitions';
import { getIncludeCorsCredentials } from '../../scripts/settings/webSettings';
import Events from '../../utils/events.ts';

function getDefaultProfile() {
    return profileBuilder({});
}

/** How long the sound takes to go down when the song is changed, so the cut does not click. */
const SONG_OUT_SECONDS = 0.09;
/** How long the next song takes to reach its level. */
const SONG_IN_SECONDS = 0.14;
/** How long a difference of level between two songs takes to settle. */
const LEVEL_SECONDS = 0.05;
const SILENT_GAIN = 0.0001;
/** How long the player takes over from the bridge (the next song already sounding), so the change is not heard. */
const HANDOVER_SECONDS = 0.12;
/** The player starts the next song this much ahead of the bridge: it takes a moment to load. */
const BRIDGE_LEAD_SECONDS = 0.3;
/** Close enough to the bridge to take over without moving. */
const ALIGNED_SECONDS = 0.04;
/** The longest the bridge plays alone (the player could not start the next song). */
const BRIDGE_MAX_MS = 20000;
/**
 * A song asked to play takes about this long to sound (measured: 0.12 to 0.14 s in Chrome, desktop and Android): the
 * bridge starts this much before the end, so the next song sounds as this one stops instead of after a gap.
 */
const BRIDGE_EARLY_SECONDS = 0.13;
/** Close to the end, a timer (finer than "timeupdate", every quarter of a second) starts the bridge. */
const BRIDGE_SCHEDULE_SECONDS = 1.5;

/** The normalization of a song in the queue: "Auto" is by album with its album and by song in a mix. */
async function queueNormalization(setting, item) {
    if (setting !== 'Auto') return setting;
    const { playbackManager } = await import('../../components/playback/playbackmanager');
    const queue = playbackManager._playQueueManager?.getPlaylist() ?? [];
    const id = item.PlaylistItemId ?? item.Id;
    return normalizationFor(setting, queue, queue.findIndex(q => (q.PlaylistItemId ?? q.Id) === id));
}

/** The gain of a song (in dB) for a normalization, or null without one. */
function normalizationDb(mode, item, mediaSource) {
    if (mode === 'TrackGain') return item.NormalizationGain ?? mediaSource.albumNormalizationGain;
    if (mode === 'AlbumGain') return mediaSource.albumNormalizationGain ?? item.NormalizationGain;
    return null;
}

let fadeTimeout;
function fade(instance, elem, startingVolume) {
    instance._isFadingOut = true;

    // Need to record the starting volume on each pass rather than querying elem.volume
    // This is due to iOS safari not allowing volume changes and always returning the system volume value
    const newVolume = Math.max(0, startingVolume - 0.15);
    console.debug('fading volume to ' + newVolume);
    elem.volume = newVolume;

    if (newVolume <= 0) {
        instance._isFadingOut = false;
        return Promise.resolve();
    }

    return new Promise(function (resolve, reject) {
        cancelFadeTimeout();
        fadeTimeout = setTimeout(function () {
            fade(instance, elem, newVolume).then(resolve, reject);
        }, 100);
    });
}

function cancelFadeTimeout() {
    const timeout = fadeTimeout;
    if (timeout) {
        clearTimeout(timeout);
        fadeTimeout = null;
    }
}

function supportsFade() {
    // Not working on tizen.
    // We could possibly enable on other tv's, but all smart tv browsers tend to be pretty primitive
    return !browser.tv;
}

function requireHlsPlayer(callback) {
    import('hls.js/dist/hls.js').then(({ default: hls }) => {
        hls.DefaultConfig.lowLatencyMode = false;
        hls.DefaultConfig.backBufferLength = Infinity;
        hls.DefaultConfig.liveBackBufferLength = 90;
        window.Hls = hls;
        callback();
    });
}

/**
 * The sound of the music goes through this context (normalization, equalizer, visualizer). "playback" gives it the
 * larger buffers meant for music: with the default ones (for games, 10 ms) a phone that is busy for a moment runs out
 * of sound, and it is heard as clicks, jumps and a dirty sound.
 */
function createMusicContext(AudioContext) {
    try {
        return new AudioContext({ latencyHint: 'playback' });
    } catch {
        // Old browsers take no options
        return new AudioContext();
    }
}

function enableHlsPlayer(url, item, mediaSource, mediaType) {
    if (!htmlMediaHelper.enableHlsJsPlayer(mediaSource.RunTimeTicks, mediaType)) {
        return Promise.reject();
    }

    if (url.indexOf('.m3u8') !== -1) {
        return Promise.resolve();
    }

    // issue head request to get content type
    return new Promise(function (resolve, reject) {
        import('../../utils/fetch').then((fetchHelper) => {
            fetchHelper.ajax({
                url: url,
                type: 'HEAD'
            }).then(function (response) {
                const contentType = (response.headers.get('Content-Type') || '').toLowerCase();
                if (contentType === 'application/vnd.apple.mpegurl' || contentType === 'application/x-mpegurl') {
                    resolve();
                } else {
                    reject();
                }
            }, reject);
        });
    });
}

class HtmlAudioPlayer {
    constructor() {
        const self = this;

        self.name = 'Html Audio Player';
        self.type = PluginType.MediaPlayer;
        self.id = 'htmlaudioplayer';

        // Let any players created by plugins take priority
        self.priority = 1;

        self.play = function (options) {
            self._started = false;
            self._timeUpdated = false;
            self._currentTime = null;

            const elem = createMediaElement();

            return setCurrentSrc(elem, options);
        };

        function setCurrentSrc(elem, options) {
            unBindEvents(elem);
            bindEvents(elem);

            let val = options.url;
            console.debug('playing url: ' + val);
            // A live station (an address, not a song of the server) comes without a media source
            const mediaSource = options.mediaSource ?? {};
            import('../../scripts/settings/userSettings').then(async (userSettings) => {
                if (browser.iOS) {
                    // createMediaElementSource breaks playbackRate and pitch on iOS WebKit
                    return;
                }

                const mode = await queueNormalization(userSettings.selectAudioNormalization(), options.item);
                const normalizationGain = normalizationDb(mode, options.item, mediaSource);
                if (mode !== 'TrackGain' && mode !== 'AlbumGain') {
                    console.debug('normalization disabled');
                    self.normalizationGain = 1;
                    if (self.gainNode && !self._gainLowered) rampGain(restingGain(elem), LEVEL_SECONDS);
                    return;
                }

                if (!self.gainNode) {
                    addGainElement(elem);
                    if (!self.gainNode) return;
                }

                self.normalizationGain = normalizationGain ? Math.pow(10, normalizationGain / 20) : 1;
                // While the song changes the level is restored when the next one really sounds
                if (!self._gainLowered) rampGain(restingGain(elem), LEVEL_SECONDS);
                console.debug('gain: ' + self.normalizationGain);
            }).catch((err) => {
                console.error('Failed to add/change gainNode', err);
            });

            // Convert to seconds
            const seconds = (options.playerStartPositionTicks || 0) / 10000000;
            if (seconds) {
                val += '#t=' + seconds;
            }

            htmlMediaHelper.destroyHlsPlayer(self);

            self._currentPlayOptions = options;

            // Asked about while the previous song ended: the server is not asked again
            const knownRoute = self._nextRoute?.url === val ? self._nextRoute : null;
            self._nextRoute = null;
            if (!knownRoute) releaseNextSong();

            // The bridge already plays this song: the player starts it silent where the bridge is, and takes over
            // when it sounds (onPlaying). Another song was chosen meanwhile: the bridge stops. The song is known by
            // its id, as the server gives each playback its own address.
            if (self._bridge && (self._bridge.itemId !== options.item.Id || seconds)) stopBridge();
            if (self._bridge) {
                val += '#t=' + (self._bridge.elem.currentTime + BRIDGE_LEAD_SECONDS).toFixed(2);
                self._gainLowered = true;
                rampGain(SILENT_GAIN, 0.01);
            }

            const crossOrigin = htmlMediaHelper.getCrossOriginValue(mediaSource);
            if (crossOrigin) {
                elem.crossOrigin = crossOrigin;
            }

            // This avoids the AudioContext being suspended when Safari is put into background
            if ('audioSession' in navigator) {
                navigator.audioSession.type = 'playback';
            }

            // If the answer is still on its way, this waits for that same answer. A live station is a continuous sound,
            // never HLS (the server leaves those stations out)
            let route;
            if (knownRoute) route = knownRoute.check;
            else if (options.mediaSource) route = enableHlsPlayer(val, options.item, mediaSource, 'Audio');
            else route = Promise.reject();

            return route.then(function () {
                return new Promise(function (resolve, reject) {
                    requireHlsPlayer(async () => {
                        const includeCorsCredentials = await getIncludeCorsCredentials();

                        const hls = new Hls({
                            manifestLoadingTimeOut: 20000,
                            // Its worker as a file (copied by the build): the one hls.js builds breaks once minified
                            workerPath: `${appRouter.baseUrl()}/libraries/hls.worker.js`,
                            xhrSetup: function (xhr) {
                                xhr.withCredentials = includeCorsCredentials;
                            }
                        });
                        hls.loadSource(val);
                        hls.attachMedia(elem);

                        htmlMediaHelper.bindEventsToHlsPlayer(self, hls, elem, onError, resolve, reject);

                        self._hlsPlayer = hls;

                        self._currentSrc = val;
                    });
                });
            }, async () => {
                elem.autoplay = true;

                const includeCorsCredentials = await getIncludeCorsCredentials();
                if (includeCorsCredentials) {
                    // Safari will not send cookies without this
                    elem.crossOrigin = 'use-credentials';
                }

                return htmlMediaHelper.applySrc(elem, val, options).then(function () {
                    self._currentSrc = val;

                    return htmlMediaHelper.playWithPromise(elem, onError);
                });
            });
        }

        /** Stops loading the song that was coming, when it already plays or it is no longer the next one. */
        function releaseNextSong() {
            clearTimeout(self._bridgeTimer);
            self._bridgeTimer = 0;
            const next = self._nextSong;
            self._nextSong = null;
            if (next) {
                next.removeAttribute('src');
                next.load();
            }
        }

        /** Starts loading the next song in the background, without playing it. */
        self.preloadNext = async function (streamInfo) {
            const url = streamInfo.url;
            if (!url || self._nextRoute?.url === url) return;
            releaseNextSong();
            const route = { url, check: enableHlsPlayer(url, streamInfo.item, streamInfo.mediaSource, 'Audio') };
            self._nextRoute = route;
            try {
                await route.check;
                return;
            } catch {
                // Plays as a plain file: it can be loaded ahead
            }
            if (self._nextRoute !== route) return;

            const includeCorsCredentials = await getIncludeCorsCredentials();
            if (self._nextRoute !== route) return;
            const next = new Audio();
            next.preload = 'auto';
            next.muted = true;
            next.crossOrigin = includeCorsCredentials ? 'use-credentials' : htmlMediaHelper.getCrossOriginValue(streamInfo.mediaSource);
            next.src = url;
            self._nextSong = next;
            self._nextSongItemId = streamInfo.item.Id;
            self._nextSongItem = streamInfo.item;
            // Its level, for when it sounds in place of the player (the bridge)
            self._nextSongLevel = 1;
            try {
                const userSettings = await import('../../scripts/settings/userSettings');
                const mode = await queueNormalization(userSettings.selectAudioNormalization(), streamInfo.item);
                const db = normalizationDb(mode, streamInfo.item, streamInfo.mediaSource);
                if (self._nextSong === next && db) self._nextSongLevel = Math.min(1, Math.pow(10, db / 20));
            } catch {
                // its normal level
            }
        };

        /**
         * No gap between songs: the next song, loading ahead, sounds from the instant this one ends, in its own
         * element (the bridge), while the player asks for it and loads it. Not when transitions are off, nor on
         * iPhone and iPad, where the sound of the player cannot be lowered for the change.
         */
        function startBridge(ended) {
            const next = self._nextSong;
            if (!next || browser.iOS || !playsWithoutGap(getTransitions())) return;
            // The player is lowered while it catches up with the bridge: its gain is made now if nothing made it before
            // (normalization off and no equalizer)
            if (!self.gainNode) {
                addGainElement(ended);
                self.audioContext?.resume().catch(() => undefined);
            }
            // Phones and TVs load only the beginning of a song that does not play (its metadata): it is enough, the
            // rest comes as it plays, much sooner than the player asking for the song again
            if (!self.gainNode || next.readyState < 1) return;
            self._nextSong = null;
            // As loud as the song sounds through the processing: its normalization and the lowering of the equalizer
            next.volume = Math.min(1, ended.volume * (self._nextSongLevel ?? 1) * (self.eqLevel ?? 1));
            next.muted = ended.muted;
            const bridge = { itemId: self._nextSongItemId, elem: next, timer: 0, fade: 0, handing: false, paused: false };
            self._bridge = bridge;
            bridge.timer = setTimeout(function () {
                if (self._bridge === bridge) stopBridge();
            }, BRIDGE_MAX_MS);
            next.play().catch(function () {
                if (self._bridge === bridge) stopBridge();
            });
            // The screens show the song that sounds now, before the player has asked for it
            Events.trigger(self, 'bridgestart', [self._nextSongItem]);
        }

        function stopBridge() {
            const bridge = self._bridge;
            self._bridge = null;
            if (!bridge) return;
            clearTimeout(bridge.timer);
            clearInterval(bridge.fade);
            bridge.elem.pause();
            bridge.elem.removeAttribute('src');
            bridge.elem.load();
            Events.trigger(self, 'bridgeend');
        }

        /**
         * The player sounds the song the bridge plays: it goes to the same moment (still silent), then comes up
         * while the bridge fades out.
         */
        function handOver(elem) {
            const bridge = self._bridge;
            if (bridge.handing) return;
            bridge.handing = true;
            const finish = function () {
                if (self._bridge !== bridge) return;
                // Paused while the bridge played: the player stays paused at that moment
                if (bridge.paused) {
                    elem.pause();
                    stopBridge();
                    self._gainLowered = false;
                    rampGain(restingGain(elem), LEVEL_SECONDS);
                    return;
                }
                self._gainLowered = false;
                rampGain(restingGain(elem), HANDOVER_SECONDS);
                const from = bridge.elem.volume;
                const started = performance.now();
                bridge.fade = setInterval(function () {
                    const left = 1 - ((performance.now() - started) / (HANDOVER_SECONDS * 1000));
                    if (left <= 0) stopBridge();
                    else bridge.elem.volume = from * left;
                }, 20);
            };
            if (bridge.elem.ended || Math.abs(bridge.elem.currentTime - elem.currentTime) < ALIGNED_SECONDS) {
                finish();
                return;
            }
            let limit = 0;
            const aligned = function () {
                clearTimeout(limit);
                elem.removeEventListener('seeked', aligned);
                finish();
            };
            limit = setTimeout(aligned, 1500);
            elem.addEventListener('seeked', aligned);
            elem.currentTime = bridge.elem.currentTime + 0.03;
        }

        /** Moves the level gradually: an instant change is heard as a jump. */
        function rampGain(value, seconds) {
            const gain = self.gainNode?.gain;
            if (!gain || !self.audioContext) return;
            const now = self.audioContext.currentTime;
            gain.cancelScheduledValues(now);
            gain.setValueAtTime(gain.value, now);
            gain.linearRampToValueAtTime(value, now + seconds);
        }

        // Gain value is absolute in Safari: it includes the volume of the slider
        function restingGain(elem) {
            const level = self.normalizationGain || 1;
            return browser.safari ? level * elem.volume : level;
        }

        /** Lowers the sound before a song is cut; false when this device does not process the sound. */
        function lowerForChange(elem) {
            if (self._songLeaving) return true;
            if (!self.gainNode || self.audioContext?.state !== 'running' || elem.paused) return false;
            self._gainLowered = true;
            rampGain(SILENT_GAIN, SONG_OUT_SECONDS);
            return true;
        }

        function bindEvents(elem) {
            elem.addEventListener('timeupdate', onTimeUpdate);
            elem.addEventListener('ended', onEnded);
            elem.addEventListener('volumechange', onVolumeChange);
            elem.addEventListener('pause', onPause);
            elem.addEventListener('playing', onPlaying);
            elem.addEventListener('play', onPlay);
            elem.addEventListener('waiting', onWaiting);
        }

        function unBindEvents(elem) {
            elem.removeEventListener('timeupdate', onTimeUpdate);
            elem.removeEventListener('ended', onEnded);
            elem.removeEventListener('volumechange', onVolumeChange);
            elem.removeEventListener('pause', onPause);
            elem.removeEventListener('playing', onPlaying);
            elem.removeEventListener('play', onPlay);
            elem.removeEventListener('waiting', onWaiting);
            elem.removeEventListener('error', onError); // bound in htmlMediaHelper
        }

        self.stop = function (destroyPlayer) {
            cancelFadeTimeout();
            // Stopping (not going on to the next song) ends the bridge too
            if (destroyPlayer) stopBridge();

            const elem = self._mediaElement;
            const src = self._currentSrc;

            if (elem && src) {
                if (!destroyPlayer || !supportsFade()) {
                    const finish = () => {
                        if (self._currentSrc !== src) return;
                        elem.pause();

                        htmlMediaHelper.onEndedInternal(self, elem, onError);

                        if (destroyPlayer) {
                            self.destroy();
                        }
                    };

                    if (destroyPlayer || !lowerForChange(elem)) {
                        finish();
                        return Promise.resolve();
                    }

                    self._songLeaving ||= new Promise(function (resolve) {
                        setTimeout(function () {
                            self._songLeaving = null;
                            finish();
                            resolve();
                        }, SONG_OUT_SECONDS * 1000);
                    });
                    return self._songLeaving;
                }

                const originalVolume = elem.volume;

                return fade(self, elem, elem.volume).then(function () {
                    elem.pause();
                    elem.volume = originalVolume;

                    htmlMediaHelper.onEndedInternal(self, elem, onError);

                    if (destroyPlayer) {
                        self.destroy();
                    }
                });
            }
            return Promise.resolve();
        };

        self.destroy = function () {
            self._nextRoute = null;
            releaseNextSong();
            stopBridge();
            unBindEvents(self._mediaElement);
            htmlMediaHelper.resetSrc(self._mediaElement);
        };

        function createMediaElement() {
            let elem = self._mediaElement;

            if (elem) {
                return elem;
            }

            elem = document.querySelector('.mediaPlayerAudio');

            if (!elem) {
                elem = document.createElement('audio');
                elem.classList.add('mediaPlayerAudio');
                elem.classList.add('hide');

                document.body.appendChild(elem);
            }

            // TODO: Move volume control to PlaybackManager. Player should just be a wrapper that translates commands into API calls.
            if (!appHost.supports(AppFeature.PhysicalVolumeControl)) {
                elem.volume = htmlMediaHelper.getSavedVolume();
            }

            self._mediaElement = elem;

            return elem;
        }

        function addGainElement(elem) {
            try {
                const AudioContext = window.AudioContext || window.webkitAudioContext; /* eslint-disable-line compat/compat */

                const audioCtx = createMusicContext(AudioContext);
                const source = audioCtx.createMediaElementSource(elem);

                const gainNode = audioCtx.createGain();

                source.connect(gainNode);
                gainNode.connect(audioCtx.destination);

                self.gainNode = gainNode;
                self.audioContext = audioCtx;
                self.sourceNode = source;
            } catch (e) {
                console.error('Web Audio API is not supported in this browser', e);
            }
        }

        // The equalizer and the DJ mix of the player go between the source and the gain
        self.getAudioGraph = function () {
            const elem = self._mediaElement;
            if (browser.iOS || !elem) return null;
            if (!self.gainNode) addGainElement(elem);
            if (!self.gainNode || !self.sourceNode) return null;
            if (!self.normalizationGain) self.normalizationGain = 1;
            if (browser.safari) self.gainNode.gain.value = elem.volume * self.normalizationGain;
            return { context: self.audioContext, source: self.sourceNode, gain: self.gainNode };
        };

        function onEnded() {
            startBridge(this);
            htmlMediaHelper.onEndedInternal(self, this, onError);
        }

        /**
         * Near the end of a song with the next one loaded, the bridge is started a moment before the end (see
         * BRIDGE_EARLY_SECONDS). The timer checks again when it fires: paused, moved back or another song, it waits.
         */
        function scheduleBridge(elem) {
            if (!self._nextSong || self._bridge || self._bridgeTimer || elem.paused || !Number.isFinite(elem.duration)) return;
            const left = (elem.duration - elem.currentTime) / (elem.playbackRate || 1);
            if (left <= 0 || left > BRIDGE_SCHEDULE_SECONDS) return;
            self._bridgeTimer = setTimeout(function () {
                self._bridgeTimer = 0;
                const now = (elem.duration - elem.currentTime) / (elem.playbackRate || 1);
                if (self._mediaElement === elem && !elem.paused && now <= BRIDGE_EARLY_SECONDS + 0.05) startBridge(elem);
            }, Math.max(0, (left - BRIDGE_EARLY_SECONDS) * 1000));
        }

        function onTimeUpdate() {
            scheduleBridge(this);
            // Get the player position + the transcoding offset
            const time = this.currentTime;

            // Don't trigger events after user stop
            if (!self._isFadingOut) {
                self._currentTime = time;
                Events.trigger(self, 'timeupdate');
            }
        }

        function onVolumeChange() {
            if (!self._isFadingOut) {
                htmlMediaHelper.saveVolume(this.volume);
                if (browser.safari && self.gainNode) {
                    self.gainNode.gain.value = this.volume * self.normalizationGain;
                }
                Events.trigger(self, 'volumechange');
            }
        }

        function onPlaying(e) {
            if (self._bridge) {
                handOver(this);
            } else if (self._gainLowered) {
                self._gainLowered = false;
                rampGain(restingGain(this), SONG_IN_SECONDS);
            }

            if (!self._started) {
                self._started = true;
                this.removeAttribute('controls');
                releaseNextSong();

                htmlMediaHelper.seekOnPlaybackStart(self, e.target, self._currentPlayOptions.playerStartPositionTicks);
            }
            Events.trigger(self, 'playing');
        }

        function onPlay() {
            Events.trigger(self, 'unpause');
        }

        function onPause() {
            Events.trigger(self, 'pause');
        }

        function onWaiting() {
            Events.trigger(self, 'waiting');
        }

        function onError() {
            const errorCode = this.error ? (this.error.code || 0) : 0;
            const errorMessage = this.error ? (this.error.message || '') : '';
            console.error('media element error: ' + errorCode.toString() + ' ' + errorMessage);

            let type;

            switch (errorCode) {
                case 1:
                    // MEDIA_ERR_ABORTED
                    // This will trigger when changing media while something is playing
                    return;
                case 2:
                    // MEDIA_ERR_NETWORK
                    type = MediaError.NETWORK_ERROR;
                    break;
                case 3:
                    // MEDIA_ERR_DECODE
                    if (self._hlsPlayer) {
                        htmlMediaHelper.handleHlsJsMediaError(self);
                        return;
                    } else {
                        type = MediaError.MEDIA_DECODE_ERROR;
                    }
                    break;
                case 4:
                    // MEDIA_ERR_SRC_NOT_SUPPORTED
                    type = MediaError.MEDIA_NOT_SUPPORTED;
                    break;
                default:
                    // seeing cases where Edge is firing error events with no error code
                    // example is start playing something, then immediately change src to something else
                    return;
            }

            htmlMediaHelper.onErrorInternal(self, type);
        }
    }

    currentSrc() {
        return this._currentSrc;
    }

    canPlayMediaType(mediaType) {
        return (mediaType || '').toLowerCase() === 'audio';
    }

    /** An address that is not a song of the server: a live station, which the server lets through. */
    canPlayUrl(url) {
        return /^https?:\/\//i.test(url || '');
    }

    getDeviceProfile(item) {
        if (appHost.getDeviceProfile) {
            return appHost.getDeviceProfile(item);
        }

        return getDefaultProfile();
    }

    toggleAirPlay() {
        return this.setAirPlayEnabled(!this.isAirPlayEnabled());
    }

    // Save this for when playback stops, because querying the time at that point might return 0
    currentTime(val) {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            if (val != null) {
                mediaElement.currentTime = val / 1000;
                // The bridge goes there too: the player takes over from where the bridge is
                if (this._bridge) this._bridge.elem.currentTime = val / 1000;
                return;
            }

            // While the bridge sounds the song, the time is where it is (the player is still catching up, silent)
            if (this._bridge && !this._bridge.elem.ended) {
                return this._bridge.elem.currentTime * 1000;
            }

            const currentTime = this._currentTime;
            if (currentTime) {
                return currentTime * 1000;
            }

            return (mediaElement.currentTime || 0) * 1000;
        }
    }

    duration() {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            const duration = mediaElement.duration;
            if (htmlMediaHelper.isValidDuration(duration)) {
                return duration * 1000;
            }
        }

        return null;
    }

    seekable() {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            const seekable = mediaElement.seekable;
            if (seekable?.length) {
                let start = seekable.start(0);
                let end = seekable.end(0);

                if (!htmlMediaHelper.isValidDuration(start)) {
                    start = 0;
                }
                if (!htmlMediaHelper.isValidDuration(end)) {
                    end = 0;
                }

                return (end - start) > 0;
            }

            return false;
        }
    }

    getBufferedRanges() {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            return htmlMediaHelper.getBufferedRanges(this, mediaElement);
        }

        return [];
    }

    pause() {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            mediaElement.pause();
        }
        // Paused while the next song sounds in the bridge: it is paused too, and the player stays paused there
        if (this._bridge) {
            this._bridge.paused = true;
            this._bridge.elem.pause();
        }
    }

    // This is a retry after error
    resume() {
        this.unpause();
    }

    unpause() {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            mediaElement.play();
        }
        if (this._bridge?.paused) {
            this._bridge.paused = false;
            this._bridge.elem.play().catch(() => undefined);
        }
    }

    paused() {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            return mediaElement.paused;
        }

        return false;
    }

    setPlaybackRate(value) {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            mediaElement.playbackRate = value;
        }
    }

    getPlaybackRate() {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            return mediaElement.playbackRate;
        }
        return null;
    }

    setVolume(val) {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            mediaElement.volume = Math.pow(val / 100, 3);
        }
    }

    getVolume() {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            return Math.min(Math.round(Math.pow(mediaElement.volume, 1 / 3) * 100), 100);
        }
    }

    volumeUp() {
        this.setVolume(Math.min(this.getVolume() + 2, 100));
    }

    volumeDown() {
        this.setVolume(Math.max(this.getVolume() - 2, 0));
    }

    setMute(mute) {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            mediaElement.muted = mute;
        }
    }

    isMuted() {
        const mediaElement = this._mediaElement;
        if (mediaElement) {
            return mediaElement.muted;
        }
        return false;
    }

    isAirPlayEnabled() {
        if (document.AirPlayEnabled) {
            return !!document.AirplayElement;
        }
        return false;
    }

    setAirPlayEnabled(isEnabled) {
        const mediaElement = this._mediaElement;

        if (mediaElement) {
            if (document.AirPlayEnabled) {
                if (isEnabled) {
                    mediaElement.requestAirPlay().catch(function(err) {
                        console.error('Error requesting AirPlay', err);
                    });
                } else {
                    document.exitAirPLay().catch(function(err) {
                        console.error('Error exiting AirPlay', err);
                    });
                }
            } else {
                mediaElement.webkitShowPlaybackTargetPicker();
            }
        }
    }

    supports(feature) {
        if (!supportedFeatures) {
            supportedFeatures = getSupportedFeatures();
        }

        return supportedFeatures.indexOf(feature) !== -1;
    }
}

let supportedFeatures;

function getSupportedFeatures() {
    const list = [];
    const audio = document.createElement('audio');

    if (typeof audio.playbackRate === 'number') {
        list.push('PlaybackRate');
    }

    if (browser.safari) {
        list.push('AirPlay');
    }

    return list;
}

export default HtmlAudioPlayer;
