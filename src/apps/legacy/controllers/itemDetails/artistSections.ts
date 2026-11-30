/**
 * What the page of a music artist adds: its popular songs on the server (with their plays, 5 that open to 10),
 * similar artists (from the songs that sound like its popular ones) and its biography, folded.
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

import cardBuilder from 'components/cardbuilder/cardBuilder';
import imageLoader from 'components/images/imageLoader';
import { playbackManager } from 'components/playback/playbackmanager';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { formatNumber } from 'utils/localeNumber';

import './artistSections.scss';

interface PopularSong {
    Item: BaseItemDto;
    Plays: number;
}

interface ApiClient {
    getUrl: (path: string, params?: Record<string, unknown>) => string;
    getJSON: <T>(url: string) => Promise<T>;
    getCurrentUserId: () => string;
    getItems: (userId: string, query: Record<string, unknown>) => Promise<{ Items?: BaseItemDto[] }>;
    serverId: () => string;
}

const SHOWN = 5;
const MAX_POPULAR = 10;
const SIMILAR_SEEDS = 3;
const MAX_SIMILAR = 12;

const player = playbackManager as unknown as { play: (options: { ids: string[], serverId: string }) => Promise<void> };

const escape = (text: string) => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const coverOf = (api: ApiClient, song: BaseItemDto) => {
    if (song.AlbumId && song.AlbumPrimaryImageTag) return api.getUrl(`Items/${song.AlbumId}/Images/Primary`, { tag: song.AlbumPrimaryImageTag, maxWidth: 96 });
    if (song.ImageTags?.Primary) return api.getUrl(`Items/${song.Id}/Images/Primary`, { tag: song.ImageTags.Primary, maxWidth: 96 });
    return null;
};

const playsLabel = (plays: number) => (plays === 1 ? globalize.translate('MhPlaysOne') : globalize.translate('MhPlays', formatNumber(plays)));

const rowHtml = (api: ApiClient, entry: PopularSong, index: number) => {
    const song = entry.Item;
    const cover = coverOf(api, song);
    return `<li${index >= SHOWN ? ' class="artistPopular-more hide"' : ''}>
        <button type="button" class="artistPopular-song" data-index="${index}">
            <span class="artistPopular-n">${index + 1}</span>
            ${cover ? `<img src="${cover}" alt="" loading="lazy" />` : '<span class="artistPopular-empty" aria-hidden="true">♪</span>'}
            <span class="artistPopular-text"><b>${escape(song.Name ?? '')}</b><small>${escape(song.Album ?? '')}</small></span>
            ${entry.Plays > 0 ? `<span class="artistPopular-plays">${playsLabel(entry.Plays)}</span>` : ''}
        </button>
    </li>`;
};

/** The 5 most played songs of the artist on the server; "Show more" opens 10. A song plays with those after it. */
export const renderArtistPopular = async (page: HTMLElement, item: BaseItemDto) => {
    const section = page.querySelector<HTMLElement>('.artistPopularSection');
    if (!section) return [];
    section.classList.add('hide');
    if (item.Type !== 'MusicArtist' || !item.Id) return [];

    const api = ServerConnections.getApiClient(item.ServerId) as unknown as ApiClient;
    const popular = await api.getJSON<PopularSong[]>(api.getUrl(`MusicHub/Artists/${item.Id}/Popular`, { limit: MAX_POPULAR })).catch(() => [] as PopularSong[]);
    if (!popular.length) return [];

    const list = section.querySelector<HTMLElement>('.artistPopular-list');
    const more = section.querySelector<HTMLButtonElement>('.artistPopular-toggle');
    if (!list || !more) return [];
    list.innerHTML = popular.map((p, i) => rowHtml(api, p, i)).join('');
    list.onclick = e => {
        const button = (e.target as HTMLElement).closest<HTMLElement>('.artistPopular-song');
        if (!button) return;
        const from = Number(button.dataset.index);
        const ids = popular.slice(from).flatMap(p => (p.Item.Id ? [ p.Item.Id ] : []));
        void player.play({ ids, serverId: item.ServerId ?? api.serverId() });
    };

    more.classList.toggle('hide', popular.length <= SHOWN);
    more.textContent = globalize.translate('MhShowMore');
    more.setAttribute('aria-expanded', 'false');
    more.onclick = () => {
        const open = more.getAttribute('aria-expanded') !== 'true';
        list.querySelectorAll('.artistPopular-more').forEach(li => {
            li.classList.toggle('hide', !open);
        });
        more.setAttribute('aria-expanded', String(open));
        more.textContent = globalize.translate(open ? 'MhShowLess' : 'MhShowMore');
    };
    section.classList.remove('hide');
    return popular.map(p => p.Item);
};

