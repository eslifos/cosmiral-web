/**
 * The Chinese, Japanese and Korean letters of the app font (about 1 MB of font rules, 1,100 of them) are loaded only
 * when the app is in one of those languages. Elsewhere a title in those letters is drawn with the fonts of the system
 * (Android, iPhone, Windows and Mac have them), and every other screen opens without those rules.
 */
export type CjkSheet = 'jp' | 'kr' | 'sc' | 'tc' | 'hk';

/** The sheet of a language ("ja" → Japanese, "zh-TW" → traditional Chinese), or none. */
export const cjkSheetFor = (locale?: string | null): CjkSheet | null => {
    const tag = (locale || '').toLowerCase().replace('_', '-');
    if (tag.startsWith('ja')) return 'jp';
    if (tag.startsWith('ko')) return 'kr';
    if (!tag.startsWith('zh')) return null;
    if (tag.includes('hk') || tag.includes('mo')) return 'hk';
    if (tag.includes('tw') || tag.includes('hant')) return 'tc';
    return 'sc';
};

const loaded = new Set<CjkSheet>();

/** Loads the sheet of a language once (nothing for the others). */
export const loadCjkFonts = (locale?: string | null) => {
    const sheet = cjkSheetFor(locale);
    if (!sheet || loaded.has(sheet)) return;
    loaded.add(sheet);
    switch (sheet) {
        case 'jp':
            void import('../styles/fonts.noto.jp.scss');
            break;
        case 'kr':
            void import('../styles/fonts.noto.kr.scss');
            break;
        case 'tc':
            void import('../styles/fonts.noto.tc.scss');
            break;
        case 'hk':
            void import('../styles/fonts.noto.hk.scss');
            break;
        default:
            void import('../styles/fonts.noto.sc.scss');
    }
};
