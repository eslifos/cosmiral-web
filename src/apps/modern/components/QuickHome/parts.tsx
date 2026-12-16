/**
 * Pieces shared by the fast home page and the fast start page of each library: the data shapes, the banner,
 * rows, cards, "what do we watch today?" and the library block.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, type ReactNode, type TouchEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import layoutManager from 'components/layoutManager';
import { playbackManager } from 'components/playback/playbackmanager';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';

import { itemRoute } from '../HomeFeed/feedUtils';
import { tmdbImageUrl } from '../HomeFeed/tmdbImage';

import { ITEM_ATTRIBUTE, tvTrailersEnabled, useFocusedCard, useHeroPreview, useHeroTrailer } from './tvHero';

import './quickHome.scss';
import { prefersReducedMotion, scrollBehavior } from 'utils/reducedMotion';
import { isKidsMode } from 'utils/kidsMode';

/* ---------- Data ---------- */

export interface HomeCard {
    Id: string;
    Name: string;
    Type: string;
    Year?: number | null;
    Rating?: number | null;
    PrimaryTag?: string | null;
    BackdropTag?: string | null;
    LogoTag?: string | null;
    Overview?: string | null;
    Genres?: string[] | null;
    Note?: string | null;
    NoteCount?: number | null;
    /** Audiobooks: the author under the title, how much was listened to (0 to 1) and whether it is finished */
    Subtitle?: string | null;
    Progress?: number | null;
    Done?: boolean;
}

export interface ProgressCard {
    Id: string;
    Name: string;
    Subtitle?: string | null;
    Type: string;
    Progress: number;
    RemainingTicks?: number | null;
    PositionTicks: number;
    ImageItemId: string;
    ImageType: string;
    ImageTag?: string | null;
    /** The series of an episode, to open it. */
    SeriesId?: string | null;
    /** The album of a song or of a chapter of an audiobook, to open it. */
    AlbumId?: string | null;
}

export type Shape = 'poster' | 'rank' | 'square' | 'round' | 'wide';

export interface Shelf {
    Key: string;
    Shape: Shape;
    Items: HomeCard[];
    /** The title the row is about ("because you watched …"). */
    Title?: string | null;
}

export interface Block {
    LibraryId: string;
    Name: string;
    CollectionType?: string | null;
    Rows: Shelf[];
    Spotlight?: HomeCard[];
    /** Only on the page of the library */
    Hero?: HomeCard[];
    Extra?: Shelf[];
    Upcoming?: Upcoming[];
}

export interface Upcoming {
    Kind: string;
    Title: string;
    ReleaseDate: string;
    ImageUrl?: string | null;
    ImagePath?: string | null;
    SeriesId?: string | null;
    SeriesName?: string | null;
    SeasonNumber?: number | null;
    EpisodeNumber?: number | null;
    CollectionName?: string | null;
    RelatedItemId?: string | null;
}

export interface Genre {
    Id: string;
    Name: string;
    Count: number;
}

export interface Library {
    Id: string;
    Name: string;
    CollectionType?: string | null;
}

export interface HomePage {
    Ready: boolean;
    Libraries: Library[];
    Hero: HomeCard[];
    Blocks: Block[];
    Spotlight?: HomeCard[];
    Upcoming: Upcoming[];
    Genres: Genre[];
}

export interface Personal {
    Continue: ProgressCard[];
    NextUp: ProgressCard[];
    Listening: ProgressCard[];
    Favorites: HomeCard[];
    LibraryRows: Block[];
}

export const get = async <T,>(api: Api, path: string, signal: AbortSignal) =>
    (await api.axiosInstance.get<T>(`${api.basePath}${path}`, { headers: { Authorization: api.authorizationHeader }, signal })).data;

export const useHomePage = () => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'QuickHome', user?.Id, 'page' ],
        queryFn: ({ signal }) => get<HomePage>(api!, '/HomeFeed/Page', signal),
        enabled: !!api && !!user?.Id,
        staleTime: 5 * 60 * 1000,
        // The very first time the server is still preparing it
        refetchInterval: query => (query.state.data && !query.state.data.Ready ? 20 * 1000 : false)
    });
};

export const usePersonal = () => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'QuickHome', user?.Id, 'personal' ],
        queryFn: ({ signal }) => get<Personal>(api!, '/HomeFeed/Personal', signal),
        enabled: !!api && !!user?.Id,
        staleTime: 30 * 1000
    });
};

/* ---------- Helpers ---------- */

export const POSTER_WIDTHS = [ 180, 360 ];
export const WIDE_WIDTHS = [ 400, 720 ];
export const HERO_WIDTHS = [ 720, 1280, 1920 ];
export const HERO_DELAY = 9000;
/** The banner goes on turning after this long without keys, touches or the wheel. */
export const HERO_IDLE_RESUME = 10000;

export const ROW_TITLES: Record<string, string> = {
    top10movies: 'QhTopMovies',
    top10series: 'QhTopSeries',
    latestmovies: 'QhLatestMovies',
    latest: 'QhLatest',
    releases: 'QhReleases',
    toprated: 'QhTopRated',
    gems: 'QhGems',
    classics: 'QhClassics',
    newepisodes: 'QhNewEpisodesRow',
    newseries: 'QhNewSeriesRow',
    onair: 'QhOnAirRow',
    marathon: 'QhMarathon',
    movies: 'QhMovies',
    newalbums: 'QhNewAlbums',
    artists: 'QhArtists',
    discoveralbums: 'QhDiscoverAlbums',
    mostplayed: 'QhMostPlayed',
    recentplayed: 'QhRecentPlayed',
    latestbooks: 'QhLatestBooks',
    discoverbooks: 'QhDiscover',
    discovervideos: 'QhDiscover'
};

