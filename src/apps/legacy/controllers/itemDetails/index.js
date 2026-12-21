import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { PersonKind } from '@jellyfin/sdk/lib/generated-client/models/person-kind';
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';
import { intervalToDuration } from 'date-fns';
import DOMPurify from 'dompurify';
import escapeHtml from 'escape-html';
import markdownIt from 'markdown-it';
import isEqual from 'lodash-es/isEqual';

import { appHost } from 'components/apphost';
import { clearBackdrop, setBackdrops } from 'components/backdrop/backdrop';
import cardBuilder from 'components/cardbuilder/cardBuilder';
import { buildCardImage } from 'components/cardbuilder/cardImage';
import { getPortraitShape, getSquareShape } from 'components/cardbuilder/utils/shape';
import confirm from 'components/confirm/confirm';
import imageLoader from 'components/images/imageLoader';
import itemContextMenu from 'components/itemContextMenu';
import itemHelper from 'components/itemHelper';
import mediaInfo from 'components/mediainfo/mediainfo';
import layoutManager from 'components/layoutManager';
import listView from 'components/listview/listview';
import loading from 'components/loading/loading';
import ItemDetailsMetadataList from 'components/itemDetails/ItemDetailsMetadataList';
import { getEditionKey, getSourceHeight, playbackManager } from 'components/playback/playbackmanager';
import { whenPluginsReady } from 'components/pluginsReady';
import { appRouter } from 'components/router/appRouter';
import itemShortcuts from 'components/shortcuts';
import { AppFeature } from 'constants/appFeature';
import { EventType } from 'constants/eventType';
import { ItemAction } from 'constants/itemAction';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import browser from 'scripts/browser';
import datetime from 'scripts/datetime';
import dom from 'utils/dom';
import { renderComponent } from 'utils/reactUtils';
import { canDownloadItem } from 'apps/modern/features/downloads/support';
import { getReadableSize } from 'utils/file';
import { otherVersionsOf } from 'utils/releaseType';
import { markAlbumTracks } from './albumTracks';
import { renderArtistPopular, renderSimilarArtists } from './artistSections';
import libraryMenu from 'scripts/libraryMenu';
import { arrangeTvSections, renderTvEpisodes, setTvPlayLabels } from './cosmicTvDetails';
import * as userSettings from 'scripts/settings/userSettings';
import Dashboard from 'utils/dashboard';
import Events from 'utils/events';
import { getItemBackdropImageUrl } from 'utils/jellyfin-apiclient/backdropImage';
import { OutboundWebSocketMessageType } from '@jellyfin/sdk/lib/websocket';

import 'elements/emby-itemscontainer/emby-itemscontainer';
import 'elements/emby-checkbox/emby-checkbox';
import 'elements/emby-button/emby-button';
import 'elements/emby-playstatebutton/emby-playstatebutton';
import 'elements/emby-ratingbutton/emby-ratingbutton';
import 'elements/emby-scroller/emby-scroller';
import 'elements/emby-select/emby-select';

import 'styles/scrollstyles.scss';
import './cosmicDetails.scss';
import { showCosmicInfo } from './cosmicInfoDialog';
import { mountBookParts, setBookPlayLabel } from './cosmicBooks';
import { scrollBehavior } from 'utils/reducedMotion';

/** Item types that use a list view for their children. */
const LIST_VIEW_TYPES = [
    BaseItemKind.MusicAlbum,
    BaseItemKind.Playlist,
    BaseItemKind.Season,
    BaseItemKind.Series
];

function autoFocus(container) {
    import('components/autoFocuser').then(({ default: autoFocuser }) => {
        autoFocuser.autoFocus(container);
    });
}

function getPromise(apiClient, params) {
    const id = params.id;

    if (id) {
        return apiClient.getItem(apiClient.getCurrentUserId(), id);
    }

    if (params.seriesTimerId) {
        return apiClient.getLiveTvSeriesTimer(params.seriesTimerId);
    }

    if (params.genre) {
        return apiClient.getGenre(params.genre, apiClient.getCurrentUserId());
    }

    if (params.musicgenre) {
        return apiClient.getMusicGenre(params.musicgenre, apiClient.getCurrentUserId());
    }

    if (params.musicartist) {
        return apiClient.getArtist(params.musicartist, apiClient.getCurrentUserId());
    }

    throw new Error('Invalid request');
}

function hideAll(page, className, show) {
    for (const elem of page.querySelectorAll('.' + className)) {
        if (show) {
            elem.classList.remove('hide');
        } else {
            elem.classList.add('hide');
        }
    }
}

function getContextMenuOptions(item, user, button) {
    return {
        item: item,
        open: false,
        play: false,
        playAllFromHere: false,
        queueAllFromHere: false,
        positionTo: button,
        cancelTimer: false,
        record: false,
        deleteItem: item.CanDelete === true,
        shuffle: false,
        instantMix: false,
        user: user,
        share: true,
        // TV: "Watch together" and "Play on" (there is no bar for them)
        playElsewhere: layoutManager.tv,
        // TV: what is watched from the couch; editing, identifying, refreshing or deleting is done on a computer
        manage: !layoutManager.tv
    };
}

function getProgramScheduleHtml(items, action = 'none') {
    return listView.getListViewHtml({
        items: items,
        enableUserDataButtons: false,
        image: true,
        imageSource: 'channel',
        showProgramDateTime: true,
        showChannel: false,
        mediaInfo: true,
        runtime: false,
        action,
        moreButton: false,
        recordButton: false
    });
}

function getSelectedMediaSource(page, mediaSources) {
    const mediaSourceId = page.querySelector('.selectSource').value;
    return mediaSources.filter(m => m.Id === mediaSourceId)[0];
}

function renderSeriesTimerSchedule(page, apiClient, seriesTimerId) {
    apiClient.getLiveTvTimers({
        UserId: apiClient.getCurrentUserId(),
        ImageTypeLimit: 1,
        SortBy: 'StartDate',
        EnableTotalRecordCount: false,
        EnableUserData: false,
        SeriesTimerId: seriesTimerId,
        Fields: 'ChannelInfo,ChannelImage'
    }).then(function (result) {
        if (result.Items.length && result.Items[0].SeriesTimerId != seriesTimerId) {
            result.Items = [];
        }

        const html = getProgramScheduleHtml(result.Items);
        const scheduleTab = page.querySelector('#seriesTimerSchedule');
        scheduleTab.innerHTML = html;
        imageLoader.lazyChildren(scheduleTab);
    });
}

function renderTimerEditor(page, item, apiClient, user) {
    if (item.Type !== 'Recording' || !user.Policy.EnableLiveTvManagement || !item.TimerId || item.Status !== 'InProgress') {
        hideAll(page, 'btnCancelTimer');
        return;
    }

    hideAll(page, 'btnCancelTimer', true);
}

function renderSeriesTimerEditor(page, item, apiClient, user) {
    if (item.Type !== 'SeriesTimer') {
        hideAll(page, 'btnCancelSeriesTimer');
        return;
    }

    if (user.Policy.EnableLiveTvManagement) {
        import('components/recordingcreator/seriesrecordingeditor').then(({ default: seriesRecordingEditor }) => {
            seriesRecordingEditor.embed(item, apiClient.serverId(), {
                context: page.querySelector('.seriesRecordingEditor')
            });
        });

        page.querySelector('#seriesTimerScheduleSection').classList.remove('hide');
        hideAll(page, 'btnCancelSeriesTimer', true);
        renderSeriesTimerSchedule(page, apiClient, item.Id);
        return;
    }

    page.querySelector('#seriesTimerScheduleSection').classList.add('hide');
    hideAll(page, 'btnCancelSeriesTimer');
}

/** Short tech description of a media source: "1080P · HDR · HEVC · DD+ Atmos". */
function describeSource(source) {
    const streams = source.MediaStreams || [];
    const video = streams.find(s => s.Type === 'Video');
    const audio = streams.find(s => s.Type === 'Audio' && s.IsDefault) || streams.find(s => s.Type === 'Audio');
    const parts = [];
    if (video) {
        const w = video.Width || 0;
        const h = video.Height || 0;
        if (w >= 3200 || h >= 2000) parts.push('4K');
        else if (w >= 1800 || h >= 1000) parts.push('1080P');
        else if (w >= 1200 || h >= 700) parts.push('720P');
        else if (w || h) parts.push('SD');
        const range = video.VideoRangeType || '';
        if (range.startsWith('DOVI')) parts.push('DV');
        else if (range === 'HDR10Plus') parts.push('HDR10+');
        else if (range === 'HDR10' || range === 'HLG') parts.push('HDR');
        if (video.Codec) parts.push(video.Codec.toUpperCase());
    }
    if (audio?.Codec) {
        const atmos = /atmos/i.test((audio.Profile || '') + ' ' + (audio.Title || ''));
        const names = { truehd: 'TrueHD', eac3: 'DD+', ac3: 'DD', dts: 'DTS', aac: 'AAC', flac: 'FLAC', opus: 'Opus' };
        parts.push((names[audio.Codec.toLowerCase()] || audio.Codec.toUpperCase()) + (atmos ? ' Atmos' : ''));
    }
    return parts.join(' · ');
}

/** Quality label of a version: 4K / 1080P / 720P / SD. */
function qualityLabel(source) {
    const h = getSourceHeight(source);
    if (h >= 2000) return '4K';
    if (h >= 1000) return '1080P';
    if (h >= 700) return '720P';
    return h ? 'SD' : '';
}

/** HDR kind of a version: DV / HDR10+ / HDR ('' for SDR). */
function getSourceHdr(source) {
    const video = (source.MediaStreams || []).find(s => s.Type === 'Video');
    const range = video?.VideoRangeType || '';
    if (range.startsWith('DOVI')) return 'DV';
    if (range === 'HDR10Plus') return 'HDR10+';
    return range === 'HDR10' || range === 'HLG' ? 'HDR' : '';
}

/**
 * Banner: one button per EDITION (Open Matte, Extended...), and the quality of the edition:
 * automatic (playback picks the version by connection and device) or one version chosen by hand.
 */
