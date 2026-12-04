/**
 * Start page of a library of books to read, like a bookshop: the book being read (open it where it was left), the
 * book and the author of the day, the top 10 of the house and the best rated, new arrivals on their shelf, books to
 * discover and "surprise me", sagas in reading order, authors, genres, favorites and books already read.
 * One request: /Books/{id}/Home sends the sections and the books they show.
 */
import { useQuery } from '@tanstack/react-query';
import React, { type FC, type TouchEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import layoutManager from 'components/layoutManager';
import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import { queryClient } from 'utils/query/queryClient';
import { prefersReducedMotion, scrollBehavior } from 'utils/reducedMotion';

import { useGenres } from '../HomeFeed/feedParts';
import { Card, type HomeCard, Lazy, Row, get, hashColor, href, imageUrl } from './parts';
import { focusSection, useTvRows } from './useTvRows';

import './quickAudiobooks.scss';
import './quickBooks.scss';

interface BkProgress {
    ItemId: string;
    Progress: number;
    PositionTicks: number;
}

interface BkShelf {
    Name: string;
    ItemIds: string[];
    Count: number;
    Finished: number;
}

interface BkBook {
    Id: string;
    Name: string;
    Type: string;
    Author?: string | null;
    PrimaryTag?: string | null;
    Overview?: string | null;
    Year?: number | null;
    Rating?: number | null;
    Genres?: string[];
    Saga?: string | null;
    SagaIndex?: number | null;
    Progress: number;
    PositionTicks: number;
    Finished: boolean;
    Favorite: boolean;
    Readers: number;
}

interface BkHome {
    Continue: BkProgress[];
    BookOfTheDay?: string | null;
    AuthorOfTheDay?: BkShelf | null;
    Latest: string[];
    Popular: string[];
    TopRated: string[];
    Unstarted: string[];
    Finished: string[];
    Favorites: string[];
    Sagas: BkShelf[];
    Authors: BkShelf[];
    TotalBooks: number;
    TotalAuthors: number;
    ReadingCount: number;
    FinishedCount: number;
    Books?: BkBook[];
}

const HERO_DELAY = 10000;

const norm = (id?: string | null) => (id || '').replace(/-/g, '').toLowerCase();

/** A book just opened says 1 %, not 0 %. */
const percentOf = (progress: number) => (progress > 0 ? Math.max(1, Math.round(progress * 100)) : 0);

const toCard = (book: BkBook, line?: string): HomeCard => ({
    Id: book.Id,
    Name: book.Name,
    Type: book.Type,
    Year: book.Year,
    Rating: book.Rating,
    PrimaryTag: book.PrimaryTag,
    Overview: book.Overview,
    Genres: book.Genres,
    Subtitle: line ?? book.Author,
    Progress: book.Progress,
    Done: book.Finished
});

/** Opens the reader where the book was left. */
const readBook = (book: BkBook, serverId?: string) => {
    void playbackManager.play({ ids: [ book.Id ], serverId, startPositionTicks: book.Finished ? 0 : book.PositionTicks || undefined });
};

const useBooks = (libraryId: string) => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'QuickBooks', user?.Id, libraryId ],
        queryFn: ({ signal }) => get<BkHome>(api!, `/Books/${libraryId}/Home`, signal),
        enabled: !!api && !!user?.Id,
        staleTime: 30 * 1000
    });
};

/** The cover of a book, or its title on a colour of its own when it has none. */
const Cover: FC<{ api: NonNullable<ReturnType<typeof useApi>['api']>, book: BkBook, width: number }> = ({ api, book, width }) => (book.PrimaryTag ?
    <img src={imageUrl(api, book.Id, 'Primary', book.PrimaryTag, width)} alt='' loading='lazy' decoding='async' /> :
    <span className='qh-plain' style={{ '--qh-plain': hashColor(book.Name) } as React.CSSProperties} aria-hidden='true'>{book.Name}</span>);

/* ---------- Banner ---------- */

type SlideKind = 'reading' | 'today' | 'discover';

interface Slide {
    book: BkBook;
    kind: SlideKind;
}

const NOTES: Record<SlideKind, { icon: string, label: string }> = {
    reading: { icon: '📖', label: 'BkReadingNow' },
    today: { icon: '🌟', label: 'BkBookOfTheDay' },
    discover: { icon: '✨', label: 'BkToDiscover' }
};

