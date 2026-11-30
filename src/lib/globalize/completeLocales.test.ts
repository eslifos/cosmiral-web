import { describe, expect, it } from 'vitest';

import en from '../../strings/en-us.json';
import es from '../../strings/es.json';
import esAr from '../../strings/es-ar.json';
import esMx from '../../strings/es-mx.json';
import es419 from '../../strings/es_419.json';
import esDo from '../../strings/es_DO.json';

// The app does not wait for English when it is in Spanish (lib/globalize, COMPLETE_LOCALES): every word must be there
describe('the Spanish dictionaries are complete', () => {
    const keys = Object.keys(en);
    it.each([ [ 'es', es ], [ 'es-mx', esMx ], [ 'es-ar', esAr ], [ 'es_419', es419 ], [ 'es_DO', esDo ] ])('%s has every key of English', (_name, dictionary) => {
        const missing = keys.filter(k => !(k in (dictionary as Record<string, string>)));
        expect(missing).toEqual([]);
    });
});
