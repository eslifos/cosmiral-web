import { describe, expect, it } from 'vitest';

import { normalizeName, pickVoiceMatch } from './voiceMatch';

const hint = (Id: string, Name: string, Type: string) => ({ Id, Name, Type });

describe('voiceMatch', () => {
    it('compares without accents, case or punctuation', () => {
        expect(normalizeName('  Rocío  Dúrcal! ')).toBe('rocio durcal');
        expect(normalizeName('AC/DC')).toBe('ac dc');
    });

    it('takes the name said exactly over one that only contains it', () => {
        const hints = [ hint('1', 'Encanto: detrás de cámaras', 'Movie'), hint('2', 'Encanto', 'Movie') ];
        expect(pickVoiceMatch(hints, 'encanto', 'any')?.Id).toBe('2');
    });

    it('among equal names, the order of the kinds (a movie before a song)', () => {
        const hints = [ hint('s', 'Encanto', 'Audio'), hint('m', 'Encanto', 'Movie') ];
        expect(pickVoiceMatch(hints, 'Encanto', 'any')?.Id).toBe('m');
    });

    it('keeps to what was asked for', () => {
        const hints = [ hint('m', 'Duetos', 'Movie'), hint('a', 'Duetos', 'MusicAlbum'), hint('r', 'Rocío Dúrcal', 'MusicArtist') ];
        expect(pickVoiceMatch(hints, 'Duetos', 'album')?.Id).toBe('a');
        expect(pickVoiceMatch(hints, 'rocio durcal', 'artist')?.Id).toBe('r');
        expect(pickVoiceMatch(hints, 'Duetos', 'song')).toBeNull();
    });

    it('still takes what the server found when no name contains the words', () => {
        expect(pickVoiceMatch([ hint('x', 'Bell Bottom Blues', 'Audio') ], 'bel botom', 'song')?.Id).toBe('x');
    });

    it('skips kinds it cannot play and hints without id', () => {
        expect(pickVoiceMatch([ hint('p', 'Juan', 'Person'), { Name: 'Juan', Type: 'Movie' } ], 'Juan', 'any')).toBeNull();
    });
});