/** A cover drawn as a book: spine, pages and a little tilt. */
const Book3d: FC<{ src?: string, title: string }> = ({ src, title }) => (
    <div className='bk-book3d' aria-hidden='true'>
        <div className='bk-book3d-inner'>
            {src ? <img src={src} alt='' /> : <span className='bk-book3d-plain'>{title}</span>}
            <span className='bk-book3d-spine' />
            <span className='bk-book3d-pages' />
        </div>
    </div>
);

const BkHero: FC<{ slides: Slide[], home: BkHome, onSurprise?: () => void, serverId?: string }> = ({ slides, home, onSurprise, serverId }) => {
    const { api } = useApi();
    const [ index, setIndex ] = useState(0);
    const [ paused, setPaused ] = useState(false);
    const touchX = useRef<number | null>(null);
    const count = slides.length;
    const slide = slides[index % Math.max(1, count)];

    useEffect(() => {
        if (paused || count < 2 || prefersReducedMotion()) return;
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') setIndex(i => (i + 1) % count);
        }, HERO_DELAY);
        return () => window.clearInterval(timer);
    }, [ paused, count ]);

    const onPick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => setIndex(Number(e.currentTarget.dataset.index ?? 0)), []);
    const onEnter = useCallback(() => setPaused(true), []);
    const onLeave = useCallback(() => setPaused(false), []);
    // The remote or the keyboard on its buttons holds it too: a new slide would take the focus away
    const onBlur = useCallback((e: React.FocusEvent<HTMLElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
    }, []);
    const onTouchStart = useCallback((e: TouchEvent) => {
        touchX.current = e.touches[0]?.clientX ?? null;
    }, []);
    const onTouchEnd = useCallback((e: TouchEvent) => {
        const start = touchX.current;
        const end = e.changedTouches[0]?.clientX;
        touchX.current = null;
        if (start == null || end == null || Math.abs(end - start) < 40) return;
        setIndex(i => (i + (end < start ? 1 : count - 1)) % count);
    }, [ count ]);
    const onRead = useCallback(() => {
        if (slide) readBook(slide.book, serverId);
    }, [ slide, serverId ]);

    if (!api || !slide) return null;
    const { book, kind } = slide;
    const cover = imageUrl(api, book.Id, 'Primary', book.PrimaryTag, 500);
    const note = NOTES[kind];
    const reading = kind === 'reading';
    const percent = percentOf(book.Progress);

    return (
        <section
            className='qh-hero ab-hero bk-hero'
            data-focus-row=''
            aria-roledescription='carousel'
            onMouseEnter={onEnter}
            onMouseLeave={onLeave}
            onFocus={onEnter}
            onBlur={onBlur}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
        >
            {cover && <img key={book.Id} className='ab-hero-bg' src={imageUrl(api, book.Id, 'Primary', book.PrimaryTag, 160)} alt='' />}
            <div className='ab-hero-glow bk-hero-glow' />
            <div className='qh-hero-shade' />
            <div className='ab-hero-inner'>
                <div key={book.Id} className='qh-hero-body ab-hero-body'>
                    <span className={`ab-hero-note bk-note bk-note-${kind}`}>{note.icon} {globalize.translate(note.label)}</span>
                    <h2 className='qh-hero-title bk-title'>{book.Name}</h2>
                    <div className='qh-hero-meta'>
                        {book.Author && <span>✍️ {book.Author}</span>}
                        {book.Saga && <span>📚 {book.SagaIndex ? `${book.Saga} · ${book.SagaIndex}` : book.Saga}</span>}
                        {book.Year ? <span>{book.Year}</span> : null}
                        {book.Rating ? <span className='qh-star'>★ {book.Rating.toFixed(1)}</span> : null}
                    </div>
                    {reading ? (
                        <div className='ab-hero-progress'>
                            <div className='ab-bar bk-bar'><span style={{ width: `${Math.max(2, percent)}%` }} /></div>
                            <div className='ab-hero-progress-text'>
                                <span>{globalize.translate('BkPercentRead', percent)}</span>
                            </div>
                        </div>
                    ) : book.Overview && <p className='qh-hero-overview'>{book.Overview}</p>}
                    <div className='qh-hero-actions'>
                        <button type='button' className='qh-btn qh-btn-main bk-btn-main' onClick={onRead}>📖 {globalize.translate(reading ? 'BkKeepReading' : 'BkRead')}</button>
                        <a className='qh-btn' href={href({ Id: book.Id, Type: book.Type as never }, serverId)}>{globalize.translate('BkSeeBook')}</a>
                        {onSurprise && <button type='button' className='qh-btn qh-btn-dice' onClick={onSurprise}>🎲 {globalize.translate('BkSurprise')}</button>}
                    </div>
                    <div className='ab-stats'>
                        <span className='ab-pill bk-pill-gold'>{globalize.translate('BkStatsBooks', home.TotalBooks)}</span>
                        {home.TotalAuthors > 0 && <span className='ab-pill bk-pill-sage'>{globalize.translate('BkStatsAuthors', home.TotalAuthors)}</span>}
                        {home.ReadingCount > 0 && <span className='ab-pill bk-pill-rose'>{globalize.translate('BkStatsReading', home.ReadingCount)}</span>}
                        {home.FinishedCount > 0 && <span className='ab-pill bk-pill-sky'>{globalize.translate('BkStatsFinished', home.FinishedCount)}</span>}
                    </div>
                </div>
                <div key={`art-${book.Id}`} className='ab-hero-art bk-hero-art'>
                    <Book3d src={cover} title={book.Name} />
                </div>
            </div>
            {count > 1 && (
                <div className='qh-hero-picks' role='tablist'>
                    {slides.map((s, i) => (
                        <button
                            key={s.book.Id}
                            type='button'
                            role='tab'
                            aria-selected={i === index % count}
                            aria-label={s.book.Name}
                            data-index={i}
                            className={i === index % count ? 'qh-pick bk-pick is-active' : 'qh-pick bk-pick'}
                            onClick={onPick}
                        >
                            <Cover api={api} book={s.book} width={120} />
                        </button>
                    ))}
                </div>
            )}
        </section>
    );
};

