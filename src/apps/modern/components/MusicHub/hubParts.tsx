/** What the screens of music share: sections, covers and mood tiles. */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import React, { type FC, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

import globalize from 'lib/globalize';
import { prefersReducedMotion } from 'utils/reducedMotion';

import { songCount } from './LikedSongs';

export interface Mood {
    Key: string;
    Count: number;
}

export const MOOD_LOOK: Record<string, { icon: string, colors: string }> = {
    party: { icon: '🪩', colors: '#ff5c8a, #9b6bff' },
    workout: { icon: '🔥', colors: '#ff7a59, #e5393f' },
    happy: { icon: '☀️', colors: '#ffb547, #ff7a59' },
    romantic: { icon: '💜', colors: '#ec407a, #7b3fb5' },
    chill: { icon: '🌊', colors: '#00a4dc, #3f6fd8' },
    focus: { icon: '🎯', colors: '#26a69a, #00739a' },
    melancholy: { icon: '🌧️', colors: '#5c6bc0, #2c2c54' },
    intense: { icon: '⚡', colors: '#7b3fb5, #1f1235' }
};

export const imageOf = (api: Api, item: BaseItemDto, width = 320) => {
    const own = item.ImageTags?.Primary;
    if (own) return `${api.basePath}/Items/${item.Id}/Images/Primary?tag=${own}&maxWidth=${width}&quality=85`;
    if (item.AlbumId && item.AlbumPrimaryImageTag) return `${api.basePath}/Items/${item.AlbumId}/Images/Primary?tag=${item.AlbumPrimaryImageTag}&maxWidth=${width}&quality=85`;
    return undefined;
};

/** A section comes in when it reaches the screen; with `more`, its title leads to everything it has. */
export const Section: FC<{ title: string, more?: string, children: ReactNode }> = ({ title, more, children }) => {
    const box = useRef<HTMLElement>(null);
    const [ shown, setShown ] = useState(false);
    useEffect(() => {
        const element = box.current;
        if (!element || !('IntersectionObserver' in window) || prefersReducedMotion()) {
            setShown(true);
            return;
        }
        const observer = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) {
                setShown(true);
                observer.disconnect();
            }
        }, { rootMargin: '0px 0px -6% 0px' });
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    return (
        <section ref={box} className={shown ? 'mh-section mh-reveal is-in' : 'mh-section mh-reveal'}>
            {more ? (
                <a className='mh-section-head' href={more}>
                    <h2>{title}</h2>
                    <span className='mh-section-more' aria-hidden='true'>›</span>
                    <span className='mh-sr'>{globalize.translate('MhSeeAll')}</span>
                </a>
            ) : <h2>{title}</h2>}
            {children}
        </section>
    );
};

export const Cover: FC<{ api: Api, item: BaseItemDto }> = ({ api, item }) => {
    const image = imageOf(api, item);
    return image ? <img src={image} alt='' loading='lazy' /> : <span className='mh-empty' aria-hidden='true'>♪</span>;
};

export const MoodTile: FC<{ mood: Mood, index: number, busy: boolean, onPlay: (key: string) => void }> = ({ mood, index, busy, onPlay }) => {
    const look = MOOD_LOOK[mood.Key] ?? MOOD_LOOK.chill;
    const onClick = useCallback(() => onPlay(mood.Key), [ mood.Key, onPlay ]);
    return (
        <button type='button' className='mh-mood' style={{ backgroundImage: `linear-gradient(135deg, ${look.colors})`, '--mh-i': index } as React.CSSProperties} onClick={onClick} disabled={busy}>
            <span className='mh-mood-name'>{globalize.translate(`MhMood_${mood.Key}`)}</span>
            <span className='mh-mood-count'>{songCount(mood.Count)}</span>
            <span className='mh-mood-icon' aria-hidden='true'>{look.icon}</span>
        </button>
    );
};