export const ACCENTS: Record<string, string> = {
    movies: '#00a4dc',
    tvshows: '#aa5cc3',
    music: '#ec407a',
    books: '#ffb300',
    homevideos: '#26a69a',
    musicvideos: '#ef5350',
    photos: '#66bb6a'
};

export const ICONS: Record<string, string> = {
    movies: '🎬',
    tvshows: '📺',
    music: '🎵',
    books: '📚',
    homevideos: '📹',
    musicvideos: '🎤',
    photos: '🖼️'
};

export const imageUrl = (api: Api, id: string, type: string, tag: string | null | undefined, width: number) =>
    (tag ? `${api.basePath}/Items/${id}/Images/${type}?tag=${tag}&maxWidth=${width}&quality=85` : undefined);

export const srcSet = (api: Api, id: string, type: string, tag: string | null | undefined, widths: number[]) =>
    (tag ? widths.map(w => `${imageUrl(api, id, type, tag, w)} ${w}w`).join(', ') : undefined);

export const href = (item: Partial<BaseItemDto>, serverId?: string) => '#' + itemRoute({ ServerId: serverId, ...item } as BaseItemDto);

export const hashColor = (text: string) => {
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = ((hash * 31) + text.charCodeAt(i)) % 360;
    return `hsl(${hash}, 62%, 42%)`;
};

export const accentOf = (type?: string | null, name = '') => (type && ACCENTS[type]) || hashColor(name);

export const remaining = (ticks?: number | null) => {
    if (!ticks) return undefined;
    const total = Math.max(1, Math.round(ticks / 600000000));
    return total >= 60 ?
        globalize.translate('QhLeftHours', Math.floor(total / 60), total % 60) :
        globalize.translate('QhLeftMinutes', total);
};

export const noteLabel = (card: HomeCard) => {
    switch (card.Note) {
        case 'NewSeries':
            return globalize.translate('QhNewSeries');
        case 'NewEpisodes':
            return card.NoteCount && card.NoteCount > 1 ? globalize.translate('QhNewEpisodes', card.NoteCount) : globalize.translate('QhNewEpisode');
        case 'Movie':
            return globalize.translate('QhNewMovie');
        default:
            return undefined;
    }
};

export const toCard = (item: BaseItemDto): HomeCard => ({
    Id: item.Id ?? '',
    Name: item.Name ?? '',
    Type: item.Type ?? '',
    Year: item.ProductionYear,
    Rating: item.CommunityRating,
    PrimaryTag: item.ImageTags?.Primary
});

/** Draws its content only when it gets near the screen (keeps phones fast with many libraries). */
export const Lazy: FC<{ id?: string, height: number, children: ReactNode }> = ({ id, height, children }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [ shown, setShown ] = useState(typeof IntersectionObserver === 'undefined');

    useEffect(() => {
        if (shown || !ref.current) return;
        const observer = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) setShown(true);
        }, { rootMargin: '700px 0px' });
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [ shown ]);

    if (shown) return <div id={id}>{children}</div>;
    return <div ref={ref} id={id} className='qh-placeholder' style={{ minHeight: height }} />;
};

/* ---------- Banner ---------- */

/**
 * TV: the backdrop of the banner in a single <img> whose picture changes: the new one fades in once it has loaded
 * (one picture per element: a previous one never stays under the next, as a ghost).
 */
const TvBackdrop: FC<{ api: Api, image?: { itemId: string, tag: string } }> = ({ api, image }) => {
    const src = image ? imageUrl(api, image.itemId, 'Backdrop', image.tag, 1280) : undefined;
    const [ loaded, setLoaded ] = useState<string>();
    const onLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => setLoaded(e.currentTarget.getAttribute('src') ?? undefined), []);
    if (!image || !src) return null;
    return (
        <img
            className={loaded === src ? 'qh-hero-bg qh-hero-bg-tv is-loaded' : 'qh-hero-bg qh-hero-bg-tv'}
            src={src}
            srcSet={srcSet(api, image.itemId, 'Backdrop', image.tag, HERO_WIDTHS)}
            sizes='100vw'
            alt=''
            onLoad={onLoad}
        />
    );
};

const heroClasses = (preview: boolean, trailer: boolean) =>
    [ 'qh-hero', preview && 'qh-hero-preview', trailer && 'qh-hero-trailer' ].filter(Boolean).join(' ');

/** The banner's own backdrop, as TvBackdrop takes it. */
const ownBackdrop = (item: HomeCard) => (item.BackdropTag ? { itemId: item.Id, tag: item.BackdropTag } : undefined);

/** A transparent picture as the poster of the trailer: Android's WebView draws a grey "play" icon without one. */
const EMPTY_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * What the three banners (home and library pages, books, audiobooks) share to turn on their own: the slide shown,
 * picking one, swiping, and when it holds still.
 *
 * It turns only while it is on screen and nobody is looking at it. It holds while the mouse is over its text and buttons
 * or the posters to pick from (not over the whole banner: it fills the top of the screen and the pointer rests on it
 * most of the time), and for 10 s after a key of the remote, a touch or the wheel. Never with reduced motion.
 */
