/**
 * The screen of a song while nobody touches anything: in place of the screensaver (which would cover the music), the
 * cover big, the name, the line of the lyrics that sounds now and a background that moves slowly with the colors of
 * the album. The screensaver manager asks for it (see AMBIENT_EVENT); any key, click or touch only closes it.
 */
import type { Api } from '@jellyfin/sdk';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useEffect, useState } from 'react';

import screenSaverManager from 'scripts/screensavermanager';

import { get } from '../QuickHome/parts';
import { useCoverColors } from './MusicVisual';
import { TICKS_PER_MS } from './time';

import './ambient.scss';

export const AMBIENT_EVENT = 'cosmicambient';

interface LyricLine {
    Text: string;
    Start?: number | null;
}

/** The line that sounds now and the one after it; nothing when the lyrics are not synced. */
export const currentLines = (lines: LyricLine[], positionMs: number): [ string, string ] | null => {
    if (!lines.some(l => l.Start != null)) return null;
    const ticks = positionMs * TICKS_PER_MS;
    let index = -1;
    lines.forEach((l, i) => {
        if ((l.Start ?? Infinity) <= ticks) index = i;
    });
    if (index < 0) return [ '♪', lines[0]?.Text ?? '' ];
    return [ lines[index].Text || '♪', lines[index + 1]?.Text ?? '' ];
};

/** Whether the screensaver asked for the screen of the song; it goes away with the first key, click or touch. */
export const useAmbient = (enabled: boolean) => {
    const [ on, setOn ] = useState(false);
    useEffect(() => {
        if (!enabled) {
            setOn(false);
            return;
        }
        const show = () => setOn(true);
        window.addEventListener(AMBIENT_EVENT, show);
        return () => window.removeEventListener(AMBIENT_EVENT, show);
    }, [ enabled ]);
    useEffect(() => {
        if (!on) return;
        screenSaverManager.block();
        const close = (e: Event) => {
            // The key that wakes the screen does nothing else (it would move the focus or pause)
            e.preventDefault();
            e.stopPropagation();
            setOn(false);
        };
        const events = [ 'keydown', 'pointerdown', 'click', 'wheel' ];
        for (const name of events) window.addEventListener(name, close, true);
        return () => {
            for (const name of events) window.removeEventListener(name, close, true);
            screenSaverManager.unblock();
            screenSaverManager.restartIdle();
        };
    }, [ on ]);
    return on;
};

interface Props {
    api: Api;
    itemId: string;
    title: string;
    subtitle?: string;
    cover?: string;
    positionMs: number;
    playing: boolean;
}

const AmbientScreen: FC<Props> = ({ api, itemId, title, subtitle, cover, positionMs, playing }) => {
    const { data } = useQuery({
        queryKey: [ 'MusicHub', 'lyrics', itemId ],
        queryFn: ({ signal }) => get<{ Lyrics: LyricLine[] }>(api, `/MusicHub/Songs/${itemId}/Lyrics`, signal),
        staleTime: 5 * 60 * 1000,
        retry: false
    });
    const colors = useCoverColors(cover);
    const lines = currentLines(data?.Lyrics ?? [], positionMs);
    const style = { '--amb-a': colors[0], '--amb-b': colors[1], '--amb-deep': colors[2] } as React.CSSProperties;
    return (
        <div className={playing ? 'amb' : 'amb is-paused'} style={style} role='dialog' aria-label={title}>
            <span className='amb-glow' aria-hidden='true' />
            <span className='amb-glow is-two' aria-hidden='true' />
            <div className='amb-main'>
                {cover && <img className='amb-cover' src={cover} alt='' />}
                <div className='amb-text'>
                    <h2>{title}</h2>
                    {subtitle && <p>{subtitle}</p>}
                </div>
            </div>
            {lines && (
                <div key={lines[0]} className='amb-lyrics' aria-live='polite'>
                    <p>{lines[0]}</p>
                    {lines[1] && <small>{lines[1]}</small>}
                </div>
            )}
        </div>
    );
};

export default AmbientScreen;
