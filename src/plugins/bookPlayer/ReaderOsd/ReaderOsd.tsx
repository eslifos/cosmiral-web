/**
 * The reader around an EPUB book: a toolbar that hides while reading, the contents and bookmarks, search in the
 * book, where the user is (a bar to jump anywhere) and the reading settings ("Aa": size and kind of letters,
 * spacing, margins, colours, pages or continuous text). Works with touch (tap the sides to turn the page, the
 * middle for the toolbar), mouse, keyboard and the remote of a TV or console (arrows turn the page; up, down or
 * OK open the toolbar; back closes what is open).
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import React, { type FC, type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Screenfull from 'screenfull';

import layoutManager from 'components/layoutManager';
import globalize from 'lib/globalize';

import { FONT_SCALE, LINE_HEIGHTS, READER_THEMES, type ReaderSettings } from './readerSettings';

import './ReaderOsd.scss';

interface TocItem {
    href: string;
    label: string;
    subitems?: TocItem[];
}

interface Bookmark {
    cfi: string;
    chapter: string;
    progress: number;
    date: number;
}

interface SearchResult {
    cfi: string;
    excerpt: string;
    chapter: string;
}

interface ReaderState {
    loaded: boolean;
    progress: number;
    chapter: string;
    page: number;
    pages: number;
    toc: TocItem[];
    cfi: string | null;
    atStart: boolean;
    atEnd: boolean;
    settings?: ReaderSettings;
    bookmarks?: Bookmark[];
}

/** What the reader (plugin.js) lets this toolbar do. */
interface Reader {
    subscribe: (listener: (state: ReaderState) => void) => () => void;
    setOsdActive: (active: boolean) => void;
    osdShow?: () => void;
    osdBack?: () => boolean;
    previous: () => void;
    next: () => void;
    goTo: (target: string) => void;
    goToPercent: (fraction: number) => void;
    search: (query: string) => Promise<SearchResult[]>;
    toggleBookmark: () => void;
    removeBookmark: (cfi: string) => void;
    changeSettings: (changes: Partial<ReaderSettings>) => void;
}

interface Props {
    item: BaseItemDto;
    reader: Reader;
    onExit: () => void;
    onToggleFullscreen: () => void;
}

type Panel = 'contents' | 'search' | 'settings' | null;

const HIDE_AFTER = 3500;

/** The excerpts of epub.js come with their own dots; the reader puts one ellipsis on each side. */
const trimDots = (text: string) => {
    const dot = (c: string | undefined) => c === '.' || c === '…' || c?.trim() === '';
    let start = 0;
    let end = text.length;
    while (start < end && dot(text[start])) start++;
    while (end > start && dot(text[end - 1])) end--;
    return text.slice(start, end);
};

/** The focus rests on the book itself, never on the page behind it. */
const focusBook = (from: HTMLElement) => from.closest<HTMLElement>('#bookPlayer')?.focus({ preventScroll: true });

const percent = (value: number) => `${Math.round(value * 100)} %`;

/** "Chapter 3 · Page 4 of 12 · 45 %" */
const whereText = (state: ReaderState, shown: number) => [
    state.chapter,
    state.pages > 1 && state.settings?.flow !== 'scrolled' ? globalize.translate('RdPageOf', state.page, state.pages) : '',
    percent(shown)
].filter(Boolean).join(' · ');

const PANEL_TITLES: Record<NonNullable<Panel>, string> = { contents: 'RdContents', search: 'RdSearch', settings: 'RdReadingSettings' };

/* ---------- Panels ---------- */