/* ---------- Rows ---------- */

const ReadCard: FC<{ book: BkBook, serverId?: string }> = ({ book, serverId }) => {
    const { api } = useApi();
    const read = useCallback(() => readBook(book, serverId), [ book, serverId ]);
    if (!api) return null;
    const percent = percentOf(book.Progress);
    return (
        <div className='ab-listen bk-read'>
            <a className='ab-listen-cover bk-read-cover' href={href({ Id: book.Id, Type: book.Type as never }, serverId)} aria-label={book.Name}>
                <Cover api={api} book={book} width={240} />
            </a>
            <div className='ab-listen-body'>
                <span className='qh-card-title'>{book.Name}</span>
                {book.Author && <span className='qh-card-sub'>{book.Author}</span>}
                <div className='ab-listen-foot'>
                    <div className='ab-listen-text'>
                        <span>{globalize.translate('BkPercentRead', percent)}</span>
                    </div>
                    <div className='ab-listen-row'>
                        <div className='ab-bar bk-bar'><span style={{ width: `${Math.max(3, percent)}%` }} /></div>
                        <button type='button' className='ab-play bk-play' onClick={read} aria-label={globalize.translate('BkKeepReading')}>📖</button>
                    </div>
                </div>
            </div>
        </div>
    );
};

/** A row of covers standing on a wooden shelf. */
const ShelfRow: FC<{ id?: string, title: string, hint?: string, accent: string, books: BkBook[], rank?: boolean, line?: (b: BkBook, i: number) => string | undefined, serverId?: string }> = ({ id, title, hint, accent, books, rank, line, serverId }) => {
    const { api } = useApi();
    if (!api || !books.length) return null;
    return (
        <div className={rank ? 'bk-shelf bk-shelf-rank' : 'bk-shelf'}>
            <Row id={id} title={title} hint={hint} accent={accent}>
                {books.map((b, i) => <Card key={b.Id} api={api} card={toCard(b, line?.(b, i))} shape={rank ? 'rank' : 'poster'} serverId={serverId} rank={rank ? i + 1 : undefined} />)}
            </Row>
        </div>
    );
};

/**
 * Chips of sagas or authors; the books of the chosen one below. Two rows for the remote: the chips (the one with the
 * focus is the one chosen, its books show below at once) and its books.
 */
