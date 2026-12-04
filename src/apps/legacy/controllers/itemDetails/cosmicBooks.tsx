/**
 * The page of a book and the page of its author, made simple to read.
 * - A book: under its title who wrote it (with their photo), its saga and how far the user got; the main button says
 *   "Read" or "Keep reading". Below: the saga in reading order, more by the same author and books like it.
 * - An author with books: how many there are, how many the user read, their years and place, a button to go on
 *   reading or to be surprised; below, their books first (the one being read, saga by saga, the others), then the
 *   films and series of the usual page.
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import type { BaseItemPerson } from '@jellyfin/sdk/lib/generated-client/models/base-item-person';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback, useEffect, useMemo, useRef } from 'react';

import { Card, type HomeCard, Row, get, hashColor, href, imageUrl } from 'apps/modern/components/QuickHome/parts';
import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import { renderComponent } from 'utils/reactUtils';

import 'apps/modern/components/QuickHome/quickBooks.scss';
import './cosmicBooks.scss';

type Api = NonNullable<ReturnType<typeof useApi>['api']>;
interface Items { Items: BaseItemDto[] }

const FIELDS = 'PrimaryImageAspectRatio,Genres';
const TICKS = 10_000_000;

/** Names compared without accents or case: "Hércules Poirot" is "hercules poirot". */
const norm = (text?: string | null) => (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** How much of the book was read, from 0 to 1 (the reader keeps it as a fraction of the book). */
const progressOf = (book: BaseItemDto) => {
    const data = book.UserData;
    if (!data || data.Played) return 0;
    if (data.PlayedPercentage) return data.PlayedPercentage / 100;
    return Math.min(1, (data.PlaybackPositionTicks || 0) / TICKS);
};

/** In whole percents; a book just opened says 1 %, not 0 %. */
const percentOf = (book: BaseItemDto) => {
    const progress = progressOf(book);
    return progress > 0 ? Math.max(1, Math.round(progress * 100)) : 0;
};

const bySaga = (a: BaseItemDto, b: BaseItemDto) => (a.IndexNumber ?? 999) - (b.IndexNumber ?? 999)
    || (a.ProductionYear ?? 9999) - (b.ProductionYear ?? 9999)
    || (a.SortName || a.Name || '').localeCompare(b.SortName || b.Name || '');

const toCard = (book: BaseItemDto, line?: string): HomeCard => ({
    Id: book.Id ?? '',
    Name: book.Name ?? '',
    Type: book.Type ?? 'Book',
    PrimaryTag: book.ImageTags?.Primary,
    Subtitle: line ?? (book.ProductionYear ? String(book.ProductionYear) : null),
    Progress: progressOf(book),
    Done: !!book.UserData?.Played
});

const sagaLine = (book: BaseItemDto) => (book.IndexNumber ? globalize.translate('CbkSagaBook', book.IndexNumber) : undefined);

/** The number in the saga only when every book has its own (the metadata of some sagas repeats them): else the year. */
const sagaLines = (books: BaseItemDto[]) => {
    const numbers = new Set(books.map(book => book.IndexNumber));
    const numbered = books.every(book => book.IndexNumber) && numbers.size === books.length;
    return (book: BaseItemDto) => (numbered ? sagaLine(book) : book.ProductionYear?.toString());
};

const readBook = (book: BaseItemDto) => {
    void playbackManager.play({
        ids: [ book.Id ?? '' ],
        serverId: book.ServerId ?? undefined,
        startPositionTicks: book.UserData?.Played ? 0 : book.UserData?.PlaybackPositionTicks || undefined
    });
};

/* ---------- Data ---------- */

const useAuthorBooks = (personIds: string[]) => {
    const { api, user } = useApi();
    const ids = personIds.join(',');
    return useQuery({
        queryKey: [ 'CosmicAuthorBooks', user?.Id, ids ],
        queryFn: ({ signal }) => get<Items>(api!, `/Items?userId=${user!.Id}&IncludeItemTypes=Book&Recursive=true&PersonIds=${ids}&Fields=${FIELDS}&EnableUserData=true&SortBy=ProductionYear,SortName&SortOrder=Descending&Limit=400`, signal),
        enabled: !!api && !!user?.Id && !!ids,
        staleTime: 30 * 1000
    });
};

const useSimilarBooks = (itemId?: string | null) => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'CosmicSimilarBooks', user?.Id, itemId ],
        queryFn: ({ signal }) => get<Items>(api!, `/Items/${itemId}/Similar?userId=${user!.Id}&limit=24&fields=${FIELDS}`, signal),
        enabled: !!api && !!user?.Id && !!itemId,
        staleTime: 5 * 60 * 1000
    });
};

