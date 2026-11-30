/**
 * What the song list of an album adds: the song playing now, with an equalizer in place of its number (still while
 * paused), and a subtle mark on the ones the listener plays most.
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

import { playbackManager } from 'components/playback/playbackmanager';
import globalize from 'lib/globalize';
import Events from 'utils/events';

import './albumTracks.scss';

/** How many songs of an album can be marked as the most played, and how many plays a song needs for it. */
const OFTEN_TOP = 3;
const OFTEN_MIN_PLAYS = 2;

type Player = object;

const manager = playbackManager as unknown as {
    getCurrentPlayer: () => Player | null | undefined;
    currentItem: (player?: Player) => BaseItemDto | null | undefined;
    paused: (player?: Player) => boolean;
};

/** The ids of the songs played most (the top 3, with at least 2 plays), the most played first. */
export const oftenPlayed = (songs: BaseItemDto[]): string[] => songs
    .filter(s => !!s.Id && (s.UserData?.PlayCount ?? 0) >= OFTEN_MIN_PLAYS)
    .sort((a, b) => (b.UserData?.PlayCount ?? 0) - (a.UserData?.PlayCount ?? 0))
    .slice(0, OFTEN_TOP)
    .map(s => s.Id as string);

const rowOf = (list: HTMLElement, id: string) => list.querySelector<HTMLElement>(`.listItem[data-id="${id}"]`);

const markOften = (list: HTMLElement, songs: BaseItemDto[]) => {
    const label = globalize.translate('MhOftenPlayed');
    for (const id of oftenPlayed(songs)) {
        const title = rowOf(list, id)?.querySelector('.listItemBodyText');
        if (!title || title.querySelector('.albumTrack-often')) continue;
        const mark = document.createElement('span');
        mark.className = 'albumTrack-often material-icons trending_up';
        mark.title = label;
        mark.setAttribute('role', 'img');
        mark.setAttribute('aria-label', label);
        title.appendChild(mark);
    }
};

/** What a player says when it pauses or goes on. */
const PLAYER_EVENTS = [ 'pause', 'unpause', 'playing' ];

const EQUALIZER = '<span class="albumTrack-eq" aria-hidden="true"><i></i><i></i><i></i></span>';

/** Marks the songs of an album and keeps the one playing marked while the list is on the page. */
export const markAlbumTracks = (list: HTMLElement, songs: BaseItemDto[]) => {
    markOften(list, songs);

    let player: Player | null | undefined;
    const update = () => {
        if (!list.isConnected) {
            stop();
            return;
        }
        const id = player ? manager.currentItem(player)?.Id : undefined;
        list.querySelectorAll<HTMLElement>('.listItem.is-playing').forEach(row => {
            if (row.dataset.id === id) return;
            row.classList.remove('is-playing', 'is-paused');
            row.querySelector('.albumTrack-eq')?.remove();
            row.querySelector('.albumTrack-now')?.remove();
        });
        const row = id ? rowOf(list, id) : null;
        if (!row) return;
        if (!row.classList.contains('is-playing')) {
            row.classList.add('is-playing');
            row.querySelector('.listItem-indexnumberleft')?.insertAdjacentHTML('beforeend', EQUALIZER);
            // For a screen reader, which does not see the equalizer
            const now = document.createElement('span');
            now.className = 'albumTrack-now';
            now.textContent = globalize.translate('MhNowPlayingSong');
            row.querySelector('.listItemBodyText')?.appendChild(now);
        }
        row.classList.toggle('is-paused', !!player && manager.paused(player));
    };

    const watch = (next: Player | null | undefined) => {
        for (const type of PLAYER_EVENTS) {
            if (player) Events.off(player, type, update);
            if (next) Events.on(next, type, update);
        }
        player = next;
    };
    const onStart = (_e: unknown, started: Player) => {
        watch(started);
        update();
    };
    const onStop = () => {
        watch(null);
        update();
    };
    function stop() {
        watch(null);
        Events.off(playbackManager, 'playbackstart', onStart);
        Events.off(playbackManager, 'playbackstop', onStop);
    }

    Events.on(playbackManager, 'playbackstart', onStart);
    Events.on(playbackManager, 'playbackstop', onStop);
    watch(manager.getCurrentPlayer());
    update();
};