/**
 * Artists that sound like this one: those of the songs most like its popular ones, the ones that come up most
 * first. False when there are none (the page shows the similar items of Jellyfin instead).
 */
export const renderSimilarArtists = async (page: HTMLElement, item: BaseItemDto, popular: BaseItemDto[]) => {
    const section = page.querySelector<HTMLElement>('#similarCollapsible');
    if (!section || item.Type !== 'MusicArtist' || !popular.length) return false;

    const api = ServerConnections.getApiClient(item.ServerId) as unknown as ApiClient;
    const lists = await Promise.all(popular.slice(0, SIMILAR_SEEDS).map(song =>
        api.getJSON<BaseItemDto[]>(api.getUrl(`MusicHub/Similar/${song.Id}`, { limit: 30 })).catch(() => [] as BaseItemDto[])));
    const counts = new Map<string, number>();
    for (const song of lists.flat()) {
        for (const artist of song.AlbumArtists ?? song.ArtistItems ?? []) {
            if (artist.Id && artist.Id !== item.Id) counts.set(artist.Id, (counts.get(artist.Id) ?? 0) + 1);
        }
    }
    const ids = [ ...counts.entries() ].sort((a, b) => b[1] - a[1]).slice(0, MAX_SIMILAR).map(([ id ]) => id);
    if (!ids.length) return false;

    const found = (await api.getItems(api.getCurrentUserId(), { Ids: ids.join(','), Fields: 'PrimaryImageAspectRatio' })).Items ?? [];
    const artists = [ ...found ].sort((a, b) => ids.indexOf(a.Id ?? '') - ids.indexOf(b.Id ?? ''));
    if (!artists.length) return false;

    const title = section.querySelector('h2');
    if (title) title.textContent = globalize.translate('MhSimilarArtists');
    const content = section.querySelector<HTMLElement>('.similarContent');
    if (!content) return false;
    content.innerHTML = cardBuilder.getCardsHtml({
        items: artists,
        shape: 'autooverflow',
        centerText: true,
        showTitle: true,
        lazy: true,
        coverImage: true,
        overlayPlayButton: true,
        overlayText: false
    });
    imageLoader.lazyChildren(content);
    section.classList.remove('hide');
    return true;
};

/**
 * The whole biography, folded at the end of the page (the start of it is already under the name). Each paragraph
 * takes the focus of the remote (out of the Tab order), so on TV the page scrolls through a long one.
 */
export const renderArtistBio = (page: HTMLElement, item: BaseItemDto) => {
    const section = page.querySelector<HTMLElement>('.artistBioSection');
    if (!section) return;
    const text = item.Type === 'MusicArtist' ? item.Overview?.trim() : '';
    section.classList.toggle('hide', !text);
    const body = section.querySelector<HTMLElement>('.artistBio-text');
    if (!body) return;
    body.textContent = '';
    for (const paragraph of (text ?? '').split(/\n\s*\n/)) {
        const p = document.createElement('p');
        p.className = 'focusable';
        p.tabIndex = -1;
        p.textContent = paragraph.trim();
        body.appendChild(p);
    }
};
