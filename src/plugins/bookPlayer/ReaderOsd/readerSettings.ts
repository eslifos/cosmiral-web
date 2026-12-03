/** How the user likes to read: the same in every book, kept on this device. */
export interface ReaderSettings {
    theme: 'light' | 'sepia' | 'dark' | 'black';
    /** Size of the letters, in % of the book's own size */
    fontScale: number;
    font: 'original' | 'serif' | 'sans' | 'easy';
    /** Space between lines; null keeps the book's own */
    lineHeight: number | null;
    margin: 'narrow' | 'normal' | 'wide';
    justify: boolean;
    /** Page by page, or one long text that scrolls */
    flow: 'paginated' | 'scrolled';
    /** Two pages side by side on a wide screen */
    spread: 'auto' | 'none';
}

const KEY = 'cosmic-reader-settings';
export const BOOKMARKS_KEY = 'cosmic-reader-bookmarks-';

export const FONT_SCALE = { min: 70, max: 250, step: 10 };

export const READER_THEMES: Record<ReaderSettings['theme'], { color: string, background: string, link: string, selection: string }> = {
    light: { color: '#1c1b1a', background: '#ffffff', link: '#1565c0', selection: 'rgba(21, 101, 192, 0.25)' },
    sepia: { color: '#433422', background: '#f4ecd8', link: '#8a4b12', selection: 'rgba(138, 75, 18, 0.25)' },
    dark: { color: '#dcdcdc', background: '#1e1e22', link: '#8fb8ff', selection: 'rgba(143, 184, 255, 0.3)' },
    black: { color: '#c8c8c8', background: '#000000', link: '#8fb8ff', selection: 'rgba(143, 184, 255, 0.3)' }
};

export const READER_FONTS: Record<ReaderSettings['font'], { family?: string }> = {
    original: {},
    serif: { family: 'Georgia, \'Times New Roman\', serif' },
    sans: { family: 'system-ui, -apple-system, \'Segoe UI\', Roboto, Arial, sans-serif' },
    // Wide, open letters: easier for tired eyes and for dyslexia
    easy: { family: 'Verdana, Tahoma, \'Trebuchet MS\', sans-serif' }
};

export const LINE_HEIGHTS: (number | null)[] = [ null, 1.3, 1.5, 1.7, 2 ];

export const MARGINS: Record<ReaderSettings['margin'], string> = {
    narrow: '2vw',
    normal: '6vw',
    wide: '14vw'
};

const DEFAULTS: ReaderSettings = {
    theme: 'light',
    fontScale: 100,
    font: 'original',
    lineHeight: null,
    margin: 'normal',
    justify: false,
    flow: 'paginated',
    spread: 'auto'
};

const clampScale = (value: number) => Math.min(FONT_SCALE.max, Math.max(FONT_SCALE.min, Math.round(value)));

export const loadReaderSettings = (): ReaderSettings => {
    try {
        const saved = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<ReaderSettings>;
        const settings = { ...DEFAULTS, ...saved };
        // The first time, the colours of the app: dark
        if (!saved.theme) settings.theme = document.documentElement.classList.contains('lightTheme') ? 'light' : 'dark';
        return { ...settings, fontScale: clampScale(settings.fontScale) };
    } catch {
        return { ...DEFAULTS };
    }
};

export const saveReaderSettings = (settings: ReaderSettings): ReaderSettings => {
    const clean = { ...settings, fontScale: clampScale(settings.fontScale) };
    try {
        localStorage.setItem(KEY, JSON.stringify(clean));
    } catch {
        // Private mode: the settings last until the reader closes
    }
    return clean;
};