function renderVersionButtons(page, mediaSources, selectedId) {
    const container = page.querySelector('.cosmicVersions');
    if (!container) return;
    if (!mediaSources || mediaSources.length < 2) {
        container.classList.add('hide');
        container.innerHTML = '';
        return;
    }

    // Group versions by edition, best quality first
    const editions = [];
    mediaSources.forEach(function (v) {
        const key = getEditionKey(v);
        let edition = editions.find(e => e.key === key);
        if (!edition) {
            const match = /\{edition-([^}]+)\}/i.exec(v.Path || '');
            edition = { key, name: match ? match[1].trim() : globalize.translate('DetEditionStandard'), versions: [] };
            editions.push(edition);
        }
        edition.versions.push(v);
    });
    editions.forEach(e => {
        e.versions.sort((a, b) => getSourceHeight(b) - getSourceHeight(a));
    });
    editions.sort((a, b) => (a.key === '' ? -1 : 0) - (b.key === '' ? -1 : 0));

    const selected = mediaSources.find(v => v.Id === selectedId) || mediaSources[0];
    const current = editions.find(e => e.key === getEditionKey(selected)) || editions[0];
    const qualities = current.versions.map(qualityLabel).filter(Boolean);

    let html = '';
    if (editions.length > 1) {
        html += '<span class="cosmicVersions-label">' + escapeHtml(globalize.translate('DetEditions')) + '</span>';
        html += editions.map(function (e) {
            const active = e === current ? ' active' : '';
            const tech = [ ...new Set(e.versions.map(qualityLabel).filter(Boolean)) ].join(' / ') || describeSource(e.versions[0]);
            return '<button type="button" class="cosmicVersion' + active + '" data-id="' + e.versions[0].Id + '">'
                + '<span class="cosmicVersion-name">' + escapeHtml(e.name) + '</span>'
                + (tech ? '<span class="cosmicVersion-tech">' + escapeHtml(tech) + '</span>' : '')
                + '</button>';
        }).join('');
    }
    if (current.versions.length > 1) {
        // Quality: automatic (by connection / device) or one version chosen by hand
        const forced = current.versions.some(v => v.Id === container.dataset.forced) ? container.dataset.forced : '';
        html += '<span class="cosmicQuality" role="group" aria-label="' + escapeHtml(globalize.translate('DetQuality')) + '">'
            + '<span class="cosmicVersions-label">' + escapeHtml(globalize.translate('DetQuality')) + '</span>'
            + '<button type="button" class="cosmicQualityBtn' + (forced ? '' : ' active') + '" data-quality="auto" title="'
            + escapeHtml(globalize.translate('DetAutoQualityHelp')) + '"><span class="material-icons" aria-hidden="true">speed</span>'
            + escapeHtml(globalize.translate('DetQualityAuto')) + '</button>'
            + current.versions.map(function (v, i) {
                const label = qualityLabel(v) || describeSource(v) || String(i + 1);
                const hdr = getSourceHdr(v);
                const size = v.Size ? getReadableSize(v.Size) : '';
                const title = [ v.Name, describeSource(v), size ].filter(Boolean).join(' · ');
                return '<button type="button" class="cosmicQualityBtn' + (forced === v.Id ? ' active' : '') + '" data-quality="' + v.Id + '" title="' + escapeHtml(title) + '">'
                    + escapeHtml(label) + (hdr ? ' <small>' + escapeHtml(hdr) + '</small>' : '') + '</button>';
            }).join('')
            + '</span>';
        if (forced && qualities.length) {
            html += '<span class="cosmicQualityHint">' + escapeHtml(globalize.translate('DetQualityForcedHint')) + '</span>';
        }
    }

    if (!html) {
        container.classList.add('hide');
        container.innerHTML = '';
        return;
    }
    container.classList.remove('hide');
    container.innerHTML = html;

    container.querySelectorAll('.cosmicVersion').forEach(function (btn) {
        btn.addEventListener('click', function () {
            const select = page.querySelector('.selectSource');
            if (select.value === btn.dataset.id) return;
            container.dataset.forced = '';
            select.value = btn.dataset.id;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
    });

    if (current.versions.length > 1) {
        refreshPlayQuality(page, current.versions, container.dataset.forced || '');
    } else {
        setQualityChip(page, selected);
    }

    container.querySelectorAll('.cosmicQualityBtn').forEach(function (btn) {
        btn.addEventListener('click', function () {
            const select = page.querySelector('.selectSource');
            const isAuto = btn.dataset.quality === 'auto';
            container.dataset.forced = isAuto ? '' : btn.dataset.quality;
            const target = isAuto ? current.versions[0].Id : btn.dataset.quality;
            if (select.value === target) {
                renderVersionButtons(page, mediaSources, target);
                return;
            }
            select.value = target;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
    });
}

/** Resolution chip of the banner: the version that will play (chosen by hand, or the automatic one). */
function setQualityChip(page, source) {
    page._cosmicPlaySource = source || null;
    const container = page.querySelector('.cosmicHeroBadges');
    if (!container || !source) return;
    const label = qualityLabel(source);
    if (!label) return;
    const hdr = getSourceHdr(source);
    const html = escapeHtml(label) + (hdr ? ' <b>' + escapeHtml(hdr) + '</b>' : '');
    let chip = container.querySelector('.cosmicChip-res');
    if (!chip) {
        chip = document.createElement('span');
        chip.className = 'cosmicChip cosmicChip-res';
        const imdb = container.querySelector('.cosmicChip-imdb');
        container.insertBefore(chip, imdb ? imdb.nextSibling : null);
    }
    chip.innerHTML = html;
    chip.title = describeSource(source);
}

/** Works out which version will play and shows it in the banner and on the Automatic button. */
function refreshPlayQuality(page, versions, forcedId) {
    const item = page._cosmicItem;
    const forced = forcedId ? versions.find(v => v.Id === forcedId) : null;
    if (forced) {
        setQualityChip(page, forced);
        return;
    }
    if (!item) return;
    const key = item.Id + '|' + versions[0].Id;
    const showAuto = function (source) {
        if (!source || page._cosmicAutoKey !== key || getForcedVersion(page)) return;
        setQualityChip(page, source);
        const autoBtn = page.querySelector('.cosmicQualityBtn[data-quality="auto"]');
        const label = qualityLabel(source);
        if (autoBtn && label && !autoBtn.querySelector('.cosmicQualityAuto')) {
            autoBtn.insertAdjacentHTML('beforeend', ' <small class="cosmicQualityAuto">' + escapeHtml(label) + '</small>');
        }
    };
    if (page._cosmicAutoKey === key && page._cosmicAutoSource) {
        showAuto(page._cosmicAutoSource);
        return;
    }
    page._cosmicAutoKey = key;
    page._cosmicAutoSource = null;
    playbackManager.getAutoMediaSource(item, versions[0].Id).then(function (source) {
        // The result is a PlaybackInfo source: match it to the item's own version for its streams
        const match = source ? (versions.find(v => v.Id === source.Id) || source) : null;
        if (page._cosmicAutoKey === key) page._cosmicAutoSource = match;
        showAuto(match);
    }).catch(function () {
        // no playback info: the server badge stays
    });
}

/** Version chosen by hand in the quality buttons ('' = automatic). */
function getForcedVersion(page) {
    return page.querySelector('.cosmicVersions')?.dataset.forced || '';
}

/**
 * The masks of the genre chip, drawn (the TheaterComedy icon of MUI): with the icon font it shows its name,
 * "theater_comedy", while the font loads (slow on TVs and phones) and in the text of the page.
 */
const GENRE_ICON = '<svg class="cosmicChip-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
    + '<path fill="currentColor" d="M2 16.5C2 19.54 4.46 22 7.5 22s5.5-2.46 5.5-5.5V10H2zm5.5 2C6.12 18.5 5 17.83 5 17h5c0 .83-1.12 1.5-2.5 1.5M10 13c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1m-5 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1"/>'
    + '<path fill="currentColor" d="M11 3v6h3v2.5c0-.83 1.12-1.5 2.5-1.5s2.5.67 2.5 1.5h-5v2.89c.75.38 1.6.61 2.5.61 3.04 0 5.5-2.46 5.5-5.5V3zm3 5.08c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1c0 .56-.45 1-1 1m5 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1c0 .56-.45 1-1 1"/>'
    + '</svg>';

/** Resolution / HDR / audio / source chips in the banner (custom /ItemBadges endpoint). */
function renderHeroBadges(page, item, apiClient) {
    const container = page.querySelector('.cosmicHeroBadges');
    if (!container) return;
    // Main genre first, as its own highlighted chip
    const mainGenre = (item.Genres || [])[0];
    const genreHtml = mainGenre ? '<span class="cosmicChip cosmicChip-genre">' + GENRE_ICON + escapeHtml(mainGenre) + '</span>' : '';
    container.innerHTML = genreHtml;
    if (!['Movie', 'Series', 'Season', 'Episode'].includes(item.Type)) return;

    apiClient.ajax({
        type: 'POST',
        url: apiClient.getUrl('ItemBadges'),
        data: JSON.stringify([item.Id]),
        contentType: 'application/json',
        dataType: 'json'
    }).then(function (result) {
        const b = (result || [])[0];
        if (!b) return;
        const chips = [];
        if (b.ImdbRating && /^tt\d+$/.test(b.ImdbId || '')) {
            const votes = b.ImdbVotes ? ' <small>' + escapeHtml(new Intl.NumberFormat(globalize.getCurrentLocale(), { notation: 'compact' }).format(b.ImdbVotes)) + '</small>' : '';
            // Only the rating: the app does not send anyone to other sites
            chips.push('<span class="cosmicChip cosmicChip-imdb"><b>IMDb</b> ' + b.ImdbRating.toFixed(1) + votes + '</span>');
        }
        if (b.Resolution) chips.push('<span class="cosmicChip cosmicChip-res">' + escapeHtml(b.Resolution) + (b.Hdr ? ' <b>' + escapeHtml(b.Hdr) + '</b>' : '') + '</span>');
        if (b.Audio) chips.push('<span class="cosmicChip">' + escapeHtml(b.Audio) + '</span>');
        if (b.Source) chips.push('<span class="cosmicChip">' + escapeHtml(b.Source) + '</span>');
        if (b.Edition) chips.push('<span class="cosmicChip cosmicChip-edition">' + escapeHtml(b.Edition) + '</span>');
        if (b.AudioLanguages >= 2) chips.push('<span class="cosmicChip cosmicChip-multi">' + (b.AudioLanguages === 2 ? 'DUAL AUDIO' : 'MULTI AUDIO') + '</span>');
        container.innerHTML = genreHtml + chips.join('');
        if (page._cosmicPlaySource) setQualityChip(page, page._cosmicPlaySource);
    }).catch(function () {
        // server without the endpoint
    });
}

function renderTrackSelections(page, instance, item, forceReload) {
    const select = page.querySelector('.selectSource');

    if (!item.MediaSources || !itemHelper.supportsMediaSourceSelection(item) || playbackManager.getSupportedCommands().indexOf('PlayMediaSource') === -1 || !playbackManager.canPlay(item)) {
        page.querySelector('.trackSelections').classList.add('hide');
        select.innerHTML = '';
        page.querySelector('.selectVideo').innerHTML = '';
        page.querySelector('.selectAudio').innerHTML = '';
        page.querySelector('.selectSubtitles').innerHTML = '';
        return;
    }

    const mediaSources = item.MediaSources;
    instance._currentPlaybackMediaSources = mediaSources;
    if (page._cosmicItem?.Id !== item.Id) {
        page._cosmicPlaySource = null;
        page._cosmicAutoKey = null;
    }
    page._cosmicItem = item;

    page.querySelector('.trackSelections').classList.remove('hide');
    select.setLabel(globalize.translate('LabelVersion'));

    const currentValue = select.value;

    const selectedId = mediaSources.some(m => m.Id === currentValue) ? currentValue : mediaSources[0].Id;
    select.innerHTML = mediaSources.map(function (v) {
        const selected = v.Id === selectedId ? ' selected' : '';
        return '<option value="' + v.Id + '"' + selected + '>' + escapeHtml(v.Name) + '</option>';
    }).join('');

    if (mediaSources.length > 1) {
        page.querySelector('.selectSourceContainer').classList.remove('hide');
    } else {
        page.querySelector('.selectSourceContainer').classList.add('hide');
    }
    renderVersionButtons(page, mediaSources, select.value);

    if (select.value !== currentValue || forceReload) {
        renderVideoSelections(page, mediaSources);
        renderAudioSelections(page, mediaSources);
        renderSubtitleSelections(page, mediaSources);
    }
}

function renderVideoSelections(page, mediaSources) {
    const mediaSource = getSelectedMediaSource(page, mediaSources);

    const tracks = mediaSource.MediaStreams.filter(function (m) {
        return m.Type === 'Video';
    });

    const select = page.querySelector('.selectVideo');
    select.setLabel(globalize.translate('Video'));
    const selectedId = tracks.length ? tracks[0].Index : -1;
    select.innerHTML = tracks.map(function (v) {
        const selected = v.Index === selectedId ? ' selected' : '';
        const titleParts = [];
        const resolutionText = mediaInfo.getResolutionText(v);

        if (resolutionText) {
            titleParts.push(resolutionText);
        }

        if (v.Codec) {
            titleParts.push(v.Codec.toUpperCase());
        }

        return `<option value="${v.Index}" ${selected}>${escapeHtml(v.DisplayTitle || titleParts.join(' '))}</option>`;
    }).join('');
    select.setAttribute('disabled', 'disabled');

    if (tracks.length) {
        page.querySelector('.selectVideoContainer').classList.remove('hide');
    } else {
        page.querySelector('.selectVideoContainer').classList.add('hide');
    }
}

function renderAudioSelections(page, mediaSources) {
    const mediaSource = getSelectedMediaSource(page, mediaSources);

    const tracks = mediaSource.MediaStreams.filter(function (m) {
        return m.Type === 'Audio';
    });
    tracks.sort(itemHelper.sortTracks);
    const select = page.querySelector('.selectAudio');
    select.setLabel(globalize.translate('Audio'));
    const selectedId = mediaSource.DefaultAudioStreamIndex;
    select.innerHTML = tracks.map(function (v) {
        const selected = v.Index === selectedId ? ' selected' : '';
        return `<option value="${v.Index}" ${selected}>${escapeHtml(v.DisplayTitle)}</option>`;
    }).join('');

    if (tracks.length > 1) {
        select.removeAttribute('disabled');
    } else {
        select.setAttribute('disabled', 'disabled');
    }

    if (tracks.length) {
        page.querySelector('.selectAudioContainer').classList.remove('hide');
    } else {
        page.querySelector('.selectAudioContainer').classList.add('hide');
    }
}

function renderSubtitleSelections(page, mediaSources) {
    const mediaSource = getSelectedMediaSource(page, mediaSources);

    const tracks = mediaSource.MediaStreams.filter(function (m) {
        return m.Type === 'Subtitle';
    });
    tracks.sort(itemHelper.sortTracks);
    const select = page.querySelector('.selectSubtitles');
    select.setLabel(globalize.translate('Subtitles'));
    const selectedId = mediaSource.DefaultSubtitleStreamIndex == null ? -1 : mediaSource.DefaultSubtitleStreamIndex;

    let selected = selectedId === -1 ? ' selected' : '';
    select.innerHTML = '<option value="-1">' + globalize.translate('Off') + '</option>' + tracks.map(function (v) {
        selected = v.Index === selectedId ? ' selected' : '';
        return `<option value="${v.Index}" ${selected}>${escapeHtml(v.DisplayTitle)}</option>`;
    }).join('');

    if (tracks.length > 0) {
        select.removeAttribute('disabled');
    } else {
        select.setAttribute('disabled', 'disabled');
    }

    if (tracks.length) {
        page.querySelector('.selectSubtitlesContainer').classList.remove('hide');
    } else {
        page.querySelector('.selectSubtitlesContainer').classList.add('hide');
    }
}

function reloadPlayButtons(page, item) {
    let canPlay = false;

    if (item.Type == 'Program') {
        const now = new Date();

        if (now >= datetime.parseISO8601Date(item.StartDate, true) && now < datetime.parseISO8601Date(item.EndDate, true)) {
            hideAll(page, 'btnPlay', true);
            canPlay = true;
        } else {
            hideAll(page, 'btnPlay');
        }

        hideAll(page, 'btnReplay');
        hideAll(page, 'btnInstantMix');
        hideAll(page, 'btnShuffle');
    } else if (playbackManager.canPlay(item)) {
        hideAll(page, 'btnPlay', true);
        const enableInstantMix = ['Audio', 'MusicAlbum', 'MusicGenre', 'MusicArtist'].indexOf(item.Type) !== -1;
        hideAll(page, 'btnInstantMix', enableInstantMix);
        const enableShuffle = item.IsFolder || ['MusicAlbum', 'MusicGenre', 'MusicArtist'].indexOf(item.Type) !== -1;
        hideAll(page, 'btnShuffle', enableShuffle);
        canPlay = true;

        const isResumable = (item.UserData?.PlaybackPositionTicks || 0) > 0;
        hideAll(page, 'btnReplay', isResumable);

        for (const btnPlay of page.querySelectorAll('.btnPlay')) {
            if (isResumable) {
                btnPlay.title = globalize.translate('ButtonResume');
            } else {
                btnPlay.title = globalize.translate('Play');
            }
            // The short label under the button on phones says the same
            const label = btnPlay.querySelector('.detailButton-label');
            if (label) label.textContent = btnPlay.title;
        }
        setTvPlayLabels(page, item);
        setBookPlayLabel(page, item);
    } else {
        hideAll(page, 'btnPlay');
        hideAll(page, 'btnReplay');
        hideAll(page, 'btnInstantMix');
        hideAll(page, 'btnShuffle');
        // The players load after the start of the app: a page opened at once (a link, the channel of the TV) had no
        // Play then. Once they are there it asks again; the focus goes to Play if it was still on the first buttons.
        whenPluginsReady().then(() => {
            if (!page.isConnected || !playbackManager.canPlay(item)) return;
            reloadPlayButtons(page, item);
            hideAll(page, 'mainDetailButtons', true);
            const focused = document.activeElement;
            if (!focused || focused === document.body || focused.classList.contains('btnPlayTrailer')) autoFocus(page);
        });
    }

    return canPlay;
}

function reloadUserDataButtons(page, item) {
    let i;
    let length;
    const btnPlaystates = page.querySelectorAll('.btnPlaystate');

    for (i = 0, length = btnPlaystates.length; i < length; i++) {
        const btnPlaystate = btnPlaystates[i];

        if (itemHelper.canMarkPlayed(item)) {
            btnPlaystate.classList.remove('hide');
            btnPlaystate.setItem(item);
        } else {
            btnPlaystate.classList.add('hide');
            btnPlaystate.setItem(null);
        }
    }

    const btnUserRatings = page.querySelectorAll('.btnUserRating');

    for (i = 0, length = btnUserRatings.length; i < length; i++) {
        const btnUserRating = btnUserRatings[i];

        if (itemHelper.canRate(item)) {
            btnUserRating.classList.remove('hide');
            btnUserRating.setItem(item);
        } else {
            btnUserRating.classList.add('hide');
            btnUserRating.setItem(null);
        }
    }
}

function getArtistLinksHtml(artists, serverId, context) {
    const html = [];
    const numberOfArtists = artists.length;

    for (let i = 0; i < Math.min(numberOfArtists, 10); i++) {
        const artist = artists[i];
        const href = appRouter.getRouteUrl(artist, {
            context,
            itemType: 'MusicArtist',
            serverId
        });
        html.push('<a style="color:inherit;" class="button-link" is="emby-linkbutton" href="' + href + '">' + escapeHtml(artist.Name) + '</a>');
    }

    let fullHtml = html.join(' / ');

    if (numberOfArtists > 10) {
        fullHtml = globalize.translate('AndOtherArtists', fullHtml, numberOfArtists - 10);
    }

    return fullHtml;
}

/**
 * Renders the item's name block
 * @param {Object} item - Item used to render the name.
 * @param {HTMLDivElement} container - Container to render the information into.
 * @param {Object} context - Application context.
 */
function renderName(item, container, context) {
    const parentNameHtml = [];
    let parentNameLast = false;

    if (item.AlbumArtists) {
        parentNameHtml.push(getArtistLinksHtml(item.AlbumArtists, item.ServerId, context));
        parentNameLast = true;
    } else if (item.ArtistItems?.length && item.Type === 'MusicVideo') {
        parentNameHtml.push(getArtistLinksHtml(item.ArtistItems, item.ServerId, context));
        parentNameLast = true;
    } else if (item.SeriesName && item.Type === 'Episode') {
        parentNameHtml.push(`<a style="color:inherit;" class="button-link itemAction" is="emby-linkbutton" href="#" data-action="${ItemAction.Link}" data-id="${item.SeriesId}" data-serverid="${item.ServerId}" data-type="Series" data-isfolder="true">${escapeHtml(item.SeriesName)}</a>`);
    } else if (item.IsSeries || item.EpisodeTitle) {
        parentNameHtml.push(escapeHtml(item.Name));
    }

    if (item.SeriesName && item.Type === 'Season') {
        parentNameHtml.push(`<a style="color:inherit;" class="button-link itemAction" is="emby-linkbutton" href="#" data-action="${ItemAction.Link}" data-id="${item.SeriesId}" data-serverid="${item.ServerId}" data-type="Series" data-isfolder="true">${escapeHtml(item.SeriesName)}</a>`);
    } else if (item.ParentIndexNumber != null && item.Type === 'Episode') {
        parentNameHtml.push(`<a style="color:inherit;" class="button-link itemAction" is="emby-linkbutton" href="#" data-action="${ItemAction.Link}" data-id="${item.SeasonId}" data-serverid="${item.ServerId}" data-type="Season" data-isfolder="true">${escapeHtml(item.SeasonName)}</a>`);
    } else if (item.ParentIndexNumber != null && item.IsSeries) {
        parentNameHtml.push(escapeHtml(item.SeasonName || 'S' + item.ParentIndexNumber));
    } else if (item.Album && item.AlbumId && (item.Type === 'MusicVideo' || item.Type === 'Audio')) {
        parentNameHtml.push(`<a style="color:inherit;" class="button-link itemAction" is="emby-linkbutton" href="#" data-action="${ItemAction.Link}" data-id="${item.AlbumId}" data-serverid="${item.ServerId}" data-type="MusicAlbum" data-isfolder="true">${escapeHtml(item.Album)}</a>`);
    } else if (item.Album) {
        parentNameHtml.push(escapeHtml(item.Album));
    }

    // FIXME: This whole section needs some refactoring, so it becames easier to scale across all form factors. See GH #1022
    let html = '';
    const tvShowHtml = parentNameHtml[0];
    const tvSeasonHtml = parentNameHtml[1];

    if (parentNameHtml.length) {
        if (parentNameLast) {
            // Music
            if (layoutManager.mobile) {
                html = '<h3 class="parentName musicParentName">' + parentNameHtml.join('</br>') + '</h3>';
            } else {
                html = '<h3 class="parentName musicParentName focuscontainer-x">' + parentNameHtml.join(' - ') + '</h3>';
            }
        } else {
            html = '<h1 class="parentName focuscontainer-x"><bdi>' + tvShowHtml + '</bdi></h1>';
        }
    }

    const name = escapeHtml(itemHelper.getDisplayName(item, {
        includeParentInfo: false
    }));

    if (html && !parentNameLast) {
        if (tvSeasonHtml) {
            html += '<h3 class="itemName infoText subtitle focuscontainer-x"><bdi>' + tvSeasonHtml + ' - ' + name + '</bdi></h3>';
        } else {
            html += '<h3 class="itemName infoText subtitle"><bdi>' + name + '</bdi></h3>';
        }
    } else if (item.OriginalTitle && item.OriginalTitle != item.Name) {
        html = '<h1 class="itemName infoText parentNameLast withOriginalTitle"><bdi>' + name + '</bdi></h1>' + html;
    } else {
        html = '<h1 class="itemName infoText parentNameLast"><bdi>' + name + '</bdi></h1>' + html;
    }

    if (item.OriginalTitle && item.OriginalTitle != item.Name) {
        html += '<h4 class="itemName infoText originalTitle">' + escapeHtml(item.OriginalTitle) + '</h4>';
    }

    container.innerHTML = html;

    if (html.length) {
        container.classList.remove('hide');
    } else {
        container.classList.add('hide');
    }
}

function setTrailerButtonVisibility(page, item) {
    // Online trailers come from the server (TMDb, in the library language); local trailer files play as always
    const hasOnlineTrailer = (item.Type === 'Movie' || item.Type === 'Series') && (item.ProviderIds?.Tmdb || item.RemoteTrailers?.length);
    if (item.LocalTrailerCount || hasOnlineTrailer) {
        hideAll(page, 'btnPlayTrailer', true);
    } else {
        hideAll(page, 'btnPlayTrailer');
    }
}

function renderBackdrop(page, item) {
    // Cosmic: the artwork lives in the banner on top of the page
    if (page.querySelector('.cosmicHero')) {
        clearBackdrop();
        return;
    }

    if (!layoutManager.mobile && dom.getWindowSize().innerWidth >= 1000) {
        const isBannerEnabled = !layoutManager.tv && userSettings.detailsBanner();
        // If backdrops are disabled, but the header banner is enabled, add a class to the page to disable the transparency
        page.classList.toggle('noBackdropTransparency', isBannerEnabled && !userSettings.enableBackdrops());

        setBackdrops([item], null, isBannerEnabled);
    } else {
        clearBackdrop();
    }
}

function renderHeaderBackdrop(page, item, apiClient) {
    // Details banner is disabled in user settings (the cosmic banner is always on)
    if (!page.querySelector('.cosmicHero') && !userSettings.detailsBanner()) {
        return false;
    }

    // Disable item backdrop for books and people because they only have primary images
    if (item.Type === 'Person' || item.Type === 'Book') {
        return false;
    }

    let hasbackdrop = false;
    const itemBackdropElement = page.querySelector('#itemBackdrop');

    const imgUrl = getItemBackdropImageUrl(apiClient, item, { maxWidth: dom.getScreenWidth() }, false);

    if (imgUrl) {
        imageLoader.lazyImage(itemBackdropElement, imgUrl);
        hasbackdrop = true;
    } else {
        itemBackdropElement.style.backgroundImage = '';
    }

    return hasbackdrop;
}

function reloadFromItem(instance, page, params, item, user) {
    const apiClient = ServerConnections.getApiClient(item.ServerId);

    libraryMenu.setTitle('');
    unmount(instance);

    // Start rendering the artwork first
    renderImage(page, item, apiClient);

    renderLogo(page, item, apiClient);

    // Render the header backdrop (banner)
    const hasHeroBackdrop = renderHeaderBackdrop(page, item, apiClient);
    page.querySelector('.cosmicHero')?.classList.toggle('cosmicHero-noBackdrop', !hasHeroBackdrop);
    renderHeroBadges(page, item, apiClient);

    renderBackdrop(page, item);

    // Render the main information for the item
    renderName(item, page.querySelector('.nameContainer'), params.context);
    renderDetails(page, instance, item, apiClient, params.context);
    renderTrackSelections(page, instance, item);

    renderSeriesTimerEditor(page, item, apiClient, user);
    renderTimerEditor(page, item, apiClient, user);
    setInitialCollapsibleState(page, item, apiClient, params.context, user);
    const canPlay = reloadPlayButtons(page, item);

    setTrailerButtonVisibility(page, item);
    page.querySelector('.btnCosmicInfo')?.classList.toggle('hide', ![ 'Movie', 'Series', 'Season', 'Episode', 'Video', 'MusicVideo', 'BoxSet', 'Trailer' ].includes(item.Type));

    if (item.Type !== 'Program' || canPlay) {
        hideAll(page, 'mainDetailButtons', true);
    } else {
        hideAll(page, 'mainDetailButtons');
    }

    showRecordingFields(instance, page, item, user);
    const groupedVersions = (item.MediaSources || []).filter(function (g) {
        return g.Type == 'Grouping';
    });

    if (canDownloadItem(item) && user.Policy.EnableContentDownloading) {
        hideAll(page, 'btnDownload', true);
    }

    if (user.Policy.IsAdministrator && groupedVersions.length) {
        page.querySelector('.btnSplitVersions').classList.remove('hide');
    } else {
        page.querySelector('.btnSplitVersions').classList.add('hide');
    }

    itemContextMenu.getCommands(getContextMenuOptions(item, user)).then(commands => {
        if (commands.length) {
            hideAll(page, 'btnMoreCommands', true);
        } else {
            hideAll(page, 'btnMoreCommands');
        }
    });

    const itemBirthday = page.querySelector('#itemBirthday');

    if (item.Type == 'Person' && item.PremiereDate) {
        try {
            const birthday = datetime.parseISO8601Date(item.PremiereDate, true);
            const durationSinceBorn = intervalToDuration({ start: birthday, end: Date.now() });
            itemBirthday.classList.remove('hide');
            if (item.EndDate) {
                itemBirthday.innerHTML = globalize.translate('BirthDateValue', datetime.toLocaleDateString(birthday));
            } else {
                itemBirthday.innerHTML = `${globalize.translate('BirthDateValue', datetime.toLocaleDateString(birthday))} ${globalize.translate('AgeValue', durationSinceBorn.years)}`;
            }
        } catch (err) {
            console.error(err);
            itemBirthday.classList.add('hide');
        }
    } else {
        itemBirthday.classList.add('hide');
    }

    const itemDeathDate = page.querySelector('#itemDeathDate');

    if (item.Type == 'Person' && item.EndDate) {
        try {
            const deathday = datetime.parseISO8601Date(item.EndDate, true);
            itemDeathDate.classList.remove('hide');
            if (item.PremiereDate) {
                const birthday = datetime.parseISO8601Date(item.PremiereDate, true);
                const durationSinceBorn = intervalToDuration({ start: birthday, end: deathday });

                itemDeathDate.innerHTML = `${globalize.translate('DeathDateValue', datetime.toLocaleDateString(deathday))} ${globalize.translate('AgeValue', durationSinceBorn.years)}`;
            } else {
                itemDeathDate.innerHTML = globalize.translate('DeathDateValue', datetime.toLocaleDateString(deathday));
            }
        } catch (err) {
            console.error(err);
            itemDeathDate.classList.add('hide');
        }
    } else {
        itemDeathDate.classList.add('hide');
    }

    const itemBirthLocation = page.querySelector('#itemBirthLocation');

    if (item.Type == 'Person' && item.ProductionLocations && item.ProductionLocations.length) {
        // The place as text: no map on another site
        const location = escapeHtml(item.ProductionLocations[0]);
        itemBirthLocation.classList.remove('hide');
        itemBirthLocation.innerHTML = globalize.translate('BirthPlaceValue', location);
    } else {
        itemBirthLocation.classList.add('hide');
    }

    renderPersonFacts(page, item);
    setPeopleHeader(page, item);
    instance._unmount.push(...mountBookParts(page, item));
    loading.hide();

    autoFocus(page);
}

/** A person: when they were born (and died) and where, in one line under their name. */
function renderPersonFacts(page, item) {
    page.classList.toggle('cosmicPersonPage', item.Type === 'Person');
    const facts = page.querySelector('.cosmicPersonFacts');
    if (!facts) return;

    const parts = [];
    if (item.Type === 'Person') {
        const long = { year: 'numeric', month: 'long', day: 'numeric' };
        try {
            // Days of the calendar, not instants: the day the server says, in any time zone
            const born = item.PremiereDate ? datetime.parseISO8601Date(item.PremiereDate, false) : null;
            const died = item.EndDate ? datetime.parseISO8601Date(item.EndDate, false) : null;
            const age = born ? globalize.translate('PersonAge', intervalToDuration({ start: born, end: died || Date.now() }).years ?? 0) : '';
            if (born && died) {
                parts.push(`${datetime.toLocaleDateString(born, long)} – ${datetime.toLocaleDateString(died, long)} (${age})`);
            } else if (born) {
                parts.push(`${datetime.toLocaleDateString(born, long)} (${age})`);
            } else if (died) {
                parts.push(globalize.translate('DeathDateValue', datetime.toLocaleDateString(died, long)));
            }
        } catch (err) {
            console.error(err);
        }
        if (item.ProductionLocations?.length) parts.push(item.ProductionLocations[0]);

        // Biographies taken from other sites link to them: only their words, so the remote stops on the buttons
        page.querySelectorAll('.cosmicHeroOverview .overview a').forEach(link => {
            link.replaceWith(document.createTextNode(link.textContent || ''));
        });
    }
    facts.textContent = parts.join(' · ');
    facts.classList.toggle('hide', !parts.length);
}

function logoImageUrl(item, apiClient, options) {
    options = options || {};
    options.type = 'Logo';

    if (item.ImageTags?.Logo) {
        options.tag = item.ImageTags.Logo;
        return apiClient.getScaledImageUrl(item.Id, options);
    }

    if (item.ParentLogoImageTag) {
        options.tag = item.ParentLogoImageTag;
        return apiClient.getScaledImageUrl(item.ParentLogoItemId, options);
    }

    return null;
}

function renderLogo(page, item, apiClient) {
    const detailLogo = page.querySelector('.detailLogo');

    const url = logoImageUrl(item, apiClient, {});

    if (url) {
        detailLogo.classList.remove('hide');
        imageLoader.setLazyImage(detailLogo, url);
    } else {
        detailLogo.classList.add('hide');
    }
    page.classList.toggle('cosmicHasLogo', !!url && (item.Type === 'Movie' || item.Type === 'Series'));
}

function showRecordingFields(instance, page, item, user) {
    if (!instance.currentRecordingFields) {
        const recordingFieldsElement = page.querySelector('.recordingFields');

        if (item.Type == 'Program' && user.Policy.EnableLiveTvManagement) {
            import('components/recordingcreator/recordingfields').then(({ default: RecordingFields }) => {
                instance.currentRecordingFields = new RecordingFields({
                    parent: recordingFieldsElement,
                    programId: item.Id,
                    serverId: item.ServerId
                });
                recordingFieldsElement.classList.remove('hide');
            });
        } else {
            recordingFieldsElement.classList.add('hide');
            recordingFieldsElement.innerHTML = '';
        }
    }
}

/** The links to other sites (the home page of a movie, IMDb, TMDb…) are not shown: the app sends no one out of it. */
function renderLinks(page) {
    const externalLinksElem = page.querySelector('.itemExternalLinks');
    if (!externalLinksElem) return;
    externalLinksElem.innerHTML = '';
    externalLinksElem.classList.add('hide');
}

function renderDetailImage(apiClient, elem, item, loader) {
    const html = buildCardImage(
        apiClient,
        item,
        { width: dom.getWindowSize().innerWidth * 0.25 }
    );

    elem.innerHTML = html;
    loader.lazyChildren(elem);
}

function renderImage(page, item, apiClient) {
    page.querySelectorAll('.detailImageContainer')
        .forEach(elem => {
            renderDetailImage(
                apiClient,
                elem,
                item,
                imageLoader
            );
        });
}

function setPeopleHeader(page, item) {
    if (item.MediaType == 'Audio' || item.Type == 'MusicAlbum' || item.MediaType == 'Book' || item.MediaType == 'Photo') {
        page.querySelector('#peopleHeader').innerHTML = globalize.translate('People');
    } else {
        page.querySelector('#peopleHeader').innerHTML = globalize.translate('HeaderCastAndCrew');
    }
}

function renderNextUp(page, item, user) {
    const section = page.querySelector('.nextUpSection');

    if (item.Type != 'Series') {
        section.classList.add('hide');
        return;
    }

    ServerConnections.getApiClient(item.ServerId).getNextUpEpisodes({
        SeriesId: item.Id,
        UserId: user.Id,
        Fields: 'MediaSourceCount'
    }).then(function (result) {
        if (result.Items.length) {
            section.classList.remove('hide');
        } else {
            section.classList.add('hide');
        }

        const html = cardBuilder.getCardsHtml({
            items: result.Items,
            shape: 'overflowBackdrop',
            showTitle: true,
            displayAsSpecial: item.Type == 'Season' && item.IndexNumber,
            overlayText: false,
            centerText: true,
            overlayPlayButton: true
        });
        const itemsContainer = section.querySelector('.nextUpItems');
        itemsContainer.innerHTML = html;
        imageLoader.lazyChildren(itemsContainer);
    });
}

function setInitialCollapsibleState(page, item, apiClient, context, user) {
    page.querySelector('.collectionItems').innerHTML = '';

    if (item.Type == 'Playlist') {
        page.querySelector('#listChildrenCollapsible').classList.remove('hide');
        page.querySelector('#childrenCollapsible').classList.add('hide');
        renderPlaylistItems(page, item);
    } else if (item.Type == 'Studio' || item.Type == 'Person' || item.Type == 'Genre' || item.Type == 'MusicGenre' || item.Type == 'MusicArtist') {
        page.querySelector('#listChildrenCollapsible').classList.remove('hide');
        page.querySelector('#childrenCollapsible').classList.add('hide');
        renderItemsByName(page, item, user);
    } else if (item.IsFolder) {
        if (item.Type == 'BoxSet') {
            page.querySelector('#listChildrenCollapsible').classList.add('hide');
            page.querySelector('#childrenCollapsible').classList.add('hide');
        }

        renderChildren(page, item);
    } else {
        page.querySelector('#listChildrenCollapsible').classList.add('hide');
        page.querySelector('#childrenCollapsible').classList.add('hide');
    }

    // TV: a series shows its seasons and episodes instead of the next up card and the season posters
    renderTvEpisodes(page, item, apiClient);

    if (item.Type == 'Series') {
        renderSeriesSchedule(page, item);
        renderNextUp(page, item, user);
    } else {
        page.querySelector('.nextUpSection').classList.add('hide');
    }

    renderScenes(page, item);

    if (item.SpecialFeatureCount > 0) {
        page.querySelector('#specialsCollapsible').classList.remove('hide');
        renderSpecials(page, item, user);
    } else {
        page.querySelector('#specialsCollapsible').classList.add('hide');
    }

    const mergeablePersonTypes = new Set([
        PersonKind.Writer,
        PersonKind.Director,
        PersonKind.Producer
    ]);

    const cast = [];
    const guestCast = [];
    const crewByPersonId = new Map();
    (item.People || []).forEach(p => {
        if (p.Type === PersonKind.GuestStar) {
            guestCast.push(p);
        } else if (p.Type === PersonKind.Artist || p.Type === PersonKind.AlbumArtist) {
            // TODO remove this exclusion when artists are migrated to the persons endpoint
            return;
        } else {
            const isMergeableCrew = p.Id && mergeablePersonTypes.has(p.Type);
            const existingIndex = isMergeableCrew ? crewByPersonId.get(p.Id) : undefined;

            if (existingIndex !== undefined) {
                cast[existingIndex].RoleList.push({ Type: p.Type, Role: p.Role });
            } else {
                if (isMergeableCrew) {
                    crewByPersonId.set(p.Id, cast.length);
                }
                cast.push(isMergeableCrew ? { ...p, RoleList: [{ Type: p.Type, Role: p.Role }] } : p);
            }
        }
    });

    renderCast(page, item, cast);
    renderGuestCast(page, item, guestCast);

    if (item.PartCount && item.PartCount > 1) {
        page.querySelector('#additionalPartsCollapsible').classList.remove('hide');
        renderAdditionalParts(page, item, user);
    } else {
        page.querySelector('#additionalPartsCollapsible').classList.add('hide');
    }

    if (item.Type == BaseItemKind.MusicAlbum) {
        renderMusicVideos(page, item, user);
    } else {
        page.querySelector('#musicVideosCollapsible').classList.add('hide');
    }
}

function toggleLineClamp(clampTarget, e) {
    const expandButton = e.target;
    const clampClassName = 'detail-clamp-text';

    if (clampTarget.classList.contains(clampClassName)) {
        clampTarget.classList.remove(clampClassName);
        expandButton.innerHTML = globalize.translate('ShowLess');
    } else {
        clampTarget.classList.add(clampClassName);
        expandButton.innerHTML = globalize.translate('ShowMore');
    }
}

function renderOverview(page, item) {
    const overviewElements = page.querySelectorAll('.overview');

    if (overviewElements.length > 0) {
        // eslint-disable-next-line sonarjs/disabled-auto-escaping
        const overview = DOMPurify.sanitize(markdownIt({ html: true }).render(item.Overview || ''));

        if (overview) {
            for (const overviewElemnt of overviewElements) {
                overviewElemnt.innerHTML = '<bdi>' + overview + '</bdi>';
                overviewElemnt.classList.remove('hide');
                overviewElemnt.classList.add('detail-clamp-text');

                // Grab the sibling element to control the expand state
                const expandButton = overviewElemnt.parentElement.querySelector('.overview-expand');

                // Detect if we have overflow of text. Based on this StackOverflow answer
                // https://stackoverflow.com/a/35157976
                if (Math.abs(overviewElemnt.scrollHeight - overviewElemnt.offsetHeight) > 2) {
                    expandButton.classList.remove('hide');
                } else {
                    expandButton.classList.add('hide');
                }

                expandButton.addEventListener('click', toggleLineClamp.bind(null, overviewElemnt));

                for (const anchor of overviewElemnt.querySelectorAll('a')) {
                    anchor.setAttribute('target', '_blank');
                }
            }
        } else {
            for (const overviewElemnt of overviewElements) {
                overviewElemnt.innerHTML = '';
                overviewElemnt.classList.add('hide');
            }
        }
    }
}

function renderMiscInfo(page, item) {
    const primaryItemMiscInfo = page.querySelectorAll('.itemMiscInfo-primary');

    for (const miscInfo of primaryItemMiscInfo) {
        mediaInfo.fillPrimaryMediaInfo(miscInfo, item, {
            interactive: true,
            episodeTitle: false,
            subtitles: false,
            release: true
        });

        if (miscInfo.innerHTML && item.Type !== 'SeriesTimer') {
            miscInfo.classList.remove('hide');
        } else {
            miscInfo.classList.add('hide');
        }
    }

    const secondaryItemMiscInfo = page.querySelectorAll('.itemMiscInfo-secondary');

    for (const miscInfo of secondaryItemMiscInfo) {
        mediaInfo.fillSecondaryMediaInfo(miscInfo, item, {
            interactive: true
        });

        if (miscInfo.innerHTML && item.Type !== 'SeriesTimer') {
            miscInfo.classList.remove('hide');
        } else {
            miscInfo.classList.add('hide');
        }
    }
}

function renderTagline(page, item) {
    const taglineElement = page.querySelector('.tagline');

    if (item.Taglines?.length) {
        taglineElement.classList.remove('hide');
        taglineElement.innerHTML = '<bdi>' + escapeHtml(item.Taglines[0]) + '</bdi>';
    } else {
        taglineElement.classList.add('hide');
    }
}

function renderDetails(page, instance, item, apiClient, context) {
    const itemDetailsGroup = page.querySelector('.itemDetailsGroup');

    if (itemDetailsGroup) {
        itemDetailsGroup.innerHTML = '';

        const metadataTypes = [
            PersonKind.Author,
            PersonKind.Creator,
            PersonKind.Director,
            PersonKind.Writer,
            BaseItemKind.Studio,
            BaseItemKind.Genre
        ];

        for (const type of metadataTypes) {
            const renderTarget = document.createElement('div');
            const unmountMethod = renderComponent(ItemDetailsMetadataList, { type, item, context: inferContext(item) }, renderTarget);

            instance._unmount.push(unmountMethod);
            itemDetailsGroup.appendChild(renderTarget);
        }
    }

    renderItemCollections(page, item, apiClient, context);
    renderArtistAndSimilar(page, item, context);
    renderMoreFromSeason(page, item, apiClient);
    renderSeasonNav(page, item, apiClient);
    renderMoreFromArtist(page, item, apiClient);
    renderChannelGuide(page, apiClient, item);
    renderTagline(page, item);
    renderOverview(page, item);
    renderMiscInfo(page, item);
    reloadUserDataButtons(page, item);
    renderLyricsContainer(page, item, apiClient);

    // Don't allow redirection to other websites from the TV layout
    if (!layoutManager.tv && appHost.supports(AppFeature.ExternalLinks)) {
        renderLinks(page);
    }

    renderTags(page, item);
    renderSeriesAirTime(page, item);
}

function enableScrollX() {
    return browser.mobile && window.screen.availWidth <= 1000;
}

function renderLyricsContainer(view, item, apiClient) {
    const lyricContainer = view.querySelector('.lyricsContainer');
    if (lyricContainer && item.HasLyrics) {
        if (item.Type !== 'Audio') {
            lyricContainer.classList.add('hide');
            return;
        }
        //get lyrics
        apiClient.ajax({
            url: apiClient.getUrl('Audio/' + item.Id + '/Lyrics'),
            type: 'GET',
            dataType: 'json'
        }).then((response) => {
            if (!response.Lyrics) {
                lyricContainer.classList.add('hide');
                return;
            }
            lyricContainer.classList.remove('hide');
            const itemsContainer = lyricContainer.querySelector('.itemsContainer');
            if (itemsContainer) {
                const html = response.Lyrics.reduce((htmlAccumulator, lyric) => {
                    htmlAccumulator += escapeHtml(lyric.Text) + '<br/>';
                    return htmlAccumulator;
                }, '');
                itemsContainer.innerHTML = html;
            }
        }).catch(() => {
            lyricContainer.classList.add('hide');
        });
    }
}

/**
 * Bar on season and episode pages: back to the series and one pill per season.
 * On a season page the pills open the season; on an episode page they swap the episode row below.
 */
function renderSeasonNav(view, item, apiClient) {
    const nav = view.querySelector('.cosmicSeasonNav');
    if (!nav) return;

    if ((item.Type !== 'Season' && item.Type !== 'Episode') || !item.SeriesId) {
        nav.classList.add('hide');
        nav.innerHTML = '';
        return;
    }

    const currentSeasonId = item.Type === 'Season' ? item.Id : item.SeasonId;
    apiClient.getSeasons(item.SeriesId, {
        userId: apiClient.getCurrentUserId()
    }).then(function (result) {
        const seasons = result.Items || [];
        const seriesHref = appRouter.getRouteUrl({ Id: item.SeriesId, ServerId: item.ServerId, Type: 'Series', IsFolder: true });
        let html = '<a is="emby-linkbutton" class="cosmicSeasonNav-back" href="' + seriesHref + '">'
            + '<span class="material-icons" aria-hidden="true">arrow_back</span>'
            + escapeHtml(item.SeriesName || globalize.translate('Series')) + '</a>';

        if (seasons.length > 1 || item.Type === 'Episode') {
            html += '<div class="cosmicSeasonNav-pills" role="tablist" aria-label="' + escapeHtml(globalize.translate('HeaderSeasons')) + '">';
            html += seasons.map(function (s) {
                const active = s.Id === currentSeasonId ? ' active' : '';
                const name = escapeHtml(s.Name || ('S' + s.IndexNumber));
                if (item.Type === 'Episode') {
                    return '<button type="button" role="tab" class="cosmicSeasonPill' + active + '" aria-selected="' + !!active
                        + '" data-id="' + s.Id + '" data-name="' + name + '">' + name + '</button>';
                }
                return '<a is="emby-linkbutton" role="tab" class="cosmicSeasonPill' + active + '" aria-selected="' + !!active
                    + '" href="' + appRouter.getRouteUrl(s) + '">' + name + '</a>';
            }).join('');
            html += '</div>';
        }

        nav.innerHTML = html;
        nav.classList.remove('hide');

        if (item.Type === 'Episode') {
            nav.querySelectorAll('button.cosmicSeasonPill').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    nav.querySelectorAll('.cosmicSeasonPill').forEach(function (p) {
                        p.classList.toggle('active', p === btn);
                        p.setAttribute('aria-selected', String(p === btn));
                    });
                    renderMoreFromSeason(view, item, apiClient, btn.dataset.id, btn.getAttribute('data-name'));
                    view.querySelector('.moreFromSeasonSection')?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' });
                });
            });
        }
    });
}