const Contents: FC<{ state: ReaderState, reader: Reader, onClose: () => void }> = ({ state, reader, onClose }) => {
    const [ tab, setTab ] = useState<'toc' | 'marks'>('toc');
    const marks = state.bookmarks ?? [];
    const onTab = useCallback((e: React.MouseEvent<HTMLButtonElement>) => setTab(e.currentTarget.dataset.tab as 'toc' | 'marks'), []);
    const onGo = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const target = e.currentTarget.dataset.target;
        if (target) reader.goTo(target);
        onClose();
    }, [ reader, onClose ]);
    const onRemove = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const cfi = e.currentTarget.dataset.target;
        if (cfi) reader.removeBookmark(cfi);
    }, [ reader ]);

    const renderToc = (items: TocItem[], depth = 0): React.ReactNode => items.map(entry => (
        <li key={`${entry.href}-${entry.label}`}>
            <button
                type='button'
                className={entry.label?.trim() === state.chapter ? 'rd-link is-current' : 'rd-link'}
                style={{ paddingLeft: `${14 + depth * 16}px` }}
                data-target={entry.href}
                onClick={onGo}
            >
                {entry.label?.trim() || '—'}
            </button>
            {entry.subitems?.length ? <ul>{renderToc(entry.subitems, depth + 1)}</ul> : null}
        </li>
    ));

    return (
        <>
            <div className='rd-tabs' role='tablist'>
                <button type='button' role='tab' aria-selected={tab === 'toc'} className={tab === 'toc' ? 'rd-tab is-active' : 'rd-tab'} data-tab='toc' onClick={onTab}>{globalize.translate('RdContents')}</button>
                <button type='button' role='tab' aria-selected={tab === 'marks'} className={tab === 'marks' ? 'rd-tab is-active' : 'rd-tab'} data-tab='marks' onClick={onTab}>
                    {globalize.translate('RdBookmarks')}{marks.length ? ` (${marks.length})` : ''}
                </button>
            </div>
            {tab === 'toc' && (state.toc.length ? <ul className='rd-list'>{renderToc(state.toc)}</ul> : <p className='rd-empty'>{globalize.translate('RdNoContents')}</p>)}
            {tab === 'marks' && (marks.length ? (
                <ul className='rd-list'>
                    {marks.map(m => (
                        <li key={m.cfi} className='rd-mark'>
                            <button type='button' className='rd-link' data-target={m.cfi} onClick={onGo}>
                                <span>🔖 {m.chapter || globalize.translate('RdBookmark')}</span>
                                <small>{percent(m.progress)} · {new Date(m.date).toLocaleDateString(globalize.getCurrentDateTimeLocale())}</small>
                            </button>
                            <button type='button' className='rd-icon rd-icon-small' data-target={m.cfi} onClick={onRemove} aria-label={globalize.translate('RdRemoveBookmark')} title={globalize.translate('RdRemoveBookmark')}>✕</button>
                        </li>
                    ))}
                </ul>
            ) : <p className='rd-empty'>{globalize.translate('RdNoBookmarks')}</p>)}
        </>
    );
};

