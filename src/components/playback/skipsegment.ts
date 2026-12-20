import { PlaybackManager } from './playbackmanager';
import { TICKS_PER_MILLISECOND, TICKS_PER_SECOND } from 'constants/time';
import type { MediaSegmentDto } from '@jellyfin/sdk/lib/generated-client/models/media-segment-dto';
import type { PlaybackStopInfo } from 'types/playbackStopInfo';
import { PlaybackSubscriber } from 'apps/legacy/features/playback/utils/playbackSubscriber';
import { isInSegment } from 'apps/legacy/features/playback/utils/mediaSegments';
import { autoSkipCountdown, isFinalCredits, nextUpTiming, skipButtonSeconds } from 'apps/legacy/features/playback/utils/skipSettings';
import Events, { type Event } from 'utils/events';
import { EventType } from 'constants/eventType';
import './skipbutton.scss';
import dom from 'utils/dom';
import globalize from 'lib/globalize';
import * as userSettings from 'scripts/settings/userSettings';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';

interface ShowOptions {
    animate?: boolean;
    keep?: boolean;
    focus?: boolean;
}

/** How long the notice of a segment skipped by itself stays. */
const NOTICE_MS = 6000;

const RING = 2 * Math.PI * 15;

const segmentKey = (segment: MediaSegmentDto) => `${segment.Id ?? ''}:${segment.StartTicks ?? ''}`;

const ICONS: Record<string, string> = {
    Intro: 'fast_forward',
    Recap: 'fast_forward',
    Preview: 'fast_forward',
    Commercial: 'fast_forward',
    Outro: 'skip_next'
};

const typeOf = (segment: MediaSegmentDto) => (segment.Type && ICONS[segment.Type] ? segment.Type : 'Intro');

/** "Saltar introducción", "Saltar créditos"… */
export const skipLabel = (segment: MediaSegmentDto) => globalize.translate(`SkipSegment.${typeOf(segment)}`);

/** Distance from the bottom that leaves the button over the controls of the player (their height changes with the screen). */
function placeAboveControls() {
    const controls = document.querySelector('.videoOsdBottom');
    const top = controls?.getBoundingClientRect().top;
    const offset = top && top > 0 && top < window.innerHeight ? Math.round(window.innerHeight - top + 16) : null;
    document.documentElement.style.setProperty('--skip-osd-offset', offset ? `${offset}px` : '14rem');
}

function onHideComplete(this: HTMLButtonElement) {
    if (this) {
        // Handle focus after the hide transition completes
        if (document.activeElement === this) {
            this.blur();
            const pauseButton = document.querySelector('.btnPause');
            if (pauseButton && focusManager.isCurrentlyFocusable(pauseButton)) {
                focusManager.focus(pauseButton);
            }
        }

        this.classList.add('hide');
    }
}

class SkipSegment extends PlaybackSubscriber {
    private skipElement: HTMLButtonElement | null;
    private containerElement: HTMLElement | null = null;
    private noticeElement: HTMLElement | null = null;
    private currentSegment: MediaSegmentDto | null | undefined;
    private hideTimeout: ReturnType<typeof setTimeout> | null | undefined;
    private noticeTimeout: ReturnType<typeof setTimeout> | null = null;
    private animationFrame: number | null = null;
    /** The button stays while the segment lasts (the user's choice), with its bar following the segment. */
    private followSegment = false;
    /** The controls of the player are open (they may open before the button exists). */
    private osdOpen = false;
    /** Counting down to skip by itself: the time of the video at which it skips. */
    private autoSkip: { atTicks: number; totalTicks: number } | null = null;
    /** The segment the user chose to watch ("Don't skip"): not counted again. */
    private declinedKey: string | null = null;

    constructor(playbackManager: PlaybackManager) {
        super(playbackManager);

        this.skipElement = null;
        this.onOsdChanged = this.onOsdChanged.bind(this);
    }