export const useHeroCarousel = (count: number) => {
    const ref = useRef<HTMLElement>(null);
    const [ index, setIndex ] = useState(0);
    const [ hovered, setHovered ] = useState(false);
    const [ inView, setInView ] = useState(true);
    const [ busy, setBusy ] = useState(false);
    const idleTimer = useRef<number>();
    const touchX = useRef<number | null>(null);

    useEffect(() => {
        if (!ref.current || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(entries => setInView(entries.some(e => e.isIntersecting)), { threshold: 0.3 });
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, []);

    const markBusy = useCallback(() => {
        setBusy(true);
        window.clearTimeout(idleTimer.current);
        idleTimer.current = window.setTimeout(() => setBusy(false), HERO_IDLE_RESUME);
    }, []);
    useEffect(() => {
        const options = { capture: true, passive: true };
        window.addEventListener('keydown', markBusy, options);
        window.addEventListener('pointerdown', markBusy, options);
        window.addEventListener('wheel', markBusy, options);
        return () => {
            window.removeEventListener('keydown', markBusy, options);
            window.removeEventListener('pointerdown', markBusy, options);
            window.removeEventListener('wheel', markBusy, options);
            window.clearTimeout(idleTimer.current);
        };
    }, [ markBusy ]);

    const onPick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        setIndex(Number(e.currentTarget.dataset.index ?? 0));
    }, []);
    const onMouseOver = useCallback((e: React.MouseEvent<HTMLElement>) => {
        setHovered(e.target instanceof Element && !!e.target.closest('.qh-hero-body, .qh-hero-picks'));
    }, []);
    const onMouseLeave = useCallback(() => setHovered(false), []);
    const onTouchStart = useCallback((e: TouchEvent) => {
        touchX.current = e.touches[0]?.clientX ?? null;
    }, []);
    const onTouchEnd = useCallback((e: TouchEvent) => {
        const start = touchX.current;
        const end = e.changedTouches[0]?.clientX;
        touchX.current = null;
        if (start == null || end == null || Math.abs(end - start) < 40 || count < 2) return;
        setIndex(i => (i + (end < start ? 1 : count - 1)) % count);
    }, [ count ]);

    return {
        ref,
        index: count > 0 ? index % count : 0,
        count,
        inView,
        onPick,
        /** Whether it holds still on its own account; the banner adds its reasons and passes them to useHeroTurn. */
        still: hovered || busy || !inView,
        // The focus arriving (the remote or the keyboard on its buttons) counts as moving around
        handlers: { onMouseOver, onMouseLeave, onTouchStart, onTouchEnd, onFocus: markBusy },
        setIndex
    };
};

/**
 * Moves the banner to the next slide every HERO_DELAY ms while it is not held still and the tab is visible. When the
 * focus was on the banner (TV: the remote rests on its main button) and the new slide took it away, it goes to the
 * main button of the new slide.
 */
export const useHeroTurn = (carousel: ReturnType<typeof useHeroCarousel>, holdToo: boolean, delay = HERO_DELAY) => {
    const { ref, index, count, still, setIndex } = carousel;
    const hadFocus = useRef(false);
    const held = still || holdToo;
    useEffect(() => {
        if (held || count < 2 || prefersReducedMotion()) return;
        const timer = window.setInterval(() => {
            if (document.visibilityState !== 'visible') return;
            hadFocus.current = !!ref.current?.contains(document.activeElement);
            setIndex(i => (i + 1) % count);
        }, delay);
        return () => window.clearInterval(timer);
    }, [ held, count, setIndex, delay, ref ]);
    useEffect(() => {
        if (!hadFocus.current) return;
        hadFocus.current = false;
        const hero = ref.current;
        if (hero && !hero.contains(document.activeElement)) hero.querySelector<HTMLElement>('.qh-btn-main')?.focus({ preventScroll: true });
    }, [ index, ref ]);
};