function renderMoreFromSeason(view, item, apiClient, seasonId, seasonName) {
    const section = view.querySelector('.moreFromSeasonSection');

    if (section) {
        if (item.Type !== 'Episode' || !item.SeasonId || !item.SeriesId) {
            section.classList.add('hide');
            return;
        }

        const targetSeasonId = seasonId || item.SeasonId;
        const otherSeason = targetSeasonId !== item.SeasonId;
        const userId = apiClient.getCurrentUserId();
        apiClient.getEpisodes(item.SeriesId, {
            SeasonId: targetSeasonId,
            UserId: userId,
            Fields: 'ItemCounts,PrimaryImageAspectRatio,CanDelete,MediaSourceCount'
        }).then(function (result) {
            if (result.Items.length < (otherSeason ? 1 : 2)) {
                section.classList.add('hide');
                return;
            }

            section.classList.remove('hide');
            section.querySelector('h2').innerText = otherSeason ?
                (seasonName || '') :
                globalize.translate('MoreFromValue', item.SeasonName);
            const itemsContainer = section.querySelector('.itemsContainer');
            cardBuilder.buildCards(result.Items, {
                parentContainer: section,
                itemsContainer: itemsContainer,
                shape: 'overflowBackdrop',
                sectionTitleTagName: 'h2',
                scalable: true,
                showTitle: true,
                overlayText: false,
                centerText: true,
                includeParentInfoInTitle: false,
                allowBottomPadding: false
            });
            const card = otherSeason ? itemsContainer.querySelector('.card') : itemsContainer.querySelector('.card[data-id="' + item.Id + '"]');

            if (card) {
                setTimeout(function () {
                    section.querySelector('.emby-scroller').toStart(card.previousSibling || card, true);
                }, 100);
            }
        });
    }
}

