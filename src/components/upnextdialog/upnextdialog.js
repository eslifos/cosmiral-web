import dom from '../../utils/dom';
import { playbackManager } from '../playback/playbackmanager';
import Events from '../../utils/events.ts';
import layoutManager from '../layoutManager';
import focusManager from '../focusManager';
import globalize from '../../lib/globalize';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { nextUpCountdown } from 'apps/legacy/features/playback/utils/skipSettings';
import * as userSettings from 'scripts/settings/userSettings';

import './upnextdialog.scss';
import '../../elements/emby-button/emby-button';

/**
 * The next episode card: picture of the episode, its name, a countdown ring on "Play now" and "Watch credits".
 * The countdown follows the time of the video (it stops when the video is paused) and its length is the user's
 * choice (Playback settings); 0 counts to the end of the episode.
 */

const transitionEndEventName = dom.whichTransitionEvent();
const RING = 2 * Math.PI * 20;

/** "T1 · E8 — Name", like the title of the player. */
function getEpisodeTitle(item) {
    if (item.Type !== 'Episode' || item.IndexNumber == null) return item.Name || '';
    let label = globalize.translate('VpEpisodeNumber', item.ParentIndexNumber ?? 1, item.IndexNumber);
    if (item.IndexNumberEnd) label += `-${item.IndexNumberEnd}`;
    return [ label, item.Name ].filter(Boolean).join(' — ');
}

const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

function getImageUrl(item) {
    const apiClient = ServerConnections.getApiClient(item);
    const image = (id, type, tag) => apiClient.getScaledImageUrl(id, { type, tag, maxWidth: 480 });

    if (item.ImageTags?.Primary) return image(item.Id, 'Primary', item.ImageTags.Primary);
    if (item.ParentThumbItemId && item.ParentThumbImageTag) return image(item.ParentThumbItemId, 'Thumb', item.ParentThumbImageTag);
    if (item.ParentBackdropItemId && item.ParentBackdropImageTags?.length) return image(item.ParentBackdropItemId, 'Backdrop', item.ParentBackdropImageTags[0]);
    if (item.SeriesId && item.SeriesPrimaryImageTag) return image(item.SeriesId, 'Primary', item.SeriesPrimaryImageTag);
    return null;
}

function getHtml(item, autoPlay) {
    const imageUrl = getImageUrl(item);
    const image = imageUrl ?
        `<img class="upNextDialog-image" src="${escapeHtml(imageUrl)}" alt="" loading="eager" />` :
        '<span class="upNextDialog-image upNextDialog-image-empty material-icons" aria-hidden="true">movie</span>';
    const series = item.SeriesName ? `<div class="upNextDialog-series">${escapeHtml(item.SeriesName)}</div>` : '';
    const ring = autoPlay ?
        `<svg class="upNextDialog-ring" viewBox="0 0 48 48" aria-hidden="true">
<circle class="upNextDialog-ring-track" cx="24" cy="24" r="20" />
<circle class="upNextDialog-ring-fill" cx="24" cy="24" r="20" stroke-dasharray="${RING}" stroke-dashoffset="0" />
</svg>` : '';

    return `<div class="upNextDialog-card">
<div class="upNextDialog-picture">${image}</div>
<div class="upNextDialog-info">
<div class="upNextDialog-nextVideoText"></div>
${series}
<div class="upNextDialog-title">${escapeHtml(getEpisodeTitle(item))}</div>
<div class="upNextDialog-buttons">
<button type="button" is="emby-button" class="btnStartNow upNextDialog-button upNextDialog-button-primary">
<span class="upNextDialog-playIcon">${ring}<span class="material-icons" aria-hidden="true">play_arrow</span></span>
<span>${globalize.translate('UpNextPlayNow')}</span>
</button>
<button type="button" is="emby-button" class="btnHide upNextDialog-button">${globalize.translate('UpNextWatchCredits')}</button>
</div>
</div>
</div>`;
}

function currentTicks(instance) {
    return playbackManager.currentTime(instance.options.player) * 10000;
}

function getTimeRemainingMs(instance) {
    const options = instance.options;
    if (options) {
        const runtimeTicks = playbackManager.duration(options.player);

        if (runtimeTicks) {
            return Math.round((runtimeTicks - currentTicks(instance)) / 10000);
        }
    }

    return 0;
}

/** Seconds left of the countdown: of the user's countdown, or of the episode when they count to the end. */
function getCountdown(instance) {
    const toEndMs = getTimeRemainingMs(instance);
    if (!instance.countdownMs) {
        return { leftMs: toEndMs, totalMs: instance.totalMs || toEndMs };
    }
    const elapsedMs = (currentTicks(instance) - instance.startTicks) / 10000;
    return {
        leftMs: Math.min(instance.countdownMs - elapsedMs, toEndMs),
        totalMs: instance.countdownMs
    };
}