export const Hero: FC<{ api: Api, items: HomeCard[], serverId?: string }> = ({ api, items, serverId }) => {
    const { user } = useApi();
    const count = items.length;
    const carousel = useHeroCarousel(count);
    const { ref, index, inView, onPick, handlers } = carousel;
    const playButton = useRef<HTMLButtonElement>(null);
    const item = items[index];

    // TV: the banner shows the card with the focus in any row, and the trailer of what it shows after 3 s
    const tv = layoutManager.tv;
    const videoRef = useRef<HTMLVideoElement>(null);
    const [ trailers ] = useState(() => tv && tvTrailersEnabled());
    const preview = useHeroPreview(api, user?.Id, useFocusedCard(ref, tv));
    let trailerItemId = preview?.trailerItemId;
    if (!preview && item && [ 'Movie', 'Series' ].includes(item.Type)) trailerItemId = item.Id;
    const trailerPlaying = useHeroTrailer(api, videoRef, trailerItemId, trailers && inView);

    // TV: arriving at the home screen the remote is on "Play" of the banner
    useEffect(() => {
        if (!layoutManager.tv || document.querySelector('.dialog, [role="dialog"]')) return;
        playButton.current?.focus();
    }, []);

    // Nor while it shows a card of the rows or a trailer plays
    useHeroTurn(carousel, !!preview || trailerPlaying);

    const onPlay = useCallback(() => {
        if (item) void playbackManager.play({ ids: [ item.Id ], serverId });
    }, [ item, serverId ]);

    if (!item) return null;

    const note = noteLabel(item);
    const logo = imageUrl(api, item.Id, 'Logo', item.LogoTag, 600);
    const previewLogo = preview?.logo ? imageUrl(api, preview.logo.itemId, 'Logo', preview.logo.tag, 600) : undefined;
    const classes = heroClasses(!!preview, trailerPlaying);

    return (
        <section
            ref={ref}
            id='qh-spotlight'
            className={classes}
            data-focus-row=''
            aria-roledescription='carousel'
            {...handlers}
        >
            {tv ? (
                // TV: one picture for everything it shows (the card with the focus, its series' backdrop for an
                // episode, or the banner's own); at most 1920 px wide
                <TvBackdrop api={api} image={preview ? preview.backdrop : ownBackdrop(item)} />
            ) : (
                <img
                    key={item.Id}
                    className='qh-hero-bg'
                    src={imageUrl(api, item.Id, 'Backdrop', item.BackdropTag, 1280)}
                    srcSet={srcSet(api, item.Id, 'Backdrop', item.BackdropTag, HERO_WIDTHS)}
                    sizes='100vw'
                    alt=''
                    fetchPriority='high'
                />
            )}
            {tv && <video ref={videoRef} className='qh-hero-video' poster={EMPTY_POSTER} muted playsInline preload='none' disablePictureInPicture aria-hidden='true' />}
            <div className='qh-hero-shade' />
            {preview && (
                <div key={preview.id} className='qh-hero-body qh-hero-follow' aria-live='polite'>
                    {previewLogo ?
                        <img className='qh-hero-logo' src={previewLogo} alt={preview.name} /> :
                        <h2 className='qh-hero-title'>{preview.name}</h2>}
                    {preview.episode && <p className='qh-hero-episode'>{preview.episode}</p>}
                    <div className='qh-hero-meta'>
                        {preview.rating ? <span className='qh-star'>★ {preview.rating.toFixed(1)}</span> : null}
                        {preview.meta.map(m => <span key={m}>{m}</span>)}
                    </div>
                    {preview.overview && <p className='qh-hero-overview'>{preview.overview}</p>}
                </div>
            )}
            <div className='qh-hero-body qh-hero-own'>
                {note && <span className='qh-hero-note'>{note}</span>}
                {logo ?
                    // It is often the largest thing painted when the home opens: asked before the cards
                    <img className='qh-hero-logo' src={logo} alt={item.Name} fetchPriority='high' /> :
                    <h2 className='qh-hero-title'>{item.Name}</h2>}
                <div className='qh-hero-meta'>
                    {item.Rating ? <span className='qh-star'>★ {item.Rating.toFixed(1)}</span> : null}
                    {item.Year ? <span>{item.Year}</span> : null}
                    {item.Genres?.slice(0, 3).map(g => <span key={g}>{g}</span>)}
                </div>
                {item.Overview && <p className='qh-hero-overview'>{item.Overview}</p>}
                <div className='qh-hero-actions'>
                    <button ref={playButton} type='button' className='qh-btn qh-btn-main' onClick={onPlay}>▶ {globalize.translate('QhPlay')}</button>
                    <a className='qh-btn' href={href({ Id: item.Id, Type: item.Type as BaseItemDto['Type'] }, serverId)}>{globalize.translate('QhInfo')}</a>
                </div>
            </div>
            {count > 1 && (
                <div className='qh-hero-picks' role='tablist'>
                    {items.map((p, i) => (
                        <button
                            key={p.Id}
                            type='button'
                            role='tab'
                            aria-selected={i === index}
                            aria-label={p.Name}
                            data-index={i}
                            className={i === index ? 'qh-pick is-active' : 'qh-pick'}
                            onClick={onPick}
                        >
                            <img src={imageUrl(api, p.Id, 'Primary', p.PrimaryTag, 120)} alt='' loading='lazy' decoding='async' />
                        </button>
                    ))}
                </div>
            )}
        </section>
    );
};

/* ---------- Rows and cards ---------- */

/** A row of cards that scrolls sideways, with the arrows to move it with the mouse. */
export const ScrollFrame: FC<{ panelKey?: string, panel?: boolean, children: ReactNode }> = ({ panelKey, panel, children }) => {
    const scroller = useRef<HTMLDivElement>(null);
    const scroll = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const el = scroller.current;
        if (!el) return;
        const dir = e.currentTarget.dataset.dir === 'left' ? -1 : 1;
        el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: scrollBehavior() });
    }, []);
    return (
        <div className='qh-row-frame' data-focus-row=''>
            <button type='button' className='qh-arrow qh-arrow-left' data-dir='left' aria-label={globalize.translate('Previous')} onClick={scroll}>‹</button>
            <div key={panelKey} ref={scroller} className={panel ? 'qh-scroller ab-fade' : 'qh-scroller'} role={panel ? 'tabpanel' : undefined}>{children}</div>
            <button type='button' className='qh-arrow qh-arrow-right' data-dir='right' aria-label={globalize.translate('Next')} onClick={scroll}>›</button>
        </div>
    );
};

export const Row: FC<{ id?: string, title: string, hint?: string, accent?: string, more?: string, children: ReactNode }> = ({ id, title, hint, accent, more, children }) => {
    const scroller = useRef<HTMLDivElement>(null);
    const scroll = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const el = scroller.current;
        if (!el) return;
        const dir = e.currentTarget.dataset.dir === 'left' ? -1 : 1;
        el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: scrollBehavior() });
    }, []);

    return (
        <section id={id} className='qh-row' data-focus-row='' style={accent ? { '--qh-accent': accent } as React.CSSProperties : undefined}>
            <header className='qh-row-head'>
                <h3 className='qh-row-title'>{title}</h3>
                {hint && <span className='qh-row-hint'>{hint}</span>}
                {more && <a className='qh-row-more' href={more}>{globalize.translate('QhSeeAll')} ›</a>}
            </header>
            <div className='qh-row-frame'>
                <button type='button' className='qh-arrow qh-arrow-left' data-dir='left' aria-label={globalize.translate('Previous')} onClick={scroll}>‹</button>
                <div ref={scroller} className='qh-scroller'>{children}</div>
                <button type='button' className='qh-arrow qh-arrow-right' data-dir='right' aria-label={globalize.translate('Next')} onClick={scroll}>›</button>
            </div>
        </section>
    );
};