const Search: FC<{ reader: Reader, onClose: () => void }> = ({ reader, onClose }) => {
    const [ query, setQuery ] = useState('');
    const [ results, setResults ] = useState<SearchResult[] | null>(null);
    const [ busy, setBusy ] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    useEffect(() => input.current?.focus(), []);

    const onChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value), []);
    const onSubmit = useCallback((e: FormEvent) => {
        e.preventDefault();
        if (query.trim().length < 2) return;
        setBusy(true);
        reader.search(query).then(setResults).catch(() => setResults([])).finally(() => setBusy(false));
    }, [ query, reader ]);
    const onGo = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const cfi = e.currentTarget.dataset.target;
        if (cfi) reader.goTo(cfi);
        onClose();
    }, [ reader, onClose ]);

    return (
        <>
            <form className='rd-search' onSubmit={onSubmit} role='search'>
                <input ref={input} type='search' value={query} onChange={onChange} placeholder={globalize.translate('RdSearchHint')} aria-label={globalize.translate('RdSearch')} enterKeyHint='search' />
                <button type='submit' className='rd-btn rd-btn-main' disabled={busy || query.trim().length < 2}>{globalize.translate('Search')}</button>
            </form>
            {busy && <p className='rd-empty' aria-live='polite'>{globalize.translate('RdSearching')}</p>}
            {!busy && results && (
                <>
                    <p className='rd-count' aria-live='polite'>{results.length ? globalize.translate('RdResults', results.length) : globalize.translate('RdNoResults')}</p>
                    <ul className='rd-list'>
                        {results.map(r => (
                            <li key={r.cfi}>
                                <button type='button' className='rd-link rd-result' data-target={r.cfi} onClick={onGo}>
                                    {r.chapter && <small>{r.chapter}</small>}
                                    <span>…{trimDots(r.excerpt)}…</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </>
    );
};

const Choice: FC<{ label: string, active: boolean, value: string, onPick: (e: React.MouseEvent<HTMLButtonElement>) => void, style?: React.CSSProperties, children?: React.ReactNode }> = ({ label, active, value, onPick, style, children }) => (
    <button type='button' className={active ? 'rd-choice is-active' : 'rd-choice'} aria-pressed={active} data-value={value} onClick={onPick} style={style}>
        {children}
        <span>{label}</span>
    </button>
);

const Settings: FC<{ settings: ReaderSettings, reader: Reader }> = ({ settings, reader }) => {
    const set = reader.changeSettings;
    const onScale = useCallback((e: React.ChangeEvent<HTMLInputElement>) => set({ fontScale: Number(e.target.value) }), [ set ]);
    const onSmaller = useCallback(() => set({ fontScale: settings.fontScale - FONT_SCALE.step }), [ set, settings.fontScale ]);
    const onBigger = useCallback(() => set({ fontScale: settings.fontScale + FONT_SCALE.step }), [ set, settings.fontScale ]);
    const onTheme = useCallback((e: React.MouseEvent<HTMLButtonElement>) => set({ theme: e.currentTarget.dataset.value as ReaderSettings['theme'] }), [ set ]);
    const onFont = useCallback((e: React.MouseEvent<HTMLButtonElement>) => set({ font: e.currentTarget.dataset.value as ReaderSettings['font'] }), [ set ]);
    const onLine = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const value = e.currentTarget.dataset.value;
        set({ lineHeight: value === 'book' ? null : Number(value) });
    }, [ set ]);
    const onMargin = useCallback((e: React.MouseEvent<HTMLButtonElement>) => set({ margin: e.currentTarget.dataset.value as ReaderSettings['margin'] }), [ set ]);
    const onFlow = useCallback((e: React.MouseEvent<HTMLButtonElement>) => set({ flow: e.currentTarget.dataset.value as ReaderSettings['flow'] }), [ set ]);
    const onJustify = useCallback(() => set({ justify: !settings.justify }), [ set, settings.justify ]);
    const onSpread = useCallback(() => set({ spread: settings.spread === 'auto' ? 'none' : 'auto' }), [ set, settings.spread ]);
    const onReset = useCallback(() => set({ fontScale: 100, font: 'original', lineHeight: null, margin: 'normal', justify: false, flow: 'paginated', spread: 'auto' }), [ set ]);

    return (
        <div className='rd-settings'>
            <section>
                <h3>{globalize.translate('RdTextSize')}</h3>
                <div className='rd-size'>
                    <button type='button' className='rd-icon' onClick={onSmaller} disabled={settings.fontScale <= FONT_SCALE.min} aria-label={globalize.translate('Smaller')}><span className='rd-a-small'>A</span></button>
                    <input type='range' min={FONT_SCALE.min} max={FONT_SCALE.max} step={FONT_SCALE.step} value={settings.fontScale} onChange={onScale} aria-label={globalize.translate('RdTextSize')} aria-valuetext={`${settings.fontScale} %`} />
                    <button type='button' className='rd-icon' onClick={onBigger} disabled={settings.fontScale >= FONT_SCALE.max} aria-label={globalize.translate('Larger')}><span className='rd-a-big'>A</span></button>
                    <output className='rd-value'>{settings.fontScale} %</output>
                </div>
            </section>

            <section>
                <h3>{globalize.translate('RdColours')}</h3>
                <div className='rd-choices'>
                    {(Object.keys(READER_THEMES) as ReaderSettings['theme'][]).map(t => (
                        <Choice key={t} label={globalize.translate(`RdTheme_${t}`)} active={settings.theme === t} value={t} onPick={onTheme}>
                            <span className='rd-swatch' style={{ background: READER_THEMES[t].background, color: READER_THEMES[t].color }}>Aa</span>
                        </Choice>
                    ))}
                </div>
            </section>

            <section>
                <h3>{globalize.translate('RdFont')}</h3>
                <div className='rd-choices'>
                    <Choice label={globalize.translate('RdFontOriginal')} active={settings.font === 'original'} value='original' onPick={onFont} />
                    <Choice label={globalize.translate('RdFontSerif')} active={settings.font === 'serif'} value='serif' onPick={onFont} style={{ fontFamily: 'Georgia, serif' }} />
                    <Choice label={globalize.translate('RdFontSans')} active={settings.font === 'sans'} value='sans' onPick={onFont} style={{ fontFamily: 'system-ui, sans-serif' }} />
                    <Choice label={globalize.translate('RdFontEasy')} active={settings.font === 'easy'} value='easy' onPick={onFont} style={{ fontFamily: 'Verdana, sans-serif' }} />
                </div>
            </section>

            <section>
                <h3>{globalize.translate('RdLineSpacing')}</h3>
                <div className='rd-choices'>
                    {LINE_HEIGHTS.map(h => (
                        <Choice key={h ?? 'book'} label={h ? h.toFixed(1) : globalize.translate('RdFontOriginal')} active={settings.lineHeight === h} value={h ? String(h) : 'book'} onPick={onLine} />
                    ))}
                </div>
            </section>

            <section>
                <h3>{globalize.translate('RdMargins')}</h3>
                <div className='rd-choices'>
                    <Choice label={globalize.translate('RdMarginNarrow')} active={settings.margin === 'narrow'} value='narrow' onPick={onMargin} />
                    <Choice label={globalize.translate('RdMarginNormal')} active={settings.margin === 'normal'} value='normal' onPick={onMargin} />
                    <Choice label={globalize.translate('RdMarginWide')} active={settings.margin === 'wide'} value='wide' onPick={onMargin} />
                </div>
            </section>

            <section>
                <h3>{globalize.translate('RdLayout')}</h3>
                <div className='rd-choices'>
                    <Choice label={globalize.translate('RdPages')} active={settings.flow === 'paginated'} value='paginated' onPick={onFlow} />
                    <Choice label={globalize.translate('RdScroll')} active={settings.flow === 'scrolled'} value='scrolled' onPick={onFlow} />
                </div>
                <label className='rd-toggle'>
                    <input type='checkbox' checked={settings.justify} onChange={onJustify} />
                    <span>{globalize.translate('RdJustify')}</span>
                </label>
                {settings.flow === 'paginated' && (
                    <label className='rd-toggle'>
                        <input type='checkbox' checked={settings.spread === 'auto'} onChange={onSpread} />
                        <span>{globalize.translate('RdTwoPages')}</span>
                    </label>
                )}
            </section>

            <button type='button' className='rd-btn' onClick={onReset}>{globalize.translate('RdReset')}</button>
        </div>
    );
};

/* ---------- Reader ---------- */

const ReaderOsd: FC<Props> = ({ item, reader, onExit, onToggleFullscreen }) => {
    const [ state, setState ] = useState<ReaderState>({ loaded: false, progress: 0, chapter: '', page: 0, pages: 0, toc: [], cfi: null, atStart: true, atEnd: false });
    const [ visible, setVisible ] = useState(true);
    const [ panel, setPanel ] = useState<Panel>(null);
    const [ fullscreen, setFullscreen ] = useState(false);
    const [ seek, setSeek ] = useState<number | null>(null);
    const root = useRef<HTMLDivElement>(null);
    const timer = useRef<number>();

    useEffect(() => reader.subscribe(setState), [ reader ]);

    const scheduleHide = useCallback(() => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
            // Not while a panel is open or the remote is on the toolbar
            if (root.current?.contains(document.activeElement) && layoutManager.tv) return;
            setVisible(false);
        }, HIDE_AFTER);
    }, []);

    const show = useCallback(() => {
        setVisible(true);
        scheduleHide();
    }, [ scheduleHide ]);

    const hide = useCallback(() => {
        window.clearTimeout(timer.current);
        setVisible(false);
        setPanel(null);
        if (root.current?.contains(document.activeElement)) focusBook(root.current);
    }, []);

    // The arrows turn the page unless a panel is open or the focus is on the toolbar
    useEffect(() => {
        const sync = () => reader.setOsdActive(panel !== null || (visible && !!root.current?.contains(document.activeElement)));
        sync();
        document.addEventListener('focusin', sync);
        document.addEventListener('focusout', sync);
        return () => {
            document.removeEventListener('focusin', sync);
            document.removeEventListener('focusout', sync);
        };
    }, [ reader, panel, visible ]);

    // The remote: "show" brings the toolbar with the focus on it; "back" closes what is open
    useEffect(() => {
        reader.osdShow = () => {
            setVisible(true);
            window.clearTimeout(timer.current);
            window.setTimeout(() => root.current?.querySelector<HTMLElement>('.rd-bottom .rd-icon, .rd-top .rd-icon')?.focus(), 30);
        };
        reader.osdBack = () => {
            if (panel) {
                setPanel(null);
                return true;
            }
            if (visible && root.current?.contains(document.activeElement)) {
                hide();
                return true;
            }
            return false;
        };
        return () => {
            reader.osdShow = undefined;
            reader.osdBack = undefined;
        };
    }, [ reader, panel, visible, hide ]);

    // Touch and mouse: the sides turn the page, the middle shows or hides the toolbar
    useEffect(() => {
        const onTap = (event: Event) => {
            const { x } = (event as CustomEvent<{ x: number, y: number }>).detail;
            if (panel) {
                setPanel(null);
                return;
            }
            const width = window.innerWidth;
            const paged = state.settings?.flow !== 'scrolled';
            if (paged && x < width * 0.28) reader.previous();
            else if (paged && x > width * 0.72) reader.next();
            else if (visible) hide();
            else show();
        };
        const onPointerMove = (event: PointerEvent) => {
            if (event.pointerType === 'mouse') show();
        };
        document.addEventListener('readertap', onTap);
        document.addEventListener('pointermove', onPointerMove);
        return () => {
            document.removeEventListener('readertap', onTap);
            document.removeEventListener('pointermove', onPointerMove);
        };
    }, [ reader, panel, visible, show, hide, state.settings?.flow ]);

    useEffect(() => {
        // The page behind the book keeps no focus: the keys belong to the reader
        if (root.current && !root.current.contains(document.activeElement)) focusBook(root.current);
        scheduleHide();
        return () => window.clearTimeout(timer.current);
    }, [ scheduleHide ]);

    // Leaving the reader leaves full screen
    useEffect(() => () => {
        if (Screenfull.isEnabled && Screenfull.isFullscreen) void Screenfull.exit();
        else window.NativeShell?.disableFullscreen?.();
    }, []);

    const openPanel = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const next = e.currentTarget.dataset.panel as Panel;
        setPanel(current => (current === next ? null : next));
        window.clearTimeout(timer.current);
    }, []);
    const closePanel = useCallback(() => setPanel(null), []);

    // A panel that closes gives the focus back to its button, not to the page behind the book
    const lastPanel = useRef<Panel>(null);
    useEffect(() => {
        const closed = lastPanel.current;
        lastPanel.current = panel;
        if (panel || !closed || !root.current) return;
        if (root.current.contains(document.activeElement) && document.activeElement !== document.body) return;
        const opener = root.current.querySelector<HTMLElement>(`.rd-top [data-panel="${closed}"]`);
        if (opener && visible) opener.focus({ preventScroll: true });
        else focusBook(root.current);
    }, [ panel, visible ]);
    const onBookmark = useCallback(() => reader.toggleBookmark(), [ reader ]);
    const onPrevious = useCallback(() => reader.previous(), [ reader ]);
    const onNext = useCallback(() => reader.next(), [ reader ]);
    const onFullscreen = useCallback(() => {
        const next = !fullscreen;
        if (Screenfull.isEnabled) void Screenfull.toggle();
        else if (window.NativeShell) next ? window.NativeShell.enableFullscreen() : window.NativeShell.disableFullscreen();
        setFullscreen(next);
        onToggleFullscreen();
    }, [ fullscreen, onToggleFullscreen ]);
    const onSeekInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => setSeek(Number(e.target.value) / 1000), []);
    const onSeekCommit = useCallback(() => {
        if (seek !== null) reader.goToPercent(seek);
        setSeek(null);
    }, [ reader, seek ]);
    const onSeekKey = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') onSeekCommit();
    }, [ onSeekCommit ]);

    const marked = !!state.cfi && !!state.bookmarks?.some(b => b.cfi === state.cfi);
    const shown = seek ?? state.progress;
    const where = whereText(state, shown);
    const title = panel ? PANEL_TITLES[panel] : '';

    return (
        <div ref={root} className={`rd ${visible || panel ? 'is-visible' : ''}`} onFocusCapture={show}>
            <header className='rd-bar rd-top'>
                <button type='button' className='rd-icon' onClick={onExit} aria-label={globalize.translate('ButtonBack')} title={globalize.translate('ButtonBack')}>
                    <span className='material-icons arrow_back' aria-hidden='true' />
                </button>
                <div className='rd-title'>
                    <strong>{item.Name}</strong>
                    {state.chapter && <small>{state.chapter}</small>}
                </div>
                <button type='button' className={panel === 'contents' ? 'rd-icon is-active' : 'rd-icon'} data-panel='contents' onClick={openPanel} aria-label={globalize.translate('RdContents')} title={globalize.translate('RdContents')}>
                    <span className='material-icons toc' aria-hidden='true' />
                </button>
                <button type='button' className={panel === 'search' ? 'rd-icon is-active' : 'rd-icon'} data-panel='search' onClick={openPanel} aria-label={globalize.translate('RdSearch')} title={globalize.translate('RdSearch')}>
                    <span className='material-icons search' aria-hidden='true' />
                </button>
                <button type='button' className={marked ? 'rd-icon is-active' : 'rd-icon'} onClick={onBookmark} aria-pressed={marked} aria-label={globalize.translate(marked ? 'RdRemoveBookmark' : 'RdAddBookmark')} title={globalize.translate(marked ? 'RdRemoveBookmark' : 'RdAddBookmark')}>
                    <span className={`material-icons ${marked ? 'bookmark' : 'bookmark_border'}`} aria-hidden='true' />
                </button>
                <button type='button' className={panel === 'settings' ? 'rd-icon rd-aa is-active' : 'rd-icon rd-aa'} data-panel='settings' onClick={openPanel} aria-label={globalize.translate('RdReadingSettings')} title={globalize.translate('RdReadingSettings')}>
                    Aa
                </button>
                {(Screenfull.isEnabled || window.NativeShell) && !layoutManager.tv && (
                    <button type='button' className='rd-icon rd-hide-small' onClick={onFullscreen} aria-label={globalize.translate(fullscreen ? 'ExitFullscreen' : 'Fullscreen')} title={globalize.translate(fullscreen ? 'ExitFullscreen' : 'Fullscreen')}>
                        <span className={`material-icons ${fullscreen ? 'fullscreen_exit' : 'fullscreen'}`} aria-hidden='true' />
                    </button>
                )}
            </header>

            <footer className='rd-bar rd-bottom'>
                <button type='button' className='rd-icon' onClick={onPrevious} disabled={state.atStart} aria-label={globalize.translate('RdPreviousPage')} title={globalize.translate('RdPreviousPage')}>
                    <span className='material-icons navigate_before' aria-hidden='true' />
                </button>
                <div className='rd-progress'>
                    <input
                        type='range'
                        min={0}
                        max={1000}
                        value={Math.round(shown * 1000)}
                        onChange={onSeekInput}
                        onPointerUp={onSeekCommit}
                        onKeyUp={onSeekKey}
                        onBlur={onSeekCommit}
                        disabled={!state.loaded}
                        aria-label={globalize.translate('RdWhere')}
                        aria-valuetext={where}
                        style={{ '--rd-fill': `${shown * 100}%` } as React.CSSProperties}
                    />
                    <span className='rd-where'>{where}</span>
                </div>
                <button type='button' className='rd-icon' onClick={onNext} disabled={state.atEnd} aria-label={globalize.translate('RdNextPage')} title={globalize.translate('RdNextPage')}>
                    <span className='material-icons navigate_next' aria-hidden='true' />
                </button>
            </footer>

            {/* A thin line of where the user is, while the toolbar is hidden */}
            <div className='rd-thin' aria-hidden='true'><span style={{ width: `${state.progress * 100}%` }} /></div>

            {panel && (
                <aside className='rd-panel' role='dialog' aria-label={globalize.translate(title)}>
                    <header className='rd-panel-head'>
                        <h2>{globalize.translate(title)}</h2>
                        <button type='button' className='rd-icon' onClick={closePanel} aria-label={globalize.translate('ButtonClose')} title={globalize.translate('ButtonClose')}>
                            <span className='material-icons close' aria-hidden='true' />
                        </button>
                    </header>
                    <div className='rd-panel-body'>
                        {panel === 'contents' && <Contents state={state} reader={reader} onClose={closePanel} />}
                        {panel === 'search' && <Search reader={reader} onClose={closePanel} />}
                        {panel === 'settings' && state.settings && <Settings settings={state.settings} reader={reader} />}
                    </div>
                </aside>
            )}
        </div>
    );
};

export default ReaderOsd;