const ShelfPicker: FC<{ title: string, hint?: string, accent: string, shelves: BkShelf[], books: Map<string, BkBook>, saga?: boolean, serverId?: string }> = ({ title, hint, accent, shelves, books, saga, serverId }) => {
    const { api } = useApi();
    const [ active, setActive ] = useState(0);
    const onPick = useCallback((e: React.SyntheticEvent<HTMLButtonElement>) => setActive(Number(e.currentTarget.dataset.index ?? 0)), []);
    const shelf = shelves[Math.min(active, shelves.length - 1)];
    if (!api || !shelf) return null;
    const items = shelf.ItemIds.map(i => books.get(norm(i))).filter((b): b is BkBook => !!b);
    return (
        <section className='qh-row ab-shelf bk-shelf' style={{ '--qh-accent': accent } as React.CSSProperties}>
            <header className='qh-row-head'>
                <h3 className='qh-row-title'>{title}</h3>
                {hint && <span className='qh-row-hint'>{hint}</span>}
            </header>
            <div className='ab-chips' data-focus-row='' data-row-scroller='' role='tablist' aria-label={title}>
                {shelves.map((s, i) => (
                    <button
                        key={s.Name}
                        type='button'
                        role='tab'
                        aria-selected={s === shelf}
                        data-index={i}
                        className={s === shelf ? 'ab-chip bk-chip is-active' : 'ab-chip bk-chip'}
                        onClick={onPick}
                        onFocus={layoutManager.tv ? onPick : undefined}
                    >
                        <span className='ab-chip-name'>{s.Name}</span>
                        <small>{s.Finished > 0 ? globalize.translate('BkShelfRead', s.Finished, s.Count) : globalize.translate('BkStatsBooks', s.Count)}</small>
                    </button>
                ))}
            </div>
            <div className='qh-row-frame' data-focus-row=''>
                <div key={shelf.Name} className='qh-scroller ab-fade' role='tabpanel'>
                    {items.map((b, i) => <Card key={b.Id} api={api} card={toCard(b, saga ? globalize.translate('AbBookN', b.SagaIndex ?? i + 1) : b.Year?.toString())} shape='poster' serverId={serverId} />)}
                </div>
            </div>
        </section>
    );
};

/** The author of the day: their name big, like a bookshop window, and their books. */
const AuthorOfTheDay: FC<{ shelf: BkShelf, books: Map<string, BkBook>, serverId?: string }> = ({ shelf, books, serverId }) => {
    const { api } = useApi();
    if (!api) return null;
    const items = shelf.ItemIds.map(i => books.get(norm(i))).filter((b): b is BkBook => !!b);
    const read = shelf.Finished;
    return (
        <section className='qh-row bk-author-day' data-focus-row='' style={{ '--qh-accent': '#e0a458' } as React.CSSProperties}>
            <div className='bk-author-card'>
                <div className='bk-author-text'>
                    <span className='bk-author-kicker'>✍️ {globalize.translate('BkAuthorOfTheDay')}</span>
                    <h3 className='bk-author-name'>{shelf.Name}</h3>
                    <span className='bk-author-count'>
                        {globalize.translate('BkAuthorBooks', shelf.Count)}
                        {read > 0 ? ` · ${globalize.translate('BkShelfRead', read, shelf.Count)}` : ''}
                    </span>
                </div>
                <div className='qh-scroller bk-author-books' data-row-scroller=''>
                    {items.map(b => <Card key={b.Id} api={api} card={toCard(b, b.Year?.toString())} shape='poster' serverId={serverId} />)}
                </div>
            </div>
        </section>
    );
};

/** The genres of the library: tiles the remote goes through. */
const BkGenres: FC<{ libraryId: string }> = ({ libraryId }) => {
    const { data: genres } = useGenres(libraryId, false);
    if (!genres?.length) return null;
    return (
        <section className='qh-row ab-genres' data-focus-row=''>
            <header className='qh-row-head'><h3 className='qh-row-title'>{globalize.translate('BkGenres')}</h3></header>
            <div className='qh-genre-list' data-row-scroller=''>
                {genres.map(g => (
                    <a key={g.Id} className='qh-genre' href={`#/genre?genreId=${g.Id}&parentId=${libraryId}`} style={{ '--qh-genre': hashColor(g.Name ?? '') } as React.CSSProperties}>
                        <span className='qh-genre-name'>{g.Name}</span>
                    </a>
                ))}
            </div>
        </section>
    );
};

/* ---------- Page ---------- */

