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

/**
 * The backgrounds of the cards of the start of Music: a gradient (dark enough for white text) and a big emoji in a
 * corner.
 */
export const CARD_LOOKS = {
    spotlight: { colors: '#2a0f3d, #57206e 45%, #b8325f', emoji: '🎤' },
    sunset: { colors: '#3b0f2e, #8a2348 50%, #c9503a', emoji: '🌅' },
    ocean: { colors: '#06213f, #0b4d7a 50%, #13879a', emoji: '🎧' },
    grape: { colors: '#1d1240, #4a2387 50%, #7539b4', emoji: '🎹' },
    candy: { colors: '#3d0b35, #93205f 50%, #d2533f', emoji: '🎰' },
    lime: { colors: '#0c2a26, #135f4c 50%, #3f7f22', emoji: '📊' },
    fire: { colors: '#2b0b0b, #7d1b1b 50%, #c4521f', emoji: '🔥' },
    night: { colors: '#0b1026, #1e2a5e 50%, #34449a', emoji: '🌙' },
    mint: { colors: '#082b2b, #0f6363 50%, #1f8f80', emoji: '🎸' },
    gold: { colors: '#2a1a05, #6e420c 50%, #a8741a', emoji: '⭐' },
    berry: { colors: '#2a0820, #651249 50%, #a8174f', emoji: '💿' },
    sky: { colors: '#0a1d3a, #1d4891 50%, #2f7fc0', emoji: '🎺' },
    disco: { colors: '#160b2e, #3f1a7a 50%, #a12a8c', emoji: '🪩' }
} as const;

export type CardLook = keyof typeof CARD_LOOKS;

/**
 * A section comes in when it reaches the screen; with `more`, its title leads to everything it has. With `look` it is a
 * card with its own background (the start of Music); `half` puts it in a column next to another one on wide screens.
 */
/**
 * Half cards go two by two; when an odd one is left (a section with nothing to show does not appear), the last one
 * takes the whole width, so no row ends with an empty half.
 */
export const useLoneHalf = () => {
    const watching = useRef<MutationObserver | null>(null);
    useEffect(() => () => watching.current?.disconnect(), []);
    // A function ref: the board appears only once the user and the server are known
    return useCallback((element: HTMLDivElement | null) => {
        watching.current?.disconnect();
        watching.current = null;
        if (!element) return;
        const mark = () => {
            const halves = [ ...element.children ].filter(c => c.classList.contains('is-half'));
            halves.forEach((c, i) => {
                c.toggleAttribute('data-alone', halves.length % 2 === 1 && i === halves.length - 1);
            });
        };
        mark();
        watching.current = new MutationObserver(mark);
        watching.current.observe(element, { childList: true });
    }, []);
};

export const Section: FC<{ title: string, more?: string, look?: CardLook, half?: boolean, children: ReactNode }> = ({ title, more, look, half, children }) => {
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
    const card = look ? CARD_LOOKS[look] : undefined;
    const classes = [ 'mh-section', 'mh-reveal', shown && 'is-in', card && `mh-card is-${look}`, half && 'is-half' ].filter(Boolean).join(' ');
    const style = card ? { '--mh-card-bg': `linear-gradient(135deg, ${card.colors})`, '--mh-card-emoji': `"${card.emoji}"` } as React.CSSProperties : undefined;
    return (
        <section ref={box} className={classes} style={style}>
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