    createSkipElement() {
        if (!this.skipElement && this.currentSegment) {
            // FIXME: Move skip button to the video OSD
            document.body.insertAdjacentHTML('beforeend', `<div class="skip-button-container">
<button is="emby-button" type="button" class="skip-button-cancel hide"></button>
<button is="emby-button" type="button" class="skip-button hide skip-button-hidden">
<span class="skip-button-ring" aria-hidden="true"><svg viewBox="0 0 36 36"><circle class="skip-button-ring-track" cx="18" cy="18" r="15" />
<circle class="skip-button-ring-fill" cx="18" cy="18" r="15" stroke-dasharray="${RING}" stroke-dashoffset="0" /></svg>
<span class="skip-button-count"></span></span>
<span class="material-icons skip-button-icon" aria-hidden="true"></span><span class="skip-button-text"></span>
<span class="skip-button-progress" aria-hidden="true"></span></button></div>`);

            this.containerElement = document.body.querySelector('.skip-button-container');
            this.containerElement?.classList.toggle('skip-button-container-osd', this.osdOpen);
            if (this.osdOpen) placeAboveControls();
            this.skipElement = document.body.querySelector('.skip-button');
            if (this.skipElement) {
                const cancel = document.body.querySelector<HTMLElement>('.skip-button-cancel');
                if (cancel) {
                    cancel.textContent = globalize.translate('SkipSegmentCancel');
                    cancel.addEventListener('click', () => this.declineAutoSkip());
                }
                this.skipElement.addEventListener('click', () => {
                    this.stopAutoSkip();
                    const time = this.playbackManager.currentTime() * TICKS_PER_MILLISECOND;
                    if (this.currentSegment?.EndTicks) {
                        if (time < this.currentSegment.EndTicks - TICKS_PER_SECOND) {
                            this.playbackManager.seek(this.currentSegment.EndTicks);
                            // On TV the OK that opened the controls also paused: skipping goes on playing
                            if (this.playbackManager.paused()) this.playbackManager.unpause();
                        } else {
                            this.hideSkipButton();
                        }
                    }
                });
            }
        }
    }

    setButtonText() {
        const elem = this.skipElement;
        if (elem && this.currentSegment) {
            const label = skipLabel(this.currentSegment);
            const icon = elem.querySelector('.skip-button-icon');
            const text = elem.querySelector('.skip-button-text');
            if (icon) icon.textContent = ICONS[typeOf(this.currentSegment)];
            if (text) text.textContent = label;
            elem.setAttribute('aria-label', label);
        }
    }

    /** The bar under the text: the time the button has left on screen. */
    private startProgress(ms: number | null) {
        const bar = this.skipElement?.querySelector<HTMLElement>('.skip-button-progress');
        if (!bar) return;
        bar.classList.remove('skip-button-progress-run');
        bar.style.removeProperty('transform');
        if (ms) {
            bar.style.setProperty('--skip-ms', `${ms}ms`);
            // eslint-disable-next-line sonarjs/void-use
            void bar.offsetWidth;
            bar.classList.add('skip-button-progress-run');
        } else if (!this.followSegment) {
            // With the controls open the button stays: no bar
            bar.style.transform = 'scaleX(0)';
        }
    }

    /** While the segment lasts: the bar shows what is left of it. */
    private followProgress(time: number) {
        const segment = this.currentSegment;
        const bar = this.skipElement?.querySelector<HTMLElement>('.skip-button-progress');
        if (!bar || !segment || segment.StartTicks == null || !segment.EndTicks) return;
        const left = (segment.EndTicks - time) / Math.max(segment.EndTicks - segment.StartTicks, 1);
        bar.style.transform = `scaleX(${Math.min(Math.max(left, 0), 1)})`;
    }

    showSkipButton(options: ShowOptions) {
        const elem = this.skipElement;
        if (elem) {
            this.cancelAnimationFrame();
            this.clearHideTimeout();
            dom.removeEventListener(elem, dom.whichTransitionEvent(), onHideComplete, {
                once: true
            });
            elem.classList.remove('hide');
            if (!options.animate) {
                elem.classList.add('no-transition');
            } else {
                elem.classList.remove('no-transition');
            }

            // eslint-disable-next-line sonarjs/void-use
            void elem.offsetWidth;

            const hasFocus = document.activeElement && focusManager.isCurrentlyFocusable(document.activeElement);
            // TV: the remote is on it at once (one OK skips), unless the focus is in a panel or a dialog of the player
            const busy = !!document.activeElement?.closest('.cosmicOsdPanel-open, .dialogContainer, .MuiModal-root');
            if (options.focus && (layoutManager.tv ? !busy : !hasFocus)) {
                focusManager.focus(elem);
            }

            const seconds = skipButtonSeconds(userSettings.currentSettings);
            this.followSegment = seconds === 0;
            const hideMs = options.keep || this.followSegment ? null : seconds * 1000;
            this.startProgress(hideMs);

            this.animationFrame = requestAnimationFrame(() => {
                this.animationFrame = null;

                elem.classList.remove('skip-button-hidden');

                if (hideMs) {
                    this.hideTimeout = setTimeout(this.hideSkipButton.bind(this), hideMs);
                }
            });
        }
    }

