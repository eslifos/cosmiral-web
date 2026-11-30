import isEmpty from 'lodash-es/isEmpty';

import { EventType } from 'constants/eventType';
import { currentSettings as userSettings } from 'scripts/settings/userSettings';
import Events from 'utils/events';
import { updateLocale } from 'utils/dateFnsLocale';
import { whenStartupDone } from 'utils/startupDone';

const Direction = {
    rtl: 'rtl',
    ltr: 'ltr'
};

export const FALLBACK_CULTURE = 'en-us';
const RTL_LANGS = ['ar', 'fa', 'ur', 'he'];

const allTranslations = {};
/**
 * The current application locale/language.
 * @type {string|undefined}
 */
let currentCulture;
let currentDateTimeCulture;
/** The language before the last change: its words fill in while the dictionary of the new one arrives. */
let previousCulture;
let isRTL = false;

export function getCurrentLocale() {
    return currentCulture;
}

export function getLanguages() {
    const culture = currentCulture || FALLBACK_CULTURE;

    const [ baseLang ] = culture.split('-');
    if (baseLang && baseLang !== culture) {
        return [ culture, baseLang ];
    }
    return [ culture ];
}

export function getCurrentDateTimeLocale() {
    return currentDateTimeCulture;
}

export function getDefaultLanguage() {
    const culture = document.documentElement.getAttribute('data-culture');
    if (culture) {
        return culture;
    }

    if (navigator.language) {
        return navigator.language;
    }
    if (navigator.userLanguage) {
        return navigator.userLanguage;
    }
    if (navigator.languages?.length) {
        return navigator.languages[0];
    }

    return FALLBACK_CULTURE;
}

export function getIsRTL() {
    return isRTL;
}

function checkAndProcessDir(culture) {
    isRTL = false;
    for (const lang of RTL_LANGS) {
        if (culture.includes(lang)) {
            isRTL = true;
            break;
        }
    }

    setDocumentDirection(isRTL ? Direction.rtl : Direction.ltr);
}

function setDocumentDirection(direction) {
    document.getElementsByTagName('body')[0].setAttribute('dir', direction);
    document.getElementsByTagName('html')[0].setAttribute('dir', direction);
    if (direction === Direction.rtl) {
        import('../../styles/rtl.scss');
    }
}

export function getIsElementRTL(element) {
    if (window.getComputedStyle) { // all browsers
        return window.getComputedStyle(element, null).getPropertyValue('direction') == 'rtl';
    }
    return element.currentStyle.direction == 'rtl';
}

export function updateCurrentCulture() {
    const lastCulture = currentCulture;
    let culture;
    try {
        culture = userSettings.language();
    } catch {
        console.error('no language set in user settings');
    }
    culture = culture || getDefaultLanguage();
    checkAndProcessDir(culture);

    currentCulture = normalizeLocaleName(culture);

    if (lastCulture !== currentCulture) {
        if (lastCulture) previousCulture = lastCulture;
        document.documentElement.setAttribute('lang', currentCulture);
        Events.trigger(document, EventType.LANGUAGE_CHANGE, [ currentCulture ]);
    }

    let dateTimeCulture;
    try {
        dateTimeCulture = userSettings.dateTimeLocale();
    } catch {
        console.error('no date format set in user settings');
    }

    if (dateTimeCulture) {
        currentDateTimeCulture = normalizeLocaleName(dateTimeCulture);
    } else {
        currentDateTimeCulture = currentCulture;
    }
    updateLocale(currentDateTimeCulture);

    ensureTranslations(currentCulture);
}

/** Languages whose dictionaries have every key of English (checked by a test): they do not wait for English. */
export const COMPLETE_LOCALES = /^es([-_]|$)/i;

function ensureTranslations(culture) {
    for (const i in allTranslations) {
        ensureTranslation(allTranslations[i], culture);
    }
    if (culture !== FALLBACK_CULTURE) {
        // A complete language (see loadStrings) does not need English during the start
        const when = COMPLETE_LOCALES.test(culture) ? whenStartupDone() : Promise.resolve();
        void when.then(() => {
            for (const i in allTranslations) {
                ensureTranslation(allTranslations[i], FALLBACK_CULTURE)
                    .catch(err => console.warn('[globalize] fallback dictionary not loaded', err));
            }
        });
    }
}

function ensureTranslation(translationInfo, culture) {
    if (translationInfo.dictionaries[culture]) {
        return Promise.resolve();
    }

    return loadTranslation(translationInfo.translations, culture).then(function (dictionary) {
        translationInfo.dictionaries[culture] = dictionary;
    });
}

export function normalizeLocaleName(culture) {
    return culture.replace('_', '-').toLowerCase();
}

function getDictionary(module, locale) {
    if (!module) {
        module = defaultModule();
    }

    const translations = allTranslations[module];
    if (!translations) {
        return {};
    }

    return translations.dictionaries[locale];
}

