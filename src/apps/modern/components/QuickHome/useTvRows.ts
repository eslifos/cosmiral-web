/**
 * Remote control on the TV layout, by rows (the home screen and the Cosmic library pages):
 *  - up / down go to the previous / next row, in the order they are on screen (banner → library menu → each row),
 *    back to the card last focused in that row (the first one the first time);
 *  - left / right go through the row, one item at a time, and stop at its ends;
 *  - the focused item is always scrolled into view (the row sideways, the page up and down).
 * A row is any element marked with data-focus-row; its items are the links and buttons in it, in order, with the
 * links of its header (e.g. "See all") last. Rows still waiting to be drawn below are brought in by scrolling.
 * Anything else (dialogs, text fields, the pages without rows) keeps the usual navigation.
 */
import { type RefObject, useEffect } from 'react';

import layoutManager from 'components/layoutManager';
import { isStartingPlayback } from 'components/playback/tvPlaybackStart';
import { scrollBehavior } from 'utils/reducedMotion';

export const ROW_ATTRIBUTE = 'data-focus-row';
const ROW_SELECTOR = `[${ROW_ATTRIBUTE}]`;
const ITEM_SELECTOR = 'a[href], button:not([disabled]), [tabindex="0"]';
/** Scroll buttons of a row are for the mouse. */
const NOT_ITEMS = '.qh-arrow, [tabindex="-1"], [aria-hidden="true"]';
const HEADERS = '.qh-row-head, .qh-block-head';
/** How long to wait for a row drawn after scrolling to it. */
const LOAD_WAIT_MS = 1500;
/** How long a page may take to draw its first row and still get the focus on it. */
const INITIAL_FOCUS_MS = 15000;

type Direction = 'up' | 'down' | 'left' | 'right';

const DIRECTIONS: Record<string, Direction> = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right'
};

const isShown = (el: Element) => {
    if (!(el instanceof HTMLElement) || !el.getClientRects().length) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
};

/** The items of a row, in order: the content first, the links of the header last. */
export const rowItems = (row: Element): HTMLElement[] => {
    const all = [ ...row.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ]
        .filter(el => el.closest(ROW_SELECTOR) === row && !el.matches(NOT_ITEMS) && isShown(el));
    const inHeader = (el: HTMLElement) => !!el.closest(HEADERS);
    return [ ...all.filter(el => !inHeader(el)), ...all.filter(inHeader) ];
};

/** The rows with something to focus, in the order of the page. */
export const pageRows = (root: Element) => [ ...root.querySelectorAll(ROW_SELECTOR) ].filter(row => rowItems(row).length > 0);

const isTextField = (el: Element) => el instanceof HTMLInputElement && ![ 'button', 'checkbox', 'radio', 'submit', 'reset' ].includes(el.type)
    || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable;

/** A dialog or menu on screen (the modern app keeps some mounted and hidden: those do not count). */
/** Something on screen above the first row, not in the TV menu (the tabs of a library). */
const isAboveRows = (el: Element, firstRow: Element) => {
    // Against its first item: a banner row may start under the tabs, at the top of the screen
    const first = rowItems(firstRow)[0] ?? firstRow;
    return !el.closest('[data-tv-menu]')
        && el.getBoundingClientRect().bottom <= first.getBoundingClientRect().top + 4;
};

/**
 * Something over the screen that takes the remote: a dialog or menu (the modern app keeps some mounted and hidden:
 * those do not count), or a video starting (tvPlaybackStart).
 */