function updateCountdown() {
    const instance = this;
    const elem = instance.options?.parent;
    if (!elem) return;

    const text = elem.querySelector('.upNextDialog-nextVideoText');
    const isEpisode = instance.itemType === 'Episode';

    if (!instance.autoPlay) {
        text.textContent = globalize.translate(isEpisode ? 'HeaderNextEpisode' : 'HeaderNextVideo');
        return;
    }

    const { leftMs, totalMs } = getCountdown(instance);

    // The user went back in the video: the card goes away and comes back at its time
    if (instance.countdownMs && leftMs > instance.countdownMs + 3000) {
        instance.rewound = true;
        instance.hide();
        return;
    }

    const seconds = Math.max(Math.ceil(leftMs / 1000), 0);
    const timeText = `<span class="upNextDialog-countdownText">${globalize.translate('HeaderSecondsValue', seconds)}</span>`;
    text.innerHTML = globalize.translate(isEpisode ? 'HeaderNextEpisodePlayingInValue' : 'HeaderNextVideoPlayingInValue', timeText);

    const fill = elem.querySelector('.upNextDialog-ring-fill');
    if (fill && totalMs > 0) {
        const done = 1 - Math.min(Math.max(leftMs / totalMs, 0), 1);
        fill.setAttribute('stroke-dashoffset', String(RING * done));
    }

    if (instance.countdownMs && leftMs <= 0 && !instance.advancing) {
        instance.advancing = true;
        onStartNowClick.call(instance);
    }
}

function clearCountdownTextTimeout(instance) {
    if (instance._countdownTextTimeout) {
        clearInterval(instance._countdownTextTimeout);
        instance._countdownTextTimeout = null;
    }
}

async function onStartNowClick() {
    const options = this.options;

    if (options) {
        const player = options.player;

        await this.hide();

        playbackManager.nextTrack(player);
    }
}

async function init(instance, options) {
    instance.autoPlay = await isAutoPlayEnabled(options.nextItem);
    instance.countdownMs = nextUpCountdown(userSettings.currentSettings) * 1000;
    instance.itemType = options.nextItem.Type;

    if (!instance.options) return;

    options.parent.innerHTML = getHtml(options.nextItem, instance.autoPlay);

    options.parent.classList.add('hide', 'upNextDialog', 'upNextDialog-hidden');

    options.parent.querySelector('.btnHide').addEventListener('click', instance.hide.bind(instance));
    options.parent.querySelector('.btnStartNow').addEventListener('click', onStartNowClick.bind(instance));
    options.parent.querySelector('.upNextDialog-image')?.addEventListener('error', e => e.target.classList.add('hide'));

    instance.show();
}

function clearHideAnimationEventListeners(instance, elem) {
    const fn = instance._onHideAnimationComplete;

    if (fn) {
        dom.removeEventListener(elem, transitionEndEventName, fn, {
            once: true
        });
    }
}

function onHideAnimationComplete(e) {
    const instance = this;
    const elem = e.target;

    elem.classList.add('hide');

    clearHideAnimationEventListeners(instance, elem);
    Events.trigger(instance, 'hide');
}

async function hideComingUpNext() {
    const instance = this;
    clearCountdownTextTimeout(this);

    if (!instance.options) {
        return;
    }

    const elem = instance.options.parent;

    if (!elem) {
        return;
    }

    clearHideAnimationEventListeners(this, elem);

    if (elem.classList.contains('upNextDialog-hidden')) {
        return;
    }

    const fn = onHideAnimationComplete.bind(instance);
    instance._onHideAnimationComplete = fn;

    const transitionEvent = await new Promise((resolve) => {
        dom.addEventListener(elem, transitionEndEventName, resolve, {
            once: true
        });

        // trigger a reflow to force it to animate again
        void elem.offsetWidth;

        elem.classList.add('upNextDialog-hidden');
    });

    instance._onHideAnimationComplete(transitionEvent);
}

function startCountdown(instance) {
    if (getTimeRemainingMs(instance) <= 0) {
        return;
    }

    instance.startTicks = currentTicks(instance);
    instance.totalMs = getTimeRemainingMs(instance);
    instance.advancing = false;
    updateCountdown.call(instance);
    clearCountdownTextTimeout(instance);

    if (instance.autoPlay) instance._countdownTextTimeout = setInterval(updateCountdown.bind(instance), 250);
}

async function isAutoPlayEnabled(nextItem) {
    const apiClient = ServerConnections.getApiClient(nextItem);
    const currentUser = await apiClient.getCurrentUser();
    return !!currentUser.Configuration.EnableNextEpisodeAutoPlay;
}

class UpNextDialog {
    constructor(options) {
        this.options = options;
        this.autoPlay = false;

        init(this, options);
    }
    show() {
        const elem = this.options.parent;

        clearHideAnimationEventListeners(this, elem);

        elem.classList.remove('hide');

        // trigger a reflow to force it to animate again
        void elem.offsetWidth;

        elem.classList.remove('upNextDialog-hidden');

        if (layoutManager.tv) {
            setTimeout(function () {
                focusManager.focus(elem.querySelector('.btnStartNow'));
            }, 50);
        }

        startCountdown(this);
    }
    async hide() {
        await hideComingUpNext.bind(this)();
    }
    destroy() {
        hideComingUpNext.call(this);

        this.options = null;
        this.autoPlay = false;
        this.itemType = null;
    }
}

export default UpNextDialog;
