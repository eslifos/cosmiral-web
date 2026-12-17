import React, { type FC, type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';

import layoutManager from 'components/layoutManager';
import globalize from 'lib/globalize';

import { VideoSlot } from './MusicStudio';
import { clock } from './time';

import './videoScreen.scss';

/** How long the controls stay on the video after the last touch, key or mouse move. */
const CONTROLS_MS = 3500;

interface ScreenShell {
    enableFullscreen?: () => void;
    disableFullscreen?: () => void;
}

type Orientation = ScreenOrientation & { lock?: (o: string) => Promise<void>, unlock?: () => void };

const shell = () => (window as unknown as { NativeShell?: ScreenShell }).NativeShell;
const orientation = () => (window.screen as Screen & { orientation?: Orientation }).orientation;

/**
 * The whole screen for the video: the app hides its bars and turns the phone to landscape; a browser takes the full
 * screen when it lets (it may ask for a touch first) and turns a phone too.
 */
const enterFullscreen = () => {
    const native = shell();
    if (native?.enableFullscreen) {
        native.enableFullscreen();
        return;
    }
    const root = document.documentElement;
    if (document.fullscreenElement || !root.requestFullscreen) return;
    root.requestFullscreen()
        .then(() => (layoutManager.mobile ? orientation()?.lock?.('landscape') : undefined))
        .catch(() => undefined);
};

const leaveFullscreen = () => {
    const native = shell();
    if (native?.disableFullscreen) {
        native.disableFullscreen();
        return;
    }
    try {
        orientation()?.unlock?.();
    } catch {
        // Not locked
    }
    if (document.fullscreenElement && document.exitFullscreen) void document.exitFullscreen().catch(() => undefined);
};

interface VideoScreenProps {
    host: HTMLElement;
    /** The video is not there yet (the next song's is on its way). */
    waiting: boolean;
    title: string;
    subtitle: string;
    playing: boolean;
    positionMs: number;
    durationMs: number;
    canPrev: boolean;
    canNext: boolean;
    onPlayPause: () => void;
    onPrev: () => void;
    onNext: () => void;
    onSeek: (ms: number) => void;
    /** Back to the song: its audio goes on from where the video was. */
    onExit: () => void;
}

/** The controls show with any touch, key or mouse move, and go away a moment later while it plays. */
const useControls = (playing: boolean) => {
    const [ shown, setShown ] = useState(true);
    const timer = useRef(0);
    const show = useCallback(() => {
        setShown(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setShown(false), CONTROLS_MS);
    }, []);
    useEffect(() => {
        if (playing) {
            show();
            return;
        }
        window.clearTimeout(timer.current);
        setShown(true);
    }, [ playing, show ]);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    return { shown, show, hide: useCallback(() => setShown(false), []) };
};

/**
 * A song's video always fills the screen, on a phone turned to landscape: small inside the player its words and
 * buttons did not fit. Back (or the arrow at the top) returns to the song where the video was.
 */
const VideoScreen: FC<VideoScreenProps> = ({ host, waiting, title, subtitle, playing, positionMs, durationMs, canPrev, canNext, onPlayPause, onPrev, onNext, onSeek, onExit }) => {
    const root = useRef<HTMLDivElement>(null);
    const { shown, show, hide } = useControls(playing && !waiting);
    const exit = useRef(onExit);
    exit.current = onExit;

    useEffect(() => {
        enterFullscreen();
        document.documentElement.classList.add('abp-video-screen-open');
        // The remote starts on play
        const focusTimer = window.setTimeout(() => root.current?.querySelector<HTMLElement>('[data-tv-autofocus]')?.focus({ preventScroll: true }), 60);
        return () => {
            window.clearTimeout(focusTimer);
            document.documentElement.classList.remove('abp-video-screen-open');
            leaveFullscreen();
        };
    }, []);

    // Before anything else of the page: Escape (Back of a remote) leaves the video, any other key shows the controls
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack') {
                e.preventDefault();
                e.stopPropagation();
                exit.current();
                return;
            }
            show();
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [ show ]);

    // A touch on the video shows the controls, or hides them when they are on
    const onTap = useCallback(() => (shown ? hide() : show()), [ shown, hide, show ]);
    const onSlide = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        onSeek(Number(e.target.value));
        show();
    }, [ onSeek, show ]);
    const percent = durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0;
    const playText = globalize.translate(playing ? 'ButtonPause' : 'Play');

    return (
        <div
            ref={root}
            className={shown ? 'abp-vs is-shown' : 'abp-vs'}
            role='dialog'
            aria-modal='true'
            aria-label={title}
            data-tv-modal
            onPointerMove={show}
            onFocus={show}
        >
            <VideoSlot host={host} />
            <button type='button' className='abp-vs-tap' onClick={onTap} tabIndex={-1} aria-hidden='true' />
            {waiting && <span className='abp-vs-wait' aria-hidden='true' />}
            <div className='abp-vs-top'>
                <button type='button' className='abp-vs-btn' onClick={onExit} aria-label={globalize.translate('MhSongOnly')} title={globalize.translate('MhSongOnly')}>←</button>
                <div className='abp-vs-titles'>
                    <strong>{title}</strong>
                    {subtitle && <span>{subtitle}</span>}
                </div>
            </div>
            <div className='abp-vs-bottom'>
                <input
                    type='range'
                    min={0}
                    max={Math.max(1, Math.round(durationMs))}
                    value={Math.round(positionMs)}
                    onChange={onSlide}
                    aria-label={globalize.translate('ApPosition')}
                    style={{ '--abp-fill': `${percent}%` } as React.CSSProperties}
                />
                <div className='abp-vs-row'>
                    <span className='abp-vs-time'>{clock(positionMs)}</span>
                    <div className='abp-vs-controls'>
                        <button type='button' className='abp-vs-btn' onClick={onPrev} disabled={!canPrev} aria-label={globalize.translate('ApPrevious')}>⏮</button>
                        <button type='button' className='abp-vs-btn abp-vs-play' data-tv-autofocus onClick={onPlayPause} aria-label={playText}>{playing ? '❚❚' : '▶'}</button>
                        <button type='button' className='abp-vs-btn' onClick={onNext} disabled={!canNext} aria-label={globalize.translate('ApNext')}>⏭</button>
                    </div>
                    <span className='abp-vs-time'>-{clock(Math.max(0, durationMs - positionMs))}</span>
                </div>
            </div>
        </div>
    );
};

export default VideoScreen;