/** Audiobooks and albums have square covers: never cut into a tall poster. */
export const SQUARE_TYPES = new Set([ 'AudioBook', 'MusicAlbum', 'Audio', 'MusicArtist' ]);

/** TV: the size of a landscape card (CSS px, as --qh-wide on TV); its pictures are asked at this size. */
export const TV_CARD = { width: 300, height: 169 };
/** TV, kids profile: bigger cards (quickHome.scss, .cosmic-kids). */
export const KIDS_TV_CARD = { width: 400, height: 225 };

/** A picture at the exact size of a TV card (fill, not fit), with its tag when known. */
export const tvImageUrl = (api: Api, id: string, type: string, tag?: string | null) => {
    const scale = Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1)));
    const card = isKidsMode() ? KIDS_TV_CARD : TV_CARD;
    const size = `fillWidth=${card.width * scale}&fillHeight=${card.height * scale}&quality=80`;
    const tagParam = tag ? '&tag=' + tag : '';
    return `${api.basePath}/Items/${id}/Images/${type}?${size}${tagParam}`;
};

/**
 * TV: a title as a 16:9 card, its backdrop with its logo on it (the name when it has none). The rows only bring the
 * poster's tag, so the backdrop and logo are asked without one and the next picture is tried when one is missing:
 * backdrop, thumb, then the poster itself (an episode: its own picture first).
 */
const TvLandscapeCard: FC<{ api: Api, card: HomeCard, serverId?: string }> = ({ api, card, serverId }) => {
    const sources = useMemo(() => {
        const backdrop = tvImageUrl(api, card.Id, 'Backdrop', card.BackdropTag);
        const thumb = tvImageUrl(api, card.Id, 'Thumb');
        const primary = tvImageUrl(api, card.Id, 'Primary', card.PrimaryTag);
        return card.Type === 'Episode' ? [ primary, backdrop ] : [ backdrop, thumb, primary ];
    }, [ api, card ]);
    const [ source, setSource ] = useState(0);
    const [ logoFailed, setLogoFailed ] = useState(false);
    const onImageError = useCallback(() => setSource(i => i + 1), []);
    const onLogoError = useCallback(() => setLogoFailed(true), []);
    const image = sources[source];
    // The poster, filled into 16:9, is the last resort: it is cut, so it goes dimmer under the name
    const fallback = source === sources.length - 1 && card.Type !== 'Episode';
    const logo = logoFailed ? undefined : imageUrl(api, card.Id, 'Logo', card.LogoTag, 400) ?? `${api.basePath}/Items/${card.Id}/Images/Logo?maxWidth=400&quality=80`;
    return (
        <a className='qh-card qh-card-tv' href={href({ Id: card.Id, Type: card.Type as BaseItemDto['Type'] }, serverId)} title={card.Name} aria-label={card.Name} {...{ [ITEM_ATTRIBUTE]: card.Id }}>
            <span className={fallback ? 'qh-poster qh-tv-art is-fallback' : 'qh-poster qh-tv-art'}>
                {image && <img key={image} src={image} alt='' loading='lazy' decoding='async' onError={onImageError} />}
                <span className='qh-tv-shade' aria-hidden='true' />
                {logo ?
                    <img className='qh-tv-logo' src={logo} alt='' loading='lazy' decoding='async' onError={onLogoError} /> :
                    <span className='qh-tv-name'>{card.Name}</span>}
                {card.Done && <span className='qh-done' aria-hidden='true'>✓</span>}
                {!card.Done && card.Progress && card.Progress > 0 ? <span className='qh-progress'><span style={{ width: `${Math.round(card.Progress * 100)}%` }} /></span> : null}
            </span>
        </a>
    );
};

/** The picture of a card; without one, its name on a colour of its own (never a broken image). */
const PosterImage: FC<{ api: Api, card: HomeCard, wide: boolean }> = ({ api, card, wide }) => (card.PrimaryTag ? (
    <img
        src={imageUrl(api, card.Id, 'Primary', card.PrimaryTag, wide ? 400 : 180)}
        srcSet={srcSet(api, card.Id, 'Primary', card.PrimaryTag, wide ? WIDE_WIDTHS : POSTER_WIDTHS)}
        sizes={wide ? '(max-width: 600px) 72vw, 300px' : '(max-width: 600px) 34vw, 180px'}
        alt=''
        loading='lazy'
        decoding='async'
    />
) : (
    <span className='qh-plain' style={{ '--qh-plain': hashColor(card.Name) } as React.CSSProperties} aria-hidden='true'>{card.Name}</span>
));