export const dialogOpen = () => isStartingPlayback()
    || [ ...document.querySelectorAll('.dialogContainer .dialog.opened, [role="dialog"], [role="menu"], .MuiPopover-root') ]
        .some(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');

/** What scrolls sideways inside a row: its cards, or a strip of chips marked with data-row-scroller. */
const ROW_SCROLLERS = '.qh-scroller, [data-row-scroller]';

/** Sideways only: the item whole inside its row (the page itself is scrolled apart). */
const revealInRow = (item: HTMLElement, behavior: ScrollBehavior) => {
    const scroller = item.parentElement?.closest<HTMLElement>(ROW_SCROLLERS);
    if (!scroller) return;
    const box = scroller.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    const margin = 24;
    if (rect.left < box.left + margin) scroller.scrollBy({ left: rect.left - box.left - margin, behavior });
    else if (rect.right > box.right - margin) scroller.scrollBy({ left: rect.right - box.right + margin, behavior });
};

/** Focuses an item of a row and brings it into view (first: the first row of the page, the banner). */
const show = (row: Element, item: HTMLElement, first: boolean) => {
    item.focus({ preventScroll: true });
    const behavior = scrollBehavior();
    // The first row (the banner) shows the top of the page; any other row goes to the middle of the screen
    if (first) window.scrollTo({ top: 0, behavior });
    // A banner that stays on top (the home screen): the row goes right below it, not under it
    const hero = first ? null : row.closest('.qh')?.querySelector<HTMLElement>('.qh-hero');
    if (hero && getComputedStyle(hero).position === 'sticky') {
        revealInRow(item, behavior);
        // The title of its section is seen with it (a row of chips, or of books, under the title of their section)
        const head = row.closest('section')?.querySelector('.qh-row-head');
        const rowTop = Math.min(row.getBoundingClientRect().top, head?.getBoundingClientRect().top ?? Infinity) + window.scrollY;
        const itemBottom = item.getBoundingClientRect().bottom + window.scrollY;
        // The row's title right under the banner; if the row is taller than what is left, its item whole
        const top = Math.max(rowTop - hero.offsetHeight - 8, itemBottom + 24 - window.innerHeight);
        window.scrollTo({ top: Math.max(0, top), behavior });
        return;
    }
    revealInRow(item, behavior);
    item.scrollIntoView({ block: first ? 'nearest' : 'center', inline: 'nearest', behavior });
};

/**
 * TV: the focus on the first item of a section (a shortcut to it, e.g. the chips "Short listens", "Authors"), once
 * it is drawn: a section further down may still be waiting to be drawn.
 */
export const focusSection = (section: Element | null) => {
    if (!section) return;
    const started = Date.now();
    const poll = () => {
        const row = section.matches(ROW_SELECTOR) ? section : [ ...section.querySelectorAll(ROW_SELECTOR) ].find(r => rowItems(r).length);
        const item = row ? rowItems(row)[0] : undefined;
        if (row && item) show(row, item, false);
        else if (Date.now() - started < LOAD_WAIT_MS) window.setTimeout(poll, 100);
    };
    poll();
};

/**
 * Up from the first row: what is above it on screen, out of the rows and the TV menu (the tabs of a library), the
 * closest to it sideways. Null when there is nothing there (the app's own navigation goes on).
 */
const aboveFirstRow = (firstRow: Element, active: HTMLElement | null) => {
    const top = (rowItems(firstRow)[0] ?? firstRow).getBoundingClientRect().top;
    const from = active?.getBoundingClientRect();
    const x = from ? from.left + from.width / 2 : 0;
    const candidates = [ ...document.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ].filter(el => {
        if (el.closest(ROW_SELECTOR) || el.closest('[data-tv-menu]') || el.matches(NOT_ITEMS) || !isShown(el)) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.bottom > 0 && rect.bottom <= top + 4;
    });
    const distance = (el: HTMLElement) => {
        const rect = el.getBoundingClientRect();
        return Math.abs(rect.left + rect.width / 2 - x) + (top - rect.bottom);
    };
    return candidates.reduce<HTMLElement | null>((best, el) => (!best || distance(el) < distance(best) ? el : best), null);
};

export const useTvRows = (rootRef: RefObject<HTMLElement>) => {
    useEffect(() => {
        if (!layoutManager.tv) return;
        const remembered = new WeakMap<Element, HTMLElement>();
        let waiting = false;

        const enterRow = (row: Element, rows: Element[]) => {
            const items = rowItems(row);
            const last = remembered.get(row);
            show(row, last && last.isConnected && items.includes(last) ? last : items[0], rows[0] === row);
        };

        /** Rows still to be drawn below: scroll to the next one and go into it once it has something. */
        const bringNextRow = (root: HTMLElement, from: Element) => {
            const pending = [ ...root.querySelectorAll('.qh-placeholder') ]
                .find(p => from.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING);
            if (!pending) return false;
            waiting = true;
            pending.scrollIntoView({ block: 'center', behavior: 'auto' });
            const started = Date.now();
            const poll = () => {
                const rows = pageRows(root);
                const next = rows[rows.indexOf(from) + 1];
                if (next) {
                    waiting = false;
                    enterRow(next, rows);
                } else if (Date.now() - started < LOAD_WAIT_MS) {
                    window.setTimeout(poll, 100);
                } else {
                    waiting = false;
                }
            };
            poll();
            return true;
        };

        /** Left / right: the next item of the row; its ends keep the focus where it is. */
        const moveInRow = (row: Element, rows: Element[], active: HTMLElement | null, direction: Direction) => {
            const items = rowItems(row);
            const index = items.findIndex(el => el === active || (!!active && el.contains(active)));
            const target = items[index + (direction === 'right' ? 1 : -1)];
            if (target) show(row, target, rows[0] === row);
        };

        /**
         * Up / down: the next row. Returns false when there is none in the page (above the first row, below the
         * last one): then the app's usual navigation takes the key (the header of the app, the bar at the bottom).
         */
        const moveToRow = (root: HTMLElement, row: Element, rows: Element[], direction: Direction, active: HTMLElement | null) => {
            const target = rows[rows.indexOf(row) + (direction === 'down' ? 1 : -1)];
            if (target) {
                enterRow(target, rows);
                return true;
            }
            if (direction === 'down') return bringNextRow(root, row);
            // Above the first row, what is over it (the tabs of a library): the app's own navigation went sideways,
            // from one small cover of the banner to the next
            const above = aboveFirstRow(row, active);
            if (!above) return false;
            above.focus();
            return true;
        };

        /** The page on screen (hidden pages stay in the document); its root changes once it has loaded. */
        const activeRoot = () => {
            const root = rootRef.current;
            return root && isShown(root) && !dialogOpen() ? root : null;
        };

        const onKeyDown = (e: KeyboardEvent) => {
            const direction = DIRECTIONS[e.key];
            if (!direction || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            const root = activeRoot();
            const active = document.activeElement as HTMLElement | null;
            if (!root || (active && isTextField(active))) return;
            const rows = pageRows(root);
            if (!rows.length) return;
            const row = active?.closest(ROW_SELECTOR);

            if (!row || !root.contains(row)) {
                // Above the rows (the tabs of a library over its page): down goes into the first row
                if (direction === 'down' && active && active !== document.body && isAboveRows(active, rows[0])) {
                    e.preventDefault();
                    enterRow(rows[0], rows);
                    return;
                }
                // Focus lost (on nothing): back to the first row; anywhere else, the usual navigation
                if (active && active !== document.body) return;
                e.preventDefault();
                enterRow(rows[0], rows);
                return;
            }

            if (waiting) {
                e.preventDefault();
            } else if (direction === 'left' || direction === 'right') {
                e.preventDefault();
                moveInRow(row, rows, active, direction);
            } else if (moveToRow(root, row, rows, direction, active)) {
                e.preventDefault();
            }
        };

        const onFocusIn = (e: FocusEvent) => {
            const root = rootRef.current;
            const target = e.target as HTMLElement;
            const row = target?.closest?.(ROW_SELECTOR);
            if (!root || !row || !root.contains(row)) return;
            const item = rowItems(row).find(el => el === target || el.contains(target));
            if (item) remembered.set(row, item);
        };

        // Before the app's own navigation (it listens on the window too, later)
        window.addEventListener('keydown', onKeyDown, true);
        document.addEventListener('focusin', onFocusIn);

        // The page opens with the focus on its first row (the main button of the banner) once the rows are drawn, so
        // the first key of the remote already moves from there; unless the focus is already somewhere on screen
        const started = Date.now();
        const initialFocus = window.setInterval(() => {
            const root = activeRoot();
            const rows = root ? pageRows(root) : [];
            const active = document.activeElement;
            const rect = active?.getBoundingClientRect();
            const onScreen = !!active && active !== document.body && isShown(active) && !!rect && rect.width > 0
                && rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
            if (onScreen || Date.now() - started > INITIAL_FOCUS_MS) {
                window.clearInterval(initialFocus);
            } else if (rows.length) {
                window.clearInterval(initialFocus);
                enterRow(rows[0], rows);
            }
        }, 250);

        return () => {
            window.clearInterval(initialFocus);
            window.removeEventListener('keydown', onKeyDown, true);
            document.removeEventListener('focusin', onFocusIn);
        };
    }, [ rootRef ]);
};
