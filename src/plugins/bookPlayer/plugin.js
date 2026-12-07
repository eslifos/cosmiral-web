import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';

import { PluginType } from 'constants/pluginType';
import { offlineFileUrl, releaseOfflineFile } from 'apps/modern/features/downloads/readerFile';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import browser from 'scripts/browser';
import screenSaverManager from 'scripts/screensavermanager';
import TouchHelper from 'scripts/touchHelper';

import loading from '../../components/loading/loading';
import keyboardnavigation from '../../scripts/keyboardNavigation';
import dialogHelper from '../../components/dialogHelper/dialogHelper';
import ReaderOsd from './ReaderOsd/ReaderOsd';
import { BOOKMARKS_KEY, MARGINS, READER_FONTS, READER_THEMES, loadReaderSettings, saveReaderSettings } from './ReaderOsd/readerSettings';
import { translateHtml } from '../../lib/globalize';
import Events from '../../utils/events.ts';
import { renderComponent } from '../../utils/reactUtils';

import 'material-design-icons-iconfont';
import '../../elements/emby-button/paper-icon-button-light';

import html from './template.html';
import './style.scss';

/** Keys that turn the page; with the toolbar open they move through its buttons instead. */
const NEXT_KEYS = new Set([ 'KeyL', 'ArrowRight', 'Right', 'PageDown', 'MediaFastForward', 'MediaTrackNext' ]);
const PREVIOUS_KEYS = new Set([ 'KeyJ', 'ArrowLeft', 'Left', 'PageUp', 'MediaRewind', 'MediaTrackPrevious' ]);
const BACK_KEYS = new Set([ 'Escape', 'Back', 'GoBack', 'BrowserBack' ]);
const SHOW_KEYS = new Set([ 'ArrowUp', 'Up', 'ArrowDown', 'Down', 'Enter', 'NumpadEnter', ' ', 'Space', 'ContextMenu', 'Menu' ]);

/**
 * The reader of EPUB books: epub.js draws the book, ReaderOsd is the reader around it (toolbar, contents,
 * bookmarks, search and reading settings). Where the user is goes to the server as a fraction of the book.
 */
export class BookPlayer {
    constructor() {
        this.name = 'Book Player';
        this.type = PluginType.MediaPlayer;
        this.id = 'bookplayer';
        this.priority = 1;
        this.settings = loadReaderSettings();
        this.listeners = new Set();
        this.state = { loaded: false, progress: 0, chapter: '', page: 0, pages: 0, toc: [], cfi: null, atStart: true, atEnd: false };
        this.osdActive = false;

        this.onDialogClosed = this.onDialogClosed.bind(this);
        this.onWindowKeyDown = this.onWindowKeyDown.bind(this);
        this.previous = this.previous.bind(this);
        this.next = this.next.bind(this);
        this.toggleFullscreen = this.toggleFullscreen.bind(this);
        this.onRendered = this.onRendered.bind(this);
        this.onResize = this.onResize.bind(this);
        // The reader around the book calls these on their own
        for (const name of [ 'subscribe', 'goTo', 'goToPercent', 'search', 'toggleBookmark', 'removeBookmark', 'changeSettings' ]) {
            this[name] = this[name].bind(this);
        }
    }

    play(options) {
        this.progress = 0;
        this.cancellationToken = false;
        this.loaded = false;

        screenSaverManager.block();
        loading.show();
        const elem = this.createMediaElement(options);
        return this.setCurrentSrc(elem, options);
    }

    stop() {
        this.unbindEvents();
        this.unmountOsd?.();
        this.unmountOsd = null;
        screenSaverManager.unblock();

        Events.trigger(this, 'stopped', [{ src: this.item }]);

        const elem = this.mediaElement;
        const rendition = this.rendition;

        if (elem) {
            dialogHelper.close(elem);
            this.mediaElement = null;
        }

        if (rendition) {
            rendition.destroy();
            this.rendition = null;
        }

        // hide loader in case player was not fully loaded yet
        loading.hide();
        this.cancellationToken = true;
        this.listeners.clear();
        releaseOfflineFile(this);
    }

    destroy() {
        // Nothing to do here
    }

    currentItem() {
        return this.item;
    }

    currentTime() {
        return this.progress * 1000;
    }

    duration() {
        return 1000;
    }

    getBufferedRanges() {
        return [{ start: 0, end: 10000000 }];
    }

    volume() {
        return 100;
    }

    isMuted() {
        return false;
    }

    paused() {
        return false;
    }

    seekable() {
        return true;
    }

    /* ---------- What the reader around the book sees ---------- */

    subscribe(listener) {
        this.listeners.add(listener);
        listener(this.state);
        return () => this.listeners.delete(listener);
    }

