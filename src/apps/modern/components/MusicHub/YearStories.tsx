/**
 * "Your year in music" as stories: one screen at a time with its own animation (the minutes counting up, the artist
 * with a spinning ring, the song as a record, the lists coming in one by one), bars on top that fill and move on by
 * themselves, and the most played song of the year playing behind. Tapping the right side (or →) goes on, the left
 * side (or ←) goes back, holding it (or Space) pauses, Escape closes.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import React, { type FC, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

import layoutManager from 'components/layoutManager';
import { playbackManager } from 'components/playback/playbackmanager';
import globalize from 'lib/globalize';
import { formatNumber } from 'utils/localeNumber';

import { imageOf } from './hubParts';
import type { MusicYear, YearTop } from './YearInMusic';

import './yearStories.scss';

/** How long a story stays before the next one. */
const STORY_MS = 7000;
/** A press longer than this pauses instead of moving. */
const HOLD_MS = 280;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const appPlayer = playbackManager as unknown as {
    isPlaying: () => boolean;
    pause: () => void;
    unpause: () => void;
    play: (options: { ids: string[], serverId: string }) => Promise<void>;
};

const playsText = (plays: number) => (plays === 1 ? globalize.translate('MhPlaysOne') : globalize.translate('MhPlays', formatNumber(plays)));