    hideSkipButton() {
        const elem = this.skipElement;
        if (elem) {
            this.cancelAnimationFrame();
            elem.classList.remove('no-transition');
            // eslint-disable-next-line sonarjs/void-use
            void elem.offsetWidth;

            this.animationFrame = requestAnimationFrame(() => {
                this.animationFrame = null;

                elem.classList.add('skip-button-hidden');

                dom.addEventListener(elem, dom.whichTransitionEvent(), onHideComplete, {
                    once: true
                });
            });
        }
    }

    clearHideTimeout() {
        if (this.hideTimeout) {
            clearTimeout(this.hideTimeout);
            this.hideTimeout = null;
        }
    }

    cancelAnimationFrame() {
        if (this.animationFrame !== null) {
            cancelAnimationFrame(this.animationFrame);
            this.animationFrame = null;
        }
    }

    /** Starts counting on the button; at zero it skips, and the notice offers to undo it. */
    onAutoSkip(_e: Event, segment: MediaSegmentDto) {
        const key = segmentKey(segment);
        // The manager repeats it while the video is in the segment
        if (this.declinedKey === key || (this.currentSegment && segmentKey(this.currentSegment) === key)) return;
        if (!segment.EndTicks) return;

        const time = this.playbackManager.currentTime(this.player) * TICKS_PER_MILLISECOND;
        const seconds = Math.min(autoSkipCountdown(userSettings.currentSettings), Math.floor((segment.EndTicks - time) / TICKS_PER_SECOND) - 1);
        if (seconds < 2) {
            this.playbackManager.seek(segment.EndTicks, this.player);
            this.onSegmentSkipped(segment);
            return;
        }

        this.currentSegment = segment;
        this.autoSkip = { atTicks: time + seconds * TICKS_PER_SECOND, totalTicks: seconds * TICKS_PER_SECOND };
        this.createSkipElement();
        this.setButtonText();
        this.skipElement?.classList.add('skip-button-auto');
        document.body.querySelector('.skip-button-cancel')?.classList.remove('hide');
        this.updateAutoSkip(time);
        this.showSkipButton({
            animate: true,
            keep: true,
            focus: layoutManager.tv
        });
    }

    private updateAutoSkip(time: number) {
        const auto = this.autoSkip;
        const elem = this.skipElement;
        if (!auto || !elem) return;
        const left = auto.atTicks - time;
        if (left <= 0) {
            const segment = this.currentSegment;
            this.stopAutoSkip();
            if (segment?.EndTicks) {
                this.playbackManager.seek(segment.EndTicks, this.player);
                this.onSegmentSkipped(segment);
            }
            return;
        }
        // Paused, the video does not advance and neither does the count
        const done = 1 - Math.min(Math.max(left / auto.totalTicks, 0), 1);
        elem.querySelector('.skip-button-ring-fill')?.setAttribute('stroke-dashoffset', String(RING * done));
        const count = elem.querySelector('.skip-button-count');
        if (count) count.textContent = String(Math.max(Math.ceil(left / TICKS_PER_SECOND), 1));
    }

    private stopAutoSkip() {
        this.autoSkip = null;
        this.skipElement?.classList.remove('skip-button-auto');
        document.body.querySelector('.skip-button-cancel')?.classList.add('hide');
    }

    /** "Don't skip": the segment plays, and the button stays a moment in case they change their mind. */
    private declineAutoSkip() {
        if (this.currentSegment) this.declinedKey = segmentKey(this.currentSegment);
        this.stopAutoSkip();
        this.showSkipButton({
            animate: false,
            focus: layoutManager.tv
        });
    }

    onOsdChanged(_e: Event, isOpen: boolean) {
        // Above the controls while they are open
        this.osdOpen = !!isOpen;
        if (isOpen) {
            placeAboveControls();
            // The controls slide in: measure again when they are in place
            setTimeout(placeAboveControls, 350);
        }
        this.containerElement?.classList.toggle('skip-button-container-osd', !!isOpen);
        this.noticeElement?.classList.toggle('skip-notice-osd', !!isOpen);

        if (this.currentSegment) {
            if (isOpen) {
                this.showSkipButton({
                    animate: false,
                    keep: true,
                    focus: false
                });
                // TV: the controls opened during the intro (or credits) put the remote on the skip button, after
                // the controls take the focus themselves
                if (layoutManager.tv) {
                    setTimeout(() => {
                        const elem = this.skipElement;
                        const busy = !!document.activeElement?.closest('.cosmicOsdPanel-open, .dialogContainer, .MuiModal-root');
                        if (this.currentSegment && this.osdOpen && elem && !elem.classList.contains('hide') && !busy) focusManager.focus(elem);
                    }, 150);
                }
            } else if (!this.hideTimeout && !this.followSegment && !this.autoSkip) {
                // The controls close: the button stays the time the user chose, then goes
                this.showSkipButton({
                    animate: false,
                    focus: false
                });
            }
        }
    }

