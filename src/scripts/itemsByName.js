import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';

import listView from 'components/listview/listview';
import cardBuilder from 'components/cardbuilder/cardBuilder';
import imageLoader from 'components/images/imageLoader';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { groupDiscography } from 'utils/releaseType';

import 'elements/emby-itemscontainer/emby-itemscontainer';
import 'elements/emby-scroller/emby-scroller';
import 'elements/emby-button/emby-button';

/** The albums of an artist, by kind of release. */
const DISCOGRAPHY = 'Discography';

/** Albums, newest first. */
const ALBUMS_QUERY = {
    MediaTypes: '',
    IncludeItemTypes: 'MusicAlbum',
    PersonTypes: '',
    ArtistIds: '',
    AlbumArtistIds: '',
    SortOrder: 'Descending,Descending,Ascending',
    SortBy: 'PremiereDate,ProductionYear,Sortname'
};

const ALBUM_CARDS = {
    shape: 'overflowSquare',
    playFromHere: true,
    showTitle: true,
    showYear: true,
    coverImage: true,
    centerText: true,
    overlayPlayButton: true
};

/** Every album of an artist in one request (they are grouped here, not by the server). */
const DISCOGRAPHY_LIMIT = 500;

function getDiscographySectionHtml(section, index) {
    let html = '<div class="verticalSection discographyPanel' + (index ? ' hide' : '') + '" data-type="MusicAlbum" role="tabpanel" id="discography-' + index + '">';
    html += '<div is="emby-itemscontainer" class="itemsContainer padded-right vertical-wrap">';
    html += cardBuilder.getCardsHtml({ ...ALBUM_CARDS, items: section.items });
    html += '</div>';
    html += '</div>';
    return html;
}

/** One tab per kind of release, with how many there are; the first one open. */
function getDiscographyTabsHtml(sections) {
    let html = '<h2 class="sectionTitle sectionTitle-cards">' + globalize.translate('MhDiscography') + '</h2>';
    html += '<div class="discographyTabs" role="tablist">';
    html += sections.map(function (section, index) {
        return '<button type="button" role="tab" class="discographyTab' + (index ? '' : ' is-active') + '" data-index="' + index
            + '" aria-controls="discography-' + index + '" aria-selected="' + (index ? 'false' : 'true') + '">'
            + globalize.translate(section.label) + ' <span>' + section.items.length + '</span></button>';
    }).join('');
    html += '</div>';
    return html;
}

function onDiscographyTab(e) {
    const tab = e.target.closest('.discographyTab');
    if (!tab) return;
    const element = e.currentTarget;
    element.querySelectorAll('.discographyTab').forEach(function (other) {
        const active = other === tab;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-selected', String(active));
    });
    element.querySelectorAll('.discographyPanel').forEach(function (panel, index) {
        panel.classList.toggle('hide', String(index) !== tab.dataset.index);
    });
}

/**
 * The albums of an artist in tabs: albums, singles and EPs, live, compilations, remixes and other versions, the
 * newest first.
 */
function loadDiscography(element, item) {
    const query = getQuery({ ...ALBUMS_QUERY, Limit: DISCOGRAPHY_LIMIT }, item);
    const apiClient = ServerConnections.getApiClient(item.ServerId);
    apiClient.getItems(apiClient.getCurrentUserId(), query).then(function (result) {
        const sections = groupDiscography(result.Items ?? []);
        if (!sections.length) {
            element.classList.add('hide');
            return;
        }

        element.innerHTML = getDiscographyTabsHtml(sections) + sections.map(getDiscographySectionHtml).join('');
        element.classList.add('verticalSection', 'discography');
        element.addEventListener('click', onDiscographyTab);
        imageLoader.lazyChildren(element);
    });
}

/** A section of a person: a row that goes sideways, how many there are and "See all", as the rows of the home. */
function getPersonRowHtml(section) {
    let html = '<div class="verticalSection cosmicPersonRow" data-type="' + section.type + '">';
    html += '<div class="sectionTitleContainer sectionTitleContainer-cards cosmicPersonRow-head">';
    html += '<h2 class="sectionTitle sectionTitle-cards">' + section.name + '</h2>';
    html += '<span class="cosmicPersonRow-count"></span>';
    html += '<a is="emby-linkbutton" href="#" class="clearLink cosmicPersonRow-more hide">' + globalize.translate('QhSeeAll') + ' ›</a>';
    html += '</div>';
    html += '<div is="emby-scroller" class="padded-top-focusscale padded-bottom-focusscale" data-centerfocus="true">';
    html += '<div is="emby-itemscontainer" class="itemsContainer scrollSlider focuscontainer-x"></div>';
    html += '</div>';
    html += '</div>';
    return html;
}

