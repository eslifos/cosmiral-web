/**
 * The lists of the start of Music, as a music app shows them: a small cover, the name, a second line and the options
 * of the item (⋮: play, shuffle, radio, queue, add to a list, go to the artist, download, share…).
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import React, { type FC, useCallback } from 'react';

import itemContextMenu from 'components/itemContextMenu';
import { playbackManager } from 'components/playback/playbackmanager';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';

import { href } from '../QuickHome/parts';
import { Cover } from './hubParts';
import { yearsAgo } from './onThisDay';

const player = playbackManager as unknown as { play: (options: { ids: string[], serverId: string }) => Promise<void> };

/** The options of an item (the menu of the app, the same as in its page). */
const OptionsButton: FC<{ item: BaseItemDto, serverId?: string }> = ({ item, serverId }) => {
    const { user, __legacyApiClient__: legacy } = useApi();
    const onClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.stopPropagation();
        const button = e.currentTarget;
        // The whole item (a row may show only part of it): shuffle, download and the rest depend on it
        const full: Promise<BaseItemDto> = legacy && user?.Id && item.Id ?
            legacy.getItem(user.Id, item.Id).catch(() => item) :
            Promise.resolve(item);
        full.then(whole => itemContextMenu.show({
            item: { ServerId: serverId, ...whole },
            user,
            play: true,
            queue: true,
            // As a music app: what to do with the music, not how to edit it (that stays in its page)
            manage: false,
            positionTo: button
        })).catch(() => undefined);
    }, [ item, legacy, serverId, user ]);
    return (
        <button type='button' className='mh-li-more' onClick={onClick} aria-label={globalize.translate('MhOptionsOf', item.Name ?? '')}>
            <svg viewBox='0 0 24 24' aria-hidden='true'><circle cx='12' cy='5' r='2' /><circle cx='12' cy='12' r='2' /><circle cx='12' cy='19' r='2' /></svg>
        </button>
    );
};

interface RowProps {
    api: Api;
    item: BaseItemDto;
    serverId?: string;
    /** Under the name: the artist, how long ago, how long it lasts. */
    lines?: string[];
    /** A song: pressing it plays it (and what comes after it in the list); anything else opens its page. */
    onPlay?: (item: BaseItemDto) => void;
}

/** One item of a list. */
export const MusicRow: FC<RowProps> = ({ api, item, serverId, lines = [], onPlay }) => {
    const play = useCallback(() => onPlay?.(item), [ item, onPlay ]);
    const content = (
        <>
            <span className='mh-li-cover'><Cover api={api} item={item} /></span>
            <span className='mh-li-text'>
                <b>{item.Name}</b>
                {lines.filter(Boolean).map(l => <small key={l}>{l}</small>)}
            </span>
        </>
    );
    return (
        <li className='mh-li'>
            {onPlay ?
                <button type='button' className='mh-li-main' onClick={play}>{content}</button> :
                <a className='mh-li-main' href={href(item, serverId)}>{content}</a>}
            <OptionsButton item={item} serverId={serverId} />
        </li>
    );
};

/** A list of items, in columns where there is room. */
export const MusicRows: FC<{ children: React.ReactNode }> = ({ children }) => (
    <ul className='mh-list focuscontainer-x'>{children}</ul>
);

/** Plays the songs of a list from the one pressed. */
export const playFrom = (songs: BaseItemDto[], from: BaseItemDto, serverId?: string | null) => {
    const start = songs.findIndex(s => s.Id === from.Id);
    const ids = songs.slice(Math.max(0, start)).flatMap(s => (s.Id ? [ s.Id ] : []));
    if (ids.length && serverId) player.play({ ids, serverId }).catch(err => console.error('[MusicHub] could not play', err));
};

/** An album that came out a day like today, some years ago. */
export const OnThisDayCard: FC<{ api: Api, item: BaseItemDto, serverId?: string, years: number }> = ({ api, item, serverId, years }) => (
    <a className='mh-otd' href={href(item, serverId)}>
        <span className='mh-otd-cover'><Cover api={api} item={item} /></span>
        <span className='mh-otd-text'>
            <b>{yearsAgo(years)}</b>
            <span>{item.Name}</span>
            <small>{item.AlbumArtist || item.Artists?.[0] || ''}</small>
            <small>{item.ProductionYear}</small>
        </span>
    </a>
);