/** A row of albums in a section of the page (shown). */
function renderAlbumRow(section, albums, coverImage = true) {
    section.classList.remove('hide');
    cardBuilder.buildCards(albums, {
        parentContainer: section,
        itemsContainer: section.querySelector('.itemsContainer'),
        shape: 'autooverflow',
        sectionTitleTagName: 'h2',
        scalable: true,
        coverImage,
        showTitle: true,
        showParentTitle: false,
        centerText: true,
        overlayText: false,
        overlayPlayButton: true,
        showYear: true
    });
}

function renderMoreFromArtist(view, item, apiClient) {
    const section = view.querySelector('.moreFromArtistSection');
    const versionsSection = view.querySelector('.otherVersionsSection');
    versionsSection?.classList.add('hide');

    if (section) {
        if (item.Type !== 'MusicArtist' && item.Type !== 'Audio' && (item.Type !== 'MusicAlbum' || !item.AlbumArtists || !item.AlbumArtists.length)) {
            section.classList.add('hide');
            return;
        }

        const query = {
            IncludeItemTypes: 'MusicAlbum',
            Recursive: true,
            ExcludeItemIds: item.Id,
            SortBy: 'PremiereDate,ProductionYear,SortName',
            SortOrder: 'Descending'
        };

        if (item.Type === 'MusicArtist') {
            query.ContributingArtistIds = item.Id;
        } else {
            query.AlbumArtistIds = item.AlbumArtists.map(artist => artist.Id).join(',');
        }

        apiClient.getItems(apiClient.getCurrentUserId(), query).then(function (result) {
            // An album: its Deluxe, Remastered… versions apart, not mixed with the other albums of the artist
            const versions = item.Type === 'MusicAlbum' ? otherVersionsOf(item, result.Items) : [];
            const others = result.Items.filter(album => !versions.includes(album));

            if (versionsSection && versions.length) renderAlbumRow(versionsSection, versions);

            if (!others.length) {
                section.classList.add('hide');
                return;
            }

            if (item.Type === 'MusicArtist') {
                section.querySelector('h2').innerText = globalize.translate('HeaderAppearsOn');
            } else {
                section.querySelector('h2').innerText = globalize.translate('MoreFromValue', item.AlbumArtists[0].Name);
            }

            renderAlbumRow(section, others, item.Type === 'MusicArtist' || item.Type === 'MusicAlbum');
        });
    }
}