    update(changes) {
        this.state = { ...this.state, ...changes };
        for (const listener of this.listeners) listener(this.state);
    }

    /** The toolbar or a panel is open: the arrows move through it instead of turning the page. */
    setOsdActive(active) {
        this.osdActive = active;
    }

    onWindowKeyDown(e) {
        // Skip modified keys
        if (e.ctrlKey || e.altKey || e.metaKey) {
            // Ctrl + and Ctrl -: bigger and smaller letters, as zoom does on a page
            if (this.loaded && (e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=' || e.key === '-')) {
                e.preventDefault();
                this.changeSettings({ fontScale: this.settings.fontScale + (e.key === '-' ? -10 : 10) });
            }
            return;
        }

        const key = keyboardnavigation.getKeyName(e);
        if (!this.loaded) return;

        if (BACK_KEYS.has(key) || BACK_KEYS.has(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            // The reader closes a panel or the toolbar first; with nothing open the book closes
            if (!this.osdBack?.()) this.stop();
            return;
        }

        if (this.osdActive) return;

        if (NEXT_KEYS.has(key)) {
            e.preventDefault();
            this.next();
        } else if (PREVIOUS_KEYS.has(key)) {
            e.preventDefault();
            this.previous();
        } else if (SHOW_KEYS.has(key) || SHOW_KEYS.has(e.key)) {
            // In the continuous mode up and down scroll the text
            if (this.settings.flow === 'scrolled' && (key === 'ArrowUp' || key === 'ArrowDown')) return;
            e.preventDefault();
            this.osdShow?.();
        }
    }

    addSwipeGestures(element) {
        if (this.settings.flow === 'scrolled') return;
        this.touchHelper?.destroy();
        this.touchHelper = new TouchHelper(element);
        Events.on(this.touchHelper, 'swipeleft', () => this.next());
        Events.on(this.touchHelper, 'swiperight', () => this.previous());
    }

    onDialogClosed() {
        this.stop();
    }

    onRendered(_section, view) {
        const doc = view.document;
        this.forwardEvents(doc);
        if (!browser.safari) this.addSwipeGestures(doc.documentElement);
    }

    onResize() {
        const container = document.querySelector('#bookPlayerContainer');
        if (this.rendition && container) this.rendition.resize(container.clientWidth, container.clientHeight);
    }

    bindEvents() {
        this.mediaElement?.addEventListener('close', this.onDialogClosed, { once: true });

        document.addEventListener('keydown', this.onWindowKeyDown, true);
        window.addEventListener('resize', this.onResize);
        this.rendition?.on('keydown', this.onWindowKeyDown);
        this.rendition?.on('rendered', this.onRendered);

        if (browser.safari) {
            this.addSwipeGestures(document.querySelector('#bookPlayerContainer'));
        }
    }

    unbindEvents() {
        document.removeEventListener('keydown', this.onWindowKeyDown, true);
        window.removeEventListener('resize', this.onResize);
        this.rendition?.off('keydown', this.onWindowKeyDown);
        this.rendition?.off('rendered', this.onRendered);
        this.mediaElement?.removeEventListener('close', this.onDialogClosed);
        this.touchHelper?.destroy();
    }

    // ensure certain iframe events are forwarded to the document for the reader's visibility listeners
    forwardEvents(iframe) {
        const frame = iframe.defaultView?.frameElement;
        const offset = () => frame?.getBoundingClientRect() ?? { left: 0, top: 0 };
        iframe.addEventListener('pointermove', (event) => {
            // eslint-disable-next-line compat/compat
            document.dispatchEvent(new PointerEvent(event.type, event));
        });
        iframe.addEventListener('click', (event) => {
            // A word being selected is not a tap
            if (iframe.getSelection?.()?.toString()) return;
            if (event.target?.closest?.('a[href]')) return;
            // Where on the screen, not inside the (wide, paginated) page
            const { left, top } = offset();
            document.dispatchEvent(new CustomEvent('readertap', { detail: { x: event.clientX + left, y: event.clientY + top } }));
        });
    }

    /* ---------- Reading settings ---------- */

    changeSettings(changes) {
        const before = this.settings;
        this.settings = saveReaderSettings({ ...this.settings, ...changes });
        this.applySettings(before);
        this.update({ settings: this.settings });
    }

    applySettings(before) {
        if (!this.rendition) return;
        const s = this.settings;
        const theme = READER_THEMES[s.theme] ?? READER_THEMES.light;
        const font = READER_FONTS[s.font];

        const body = { color: `${theme.color} !important`, background: `${theme.background} !important` };
        if (font?.family) body['font-family'] = `${font.family} !important`;
        if (s.lineHeight) body['line-height'] = `${s.lineHeight} !important`;
        const text = { 'font-size': '1em !important' };
        if (s.lineHeight) text['line-height'] = 'inherit !important';
        if (font?.family) text['font-family'] = 'inherit !important';
        if (s.justify) text['text-align'] = 'justify !important';

        this.rendition.themes.register('cosmic', {
            body,
            // The size of the letters is the size of the book's text, whatever its own styles say
            'p, li, blockquote, dd, dt, td, span, div': text,
            'a, a:link, a:visited': { color: `${theme.link} !important` },
            'img, svg': { 'max-width': '100% !important', 'height': 'auto' },
            // eslint-disable-next-line @typescript-eslint/naming-convention
            '::selection': { background: theme.selection }
        });
        this.rendition.themes.select('cosmic');
        this.rendition.themes.fontSize(`${s.fontScale}%`);

        // Around the page: the colour of the paper and the margins
        const container = document.querySelector('#bookPlayerContainer');
        const player = this.mediaElement;
        if (player) {
            player.style.setProperty('--reader-bg', theme.background);
            player.style.setProperty('--reader-fg', theme.color);
            player.dataset.readerTheme = s.theme;
        }
        if (container) container.style.setProperty('--reader-margin', MARGINS[s.margin] ?? MARGINS.normal);

        const relayout = !before || before.flow !== s.flow || before.spread !== s.spread || before.margin !== s.margin;
        if (relayout) {
            const cfi = this.state.cfi;
            if (!before || before.flow !== s.flow) this.rendition.flow(s.flow === 'scrolled' ? 'scrolled-doc' : 'paginated');
            this.rendition.spread(s.flow === 'scrolled' ? 'none' : s.spread, 800);
            // The margins changed the room for the page
            window.setTimeout(() => {
                this.onResize();
                if (cfi && this.loaded) void this.rendition?.display(cfi);
            }, 60);
        }
    }

    toggleFullscreen() {
        // needs to be executed with a slight delay to give NativeShell time to process the request
        setTimeout(this.onResize, 200);
    }

    /* ---------- Moving through the book ---------- */

    previous(e) {
        e?.preventDefault?.();
        if (!this.rendition) return;
        this.rendition.book.package.metadata.direction === 'rtl' ? this.rendition.next() : this.rendition.prev();
    }

    next(e) {
        e?.preventDefault?.();
        if (!this.rendition) return;
        this.rendition.book.package.metadata.direction === 'rtl' ? this.rendition.prev() : this.rendition.next();
    }

    goTo(target) {
        if (!this.rendition || !target) return;
        // remove parent directory reference from href to fix certain books
        const link = target.startsWith('../') ? target.slice(3) : target;
        void this.rendition.display(link).catch(() => this.rendition?.display(link.split('#')[0]));
    }

    goToPercent(fraction) {
        const book = this.rendition?.book;
        if (!book?.locations?.length()) return;
        const cfi = book.locations.cfiFromPercentage(Math.min(0.9999, Math.max(0, fraction)));
        void this.rendition.display(cfi);
    }

    /** Every place of the book where the words are, with a little text around them. */
    async search(query) {
        const book = this.rendition?.book;
        const words = query.trim();
        if (!book || words.length < 2) return [];
        const results = [];
        for (const section of book.spine.spineItems) {
            if (this.cancellationToken || results.length >= 200) break;
            try {
                await section.load(book.load.bind(book));
                for (const found of section.find(words)) {
                    results.push({ cfi: found.cfi, excerpt: found.excerpt, chapter: this.chapterOf(section.href) });
                }
            } finally {
                section.unload();
            }
        }
        return results;
    }

    /* ---------- Bookmarks (on this device) ---------- */

    bookmarks() {
        try {
            return JSON.parse(localStorage.getItem(BOOKMARKS_KEY + this.item?.Id) || '[]');
        } catch {
            return [];
        }
    }

    toggleBookmark() {
        const { cfi, chapter, progress } = this.state;
        if (!cfi) return;
        const list = this.bookmarks();
        const found = list.findIndex(b => b.cfi === cfi);
        if (found >= 0) list.splice(found, 1);
        else list.push({ cfi, chapter, progress, date: Date.now() });
        list.sort((a, b) => a.progress - b.progress);
        localStorage.setItem(BOOKMARKS_KEY + this.item?.Id, JSON.stringify(list));
        this.update({ bookmarks: list });
    }

    removeBookmark(cfi) {
        const list = this.bookmarks().filter(b => b.cfi !== cfi);
        localStorage.setItem(BOOKMARKS_KEY + this.item?.Id, JSON.stringify(list));
        this.update({ bookmarks: list });
    }

    chapterOf(href) {
        const clean = (h) => (h || '').split('#')[0].replace(/^\.\.\//, '');
        const target = clean(href);
        let label = '';
        const walk = (items) => {
            for (const item of items) {
                if (clean(item.href).endsWith(target) || target.endsWith(clean(item.href))) label = item.label?.trim() || label;
                if (item.subitems?.length) walk(item.subitems);
            }
        };
        walk(this.state.toc);
        return label;
    }

    /* ---------- Opening the book ---------- */

    createMediaElement(options) {
        let elem = this.mediaElement;
        if (elem) {
            return elem;
        }

        elem = document.getElementById('bookPlayer');
        if (!elem) {
            elem = dialogHelper.createDialog({
                exitAnimationDuration: 400,
                size: 'fullscreen',
                autoFocus: false,
                scrollY: false,
                exitAnimation: 'fadeout',
                removeOnClose: true
            });

            elem.id = 'bookPlayer';
            // Holds the focus while reading, so the keys never reach the page behind
            elem.tabIndex = -1;
            elem.innerHTML = translateHtml(html);

            dialogHelper.open(elem);
        }

        this.mediaElement = elem;
        this.item = options.items[0];
        this.update({ settings: this.settings, bookmarks: this.bookmarks() });
        this.unmountOsd = renderComponent(ReaderOsd, {
            item: options.items[0],
            reader: this,
            onExit: this.onDialogClosed,
            onToggleFullscreen: this.toggleFullscreen
        }, elem.querySelector('#bookOsdMount'));

        return elem;
    }

    setCurrentSrc(elem, options) {
        const item = options.items[0];
        this.item = item;
        this.streamInfo = {
            started: true,
            ended: false,
            item: this.item,
            mediaSource: {
                Id: item.Id
            }
        };

        return new Promise((resolve, reject) => {
            Promise.all([ import('epubjs'), offlineFileUrl(item) ]).then(([ { default: epubjs }, offlineHref ]) => {
                // A downloaded book opens from the device (also without connection)
                this.offlineHref = offlineHref;
                const api = ServerConnections.getApi(item.ServerId);
                if (!offlineHref && !api) {
                    console.error('[BookPlayer] no Api instance available for server', item.ServerId);
                    return reject();
                }
                const downloadHref = offlineHref ?? getLibraryApi(api).getDownloadUrl({ itemId: item.Id });
                const book = epubjs(downloadHref, { openAs: 'epub' });
                const s = this.settings;

                const rendition = book.renderTo('bookPlayerContainer', {
                    width: '100%',
                    height: '100%',
                    flow: s.flow === 'scrolled' ? 'scrolled-doc' : 'paginated',
                    spread: s.flow === 'scrolled' ? 'none' : s.spread,
                    minSpreadWidth: 800,
                    allowScriptedContent: false
                });

                this.currentSrc = () => downloadHref;
                this.rendition = rendition;

                book.loaded.navigation.then(nav => this.update({ toc: nav.toc ?? [] })).catch(() => undefined);

                return rendition.display().then(() => {
                    const epubElem = document.querySelector('.epub-container');
                    if (epubElem) epubElem.style.opacity = '0';

                    this.bindEvents();
                    this.applySettings();

                    return this.rendition.book.locations.generate(1024).then(async () => {
                        if (this.cancellationToken) {
                            reject();
                            return;
                        }

                        const percentageTicks = options.startPositionTicks / 10000000;
                        if (percentageTicks > 0) {
                            const resumeLocation = book.locations.cfiFromPercentage(percentageTicks);
                            await rendition.display(resumeLocation);
                        }

                        this.loaded = true;
                        if (epubElem) epubElem.style.opacity = '';
                        const onRelocated = (location) => {
                            this.progress = book.locations.percentageFromCfi(location.start.cfi);
                            this.update({
                                loaded: true,
                                progress: this.progress,
                                cfi: location.start.cfi,
                                chapter: this.chapterOf(location.start.href),
                                page: location.start.displayed?.page ?? 0,
                                pages: location.start.displayed?.total ?? 0,
                                atStart: !!location.atStart,
                                atEnd: !!location.atEnd
                            });
                            Events.trigger(this, 'pause');
                        };
                        rendition.on('relocated', onRelocated);
                        const current = rendition.currentLocation();
                        if (current?.start) onRelocated(current);
                        this.update({ loaded: true });

                        loading.hide();
                        return resolve();
                    });
                }, () => {
                    console.error('failed to display epub');
                    return reject();
                });
            });
        });
    }

    canPlayMediaType(mediaType) {
        return (mediaType || '').toLowerCase() === 'book';
    }

    canPlayItem(item) {
        return item.Path?.endsWith('epub');
    }
}

export default BookPlayer;