/** The collection made for the saga (Folio makes one per saga), to open it from the book. */
const useSagaCollection = (saga?: string | null) => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'CosmicSagaCollection', user?.Id, saga ],
        queryFn: async ({ signal }) => {
            const found = await get<Items>(api!, `/Items?userId=${user!.Id}&IncludeItemTypes=BoxSet&Recursive=true&SearchTerm=${encodeURIComponent(saga ?? '')}&Limit=10`, signal);
            return found.Items.find(set => norm(set.Name) === norm(saga)) ?? null;
        },
        enabled: !!api && !!user?.Id && !!saga,
        staleTime: 5 * 60 * 1000
    });
};

/* ---------- Pieces ---------- */

const Avatar: FC<{ api: Api, person: { Id?: string | null, Name?: string | null, PrimaryImageTag?: string | null } }> = ({ api, person }) => {
    const src = person.Id ? imageUrl(api, person.Id, 'Primary', person.PrimaryImageTag, 96) : undefined;
    const initials = (person.Name || '?').split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    return src ?
        <img className='cbk-avatar' src={src} alt='' loading='lazy' /> :
        <span className='cbk-avatar' style={{ background: hashColor(person.Name || '') }} aria-hidden='true'>{initials}</span>;
};

const Shelf: FC<{ id: string, title: string, hint?: string, accent: string, books: BaseItemDto[], line?: (book: BaseItemDto) => string | undefined, serverId?: string | null }> = ({ id, title, hint, accent, books, line, serverId }) => {
    const { api } = useApi();
    if (!api || !books.length) return null;
    return (
        <div className='bk-shelf'>
            <Row id={id} title={title} hint={hint} accent={accent}>
                {books.map(book => <Card key={book.Id} api={api} card={toCard(book, line?.(book))} shape='poster' serverId={serverId ?? undefined} />)}
            </Row>
        </div>
    );
};

/** Where the user is in a book: a bar and the percent, or a tick when it is read. */
const ReadState: FC<{ book: BaseItemDto }> = ({ book }) => {
    if (book.UserData?.Played) return <span className='cbk-state cbk-state-done'>✓ {globalize.translate('CbkFinished')}</span>;
    const percent = percentOf(book);
    if (!percent) return null;
    return (
        <span className='cbk-state'>
            <span className='cbk-state-bar' aria-hidden='true'><span style={{ width: `${Math.max(3, percent)}%` }} /></span>
            {globalize.translate('BkPercentRead', percent)}
        </span>
    );
};

/* ---------- A book ---------- */

const BookByline: FC<{ item: BaseItemDto }> = ({ item }) => {
    const { api } = useApi();
    const authors = useMemo(() => (item.People || []).filter(person => person.Type === 'Author'), [ item.People ]);
    const { data: collection } = useSagaCollection(item.SeriesName);
    if (!api) return null;
    const sagaText = item.IndexNumber ? `${item.SeriesName} · ${globalize.translate('CbkSagaBook', item.IndexNumber)}` : item.SeriesName;
    return (
        <div className='cbk-byline'>
            {authors.length > 0 && (
                <div className='cbk-authors'>
                    <span className='cbk-by'>{globalize.translate('CbkBy')}</span>
                    {authors.map((author: BaseItemPerson) => (
                        <a key={author.Id} className='cbk-author' href={href({ Id: author.Id, Type: 'Person' }, item.ServerId ?? undefined)}>
                            <Avatar api={api} person={author} />
                            <span>{author.Name}</span>
                        </a>
                    ))}
                </div>
            )}
            {item.SeriesName && (collection ?
                <a className='cbk-saga' href={href(collection, item.ServerId ?? undefined)}>📚 {sagaText}</a> :
                <span className='cbk-saga'>📚 {sagaText}</span>
            )}
            <ReadState book={item} />
        </div>
    );
};