function renderItemCollections(page, item, apiClient, context) {
    const section = page.querySelector('#collectionsCollapsible');

    if (!section) {
        return;
    }

    const api = ServerConnections.getApi(item.ServerId);
    const userId = apiClient.getCurrentUserId();

    if (!api) {
        console.error('[renderItemCollections] No Api instance available for server', item.ServerId);
        section.classList.add('hide');
        return;
    }

    getLibraryApi(api)
        .getItemCollections({
            itemId: item.Id,
            userId,
            fields: [ItemFields.PrimaryImageAspectRatio]
        })
        .then(response => response.data?.Items || [])
        .then(collectionItems => {
            if (!collectionItems.length) {
                section.classList.add('hide');
                return;
            }

            section.classList.remove('hide');
            cardBuilder.buildCards(collectionItems, {
                parentContainer: section,
                itemsContainer: section.querySelector('.collectionsContent'),
                shape: 'overflowPortrait',
                sectionTitleTagName: 'h2',
                scalable: true,
                centerText: true,
                showTitle: true,
                showParentTitle: false,
                overlayText: false,
                overlayPlayButton: false,
                coverImage: true,
                // Similar to "More Like This"
                showYear: item.Type === 'Movie' || item.Type === 'Trailer' || item.Type === 'Series',
                context
            });
        }).catch(() => {
            section.classList.add('hide');
        });
}