function renderItems(page, item, user) {
    const sections = [];

    if (item.ArtistCount) {
        sections.push({
            name: globalize.translate('Artists'),
            type: 'MusicArtist'
        });
    }

    if (item.ProgramCount && item.Type === 'Person') {
        sections.push({
            name: globalize.translate('HeaderUpcomingOnTV'),
            type: 'Program'
        });
    }

    if (item.MovieCount) {
        sections.push({
            name: globalize.translate('Movies'),
            type: 'Movie'
        });
    }

    if (item.SeriesCount) {
        sections.push({
            name: globalize.translate('Shows'),
            type: 'Series'
        });
    }

    if (item.EpisodeCount) {
        sections.push({
            name: globalize.translate('Episodes'),
            type: 'Episode'
        });
    }

    if (item.TrailerCount) {
        sections.push({
            name: globalize.translate('Trailers'),
            type: 'Trailer'
        });
    }

    if (item.AlbumCount) {
        // An artist: the discography by kind of release (albums, singles and EPs, live…), with its other versions
        sections.push({
            name: globalize.translate('Albums'),
            type: item.Type === BaseItemKind.MusicArtist ? DISCOGRAPHY : 'MusicAlbum'
        });
    }

    if (item.MusicVideoCount) {
        sections.push({
            name: globalize.translate('MusicVideos'),
            type: 'MusicVideo'
        });
    }

    sections.push({
        name: globalize.translate('HeaderAudioBooks'),
        type: 'Audiobook'
    });

    // TODO add a check when the API reports BookCount or PersonRoles
    sections.push({
        name: globalize.translate('Books'),
        type: 'Book'
    });

    const elem = page.querySelector('#childrenContent');
    elem.innerHTML = sections.map(function (section) {
        // Its sections, with their titles, are made when the albums arrive
        if (section.type === DISCOGRAPHY) return '<div data-type="' + DISCOGRAPHY + '"></div>';
        if (item.Type === BaseItemKind.Person) return getPersonRowHtml(section);

        let html = '';
        let sectionClass = 'verticalSection';

        if (section.type === 'Audio') {
            sectionClass += ' verticalSection-extrabottompadding';
        }

        html += '<div class="' + sectionClass + '" data-type="' + section.type + '">';
        html += '<div class="sectionTitleContainer sectionTitleContainer-cards">';
        html += '<h2 class="sectionTitle sectionTitle-cards">';
        html += section.name;
        html += '</h2>';
        html += '<a is="emby-linkbutton" href="#" class="clearLink hide" style="margin-left:1em;vertical-align:middle;"><button is="emby-button" type="button" class="raised more raised-mini noIcon">' + globalize.translate('ButtonMore') + '</button></a>';
        html += '</div>';
        html += '<div is="emby-itemscontainer" class="itemsContainer padded-right">';
        html += '</div>';
        html += '</div>';
        return html;
    }).join('');
    const sectionElems = elem.querySelectorAll(':scope > [data-type]');

    for (let i = 0, length = sectionElems.length; i < length; i++) {
        renderSection(item, sectionElems[i], sectionElems[i].getAttribute('data-type'), user);
    }
}

