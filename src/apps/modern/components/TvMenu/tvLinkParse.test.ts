import { describe, expect, it } from 'vitest';

import { parseTvLink } from './tvLinkParse';

describe('parseTvLink', () => {
    it('reads the links of the TV home screen', () => {
        expect(parseTvLink('play/0123456789abcdef0123456789abcdef')).toEqual({ action: 'play', id: '0123456789abcdef0123456789abcdef' });
        expect(parseTvLink('details/01234567-89ab-cdef-0123-456789abcdef')).toEqual({ action: 'details', id: '01234567-89ab-cdef-0123-456789abcdef' });
    });

    it('reads the voice requests of the Assistant', () => {
        expect(parseTvLink('search/artist/Roc%C3%ADo%20D%C3%BArcal')).toEqual({ action: 'search', kind: 'artist', query: 'Rocío Dúrcal' });
        expect(parseTvLink('search/any/El%20viaje%20infinito')).toEqual({ action: 'search', kind: 'any', query: 'El viaje infinito' });
        expect(parseTvLink('search/song/')).toEqual({ action: 'search', kind: 'song', query: '' });
        expect(parseTvLink('search/any/AC%2FDC%20%26%20m%C3%A1s%3F')).toEqual({ action: 'search', kind: 'any', query: 'AC/DC & más?' });
    });

    it('ignores voice requests it does not know or cannot read', () => {
        expect(parseTvLink('search/delete/algo')).toBeNull();
        expect(parseTvLink('search/any/%E0%A4%A')).toBeNull();
    });

    it('ignores anything else', () => {
        expect(parseTvLink(null)).toBeNull();
        expect(parseTvLink('')).toBeNull();
        expect(parseTvLink('delete/0123456789abcdef0123456789abcdef')).toBeNull();
        expect(parseTvLink('play/../../etc')).toBeNull();
    });
});