/**
 * An artist: its popular songs, similar artists by how they sound and its biography; anything else (or an artist
 * without plays nor analysis), the similar items of Jellyfin.
 */
function renderArtistAndSimilar(page, item, context) {
    renderArtistPopular(page, item)
        .then(popular => renderSimilarArtists(page, item, popular))
        .then(done => {
            if (!done) renderSimilarItems(page, item, context);
        })
        .catch(() => renderSimilarItems(page, item, context));
}

function renderSimilarItems(page, item, context) {
    const similarCollapsible = page.querySelector('#similarCollapsible');

    if (similarCollapsible) {
        if (item.Type != 'Movie' && item.Type != 'Trailer' && item.Type != 'Series' && item.Type != 'Program' && item.Type != 'Recording' && item.Type != 'MusicAlbum' && item.Type != 'MusicArtist' && item.Type != 'Playlist' && item.Type != 'Audio') {
            similarCollapsible.classList.add('hide');
            return;
        }

        similarCollapsible.classList.remove('hide');
        const apiClient = ServerConnections.getApiClient(item.ServerId);
        const options = {
            userId: apiClient.getCurrentUserId(),
            limit: 12,
            fields: 'PrimaryImageAspectRatio,CanDelete'
        };

        if (item.Type == 'MusicAlbum' && item.AlbumArtists && item.AlbumArtists.length) {
            options.ExcludeArtistIds = item.AlbumArtists[0].Id;
        }

        apiClient.getSimilarItems(item.Id, options).then(function (result) {
            if (!result.Items.length) {
                similarCollapsible.classList.add('hide');
                return;
            }

            // Albums like this one, for the listener
            similarCollapsible.querySelector('h2').innerText = globalize.translate(item.Type == 'MusicAlbum' ? 'MhYouMayLike' : 'HeaderMoreLikeThis');

            similarCollapsible.classList.remove('hide');
            let html = '';
            html += cardBuilder.getCardsHtml({
                items: result.Items,
                shape: 'autooverflow',
                showParentTitle: item.Type == 'MusicAlbum',
                centerText: true,
                showTitle: true,
                context: context,
                lazy: true,
                showDetailsMenu: true,
                coverImage: item.Type == 'MusicAlbum' || item.Type == 'MusicArtist',
                overlayPlayButton: true,
                overlayText: false,
                showYear: item.Type === 'Movie' || item.Type === 'Trailer' || item.Type === 'Series'
            });
            const similarContent = similarCollapsible.querySelector('.similarContent');
            similarContent.innerHTML = html;
            imageLoader.lazyChildren(similarContent);
        });
    }
}

function renderSeriesAirTime(page, item) {
    const seriesAirTime = page.querySelector('#seriesAirTime');
    if (item.Type != 'Series') {
        seriesAirTime.classList.add('hide');
        return;
    }
    let html = '';
    if (item.AirDays?.length) {
        if (item.AirDays.length == 7) {
            html += 'daily';
        } else {
            html += item.AirDays.map(function (a) {
                return a + 's';
            }).join(',');
        }
    }
    if (item.AirTime) {
        html += ' at ' + item.AirTime;
    }
    if (html) {
        html = (item.Status == 'Ended' ? 'Aired ' : 'Airs ') + html;
        seriesAirTime.innerHTML = html;
        seriesAirTime.classList.remove('hide');
    } else {
        seriesAirTime.classList.add('hide');
    }
}

function renderTags(page, item) {
    const itemTags = page.querySelector('.itemTags');
    const tagElements = [];
    let tags = item.Tags || [];

    if (item.Type === 'Program') {
        tags = [];
    }

    tags.forEach(tag => {
        const href = appRouter.getRouteUrl('tag', {
            tag,
            serverId: item.ServerId
        });
        tagElements.push(
            `<a href="${href}" class="button-link" is="emby-linkbutton">`
            + escapeHtml(tag)
            + '</a>'
        );
    });

    if (tagElements.length) {
        itemTags.innerHTML = globalize.translate('TagsValue', tagElements.join(', '));
        itemTags.classList.remove('hide');
    } else {
        itemTags.innerHTML = '';
        itemTags.classList.add('hide');
    }
}

function renderChildren(page, item) {
    const childrenCollapsible = page.querySelector(LIST_VIEW_TYPES.includes(item.Type) ? '#listChildrenCollapsible' : '#childrenCollapsible');
    const childrenItemsContainer = childrenCollapsible.querySelector('.itemsContainer');

    let fields = 'ItemCounts,PrimaryImageAspectRatio,CanDelete,MediaSourceCount';
    const query = {
        ParentId: item.Id,
        Fields: fields
    };

    if (item.Type == 'MusicAlbum') {
        query.SortBy = 'ParentIndexNumber,IndexNumber,SortName';
    } else if (item.Type !== 'BoxSet') {
        query.SortBy = 'SortName';
    }

    let promise;
    const apiClient = ServerConnections.getApiClient(item.ServerId);
    const userId = apiClient.getCurrentUserId();

    if (item.Type == 'Series') {
        promise = apiClient.getSeasons(item.Id, {
            userId: userId,
            Fields: fields
        });
    } else if (item.Type == 'Season') {
        fields += ',Overview';
        promise = apiClient.getEpisodes(item.SeriesId, {
            seasonId: item.Id,
            userId: userId,
            Fields: fields
        });
    } else if (item.Type == 'MusicArtist') {
        query.SortBy = 'PremiereDate,ProductionYear,SortName';
    }

    promise = promise || apiClient.getItems(apiClient.getCurrentUserId(), query);
    promise.then(function (result) {
        let html = '';
        let scrollX = false;
        let isList = false;

        if (item.Type == 'MusicAlbum') {
            let showArtist = false;
            for (const track of result.Items) {
                if (!isEqual(track.ArtistItems.map(x => x.Id).sort(), track.AlbumArtists.map(x => x.Id).sort())) {
                    showArtist = true;
                    break;
                }
            }
            const discNumbers = result.Items.map(x => x.ParentIndexNumber);
            html = listView.getListViewHtml({
                items: result.Items,
                smallIcon: true,
                showIndex: new Set(discNumbers).size > 1 || (discNumbers.length >= 1 && discNumbers[0] > 1),
                index: 'disc',
                showIndexNumberLeft: true,
                playFromHere: true,
                action: 'playallfromhere',
                image: false,
                artist: showArtist,
                containerAlbumArtists: item.AlbumArtists
            });
            isList = true;
        } else if (item.Type == 'Series') {
            scrollX = enableScrollX();
            html = cardBuilder.getCardsHtml({
                items: result.Items,
                shape: 'overflowPortrait',
                showTitle: true,
                centerText: true,
                lazy: true,
                overlayPlayButton: true,
                allowBottomPadding: !scrollX
            });
        } else if (item.Type == 'Season' || item.Type == 'Episode') {
            if (item.Type !== 'Episode') {
                isList = true;
            }
            scrollX = item.Type == 'Episode';
            if (result.Items.length < 2 && item.Type === 'Episode') {
                return;
            }

            if (item.Type === 'Episode') {
                html = cardBuilder.getCardsHtml({
                    items: result.Items,
                    shape: 'overflowBackdrop',
                    showTitle: true,
                    displayAsSpecial: item.Type == 'Season' && item.IndexNumber,
                    playFromHere: true,
                    overlayText: true,
                    lazy: true,
                    showDetailsMenu: true,
                    overlayPlayButton: true,
                    allowBottomPadding: !scrollX,
                    includeParentInfoInTitle: false
                });
            } else if (item.Type === 'Season') {
                html = listView.getListViewHtml({
                    items: result.Items,
                    showIndexNumber: false,
                    enableOverview: true,
                    enablePlayedButton: !layoutManager.mobile,
                    infoButton: !layoutManager.mobile,
                    imageSize: 'large',
                    enableSideMediaInfo: false,
                    highlight: false,
                    action: !layoutManager.desktop ? 'link' : 'none',
                    imagePlayButton: true,
                    includeParentInfoInTitle: false
                });
            }
        }

        if (item.Type !== 'BoxSet') {
            childrenCollapsible.classList.remove('hide');
        }
        if (scrollX) {
            childrenItemsContainer.classList.add('scrollX');
            childrenItemsContainer.classList.add('hiddenScrollX');
            childrenItemsContainer.classList.remove('vertical-wrap');
            childrenItemsContainer.classList.remove('vertical-list');
        } else {
            childrenItemsContainer.classList.remove('scrollX');
            childrenItemsContainer.classList.remove('hiddenScrollX');
            childrenItemsContainer.classList.remove('smoothScrollX');
            if (isList) {
                childrenItemsContainer.classList.add('vertical-list');
                childrenItemsContainer.classList.remove('vertical-wrap');
            } else {
                childrenItemsContainer.classList.add('vertical-wrap');
                childrenItemsContainer.classList.remove('vertical-list');
            }
        }
        if (layoutManager.mobile) {
            childrenItemsContainer.classList.remove('padded-right');
        }
        childrenItemsContainer.innerHTML = html;
        imageLoader.lazyChildren(childrenItemsContainer);
        if (item.Type == 'MusicAlbum') {
            markAlbumTracks(childrenItemsContainer, result.Items);
        }
        if (item.Type == 'BoxSet') {
            const collectionItemTypes = [{
                name: globalize.translate('Movies'),
                type: 'Movie'
            }, {
                name: globalize.translate('Series'),
                type: 'Series'
            }, {
                name: globalize.translate('Episodes'),
                type: 'Episode'
            }, {
                name: globalize.translate('HeaderVideos'),
                mediaType: 'Video'
            }, {
                name: globalize.translate('Albums'),
                type: 'MusicAlbum'
            }, {
                name: globalize.translate('Books'),
                type: 'Book'
            }, {
                name: globalize.translate('Collections'),
                type: 'BoxSet'
            }];
            renderCollectionItems(page, item, collectionItemTypes, result.Items);
        }
    });

    let childrenTitle = globalize.translate('Items');
    if (item.Type == 'Season') {
        childrenTitle = globalize.translate('Episodes');
    } else if (item.Type == 'Series') {
        childrenTitle = globalize.translate('HeaderSeasons');
    } else if (item.Type == 'MusicAlbum') {
        childrenTitle = globalize.translate('HeaderTracks');
    }
    childrenCollapsible.querySelectorAll('.sectionTitle > span').forEach(el => {
        el.innerText = childrenTitle;
    });

    if (item.Type == 'MusicAlbum' || item.Type == 'Season') {
        childrenCollapsible.querySelector('.sectionTitle').classList.add('hide');
        childrenCollapsible.classList.add('verticalSection-extrabottompadding');
    } else {
        childrenCollapsible.querySelector('.sectionTitle').classList.remove('hide');
    }
}