const MOODS: { id: string, label: string, icon: string, color: string }[] = [
    { id: 'bk-continue', label: 'BkMoodContinue', icon: '📖', color: '#e0a458' },
    { id: 'bk-popular', label: 'BkMoodPopular', icon: '🏆', color: '#f2c14e' },
    { id: 'bk-rated', label: 'BkMoodRated', icon: '⭐', color: '#f78154' },
    { id: 'bk-new', label: 'BkMoodNew', icon: '✨', color: '#ff7b9c' },
    { id: 'bk-author-day', label: 'BkMoodAuthorDay', icon: '✍️', color: '#e0a458' },
    { id: 'bk-discover', label: 'BkMoodDiscover', icon: '🧭', color: '#5fad8e' },
    { id: 'bk-sagas', label: 'BkMoodSagas', icon: '📚', color: '#9b72cf' },
    { id: 'bk-authors', label: 'BkMoodAuthors', icon: '🖋', color: '#4d9de0' },
    { id: 'bk-genres', label: 'BkMoodGenres', icon: '🏷', color: '#5fad8e' },
    { id: 'bk-favorites', label: 'BkMoodFavorites', icon: '❤️', color: '#ff7b9c' },
    { id: 'bk-finished', label: 'BkMoodFinished', icon: '✅', color: '#4d9de0' }
];