export const Card: FC<{ api: Api, card: HomeCard, shape: Shape, serverId?: string, rank?: number }> = ({ api, card, shape, serverId, rank }) => {
    const wide = shape === 'wide';
    const look = shape === 'poster' && SQUARE_TYPES.has(card.Type) ? 'square' : shape;
    // TV: the rows of titles are landscape, with the logo (the Top 10 keeps its posters and numbers; covers and people
    // keep their own shape; a book is its cover)
    if (layoutManager.tv && look === 'poster' && !rank && card.Type !== 'Book') return <TvLandscapeCard api={api} card={card} serverId={serverId} />;
    return (
        <a className={`qh-card qh-card-${look}`} href={href({ Id: card.Id, Type: card.Type as BaseItemDto['Type'] }, serverId)} title={card.Name} {...{ [ITEM_ATTRIBUTE]: card.Id }}>
            {rank ? <span className='qh-rank' aria-hidden='true'>{rank}</span> : null}
            <span className='qh-poster'>
                <PosterImage api={api} card={card} wide={wide} />
                {card.Rating && shape !== 'round' ? <span className='qh-badge'>★ {card.Rating.toFixed(1)}</span> : null}
                {card.Note === 'Continuing' && <span className='qh-badge qh-badge-live'>{globalize.translate('QhOnAir')}</span>}
                {card.Done && <span className='qh-done' aria-hidden='true'>✓</span>}
                {!card.Done && card.Progress && card.Progress > 0 ? <span className='qh-progress'><span style={{ width: `${Math.round(card.Progress * 100)}%` }} /></span> : null}
            </span>
            {!rank && (
                <>
                    <span className='qh-card-title'>{card.Name}</span>
                    {card.Subtitle ?? card.Year ? <span className='qh-card-sub'>{card.Subtitle ?? card.Year}</span> : null}
                </>
            )}
        </a>
    );
};

/** A press this long on a touch screen opens the menu of a card instead of playing it. */
const LONG_PRESS_MS = 550;

/** A book to read (not an audiobook to listen to). */
export const isBook = (card: ProgressCard) => card.Type === 'Book';

/** Where the name of a card goes: the series of an episode, the album of a song or chapter, else the item itself. */
export const cardDetails = (card: ProgressCard, serverId?: string) => {
    if (card.Type === 'Episode' && card.SeriesId) return href({ Id: card.SeriesId, Type: 'Series' }, serverId);
    if (card.Type === 'Audio' && card.AlbumId) return href({ Id: card.AlbumId, Type: 'MusicAlbum' }, serverId);
    return href({ Id: card.Id, Type: card.Type as BaseItemDto['Type'] }, serverId);
};

export const Wide: FC<{ api: Api, card: ProgressCard, serverId?: string, onMenu?: (card: ProgressCard, anchor: HTMLElement) => void }> = ({ api, card, serverId, onMenu }) => {
    // A long press opened the menu: the click that follows it does not play
    const pressed = useRef(false);
    const pressTimer = useRef<number>();
    const onPlay = useCallback(() => {
        if (pressed.current) {
            pressed.current = false;
            return;
        }
        void playbackManager.play({ ids: [ card.Id ], serverId, startPositionTicks: card.PositionTicks || undefined });
    }, [ card, serverId ]);
    const cancelPress = useCallback(() => window.clearTimeout(pressTimer.current), []);
    const onTouchStart = useCallback((e: React.TouchEvent<HTMLButtonElement>) => {
        if (!onMenu) return;
        const anchor = e.currentTarget;
        pressed.current = false;
        cancelPress();
        // iPhone and iPad do not fire contextmenu on a long press
        pressTimer.current = window.setTimeout(() => {
            pressed.current = true;
            onMenu(card, anchor);
        }, LONG_PRESS_MS);
    }, [ cancelPress, card, onMenu ]);
    // Right click, and the long press of Android
    const onContextMenu = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        if (!onMenu) return;
        e.preventDefault();
        cancelPress();
        if (!pressed.current) onMenu(card, e.currentTarget);
        pressed.current = true;
    }, [ cancelPress, card, onMenu ]);
    const onMore = useCallback((e: React.MouseEvent<HTMLButtonElement>) => onMenu?.(card, e.currentTarget), [ card, onMenu ]);
    useEffect(() => cancelPress, [ cancelPress ]);
    // A book keeps where it is as a fraction of the book (10 000 000 ticks are all of it): what was read, not time
    const book = isBook(card);
    const progress = book ? Math.min(100, card.PositionTicks / 100_000) : card.Progress;
    const left = book ? globalize.translate('BkPercentRead', Math.max(1, Math.round(progress))) : remaining(card.RemainingTicks);
    // Audiobooks, books and songs only have their square cover: shown whole
    const cover = card.ImageType === 'Primary' && ![ 'Episode', 'Movie', 'Video' ].includes(card.Type);

    const text = (
        <>
            <span className='qh-card-title'>{card.Name}</span>
            <span className='qh-card-sub'>{[ card.Subtitle, left ].filter(Boolean).join(' · ')}</span>
        </>
    );
    // TV: the whole card is one stop of the remote and plays (the menu opens the series or the album). Elsewhere the
    // picture plays and the name opens the series, the movie, the album or the book
    const tv = layoutManager.tv;
    const button = (
        <button
            type='button'
            className={tv ? 'qh-wide' : 'qh-wide qh-wide-split'}
            onClick={onPlay}
            title={card.Name}
            aria-label={tv ? undefined : globalize.translate('QhPlayName', card.Name)}
            {...{ [ITEM_ATTRIBUTE]: card.Id }}
            {...(onMenu ? { onContextMenu, onTouchStart, onTouchEnd: cancelPress, onTouchMove: cancelPress, onTouchCancel: cancelPress } : {})}
        >
            <span className={cover ? 'qh-wide-img qh-wide-cover' : 'qh-wide-img'}>
                {cover && <img className='qh-wide-blur' src={imageUrl(api, card.ImageItemId, card.ImageType, card.ImageTag, 80)} alt='' aria-hidden='true' loading='lazy' decoding='async' />}
                <img
                    className={cover ? 'qh-wide-pic' : undefined}
                    // TV: at the exact size of the card (a cover is shown whole, not filled)
                    src={layoutManager.tv && !cover ? tvImageUrl(api, card.ImageItemId, card.ImageType, card.ImageTag) : imageUrl(api, card.ImageItemId, card.ImageType, card.ImageTag, 400)}
                    srcSet={layoutManager.tv && !cover ? undefined : srcSet(api, card.ImageItemId, card.ImageType, card.ImageTag, WIDE_WIDTHS)}
                    sizes='(max-width: 600px) 72vw, 300px'
                    alt=''
                    loading='lazy'
                    decoding='async'
                />
                <span className='qh-play' aria-hidden='true'>▶</span>
                {progress > 0 && <span className='qh-progress'><span style={{ width: `${progress}%` }} /></span>}
            </span>
            {tv && text}
        </button>
    );

    // The menu has its own button (a button cannot hold another one): over the picture, top right
    return (
        <div className='qh-wide-wrap'>
            {button}
            {!tv && <a className='qh-wide-text' href={cardDetails(card, serverId)}>{text}</a>}
            {onMenu && (
                <button type='button' className='qh-wide-more' onClick={onMore} aria-haspopup='menu' aria-label={globalize.translate('QhCardMenu', card.Name)} title={globalize.translate('QhCardMenu', card.Name)}>
                    <span aria-hidden='true'>⋮</span>
                </button>
            )}
        </div>
    );
};