function renderItemsByName(page, item, user) {
    import('scripts/itemsByName').then(({ default: ItemsByName }) => {
        ItemsByName.renderItems(page, item, user);
    });
}

function renderPlaylistItems(page, item) {
    import('scripts/playlistViewer').then(({ default: PlaylistViewer }) => {
        PlaylistViewer.render(page, item);
    });
}

function renderProgramsForChannel(page, result) {
    let html = '';
    let currentItems = [];
    let currentStartDate = null;

    for (let i = 0, length = result.Items.length; i < length; i++) {
        const item = result.Items[i];
        const itemStartDate = datetime.parseISO8601Date(item.StartDate);

        if (!(currentStartDate && currentStartDate.toDateString() === itemStartDate.toDateString())) {
            if (currentItems.length) {
                html += '<div class="verticalSection verticalDetailSection">';
                html += '<h2 class="sectionTitle padded-left">' + datetime.toLocaleDateString(currentStartDate, {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric'
                }) + '</h2>';
                html += '<div is="emby-itemscontainer" class="vertical-list padded-left padded-right">' + listView.getListViewHtml({
                    items: currentItems,
                    enableUserDataButtons: false,
                    showParentTitle: true,
                    image: false,
                    showProgramTime: true,
                    mediaInfo: false,
                    parentTitleWithTitle: true
                }) + '</div></div>';
            }

            currentStartDate = itemStartDate;
            currentItems = [];
        }

        currentItems.push(item);
    }

    if (currentItems.length) {
        html += '<div class="verticalSection verticalDetailSection">';
        html += '<h2 class="sectionTitle padded-left">' + datetime.toLocaleDateString(currentStartDate, {
            weekday: 'long',
            month: 'long',
            day: 'numeric'
        }) + '</h2>';
        html += '<div is="emby-itemscontainer" class="vertical-list padded-left padded-right">' + listView.getListViewHtml({
            items: currentItems,
            enableUserDataButtons: false,
            showParentTitle: true,
            image: false,
            showProgramTime: true,
            mediaInfo: false,
            parentTitleWithTitle: true
        }) + '</div></div>';
    }

    page.querySelector('.programGuide').innerHTML = html;
}

function renderChannelGuide(page, apiClient, item) {
    if (item.Type === 'TvChannel') {
        page.querySelector('.programGuideSection').classList.remove('hide');
        apiClient.getLiveTvPrograms({
            ChannelIds: item.Id,
            UserId: apiClient.getCurrentUserId(),
            HasAired: false,
            SortBy: 'StartDate',
            EnableTotalRecordCount: false,
            EnableImages: false,
            ImageTypeLimit: 0,
            EnableUserData: false
        }).then(function (result) {
            renderProgramsForChannel(page, result);
        });
    }
}

function renderSeriesSchedule(page, item) {
    const apiClient = ServerConnections.getApiClient(item.ServerId);
    apiClient.getLiveTvPrograms({
        UserId: apiClient.getCurrentUserId(),
        ImageTypeLimit: 1,
        HasAired: false,
        SortBy: 'StartDate',
        EnableTotalRecordCount: false,
        Limit: 50,
        EnableUserData: false,
        Fields: 'ChannelInfo,ChannelImage',
        LibrarySeriesId: item.Id
    }).then(function (result) {
        if (result.Items.length) {
            page.querySelector('#seriesScheduleSection').classList.remove('hide');
        } else {
            page.querySelector('#seriesScheduleSection').classList.add('hide');
        }

        const html = getProgramScheduleHtml(result.Items, 'programdialog');
        const scheduleTab = page.querySelector('#seriesScheduleList');
        scheduleTab.innerHTML = html;
        imageLoader.lazyChildren(scheduleTab);

        loading.hide();
    });
}

function inferContext(item) {
    if (item.Type === 'Movie' || item.Type === 'BoxSet') {
        return 'movies';
    }

    if (item.Type === 'Series' || item.Type === 'Season' || item.Type === 'Episode') {
        return 'tvshows';
    }

    if (item.Type === 'MusicArtist' || item.Type === 'MusicAlbum' || item.Type === 'Audio' || item.Type === 'AudioBook') {
        return 'music';
    }

    if (item.Type === 'Program') {
        return 'livetv';
    }

    return null;
}

function filterItemsByCollectionItemType(items, typeInfo) {
    const filteredItems = [];
    const leftoverItems = [];
    items.forEach(function(item) {
        if ((typeInfo.mediaType && item.MediaType == typeInfo.mediaType) || (item.Type == typeInfo.type)) {
            filteredItems.push(item);
        } else {
            leftoverItems.push(item);
        }
    });
    return [filteredItems, leftoverItems];
}

function canPlaySomeItemInCollection(items) {
    let i = 0;

    for (let length = items.length; i < length; i++) {
        if (playbackManager.canPlay(items[i])) {
            return true;
        }
    }

    return false;
}

function renderCollectionItems(page, parentItem, types, items) {
    page.querySelector('.collectionItems').classList.remove('hide');
    page.querySelector('.collectionItems').innerHTML = '';

    if (!items.length) {
        renderCollectionItemType(page, parentItem, {
            name: globalize.translate('Items')
        }, items);
    } else {
        let typeItems = [];
        let otherTypeItems = items;

        for (const type of types) {
            [typeItems, otherTypeItems] = filterItemsByCollectionItemType(otherTypeItems, type);

            if (typeItems.length) {
                renderCollectionItemType(page, parentItem, type, typeItems);
            }
        }

        if (otherTypeItems.length) {
            const otherType = {
                name: globalize.translate('HeaderOtherItems')
            };
            renderCollectionItemType(page, parentItem, otherType, otherTypeItems);
        }
    }

    const containers = page.querySelectorAll('.collectionItemsContainer');

    const notifyRefreshNeeded = function () {
        renderChildren(page, parentItem);
    };

    for (const container of containers) {
        container.notifyRefreshNeeded = notifyRefreshNeeded;
    }

    // if nothing in the collection can be played hide play and shuffle buttons
    if (!canPlaySomeItemInCollection(items)) {
        hideAll(page, 'btnPlay', false);
        hideAll(page, 'btnShuffle', false);
    }

    // HACK: Call autoFocuser again because btnPlay may be hidden, but focused by reloadFromItem
    // FIXME: Sometimes focus does not move until all (?) sections are loaded
    autoFocus(page);
}

function renderCollectionItemType(page, parentItem, type, items) {
    let html = '';
    html += '<div class="verticalSection">';
    html += '<div class="sectionTitleContainer sectionTitleContainer-cards padded-left">';
    html += '<h2 class="sectionTitle sectionTitle-cards">';
    html += '<span>' + type.name + '</span>';
    html += '</h2>';
    html += '</div>';
    html += '<div is="emby-itemscontainer" class="itemsContainer collectionItemsContainer vertical-wrap padded-left padded-right">';
    const shape = type.type == 'MusicAlbum' ? getSquareShape(false) : getPortraitShape(false);
    html += cardBuilder.getCardsHtml({
        items: items,
        shape: shape,
        showTitle: true,
        showYear: type.mediaType === 'Video' || type.type === 'Series' || type.type === 'Movie',
        centerText: true,
        lazy: true,
        showDetailsMenu: true,
        overlayMoreButton: true,
        showAddToCollection: false,
        showRemoveFromCollection: true,
        collectionId: parentItem.Id
    });
    html += '</div>';
    html += '</div>';
    const collectionItems = page.querySelector('.collectionItems');
    collectionItems.insertAdjacentHTML('beforeend', html);
    imageLoader.lazyChildren(collectionItems.lastChild);
}

function renderMusicVideos(page, item, user) {
    const request = {
        SortBy: 'SortName',
        SortOrder: 'Ascending',
        IncludeItemTypes: 'MusicVideo',
        Recursive: true,
        Fields: 'PrimaryImageAspectRatio,CanDelete,MediaSourceCount',
        AlbumIds: item.Id
    };

    ServerConnections.getApiClient(item.ServerId).getItems(user.Id, request).then(function (result) {
        if (result.Items.length) {
            page.querySelector('#musicVideosCollapsible').classList.remove('hide');
            const musicVideosContent = page.querySelector('#musicVideosContent');
            musicVideosContent.innerHTML = getVideosHtml(result.Items);
            imageLoader.lazyChildren(musicVideosContent);
        } else {
            page.querySelector('#musicVideosCollapsible').classList.add('hide');
        }
    });
}

function renderAdditionalParts(page, item, user) {
    ServerConnections.getApiClient(item.ServerId).getAdditionalVideoParts(user.Id, item.Id).then(function (result) {
        if (result.Items.length) {
            page.querySelector('#additionalPartsCollapsible').classList.remove('hide');
            const additionalPartsContent = page.querySelector('#additionalPartsContent');
            additionalPartsContent.innerHTML = getVideosHtml(result.Items);
            imageLoader.lazyChildren(additionalPartsContent);
        } else {
            page.querySelector('#additionalPartsCollapsible').classList.add('hide');
        }
    });
}

function renderScenes(page, item) {
    let chapters = item.Chapters || [];

    if (chapters.length && !chapters[0].ImageTag) {
        chapters = [];
    }

    if (chapters.length) {
        page.querySelector('#scenesCollapsible').classList.remove('hide');
        const scenesContent = page.querySelector('#scenesContent');

        import('components/cardbuilder/chaptercardbuilder').then(({ default: chaptercardbuilder }) => {
            chaptercardbuilder.buildChapterCards(item, chapters, {
                itemsContainer: scenesContent,
                backdropShape: 'overflowBackdrop',
                squareShape: 'overflowSquare',
                imageBlurhashes: item.ImageBlurHashes
            });
        });
    } else {
        page.querySelector('#scenesCollapsible').classList.add('hide');
    }
}

function getVideosHtml(items) {
    return cardBuilder.getCardsHtml({
        items: items,
        shape: 'autooverflow',
        showTitle: true,
        action: 'play',
        overlayText: false,
        centerText: true,
        showRuntime: true,
        overlayMoreButton: true
    });
}

function renderSpecials(page, item, user) {
    ServerConnections.getApiClient(item.ServerId).getSpecialFeatures(user.Id, item.Id).then(function (specials) {
        const specialsContent = page.querySelector('#specialsContent');
        specialsContent.innerHTML = getVideosHtml(specials);
        imageLoader.lazyChildren(specialsContent);
    });
}