/** A number that counts up from 0 when its story shows. */
const useCountUp = (target: number, ms = 1600) => {
    const [ value, setValue ] = useState(() => (reducedMotion() ? target : 0));
    useEffect(() => {
        if (reducedMotion()) {
            setValue(target);
            return;
        }
        let frame = 0;
        const start = performance.now();
        const tick = (now: number) => {
            const p = Math.min(1, (now - start) / ms);
            setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
            if (p < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [ target, ms ]);
    return value;
};

/** The most played song, playing behind the stories with its volume fading in; the player of the app waits. */
const useBackgroundSong = (api: Api, song: BaseItemDto | null | undefined, muted: boolean) => {
    const audio = useRef<HTMLAudioElement | null>(null);
    const [ blocked, setBlocked ] = useState(false);
    const songId = song?.Id;
    useEffect(() => {
        if (!songId) return;
        // What was playing in the app pauses, and goes on when the stories close
        const wasPlaying = appPlayer.isPlaying?.() ?? false;
        if (wasPlaying) appPlayer.pause();
        // The file as it is (no conversion on the server), from a moment past the start
        const element = new Audio(`${api.basePath}/Audio/${songId}/stream?static=true&api_key=${api.accessToken}`);
        element.volume = 0;
        audio.current = element;
        let fade = 0;
        const onReady = () => {
            if (element.duration > 90) element.currentTime = Math.min(element.duration * 0.3, 60);
        };
        element.addEventListener('loadedmetadata', onReady, { once: true });
        element.play().then(() => {
            setBlocked(false);
            fade = window.setInterval(() => {
                element.volume = Math.min(0.6, element.volume + 0.04);
                if (element.volume >= 0.6) window.clearInterval(fade);
            }, 120);
        }).catch(() => setBlocked(true));
        return () => {
            window.clearInterval(fade);
            element.pause();
            element.removeAttribute('src');
            element.load();
            audio.current = null;
            if (wasPlaying) appPlayer.unpause();
        };
    }, [ api, songId ]);
    useEffect(() => {
        if (audio.current) audio.current.muted = muted;
    }, [ muted ]);
    /** When the browser did not let it start by itself: a press starts it. */
    const start = useCallback(() => {
        audio.current?.play().then(() => {
            setBlocked(false);
            if (audio.current) audio.current.volume = 0.6;
        }).catch(() => undefined);
    }, []);
    return { blocked, start, hasSong: !!songId };
};

/** Shapes and notes floating behind every story. */
const Backdrop: FC = () => (
    <div className='ys-backdrop' aria-hidden='true'>
        <span className='ys-blob is-a' />
        <span className='ys-blob is-b' />
        <span className='ys-blob is-c' />
        <span className='ys-notes'><i>♪</i><i>♫</i><i>♩</i><i>♬</i><i>♪</i><i>♫</i><i>♬</i></span>
    </div>
);

/** A word whose letters jump in one after another. */
const Wave: FC<{ text: string, className?: string }> = ({ text, className }) => (
    <span className={className ? `ys-wave ${className}` : 'ys-wave'} aria-label={text}>
        {[ ...text ].map((ch, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <span key={i} aria-hidden='true' style={{ '--i': i } as React.CSSProperties}>{ch === ' ' ? ' ' : ch}</span>
        ))}
    </span>
);

const Intro: FC<{ year: MusicYear }> = ({ year }) => (
    <div className='ys-center'>
        <p className='ys-lead ys-in'>{globalize.translate('MhYearIntro')}</p>
        <Wave text={String(year.Year)} className='ys-year' />
        <p className='ys-sub ys-in is-late'>{globalize.translate('MhYearIntroHint')}</p>
    </div>
);

const Minutes: FC<{ year: MusicYear }> = ({ year }) => {
    const minutes = useCountUp(year.Minutes);
    const hours = Math.round(year.Minutes / 60);
    return (
        <div className='ys-center'>
            <p className='ys-lead ys-in'>{globalize.translate('MhYearMinutesLead')}</p>
            <b className='ys-huge ys-pop'>{formatNumber(minutes)}</b>
            <p className='ys-label ys-in'>{globalize.translate('MhYearMinutes')}</p>
            {hours > 0 && <p className='ys-sub ys-in is-late'>{globalize.translate('MhYearHours', formatNumber(hours))}</p>}
            <span className='ys-eq' aria-hidden='true'><i /><i /><i /><i /><i /><i /><i /></span>
        </div>
    );
};

const Variety: FC<{ year: MusicYear }> = ({ year }) => {
    const songs = useCountUp(year.Songs, 1300);
    const artists = useCountUp(year.Artists, 1300);
    return (
        <div className='ys-center'>
            <p className='ys-lead ys-in'>{globalize.translate('MhYearVarietyLead')}</p>
            <div className='ys-bubbles'>
                <div className='ys-bubble ys-pop'><b>{formatNumber(songs)}</b><span>{globalize.translate('MhYearSongs')}</span></div>
                <div className='ys-bubble ys-pop is-late'><b>{formatNumber(artists)}</b><span>{globalize.translate('MhYearArtists')}</span></div>
            </div>
        </div>
    );
};

const Genres: FC<{ tops: YearTop[] }> = ({ tops }) => (
    <div className='ys-center'>
        <p className='ys-lead ys-in'>{globalize.translate('MhYearGenreLead')}</p>
        <Wave text={tops[0].Name} className='ys-genre' />
        <div className='ys-chips'>
            {tops.slice(1).map((g, i) => (
                <span key={g.Name} className='ys-chip' style={{ '--i': i } as React.CSSProperties}>{g.Name}</span>
            ))}
        </div>
    </div>
);

const TopArtist: FC<{ api: Api, top: YearTop }> = ({ api, top }) => {
    const image = top.Item ? imageOf(api, top.Item, 480) : undefined;
    return (
        <div className='ys-center'>
            <p className='ys-lead ys-in'>{globalize.translate('MhYearArtistLead')}</p>
            <span className='ys-ring ys-pop'>
                {image ? <img src={image} alt='' /> : <span className='ys-noimg' aria-hidden='true'>♪</span>}
            </span>
            <Wave text={top.Name} className='ys-name' />
            <p className='ys-sub ys-in is-late'>{playsText(top.Plays)} · {globalize.translate('MhYearCardLine', formatNumber(top.Minutes))}</p>
        </div>
    );
};

const TopSong: FC<{ api: Api, top: YearTop }> = ({ api, top }) => {
    const image = top.Item ? imageOf(api, top.Item, 480) : undefined;
    const artist = top.Item?.Artists?.[0] ?? top.Item?.AlbumArtist;
    return (
        <div className='ys-center'>
            <p className='ys-lead ys-in'>{globalize.translate('MhYearSongLead')}</p>
            <span className='ys-vinyl ys-pop'>
                <span className='ys-disc-slide' aria-hidden='true'><span className='ys-disc' /></span>
                {image ? <img src={image} alt='' /> : <span className='ys-noimg' aria-hidden='true'>♪</span>}
            </span>
            <Wave text={top.Name} className='ys-name' />
            {artist && <p className='ys-label ys-in'>{artist}</p>}
            <p className='ys-sub ys-in is-late'>{playsText(top.Plays)}</p>
        </div>
    );
};

/** A top five coming in row by row, the first one bigger. */
const TopFive: FC<{ api: Api, lead: string, tops: YearTop[], round?: boolean }> = ({ api, lead, tops, round }) => (
    <div className='ys-list'>
        <p className='ys-lead ys-in'>{lead}</p>
        <ol>
            {tops.slice(0, 5).map((t, i) => {
                const image = t.Item ? imageOf(api, t.Item, 160) : undefined;
                return (
                    <li key={t.Item?.Id ?? t.Name} className={i === 0 ? 'is-first' : undefined} style={{ '--i': i } as React.CSSProperties}>
                        <span className='ys-n'>{i + 1}</span>
                        {image ? <img className={round ? 'is-round' : undefined} src={image} alt='' /> : <span className='ys-noimg' aria-hidden='true'>♪</span>}
                        <span className='ys-row-text'>
                            <b>{t.Name}</b>
                            <small>{playsText(t.Plays)}</small>
                        </span>
                    </li>
                );
            })}
        </ol>
    </div>
);

const Albums: FC<{ api: Api, tops: YearTop[] }> = ({ api, tops }) => (
    <div className='ys-center'>
        <p className='ys-lead ys-in'>{globalize.translate('MhYearAlbumsLead')}</p>
        <div className='ys-albums'>
            {tops.slice(0, 4).map((t, i) => {
                const image = t.Item ? imageOf(api, t.Item, 320) : undefined;
                return (
                    <figure key={t.Item?.Id ?? t.Name} style={{ '--i': i } as React.CSSProperties}>
                        {image ? <img src={image} alt='' /> : <span className='ys-noimg' aria-hidden='true'>♪</span>}
                        <figcaption>{t.Name}</figcaption>
                    </figure>
                );
            })}
        </div>
    </div>
);

interface EndProps {
    year: MusicYear;
    sharing: boolean;
    onShare: () => void;
    onReplay: () => void;
    onPlayTop: () => void;
    onClose: () => void;
}

const End: FC<EndProps> = ({ year, sharing, onShare, onReplay, onPlayTop, onClose }) => (
    <div className='ys-center'>
        <Wave text={globalize.translate('MhYearEnd', String(year.Year))} className='ys-end-title' />
        <div className='ys-summary ys-pop'>
            <div><small>{globalize.translate('MhYearMinutes')}</small><b>{formatNumber(year.Minutes)}</b></div>
            {year.TopArtists[0] && <div><small>{globalize.translate('MhYearArtistLead')}</small><b>{year.TopArtists[0].Name}</b></div>}
            {year.TopSongs[0] && <div><small>{globalize.translate('MhYearSongLead')}</small><b>{year.TopSongs[0].Name}</b></div>}
            {year.TopGenres[0] && <div><small>{globalize.translate('MhYearGenreLead')}</small><b>{year.TopGenres[0].Name}</b></div>}
        </div>
        <div className='ys-actions'>
            {year.TopSongs.some(t => t.Item?.Id) && <button type='button' className='ys-button is-main' onClick={onPlayTop}>▶ {globalize.translate('MhYearPlayTop')}</button>}
            {!layoutManager.tv && <button type='button' className='ys-button' onClick={onShare} disabled={sharing}>📤 {globalize.translate('Share')}</button>}
            <button type='button' className='ys-button' onClick={onReplay}>↺ {globalize.translate('MhYearReplay')}</button>
            <button type='button' className='ys-button' onClick={onClose}>{globalize.translate('ButtonClose')}</button>
        </div>
    </div>
);

interface Story {
    key: string;
    tone: string;
    node: ReactNode;
}

interface Props {
    api: Api;
    year: MusicYear;
    sharing: boolean;
    onShare: () => void;
    onClose: () => void;
}

const buildStories = (api: Api, year: MusicYear, end: ReactNode): Story[] => {
    const stories: Story[] = [
        { key: 'intro', tone: 'is-dawn', node: <Intro year={year} /> },
        { key: 'minutes', tone: 'is-fire', node: <Minutes year={year} /> },
        { key: 'variety', tone: 'is-sea', node: <Variety year={year} /> }
    ];
    if (year.TopGenres.length) stories.push({ key: 'genres', tone: 'is-lime', node: <Genres tops={year.TopGenres} /> });
    if (year.TopArtists.length) {
        stories.push({ key: 'artist', tone: 'is-plum', node: <TopArtist api={api} top={year.TopArtists[0]} /> });
        if (year.TopArtists.length > 1) stories.push({ key: 'artists', tone: 'is-night', node: <TopFive api={api} lead={globalize.translate('MhYearTopArtists')} tops={year.TopArtists} round /> });
    }
    if (year.TopSongs.length) {
        stories.push({ key: 'song', tone: 'is-rose', node: <TopSong api={api} top={year.TopSongs[0]} /> });
        if (year.TopSongs.length > 1) stories.push({ key: 'songs', tone: 'is-fire', node: <TopFive api={api} lead={globalize.translate('MhYearTopSongs')} tops={year.TopSongs} /> });
    }
    if (year.TopAlbums.length) stories.push({ key: 'albums', tone: 'is-sea', node: <Albums api={api} tops={year.TopAlbums} /> });
    stories.push({ key: 'end', tone: 'is-dawn', node: end });
    return stories;
};

/** The stories of the year, over the whole screen. */
const YearStories: FC<Props> = ({ api, year, sharing, onShare, onClose }) => {
    const [ index, setIndex ] = useState(0);
    const [ paused, setPaused ] = useState(false);
    const [ muted, setMuted ] = useState(false);
    // A new story starts its animations again (also "watch again" on the same one)
    const [ round, setRound ] = useState(0);
    const nextButton = useRef<HTMLButtonElement>(null);
    const press = useRef<{ at: number, x: number } | null>(null);
    const holding = useRef(false);
    const topSong = year.TopSongs.find(t => t.Item?.Id)?.Item;
    const music = useBackgroundSong(api, topSong, muted);

    const onReplay = useCallback(() => {
        setIndex(0);
        setRound(r => r + 1);
        setPaused(false);
    }, []);
    const onPlayTop = useCallback(() => {
        const ids = year.TopSongs.flatMap(t => (t.Item?.Id ? [ t.Item.Id ] : []));
        const serverId = topSong?.ServerId;
        onClose();
        if (ids.length && serverId) void appPlayer.play({ ids, serverId });
    }, [ onClose, topSong?.ServerId, year.TopSongs ]);

    const end = <End year={year} sharing={sharing} onShare={onShare} onReplay={onReplay} onPlayTop={onPlayTop} onClose={onClose} />;
    const stories = buildStories(api, year, end);
    const last = stories.length - 1;

    const go = useCallback((step: number) => {
        setIndex(i => Math.max(0, Math.min(last, i + step)));
        setRound(r => r + 1);
    }, [ last ]);
    const onNext = useCallback(() => go(1), [ go ]);
    const onPrev = useCallback(() => go(-1), [ go ]);
    const onTogglePause = useCallback(() => setPaused(p => !p), []);
    const onToggleMute = useCallback(() => {
        if (music.blocked) {
            music.start();
            setMuted(false);
            return;
        }
        setMuted(m => !m);
    }, [ music ]);
    // The bar of the story filled: the next one (the last one stays)
    const onFilled = useCallback(() => {
        if (index < last) go(1);
    }, [ go, index, last ]);

    useEffect(() => {
        nextButton.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            const actions: Record<string, () => void> = {
                Escape: onClose,
                ArrowRight: onNext,
                ArrowLeft: onPrev,
                ' ': onTogglePause,
                // "Back" of the remote of the TV
                ...(layoutManager.tv ? { Backspace: onClose } : {})
            };
            const action = actions[e.key];
            // Space on a button presses that button; elsewhere it pauses
            if (!action || (e.key === ' ' && (e.target as HTMLElement)?.closest?.('button'))) return;
            e.preventDefault();
            e.stopPropagation();
            action();
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [ onClose, onNext, onPrev, onTogglePause ]);

    // A short tap moves (left third: back, the rest: on); holding pauses while held
    const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if ((e.target as HTMLElement).closest('button, a')) return;
        press.current = { at: Date.now(), x: e.clientX };
        window.setTimeout(() => {
            if (press.current) {
                holding.current = true;
                setPaused(true);
            }
        }, HOLD_MS);
    }, []);
    const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        const started = press.current;
        press.current = null;
        if (!started) return;
        if (holding.current) {
            holding.current = false;
            setPaused(false);
            return;
        }
        const width = e.currentTarget.clientWidth;
        if (started.x < width / 3) onPrev();
        else onNext();
    }, [ onNext, onPrev ]);
    const onPointerCancel = useCallback(() => {
        press.current = null;
        if (holding.current) {
            holding.current = false;
            setPaused(false);
        }
    }, []);

    const story = stories[index];
    const title = globalize.translate('MhYearTitle', String(year.Year));
    return (
        <div className={`ys ${story.tone}${paused ? ' is-paused' : ''}`} role='dialog' aria-modal='true' aria-label={title} style={{ '--ys-ms': `${STORY_MS}ms` } as React.CSSProperties}>
            <Backdrop />
            <div className='ys-bars' aria-hidden='true'>
                {stories.map((s, i) => {
                    let state = '';
                    if (i < index) state = ' is-done';
                    else if (i === index) state = ' is-now';
                    return (
                        <span key={s.key} className={`ys-bar${state}`}>
                            {i === index && <i key={round} onAnimationEnd={onFilled} />}
                        </span>
                    );
                })}
            </div>
            <div className='ys-top'>
                <span className='ys-title'>{title}</span>
                <span className='ys-tools'>
                    {music.hasSong && (
                        <button type='button' className='ys-tool' onClick={onToggleMute} aria-label={globalize.translate(muted || music.blocked ? 'MhYearSoundOn' : 'MhYearSoundOff')} title={globalize.translate(muted || music.blocked ? 'MhYearSoundOn' : 'MhYearSoundOff')}>
                            {muted || music.blocked ? '🔇' : '🔊'}
                        </button>
                    )}
                    <button type='button' className='ys-tool' onClick={onTogglePause} aria-label={globalize.translate(paused ? 'MhYearResume' : 'MhYearPause')} title={globalize.translate(paused ? 'MhYearResume' : 'MhYearPause')}>
                        {paused ? '▶' : '❚❚'}
                    </button>
                    <button type='button' className='ys-tool' onClick={onClose} aria-label={globalize.translate('ButtonClose')} title={globalize.translate('ButtonClose')}>✕</button>
                </span>
            </div>
            <div className='ys-stage' onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onPointerLeave={onPointerCancel}>
                <div key={`${story.key}-${round}`} className={story.key === 'end' ? 'ys-story ys-end' : 'ys-story'} aria-live='polite'>
                    {story.node}
                </div>
            </div>
            <div className='ys-nav'>
                <button type='button' className='ys-tool' onClick={onPrev} disabled={index === 0} aria-label={globalize.translate('MhYearPrev')}>‹</button>
                <span className='ys-count'>{globalize.translate('MhYearStoryOf', index + 1, stories.length)}</span>
                <button ref={nextButton} type='button' className='ys-tool' onClick={onNext} disabled={index === last} aria-label={globalize.translate('MhYearNext')}>›</button>
            </div>
        </div>
    );
};

export default YearStories;
