import { describe, expect, it } from 'vitest';

import en from '../../../../strings/en-us.json';
import es from '../../../../strings/es-mx.json';
import { ERROR_KEYS, suggestionKeys } from './suggestions';

const strings = [ en, es ] as Record<string, string>[];

describe('assistant', () => {
    it('has a text for every error the server can send', () => {
        for (const key of Object.values(ERROR_KEYS)) {
            for (const table of strings) expect(table[key], key).toBeTruthy();
        }
    });

    it('offers questions that fit the library', () => {
        expect(suggestionKeys('music')).toContain('AiSuggestMusicMood');
        expect(suggestionKeys('books')).toContain('AiSuggestBookShort');
        expect(suggestionKeys('tvshows')).toContain('AiSuggestTonight');
        expect(suggestionKeys()).toContain('AiSuggestTonight');
        // After the first answer: follow-ups, whatever the library
        expect(suggestionKeys('music', true)).toEqual([ 'AiFollowMore', 'AiFollowShorter', 'AiFollowDifferent' ]);
    });

    it('has every suggestion translated', () => {
        const all = [ 'music', 'books', 'movies' ].flatMap(t => [ ...suggestionKeys(t), ...suggestionKeys(t, true) ]);
        for (const key of all) {
            for (const table of strings) expect(table[key], key).toBeTruthy();
        }
    });
});