    onPromptSkip(e: Event, segment: MediaSegmentDto) {
        const currentItem = this.player ? this.playbackManager.currentItem(this.player) : null;
        if (currentItem && isFinalCredits(segment, currentItem.RunTimeTicks)
            && this.playbackManager.getNextItem()
            && userSettings.enableNextVideoInfoOverlay()
            && nextUpTiming(userSettings.currentSettings) === 'credits'
        ) {
            // The final credits bring the next episode card, not a skip button
            return;
        }
        if (!this.currentSegment) {
            this.currentSegment = segment;

            this.createSkipElement();

            this.setButtonText();

            this.showSkipButton({
                animate: true,
                focus: layoutManager.tv
            });
        }
    }

    /** A segment skipped by itself: a short notice, with "Undo" (on TV the remote stays on the video). */
    private onSegmentSkipped(segment: MediaSegmentDto) {
        this.hideNotice(true);
        const type = typeOf(segment);
        const skippedText = globalize.translate('SkippedSegment.' + type);
        const undo = layoutManager.tv ? '' : `<button is="emby-button" type="button" class="skip-notice-undo">${globalize.translate('SkipSegmentUndo')}</button>`;
        document.body.insertAdjacentHTML('beforeend', `<div class="skip-notice" role="status">
<span class="material-icons skip-notice-icon" aria-hidden="true">${ICONS[type]}</span>
<span class="skip-notice-text">${skippedText}</span>${undo}</div>`);
        const notice = document.body.querySelector<HTMLElement>('.skip-notice:last-of-type');
        if (!notice) return;
        notice.classList.toggle('skip-notice-osd', this.osdOpen);
        this.noticeElement = notice;
        notice.querySelector('.skip-notice-undo')?.addEventListener('click', () => {
            if (segment.StartTicks != null) this.playbackManager.seek(segment.StartTicks, this.player);
            this.hideNotice();
        });
        requestAnimationFrame(() => notice.classList.add('skip-notice-visible'));
        this.noticeTimeout = setTimeout(() => this.hideNotice(), NOTICE_MS);
    }

    private hideNotice(now = false) {
        if (this.noticeTimeout) {
            clearTimeout(this.noticeTimeout);
            this.noticeTimeout = null;
        }
        const notice = this.noticeElement;
        this.noticeElement = null;
        if (!notice) return;
        if (now) {
            notice.remove();
            return;
        }
        notice.classList.remove('skip-notice-visible');
        setTimeout(() => notice.remove(), 300);
    }

    onPlayerTimeUpdate() {
        if (this.currentSegment) {
            const time = this.playbackManager.currentTime(this.player) * TICKS_PER_MILLISECOND;

            if (!isInSegment(this.currentSegment, time)) {
                this.currentSegment = null;
                this.followSegment = false;
                this.stopAutoSkip();
                this.hideSkipButton();
            } else if (this.autoSkip) {
                this.updateAutoSkip(time);
            } else if (this.followSegment) {
                this.followProgress(time);
            }
        }
    }

    onPlayerChange(): void {
        if (this.playbackManager.getCurrentPlayer()) {
            Events.off(document, EventType.SHOW_VIDEO_OSD, this.onOsdChanged);
            Events.on(document, EventType.SHOW_VIDEO_OSD, this.onOsdChanged);
        }
    }

    onPlaybackStop(_e: Event, playbackStopInfo: PlaybackStopInfo) {
        this.currentSegment = null;
        this.followSegment = false;
        this.stopAutoSkip();
        this.declinedKey = null;
        this.clearHideTimeout();
        this.hideSkipButton();
        this.hideNotice(true);
        if (!playbackStopInfo.nextItem) {
            Events.off(document, EventType.SHOW_VIDEO_OSD, this.onOsdChanged);
        }
    }
}

export const bindSkipSegment = (playbackManager: PlaybackManager) => new SkipSegment(playbackManager);
