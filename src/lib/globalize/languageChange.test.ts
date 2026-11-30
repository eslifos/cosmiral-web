import { describe, expect, it, vi } from 'vitest';

import globalize, { loadStrings } from './index';

const settings = vi.hoisted(() => ({ language: 'es-MX' }));

vi.mock('scripts/settings/userSettings', () => ({
    currentSettings: {
        language: () => settings.language,
        dateTimeLocale: () => undefined
    }
}));

vi.mock('utils/startupDone', () => ({
    // The start is never over in this test: English is not loaded for a complete language
    whenStartupDone: () => new Promise(() => undefined)
}));

const translations = [
    { lang: 'es-mx', path: 'es-mx.json' },
    { lang: 'fr', path: 'fr.json' },
    { lang: 'en-us', path: 'en-us.json' }
];

describe('a change of language once signed in', () => {
    it('keeps the words of the language before while the new dictionary arrives', async () => {
        await loadStrings({ name: 'core', translations });
        globalize.defaultModule('core');
        expect(globalize.translate('Home')).toBe('Inicio');

        // The person chose French: the screen asks for words before its dictionary is there
        settings.language = 'fr';
        globalize.updateCurrentCulture();
        expect(globalize.translate('Home')).toBe('Inicio');

        // Once it arrives, French
        await loadStrings('core');
        expect(globalize.translate('Home')).toBe('Accueil');
    });
});