const QuickBooks: FC<{ libraryId: string, name?: string }> = ({ libraryId, name }) => {
    const { api, user, __legacyApiClient__: legacy } = useApi();
    const { data: home } = useBooks(libraryId);
    const root = useRef<HTMLDivElement>(null);
    // TV: the remote moves by rows
    useTvRows(root);
    const serverId = legacy?.serverId();

    // Coming back (after reading) refreshes where the user is
    useEffect(() => {
        const host = root.current?.closest('.page');
        if (!host) return;
        const onShow = () => {
            void queryClient.invalidateQueries({ queryKey: [ 'QuickBooks', user?.Id, libraryId ] });
        };
        host.addEventListener('viewshow', onShow);
        return () => host.removeEventListener('viewshow', onShow);
    }, [ user?.Id, libraryId ]);

    const books = useMemo(() => new Map((home?.Books ?? []).map(b => [ norm(b.Id), b ])), [ home?.Books ]);
    const pick = useCallback((ids?: string[] | null) => (ids ?? []).map(i => books.get(norm(i))).filter((b): b is BkBook => !!b), [ books ]);

    const onJump = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const target = e.currentTarget.dataset.target;
        const section = target ? document.getElementById(target) : null;
        if (!section) return;
        // TV: the remote goes there too (its first book), not only the page
        if (layoutManager.tv) {
            // A section further down is drawn once it is near the screen
            section.scrollIntoView({ block: 'center' });
            focusSection(section);
        } else {
            section.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
        }
    }, []);

    // "Surprise me": a book not opened yet, at random
    const onSurprise = useCallback(() => {
        const choices = pick(home?.Unstarted);
        const book = choices[Math.floor(Math.random() * choices.length)];
        if (book) appRouter.showItem({ Id: book.Id, Type: book.Type, ServerId: serverId });
    }, [ home?.Unstarted, pick, serverId ]);

    if (!api || !home) {
        return <div ref={root} data-tv-own-scroll='' className='qh qh-loading' aria-busy='true'><div className='qh-skeleton-hero' /><div className='qh-skeleton-row' /><div className='qh-skeleton-row' /></div>;
    }

    if (!home.TotalBooks) {
        return (
            <div ref={root} data-tv-own-scroll='' className='qh qh-library ab-page bk-page'>
                <div className='qh-library-top' />
                <div className='bk-empty'>
                    <span aria-hidden='true'>📚</span>
                    <h2>{globalize.translate('BkEmpty')}</h2>
                    <p>{globalize.translate('BkEmptyHelp')}</p>
                </div>
            </div>
        );
    }

    const reading = home.Continue.map(c => books.get(norm(c.ItemId))).filter((b): b is BkBook => !!b);
    const today = home.BookOfTheDay ? books.get(norm(home.BookOfTheDay)) : undefined;
    const unstarted = pick(home.Unstarted).filter(b => b.Id !== today?.Id);
    // The banner: the books being read, then the book of the day and a few to discover
    const slides: Slide[] = [
        ...reading.slice(0, 5).map(book => ({ book, kind: 'reading' as const })),
        ...(today ? [ { book: today, kind: 'today' as const } ] : []),
        ...unstarted.filter(b => b.Overview && b.PrimaryTag).slice(0, Math.max(0, 6 - reading.length)).map(book => ({ book, kind: 'discover' as const }))
    ].slice(0, 8);
    const inBanner = new Set(slides.map(s => s.book.Id));
    const discover = unstarted.filter(b => !inBanner.has(b.Id)).slice(0, 24);
    const authorDay = home.AuthorOfTheDay;

    const present: Record<string, boolean> = {
        'bk-continue': reading.length > 0,
        'bk-popular': home.Popular.length > 0,
        'bk-rated': home.TopRated.length > 0,
        'bk-new': home.Latest.length > 0,
        'bk-author-day': !!authorDay,
        'bk-discover': discover.length > 0,
        'bk-sagas': home.Sagas.length > 0,
        'bk-authors': home.Authors.length > 0,
        'bk-genres': true,
        'bk-favorites': home.Favorites.length > 0,
        'bk-finished': home.Finished.length > 0
    };
    const moods = MOODS.filter(m => present[m.id]);

    return (
        <div ref={root} data-tv-own-scroll='' className='qh qh-library ab-page bk-page' style={{ '--qh-accent': '#e0a458' } as React.CSSProperties}>
            {slides.length > 0 ? <BkHero slides={slides} home={home} onSurprise={unstarted.length ? onSurprise : undefined} serverId={serverId} /> : <div className='qh-library-top' />}

            {moods.length > 1 && (
                <nav className='qh-jump ab-moods' aria-label={name} data-focus-row='' data-row-scroller=''>
                    {moods.map(m => (
                        <button key={m.id} type='button' className='qh-chip' data-target={m.id} style={{ '--qh-chip': m.color } as React.CSSProperties} onClick={onJump}>
                            <span aria-hidden='true'>{m.icon}</span> {globalize.translate(m.label)}
                        </button>
                    ))}
                </nav>
            )}

            {reading.length > 0 && (
                <Row id='bk-continue' title={globalize.translate('BkContinue')} hint={globalize.translate('BkContinueHelp')} accent='#e0a458'>
                    {reading.map(b => <ReadCard key={b.Id} book={b} serverId={serverId} />)}
                </Row>
            )}

            <ShelfRow id='bk-popular' title={globalize.translate('BkPopular')} hint={globalize.translate('BkPopularHelp')} accent='#f2c14e' books={pick(home.Popular)} rank serverId={serverId} />

            <ShelfRow id='bk-new' title={globalize.translate('BkLatest')} accent='#ff7b9c' books={pick(home.Latest)} serverId={serverId} />

            {authorDay && (
                <Lazy id='bk-author-day' height={380}>
                    <AuthorOfTheDay shelf={authorDay} books={books} serverId={serverId} />
                </Lazy>
            )}

            <ShelfRow id='bk-rated' title={globalize.translate('BkTopRated')} accent='#f78154' books={pick(home.TopRated)} rank serverId={serverId} />

            {discover.length > 0 && (
                <Lazy id='bk-discover' height={340}>
                    <ShelfRow title={globalize.translate('BkDiscover')} hint={globalize.translate('BkDiscoverHelp')} accent='#5fad8e' books={discover} serverId={serverId} />
                </Lazy>
            )}

            {home.Sagas.length > 0 && (
                <Lazy id='bk-sagas' height={400}>
                    <ShelfPicker title={globalize.translate('BkSagas')} hint={globalize.translate('BkSagasHelp')} accent='#9b72cf' shelves={home.Sagas} books={books} saga serverId={serverId} />
                </Lazy>
            )}

            {home.Authors.length > 0 && (
                <Lazy id='bk-authors' height={400}>
                    <ShelfPicker title={globalize.translate('BkAuthors')} accent='#4d9de0' shelves={home.Authors} books={books} serverId={serverId} />
                </Lazy>
            )}

            <Lazy id='bk-genres' height={200}>
                <BkGenres libraryId={libraryId} />
            </Lazy>

            {home.Favorites.length > 0 && (
                <Lazy id='bk-favorites' height={340}>
                    <ShelfRow title={globalize.translate('BkFavorites')} accent='#ff7b9c' books={pick(home.Favorites)} serverId={serverId} />
                </Lazy>
            )}

            {home.Finished.length > 0 && (
                <Lazy id='bk-finished' height={340}>
                    <ShelfRow title={globalize.translate('BkFinished')} accent='#4d9de0' books={pick(home.Finished)} serverId={serverId} />
                </Lazy>
            )}
        </div>
    );
};

export default QuickBooks;