function renderSection(item, element, type, user) {
    switch (type) {
        case 'Program':
            loadItems(element, item, type, {
                MediaTypes: '',
                IncludeItemTypes: 'Program',
                PersonTypes: '',
                ArtistIds: '',
                AlbumArtistIds: '',
                Limit: 10,
                SortBy: 'StartDate'
            }, {
                shape: 'overflowBackdrop',
                showTitle: true,
                centerText: true,
                overlayMoreButton: true,
                preferThumb: true,
                overlayText: false,
                showAirTime: true,
                showAirDateTime: true,
                showChannelName: true
            });
            break;

        case 'Movie':
            loadItems(element, item, type, {
                MediaTypes: '',
                IncludeItemTypes: 'Movie',
                PersonTypes: '',
                ArtistIds: '',
                AlbumArtistIds: '',
                Limit: 10,
                SortOrder: 'Descending,Descending,Ascending',
                SortBy: 'PremiereDate,ProductionYear,SortName'
            }, {
                shape: 'overflowPortrait',
                showTitle: true,
                centerText: true,
                overlayMoreButton: true,
                overlayText: false,
                showYear: true
            });
            break;

        case 'MusicVideo':
            loadItems(element, item, type, {
                MediaTypes: '',
                IncludeItemTypes: 'MusicVideo',
                PersonTypes: '',
                ArtistIds: '',
                AlbumArtistIds: '',
                Limit: 10,
                SortBy: 'SortName'
            }, {
                shape: 'overflowBackdrop',
                showTitle: true,
                centerText: true,
                overlayPlayButton: true
            });
            break;

        case 'Trailer':
            loadItems(element, item, type, {
                MediaTypes: '',
                IncludeItemTypes: 'Trailer',
                PersonTypes: '',
                ArtistIds: '',
                AlbumArtistIds: '',
                Limit: 10,
                SortBy: 'SortName'
            }, {
                shape: 'overflowPortrait',
                showTitle: true,
                centerText: true,
                overlayPlayButton: true
            });
            break;

        case 'Series':
            loadItems(element, item, type, {
                MediaTypes: '',
                IncludeItemTypes: 'Series',
                PersonTypes: '',
                ArtistIds: '',
                AlbumArtistIds: '',
                Limit: 10,
                SortBy: 'SortName'
            }, {
                shape: 'overflowPortrait',
                showTitle: true,
                centerText: true,
                overlayMoreButton: true
            });
            break;

        case 'MusicAlbum':
            loadItems(element, item, type, ALBUMS_QUERY, { ...ALBUM_CARDS });
            break;

        case DISCOGRAPHY:
            loadDiscography(element, item);
            break;

        case 'Audiobook':
            loadItems(element, item, type, {
                IncludeItemTypes: 'Audiobook',
                SortBy: 'ProductionYear,SortName',
                SortOrder: 'Descending,Ascending',
                Limit: 10
            }, {
                shape: 'overflowPortrait',
                showTitle: true,
                centerText: true,
                overlayMoreButton: true,
                overlayText: false,
                showYear: true
            });
            break;

        case 'Book':
            loadItems(element, item, type, {
                IncludeItemTypes: 'Book',
                SortBy: 'ProductionYear,SortName',
                SortOrder: 'Descending,Ascending',
                Limit: 10
            }, {
                shape: 'overflowPortrait',
                showTitle: true,
                centerText: true,
                overlayMoreButton: true,
                overlayText: false,
                showYear: true
            });
            break;

        case 'MusicArtist':
            loadItems(element, item, type, {
                MediaTypes: '',
                IncludeItemTypes: 'MusicArtist',
                PersonTypes: '',
                ArtistIds: '',
                AlbumArtistIds: '',
                Limit: 8,
                SortBy: 'SortName'
            }, {
                shape: 'overflowSquare',
                playFromHere: true,
                showTitle: true,
                showParentTitle: true,
                coverImage: true,
                centerText: true,
                overlayPlayButton: true
            });
            break;

        case 'Episode':
            loadItems(element, item, type, {
                MediaTypes: '',
                IncludeItemTypes: 'Episode',
                PersonTypes: '',
                ArtistIds: '',
                AlbumArtistIds: '',
                Limit: 6,
                SortBy: 'SortName',
                isMissing: !user?.Configuration?.DisplayMissingEpisodes ? false : undefined
            }, {
                shape: 'overflowBackdrop',
                showTitle: true,
                showParentTitle: true,
                centerText: true,
                overlayPlayButton: true
            });
            break;

        case 'Audio':
            loadItems(element, item, type, {
                MediaTypes: '',
                IncludeItemTypes: 'Audio',
                PersonTypes: '',
                ArtistIds: '',
                AlbumArtistIds: '',
                SortBy: 'AlbumArtist,Album,SortName'
            }, {
                playFromHere: true,
                action: 'playallfromhere',
                smallIcon: true,
                artist: true
            });
    }
}