export function register(options) {
    allTranslations[options.name] = {
        translations: options.strings || options.translations,
        dictionaries: {}
    };
}

export function loadStrings(options) {
    const locale = getCurrentLocale();
    const promises = [];
    let optionsName;
    if (typeof options === 'string') {
        optionsName = options;
    } else {
        optionsName = options.name;
        register(options);
    }
    const own = ensureTranslation(allTranslations[optionsName], locale);
    promises.push(own);
    // Spanish has every word of the app (src/strings/es*.json are kept complete): the English one, only a fallback,
    // neither holds the start nor shares the network with it (on a phone with 4G that took a second and a half); it
    // comes once the first screen is shown
    if (optionsName === 'core' && COMPLETE_LOCALES.test(locale)) {
        Promise.all([ own, whenStartupDone() ])
            .then(() => ensureTranslation(allTranslations[optionsName], FALLBACK_CULTURE))
            .catch(err => console.warn('[globalize] fallback dictionary not loaded', err));
    } else {
        promises.push(ensureTranslation(allTranslations[optionsName], FALLBACK_CULTURE));
    }
    return Promise.all(promises);
}

function loadTranslation(translations, lang) {
    lang = normalizeLocaleName(lang);

    let filtered = translations.filter(function (t) {
        return normalizeLocaleName(t.lang) === lang;
    });

    if (!filtered.length) {
        lang = lang.replace(/-.*/, '');

        filtered = translations.filter(function (t) {
            return normalizeLocaleName(t.lang) === lang;
        });

        if (!filtered.length) {
            filtered = translations.filter(function (t) {
                return normalizeLocaleName(t.lang) === FALLBACK_CULTURE;
            });
        }
    }

    return new Promise(function (resolve) {
        if (!filtered.length) {
            resolve();
            return;
        }

        const url = filtered[0].path;

        import(/* webpackChunkName: "[request]" */ `../../strings/${url}`).then((fileContent) => {
            resolve(fileContent);
        }).catch(() => {
            resolve({});
        });
    });
}

function translateKey(key) {
    const parts = key.split('#');
    let module;

    if (parts.length > 1) {
        module = parts[0];
        key = parts[1];
    }

    return translateKeyFromModule(key, module);
}

function translateKeyFromModule(key, module) {
    let dictionary = getDictionary(module, getCurrentLocale());
    if (dictionary?.[key]) {
        return dictionary[key];
    }

    dictionary = getDictionary(module, FALLBACK_CULTURE);
    if (dictionary?.[key]) {
        return dictionary[key];
    }

    // The language just changed (the one of the person, known once signed in) and its words did not arrive yet:
    // those of the language before, not the key (a complete language does not load English during the start)
    const previous = previousCulture && getDictionary(module, previousCulture);
    if (previous?.[key]) {
        return previous[key];
    }

    if (!dictionary || isEmpty(dictionary)) {
        console.warn('Translation dictionary is empty.');
    } else {
        console.error(`Translation key is missing from dictionary: ${key}`);
    }

    return key;
}

/**
 * Whether there is a text for this key (data that may or may not be one, as the job of a person in the crew: "Director"
 * is, "Screenplay" is not), without the warning of a missing key.
 * @param {string} key - The key.
 * @returns {boolean} Whether it has a text.
 */
export function hasTranslation(key) {
    return !!(getDictionary(undefined, getCurrentLocale())?.[key] || getDictionary(undefined, FALLBACK_CULTURE)?.[key]);
}

export function translate(key) {
    let val = translateKey(key);
    for (let i = 1; i < arguments.length; i++) {
        val = val.replaceAll('{' + (i - 1) + '}', arguments[i].toLocaleString(currentCulture));
    }
    return val;
}

export function translateHtml(html, module) {
    html = html.default || html;

    if (!module) {
        module = defaultModule();
    }
    if (!module) {
        throw new Error('module cannot be null or empty');
    }

    let startIndex = html.indexOf('${');
    if (startIndex === -1) {
        return html;
    }

    startIndex += 2;
    const endIndex = html.indexOf('}', startIndex);
    if (endIndex === -1) {
        return html;
    }

    const key = html.substring(startIndex, endIndex);
    const val = translateKeyFromModule(key, module);

    html = html.replace('${' + key + '}', val);
    return translateHtml(html, module);
}

let _defaultModule;
export function defaultModule(val) {
    if (val) {
        _defaultModule = val;
    }
    return _defaultModule;
}

updateCurrentCulture();

Events.on(userSettings, 'change', function (e, name) {
    if (name === 'language' || name === 'datetimelocale') {
        updateCurrentCulture();
    }
});

export default {
    translate,
    hasTranslation,
    translateHtml,
    loadStrings,
    defaultModule,
    getCurrentLocale,
    getCurrentDateTimeLocale,
    register,
    updateCurrentCulture,
    getIsRTL,
    getIsElementRTL
};