export const UpcomingCard: FC<{ api: Api, release: Upcoming, serverId?: string }> = ({ api, release, serverId }) => {
    const target = release.Kind === 'Episode' ? release.SeriesId : release.RelatedItemId;
    const sources = useMemo(() => {
        const local = (type: string) => (target ? `${api.basePath}/Items/${target}/Images/${type}?maxWidth=480&quality=85` : undefined);
        // The TMDb picture from the server cache first, then straight from TMDb, then the library's own art
        return [ tmdbImageUrl(api.basePath, release, 'w300'), release.ImageUrl, local('Thumb'), local('Backdrop'), local('Primary') ].filter((s): s is string => !!s);
    }, [ api, release, target ]);
    const [ source, setSource ] = useState(0);
    const onError = useCallback(() => setSource(i => i + 1), []);
    const date = new Date(release.ReleaseDate).toLocaleDateString(globalize.getCurrentDateTimeLocale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    const episode = release.Kind === 'Episode' && release.SeasonNumber != null ? `T${release.SeasonNumber}:E${release.EpisodeNumber ?? '?'}` : release.CollectionName;
    const image = sources[source];
    return (
        <a className='qh-wide qh-upcoming' href={target ? href({ Id: target, Type: release.Kind === 'Episode' ? 'Series' : 'Movie' }, serverId) : undefined} {...(target ? { [ITEM_ATTRIBUTE]: target } : {})}>
            <span className='qh-wide-img'>
                {image && <img key={image} src={image} alt='' loading='lazy' decoding='async' referrerPolicy='no-referrer' onError={onError} />}
                <span className='qh-date'>{date}</span>
            </span>
            <span className='qh-card-title'>{release.SeriesName ?? release.Title}</span>
            <span className='qh-card-sub'>{[ episode, release.Kind === 'Episode' ? release.Title : undefined ].filter(Boolean).join(' · ')}</span>
        </a>
    );
};

/** The title of a row: a genre by its name, "because you watched / liked …", or the name of its kind. */
const shelfTitle = (shelf: Shelf) => {
    if (shelf.Key.startsWith('genre:')) return shelf.Key.slice(6);
    if (shelf.Key === 'because') return globalize.translate('RecommendationBecauseYouWatched', shelf.Title ?? '');
    if (shelf.Key === 'becauseliked') return globalize.translate('RecommendationBecauseYouLike', shelf.Title ?? '');
    return globalize.translate(ROW_TITLES[shelf.Key] ?? 'QhLatest');
};

export const ShelfRow: FC<{ api: Api, shelf: Shelf, serverId?: string, accent?: string }> = ({ api, shelf, serverId, accent }) => {
    const rank = shelf.Shape === 'rank';
    return (
        <Row
            title={shelfTitle(shelf)}
            hint={rank ? globalize.translate('QhTopHint') : undefined}
            accent={accent}
        >
            {shelf.Items.map((c, i) => <Card key={c.Id} api={api} card={c} shape={shelf.Shape} serverId={serverId} rank={rank ? i + 1 : undefined} />)}
        </Row>
    );
};

/* ---------- What do we watch today? ---------- */

export const Spotlight: FC<{ api: Api, items: HomeCard[], title: string, accent?: string, serverId?: string, id?: string }> = ({ api, items, title, accent, serverId, id }) => {
    // A different title each visit; "another one" goes through the rest
    const [ index, setIndex ] = useState(() => Math.floor(Math.random() * Math.max(1, items.length)));
    const item = items.length ? items[index % items.length] : undefined;
    const onNext = useCallback(() => setIndex(i => i + 1), []);
    const onPlay = useCallback(() => {
        if (item) void playbackManager.play({ ids: [ item.Id ], serverId });
    }, [ item, serverId ]);
    // TV: another title with the focus still on the dice; the banner above follows it as if the focus had arrived
    const spot = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const active = document.activeElement;
        if (layoutManager.tv && active && spot.current?.contains(active)) active.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    }, [ item?.Id ]);

    if (!item) return null;
    const logo = imageUrl(api, item.Id, 'Logo', item.LogoTag, 500);
    const link = href({ Id: item.Id, Type: item.Type as BaseItemDto['Type'] }, serverId);

    return (
        <section id={id} className='qh-row qh-spot-row' data-focus-row='' style={accent ? { '--qh-accent': accent } as React.CSSProperties : undefined}>
            <header className='qh-row-head'>
                <h3 className='qh-row-title'>{title}</h3>
                <span className='qh-row-hint'>{globalize.translate('HfSpotlightHelp')}</span>
            </header>
            <div ref={spot} className={item.BackdropTag ? 'qh-spot' : 'qh-spot qh-spot-cover-only'} {...{ [ITEM_ATTRIBUTE]: item.Id }}>
                {item.BackdropTag ? (
                    <img
                        key={item.Id}
                        className='qh-spot-bg'
                        src={imageUrl(api, item.Id, 'Backdrop', item.BackdropTag, 1280)}
                        srcSet={srcSet(api, item.Id, 'Backdrop', item.BackdropTag, HERO_WIDTHS)}
                        sizes='(max-width: 600px) 100vw, 90vw'
                        alt=''
                        loading='lazy'
                        decoding='async'
                    />
                ) : (
                    // Books and audiobooks have no backdrop: their cover, blurred
                    <img key={item.Id} className='qh-spot-bg qh-spot-bg-blur' src={imageUrl(api, item.Id, 'Primary', item.PrimaryTag, 120)} alt='' loading='lazy' decoding='async' />
                )}
                <div className='qh-spot-shade' />
                <a className={SQUARE_TYPES.has(item.Type) ? 'qh-spot-poster qh-spot-square' : 'qh-spot-poster'} href={link} tabIndex={-1} aria-hidden='true' aria-label={item.Name} title={item.Name}>
                    <img key={item.Id} className='qh-spot-cover' src={imageUrl(api, item.Id, 'Primary', item.PrimaryTag, 300)} alt='' loading='lazy' decoding='async' />
                </a>
                <div key={item.Id} className='qh-spot-body'>
                    {logo ?
                        <img className='qh-spot-logo' src={logo} alt={item.Name} loading='lazy' /> :
                        <h4 className='qh-spot-title'>{item.Name}</h4>}
                    <div className='qh-hero-meta'>
                        {item.Rating ? <span className='qh-star'>★ {item.Rating.toFixed(1)}</span> : null}
                        {item.Year ? <span>{item.Year}</span> : null}
                        {item.Genres?.slice(0, 3).map(g => <span key={g}>{g}</span>)}
                    </div>
                    {item.Overview && <p className='qh-spot-overview'>{item.Overview}</p>}
                    <div className='qh-hero-actions'>
                        <button type='button' className='qh-btn qh-btn-main' onClick={onPlay}>▶ {globalize.translate('QhPlay')}</button>
                        <a className='qh-btn' href={link}>{globalize.translate('QhInfo')}</a>
                        {items.length > 1 && (
                            <button type='button' className='qh-btn qh-btn-dice' onClick={onNext}>🎲 {globalize.translate('HfAnother')}</button>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
};

/* ---------- Library block ---------- */

export const LibraryBlock: FC<{ api: Api, block: Block, extra?: Shelf[], serverId?: string }> = ({ api, block, extra, serverId }) => {
    const type = block.CollectionType ?? undefined;
    const accent = accentOf(type, block.Name);
    const more = href({ Id: block.LibraryId, Type: 'CollectionFolder', CollectionType: type as BaseItemDto['CollectionType'] }, serverId);
    return (
        <section className='qh-block' style={{ '--qh-accent': accent } as React.CSSProperties}>
            <header className='qh-block-head'>
                <span className='qh-block-icon' aria-hidden='true'>{(type && ICONS[type]) || '✨'}</span>
                <h2 className='qh-block-title'>{block.Name}</h2>
                <a className='qh-row-more' href={more}>{globalize.translate('QhSeeAll')} ›</a>
            </header>
            {block.Rows.slice(0, 1).map(r => <ShelfRow key={r.Key} api={api} shelf={r} serverId={serverId} accent={accent} />)}
            {block.Spotlight && block.Spotlight.length > 0 && (
                <Spotlight api={api} items={block.Spotlight} title={globalize.translate(type === 'books' ? 'QhListenTodayIn' : 'QhSpotlightIn', block.Name)} accent={accent} serverId={serverId} />
            )}
            {block.Rows.slice(1).map(r => <ShelfRow key={r.Key} api={api} shelf={r} serverId={serverId} accent={accent} />)}
            {extra?.map(r => <ShelfRow key={r.Key} api={api} shelf={r} serverId={serverId} accent={accent} />)}
        </section>
    );
};

/** Libraries with recommendations of their own: movies, series, and both (anime, kids, cartoons). */
export const hasRecommendations = (type?: string | null) => !type || type === 'movies' || type === 'tvshows';

/**
 * "Because you watched / liked …" of one library: titles of that same library like the ones the user watched
 * last or liked. Asked when it is drawn (library blocks are drawn when they get near the screen).
 */
export const LibraryRecommendations: FC<{ api: Api, libraryId: string, count: number, accent?: string, serverId?: string }> = ({ api, libraryId, count, accent, serverId }) => {
    const { user } = useApi();
    const { data } = useQuery({
        queryKey: [ 'QuickHome', user?.Id, 'recommendations', libraryId, count ],
        queryFn: ({ signal }) => get<Shelf[]>(api, `/HomeFeed/Library/${libraryId}/Recommendations?count=${count}`, signal),
        enabled: !!user?.Id,
        staleTime: 10 * 60 * 1000
    });
    return data?.map(r => <ShelfRow key={`${r.Key}-${r.Title ?? ''}`} api={api} shelf={r} serverId={serverId} accent={accent} />) ?? null;
};