function renderCast(page, item, people) {
    if (!people.length) {
        page.querySelector('#castCollapsible').classList.add('hide');
        return;
    }

    page.querySelector('#castCollapsible').classList.remove('hide');
    const castContent = page.querySelector('#castContent');

    import('components/cardbuilder/peoplecardbuilder').then(({ default: peoplecardbuilder }) => {
        peoplecardbuilder.buildPeopleCards(people, {
            itemsContainer: castContent,
            coverImage: true,
            serverId: item.ServerId,
            shape: 'overflowPortrait',
            imageBlurhashes: item.ImageBlurHashes
        });
    });
}

function renderGuestCast(page, item, people) {
    if (!people.length) {
        page.querySelector('#guestCastCollapsible').classList.add('hide');
        return;
    }

    page.querySelector('#guestCastCollapsible').classList.remove('hide');
    const guestCastContent = page.querySelector('#guestCastContent');

    import('components/cardbuilder/peoplecardbuilder').then(({ default: peoplecardbuilder }) => {
        peoplecardbuilder.buildPeopleCards(people, {
            itemsContainer: guestCastContent,
            coverImage: true,
            serverId: item.ServerId,
            shape: 'overflowPortrait',
            imageBlurhashes: item.ImageBlurHashes
        });
    });
}

function ItemDetailPage() {
    const self = this;
    self.setInitialCollapsibleState = setInitialCollapsibleState;
    self.renderDetails = renderDetails;
    self.renderCast = renderCast;
    self.renderGuestCast = renderGuestCast;
}

function unmount(instance) {
    for (const unmountMethod of instance._unmount) {
        unmountMethod();
    }

    instance._unmount = [];
}

function bindAll(view, selector, eventName, fn) {
    const elems = view.querySelectorAll(selector);

    for (const elem of elems) {
        elem.addEventListener(eventName, fn);
    }
}

function onTrackSelectionsSubmit(e) {
    e.preventDefault();
    return false;
}

window.ItemDetailPage = new ItemDetailPage();

export default function (view, params) {
    function getApiClient() {
        return params.serverId ? ServerConnections.getApiClient(params.serverId) : ServerConnections.currentApiClient();
    }

    function reload(instance, page, pageParams) {
        loading.show();

        const apiClient = getApiClient();

        Promise.all([getPromise(apiClient, pageParams), apiClient.getCurrentUser()]).then(([item, user]) => {
            currentItem = item;
            reloadFromItem(instance, page, pageParams, item, user);
        }).catch((error) => {
            console.error('failed to get item or current user: ', error);
        });
    }

    function splitVersions(instance, page, apiClient, pageParams) {
        confirm(globalize.translate('ConfirmSplitMedia'), globalize.translate('HeaderSplitMedia'))
            .then(() => {
                loading.show();
                return apiClient.ajax({
                    type: 'DELETE',
                    url: apiClient.getUrl('Videos/' + pageParams.id + '/AlternateSources')
                });
            })
            .then(() => {
                reload(instance, page, pageParams);
                Events.trigger(document, EventType.REFRESH_NEEDED);
            })
            .finally(() => {
                loading.hide();
            });
    }

    function getPlayOptions(startPosition) {
        const audioStreamIndex = view.querySelector('.selectAudio').value || null;
        return {
            startPositionTicks: startPosition,
            mediaSourceId: view.querySelector('.selectSource').value,
            forceMediaSource: !!getForcedVersion(view) && getForcedVersion(view) === view.querySelector('.selectSource').value,
            audioStreamIndex: audioStreamIndex,
            subtitleStreamIndex: view.querySelector('.selectSubtitles').value
        };
    }

    function playItem(item, startPosition) {
        const playOptions = getPlayOptions(startPosition);
        playOptions.items = [item];
        playbackManager.play(playOptions);
    }

    function playTrailer() {
        playbackManager.playTrailers(currentItem);
    }

    function playCurrentItem(button, mode) {
        const item = currentItem;

        if (item.Type === 'Program') {
            const apiClient = ServerConnections.getApiClient(item.ServerId);
            apiClient.getLiveTvChannel(item.ChannelId, apiClient.getCurrentUserId()).then(function (channel) {
                playbackManager.play({
                    items: [channel]
                });
            });
            return;
        }

        playItem(item, mode === ItemAction.Resume ? (item.UserData?.PlaybackPositionTicks || 0) : 0);
    }

    function onPlayFocus() {
        if (currentItem) playbackManager.prefetchForPlayback(currentItem);
    }

    function onPlayClick() {
        let actionElem = this;
        let action = actionElem.getAttribute('data-action');

        if (!action) {
            actionElem = actionElem.querySelector('[data-action]') || actionElem;
            action = actionElem.getAttribute('data-action');
        }

        playCurrentItem(actionElem, action);
    }

    function onInstantMixClick() {
        playbackManager.instantMix(currentItem);
    }

    function onShuffleClick() {
        playbackManager.shuffle(currentItem);
    }

    function onCancelSeriesTimerClick() {
        import('components/recordingcreator/recordinghelper').then(({ default: recordingHelper }) => {
            recordingHelper.cancelSeriesTimerWithConfirmation(currentItem.Id, currentItem.ServerId).then(function () {
                Dashboard.navigate('livetv');
            });
        });
    }

    function onCancelTimerClick() {
        import('components/recordingcreator/recordinghelper').then(({ default: recordingHelper }) => {
            recordingHelper.cancelTimer(ServerConnections.getApiClient(currentItem.ServerId), currentItem.TimerId).then(function () {
                reload(self, view, params);
            });
        });
    }

    function onPlayTrailerClick() {
        if (currentItem.LocalTrailerCount) {
            playTrailer();
            return;
        }

        import('apps/modern/components/Trailer/showTrailerDialog').then(({ showTrailerDialog }) => {
            showTrailerDialog(currentItem.Id);
        }).catch(err => {
            console.error('[ItemDetails] failed to open the trailer', err);
        });
    }

    /** Everything is downloaded encrypted, to watch, listen or read only inside the app. */
    function onDownloadClick() {
        if (!canDownloadItem(currentItem)) return;
        import('apps/modern/features/downloads/DownloadDialog').then(({ openDownloadDialog }) => openDownloadDialog(currentItem));
    }

    function onMoreCommandsClick() {
        const button = this;
        let selectedItem = view.querySelector('.selectSource').value || currentItem.Id;

        const apiClient = getApiClient();

        apiClient.getItem(apiClient.getCurrentUserId(), selectedItem).then(function (item) {
            selectedItem = item;

            apiClient.getCurrentUser().then(function (user) {
                itemContextMenu.show(getContextMenuOptions(selectedItem, user, button))
                    .then(function (result) {
                        if (result.deleted) {
                            const parentId = selectedItem.SeasonId || selectedItem.SeriesId || selectedItem.ParentId;

                            if (parentId) {
                                appRouter.showItem(parentId, item.ServerId);
                            } else {
                                appRouter.goHome();
                            }
                        } else if (result.updated) {
                            reload(self, view, params);
                        }
                    })
                    .catch(() => { /* no-op */ });
            });
        });
    }

    function onPlayerChange() {
        renderTrackSelections(view, self, currentItem);
        setTrailerButtonVisibility(view, currentItem);
    }

    function onUserDataChanged({ Data }) {
        const apiClient = getApiClient();

        if (!currentItem || Data?.UserId != apiClient.getCurrentUserId()) return;

        // Match by item id: alternate versions share the same user data key, so a key match
        // would apply another version's progress to the displayed item.
        const userData = (Data?.UserDataList ?? []).find(u => u.ItemId == currentItem.Id);

        if (userData) {
            currentItem.UserData = userData;
            reloadPlayButtons(view, currentItem);
            autoFocus(view);
        }
    }

    let currentItem;
    const self = this;

    function init() {
        const apiClient = getApiClient();

        self._unmount = [];
        arrangeTvSections(view);

        bindAll(view, '.btnPlay', 'click', onPlayClick);
        // The songs of an album, an artist or a playlist are asked for when Play gets the focus (on a TV, as the page
        // opens) or the mouse: pressing it then starts at once
        bindAll(view, '.btnPlay', 'focus', onPlayFocus);
        bindAll(view, '.btnPlay', 'mouseenter', onPlayFocus);
        bindAll(view, '.btnReplay', 'click', onPlayClick);
        bindAll(view, '.btnInstantMix', 'click', onInstantMixClick);
        bindAll(view, '.btnShuffle', 'click', onShuffleClick);
        bindAll(view, '.btnPlayTrailer', 'click', onPlayTrailerClick);
        bindAll(view, '.btnCancelSeriesTimer', 'click', onCancelSeriesTimerClick);
        bindAll(view, '.btnCancelTimer', 'click', onCancelTimerClick);
        bindAll(view, '.btnDownload', 'click', onDownloadClick);
        view.querySelector('.trackSelections').addEventListener('submit', onTrackSelectionsSubmit);
        view.querySelector('.btnSplitVersions').addEventListener('click', function () {
            splitVersions(self, view, apiClient, params);
        });
        bindAll(view, '.btnMoreCommands', 'click', onMoreCommandsClick);
        bindAll(view, '.btnCosmicInfo', 'click', function () {
            if (currentItem) showCosmicInfo(currentItem, view.querySelector('.selectSource').value);
        });
        view.querySelector('.selectSource').addEventListener('change', function () {
            renderVersionButtons(view, self._currentPlaybackMediaSources || [], this.value);
            renderVideoSelections(view, self._currentPlaybackMediaSources);
            renderAudioSelections(view, self._currentPlaybackMediaSources);
            renderSubtitleSelections(view, self._currentPlaybackMediaSources);
            refreshSelectedVersion();
        });
        view.addEventListener('viewshow', function (e) {
            const page = this;

            libraryMenu.setTransparentMenu(!layoutManager.mobile);

            if (e.detail.isRestored) {
                if (currentItem) {
                    libraryMenu.setTitle('');
                    renderTrackSelections(page, self, currentItem, true);
                    renderBackdrop(page, currentItem);
                    refreshSelectedVersion();
                }
            } else {
                reload(self, page, params);
            }

            self._unsubscribeUserData = apiClient.subscribe(
                [OutboundWebSocketMessageType.UserDataChanged],
                onUserDataChanged
            );
            Events.on(playbackManager, 'playerchange', onPlayerChange);

            itemShortcuts.on(view.querySelector('.nameContainer'));
        });
        view.addEventListener('viewbeforehide', function () {
            itemShortcuts.off(view.querySelector('.nameContainer'));
            self._unsubscribeUserData?.();
            self._unsubscribeUserData = null;
            Events.off(playbackManager, 'playerchange', onPlayerChange);
            libraryMenu.setTransparentMenu(false);
        });
        view.addEventListener('viewdestroy', function () {
            unmount(self);

            currentItem = null;
            self._currentPlaybackMediaSources = null;
            self.currentRecordingFields = null;
        });
    }

    function refreshSelectedVersion() {
        const selectedId = view.querySelector('.selectSource').value;
        if (!selectedId || !currentItem || selectedId === currentItem.Id) {
            reloadPlayButtons(view, currentItem);
            reloadUserDataButtons(view, currentItem);
            return;
        }

        const apiClient = ServerConnections.getApiClient(currentItem.ServerId);
        const api = ServerConnections.getApi(currentItem.ServerId);
        if (!api) {
            console.error('[ItemDetails] no Api instance available for server', currentItem.ServerId);
            return;
        }

        Promise.all([
            getLibraryApi(api).getItem({
                userId: apiClient?.getCurrentUserId(),
                itemId: selectedId
            }),
            apiClient.getCurrentUser()
        ]).then(function ([{ data: versionItem }, user]) {
            if (view.querySelector('.selectSource').value !== selectedId) {
                return;
            }

            currentItem = versionItem;
            reloadFromItem(self, view, params, versionItem, user);
            renderVideoSelections(view, self._currentPlaybackMediaSources);
            renderAudioSelections(view, self._currentPlaybackMediaSources);
            renderSubtitleSelections(view, self._currentPlaybackMediaSources);
        }).catch(function (err) {
            console.error('failed to load alternate version item', err);
        });
    }

    init();
}