const BookShelves: FC<{ item: BaseItemDto }> = ({ item }) => {
    const authors = useMemo(() => (item.People || []).filter(person => person.Type === 'Author' && person.Id), [ item.People ]);
    const { data: byAuthor } = useAuthorBooks(authors.map(author => author.Id ?? ''));
    const { data: similar } = useSimilarBooks(item.Id);
    const shelves = useMemo(() => {
        const books = byAuthor?.Items ?? [];
        const saga = item.SeriesName ? books.filter(book => norm(book.SeriesName) === norm(item.SeriesName)).sort(bySaga) : [];
        const inSaga = new Set(saga.map(book => book.Id));
        const more = books.filter(book => book.Id !== item.Id && !inSaga.has(book.Id));
        const shown = new Set([ item.Id, ...books.map(book => book.Id) ]);
        const like = (similar?.Items ?? []).filter(book => book.Type === 'Book' && !shown.has(book.Id)).slice(0, 16);
        return { saga, more, like };
    }, [ byAuthor, similar, item.Id, item.SeriesName ]);
    const sagaRowLine = useMemo(() => {
        const line = sagaLines(shelves.saga);
        return (book: BaseItemDto) => (book.Id === item.Id ? `▶ ${globalize.translate('CbkYouAreHere')}` : line(book));
    }, [ shelves.saga, item.Id ]);

    // The saga opens at this book, not at the first one
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const scroller = root.current?.querySelector<HTMLElement>('#cbk-saga .qh-scroller');
        const card = scroller?.querySelector<HTMLElement>(`a.qh-card[href*="${item.Id}"]`);
        if (scroller && card) scroller.scrollLeft = card.offsetLeft - scroller.offsetLeft - (scroller.clientWidth - card.clientWidth) / 2;
    }, [ shelves.saga, item.Id ]);

    return (
        <div ref={root} className='qh bk-page cbk-shelves'>
            {shelves.saga.length > 1 && (
                <Shelf id='cbk-saga' title={globalize.translate('CbkSagaOf', item.SeriesName ?? '')} hint={globalize.translate('BkSagasHelp')} accent='var(--bk-gold)' books={shelves.saga} line={sagaRowLine} serverId={item.ServerId} />
            )}
            <Shelf
                id='cbk-more'
                title={authors.length === 1 ? globalize.translate('CbkMoreBy', authors[0].Name ?? '') : globalize.translate('CbkMoreByAuthors')}
                accent='var(--bk-sage)'
                books={shelves.more}
                serverId={item.ServerId}
            />
            <Shelf id='cbk-like' title={globalize.translate('CbkSimilar')} hint={globalize.translate('CbkSimilarHelp')} accent='var(--bk-sky)' books={shelves.like} serverId={item.ServerId} />
        </div>
    );
};

/* ---------- An author ---------- */

const yearOf = (date?: string | null) => (date ? new Date(date).getUTCFullYear() : null);

const AuthorByline: FC<{ item: BaseItemDto, onBooks: (count: number) => void }> = ({ item, onBooks }) => {
    const { data } = useAuthorBooks(item.Id ? [ item.Id ] : []);
    const books = useMemo(() => data?.Items ?? [], [ data ]);
    useEffect(() => {
        if (data) onBooks(books.length);
    }, [ data, books.length, onBooks ]);

    const reading = useMemo(() => books.filter(book => progressOf(book) > 0).sort((a, b) => (b.UserData?.LastPlayedDate || '').localeCompare(a.UserData?.LastPlayedDate || ''))[0], [ books ]);
    const unread = useMemo(() => books.filter(book => !book.UserData?.Played && progressOf(book) === 0), [ books ]);
    const onKeepReading = useCallback(() => reading && readBook(reading), [ reading ]);
    const onSurprise = useCallback(() => {
        const pick = unread[Math.floor(Math.random() * unread.length)];
        if (pick) appRouter.showItem(pick);
    }, [ unread ]);

    if (!books.length) return null;
    const read = books.filter(book => book.UserData?.Played).length;
    const born = yearOf(item.PremiereDate);
    const died = yearOf(item.EndDate);
    const life = [ born && died ? `${born} – ${died}` : born, item.ProductionLocations?.[0] ].filter(Boolean).join(' · ');

    return (
        <div className='bk-page cbk-byline cbk-author-line'>
            <div className='cbk-facts'>
                <span className='cbk-fact'>📚 {books.length === 1 ? globalize.translate('CbkOneBook') : globalize.translate('BkStatsBooks', books.length)}</span>
                {read > 0 && <span className='cbk-fact'>✓ {globalize.translate('CbkYouRead', read)}</span>}
                {life && <span className='cbk-fact cbk-life'>{life}</span>}
            </div>
            <div className='cbk-actions'>
                {reading && (
                    <button type='button' className='qh-btn qh-btn-main bk-btn-main cbk-keep' onClick={onKeepReading}>
                        📖 {globalize.translate('BkKeepReading')}<small>{reading.Name}</small>
                    </button>
                )}
                {unread.length > 0 && (
                    <button type='button' className={reading ? 'qh-btn cbk-surprise' : 'qh-btn qh-btn-main bk-btn-main cbk-surprise'} onClick={onSurprise}>🎲 {globalize.translate('BkSurprise')}</button>
                )}
            </div>
        </div>
    );
};