function loadItems(element, item, type, query, listOptions) {
    query = getQuery(query, item);
    getItemsFunction(query, item)(query.StartIndex, query.Limit, query.Fields).then(function (result) {
        // If results are empty, hide the section
        if (!result.Items?.length) {
            element.classList.add('hide');
            return;
        }

        let html = '';
        const isRow = element.classList.contains('cosmicPersonRow');
        const count = element.querySelector('.cosmicPersonRow-count');
        if (count) count.textContent = String(result.TotalRecordCount ?? result.Items.length);

        if (query.Limit && result.TotalRecordCount > query.Limit) {
            const link = element.querySelector('a');
            link.classList.remove('hide');
            link.setAttribute('href', getMoreItemsHref(item, type));
        } else {
            element.querySelector('a').classList.add('hide');
        }

        listOptions.items = result.Items;
        const itemsContainer = element.querySelector('.itemsContainer');

        if (type === 'Audio') {
            html = listView.getListViewHtml(listOptions);
            itemsContainer.classList.remove('vertical-wrap');
            itemsContainer.classList.add('vertical-list');
        } else if (isRow) {
            html = cardBuilder.getCardsHtml(listOptions);
        } else {
            html = cardBuilder.getCardsHtml(listOptions);
            itemsContainer.classList.add('vertical-wrap');
            itemsContainer.classList.remove('vertical-list');
        }

        itemsContainer.innerHTML = html;
        imageLoader.lazyChildren(itemsContainer);
    });
}

function getMoreItemsHref(item, type) {
    if (item.Type === 'Genre') {
        return '#/list?type=' + type + '&genreId=' + item.Id + '&serverId=' + item.ServerId;
    }

    if (item.Type === 'MusicGenre') {
        return '#/list?type=' + type + '&musicGenreId=' + item.Id + '&serverId=' + item.ServerId;
    }

    if (item.Type === 'Studio') {
        return '#/list?type=' + type + '&studioId=' + item.Id + '&serverId=' + item.ServerId;
    }

    if (item.Type === 'MusicArtist') {
        return '#/list?type=' + type + '&artistId=' + item.Id + '&serverId=' + item.ServerId;
    }

    if (item.Type === 'Person') {
        return '#/list?type=' + type + '&personId=' + item.Id + '&serverId=' + item.ServerId;
    }

    return '#/list?type=' + type + '&parentId=' + item.Id + '&serverId=' + item.ServerId;
}

function addCurrentItemToQuery(query, item) {
    switch (item.Type) {
        case BaseItemKind.Person:
            query.PersonIds = item.Id;
            break;
        case BaseItemKind.Genre:
            query.Genres = item.Name;
            break;
        case BaseItemKind.MusicGenre:
            query.Genres = item.Name;
            break;
        case BaseItemKind.Studio:
            query.StudioIds = item.Id;
            break;
        case BaseItemKind.MusicArtist:
            if (query.IncludeItemTypes === BaseItemKind.MusicVideo) {
                query.ArtistIds = item.Id;
            } else {
                query.AlbumArtistIds = item.Id;
            }
    }
}

function getQuery(options, item) {
    let query = {
        SortOrder: 'Ascending',
        IncludeItemTypes: '',
        Recursive: true,
        Fields: 'ParentId,PrimaryImageAspectRatio',
        Limit: 100,
        StartIndex: 0,
        CollapseBoxSetItems: false
    };
    query = Object.assign(query, options || {});
    addCurrentItemToQuery(query, item);
    return query;
}

function getItemsFunction(options, item) {
    const query = getQuery(options, item);
    return function (index, limit, fields) {
        query.StartIndex = index;
        query.Limit = limit;

        if (fields) {
            query.Fields += ',' + fields;
        }

        const apiClient = ServerConnections.getApiClient(item.ServerId);

        if (query.IncludeItemTypes === 'MusicArtist') {
            query.IncludeItemTypes = null;
            return apiClient.getAlbumArtists(apiClient.getCurrentUserId(), query);
        }

        return apiClient.getItems(apiClient.getCurrentUserId(), query);
    };
}

const ItemsByName = {
    renderItems
};

export default ItemsByName;