interface Saga { name: string, books: BaseItemDto[], read: number }

const AuthorShelves: FC<{ item: BaseItemDto }> = ({ item }) => {
    const { data } = useAuthorBooks(item.Id ? [ item.Id ] : []);
    const readingLine = useCallback((book: BaseItemDto) => globalize.translate('BkPercentRead', percentOf(book)), []);
    const { reading, sagas, others } = useMemo(() => {
        const books = data?.Items ?? [];
        const groups = new Map<string, Saga>();
        for (const book of books) {
            if (!book.SeriesName) continue;
            const key = norm(book.SeriesName);
            const saga = groups.get(key) ?? { name: book.SeriesName, books: [], read: 0 };
            saga.books.push(book);
            if (book.UserData?.Played) saga.read++;
            groups.set(key, saga);
        }
        const real = [ ...groups.values() ].filter(saga => saga.books.length > 1).sort((a, b) => b.books.length - a.books.length);
        for (const saga of real) saga.books.sort(bySaga);
        const inSaga = new Set(real.flatMap(saga => saga.books.map(book => book.Id)));
        return {
            reading: books.filter(book => progressOf(book) > 0),
            sagas: real,
            others: books.filter(book => !inSaga.has(book.Id))
        };
    }, [ data ]);

    if (!data?.Items.length) return null;
    return (
        <div className='qh bk-page cbk-shelves'>
            <Shelf id='cbk-reading' title={globalize.translate('BkReadingNow')} accent='var(--bk-gold)' books={reading} line={readingLine} serverId={item.ServerId} />
            {sagas.map((saga, i) => (
                <Shelf
                    key={saga.name}
                    id={`cbk-saga-${i}`}
                    title={globalize.translate('CbkSagaOf', saga.name)}
                    hint={globalize.translate('BkShelfRead', saga.read, saga.books.length)}
                    accent={hashColor(saga.name)}
                    books={saga.books}
                    line={sagaLines(saga.books)}
                    serverId={item.ServerId}
                />
            ))}
            <Shelf
                id='cbk-others'
                title={globalize.translate(sagas.length ? 'CbkOtherBooks' : 'CbkTheirBooks')}
                hint={globalize.translate('CbkNewestFirst')}
                accent='var(--bk-sage)'
                books={others}
                serverId={item.ServerId}
            />
        </div>
    );
};

/* ---------- On the legacy page ---------- */

/** "Read", "Keep reading" or "Read again" on the main button of a book. */
export const setBookPlayLabel = (page: HTMLElement, item: BaseItemDto) => {
    if (item.Type !== 'Book') return;
    let key = 'BkRead';
    if (item.UserData?.Played) key = 'CbkReadAgain';
    else if ((item.UserData?.PlaybackPositionTicks || 0) > 0) key = 'BkKeepReading';
    for (const button of page.querySelectorAll<HTMLElement>('.btnPlay')) {
        button.title = globalize.translate(key);
        button.setAttribute('aria-label', button.title);
        const label = button.querySelector('.detailButton-label');
        if (label) label.textContent = button.title;
    }
};

/** Mounts the parts of a book or an author page; returns how to take them away. */
export const mountBookParts = (page: HTMLElement, item: BaseItemDto): (() => void)[] => {
    const isBook = item.Type === 'Book';
    const isPerson = item.Type === 'Person';
    page.classList.toggle('cosmicBookPage', isBook);
    page.classList.remove('cosmicAuthorPage');
    const byline = page.querySelector<HTMLElement>('.cosmicBookByline');
    const extras = page.querySelector<HTMLElement>('.cosmicBookExtras');
    if (!byline || !extras) return [];
    byline.innerHTML = '';
    extras.innerHTML = '';
    byline.classList.toggle('hide', !isBook && !isPerson);
    extras.classList.toggle('hide', !isBook && !isPerson);
    if (!isBook && !isPerson) return [];

    const top = document.createElement('div');
    const below = document.createElement('div');
    byline.appendChild(top);
    extras.appendChild(below);
    if (isBook) {
        setBookPlayLabel(page, item);
        return [ renderComponent(BookByline, { item }, top), renderComponent(BookShelves, { item }, below) ];
    }
    // A person is an author here only with books in the library
    const onBooks = (count: number) => page.classList.toggle('cosmicAuthorPage', count > 0);
    return [ renderComponent(AuthorByline, { item, onBooks }, top), renderComponent(AuthorShelves, { item }, below) ];
};
