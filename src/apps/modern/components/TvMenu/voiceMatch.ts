/**
 * A voice request of the Assistant ("play ... on Jellyfin Cosmic") against what the server found: the item to play.
 * What was asked for (an artist, an album, a song...) narrows the kinds; the name said exactly wins over one that
 * only starts or contains it, and among equals the order of the kinds (a movie before a song of the same name).
 */
import type { VoiceKind } from './tvLinkParse';

/** The kinds of item each request looks for, in order of preference. */
export const VOICE_TYPES: Record<VoiceKind, string[]> = {
    any: [ 'Movie', 'Series', 'MusicAlbum', 'MusicArtist', 'Audio', 'Playlist', 'Episode', 'MusicVideo' ],
    artist: [ 'MusicArtist' ],
    album: [ 'MusicAlbum' ],
    song: [ 'Audio' ],
    genre: [ 'MusicGenre' ],
    playlist: [ 'Playlist' ]
};

export interface VoiceHint {
    Id?: string | null;
    Name?: string | null;
    Type?: string | null;
}

/** For comparing what was said with the names: no accents, no case, no punctuation, single spaces. */
export const normalizeName = (text: string) => text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    // Spaces and the punctuation of the ASCII range and of Spanish (the letters of any language stay)
    .replace(/[\s!-/:-@[-`{-~¡¿«»“”‘’–—…]+/g, ' ')
    .trim();

/** How well a name answers what was said: 3 the same, 2 it starts with it, 1 it contains it, 0 otherwise. */
const closeness = (name: string, said: string) => {
    if (name === said) return 3;
    if (name.startsWith(said)) return 2;
    return name.includes(said) ? 1 : 0;
};

/** The best of what the server found for the request, or null. */
export const pickVoiceMatch = <T extends VoiceHint>(hints: T[], query: string, kind: VoiceKind): T | null => {
    const types = VOICE_TYPES[kind];
    const said = normalizeName(query);
    let best: T | null = null;
    let bestScore = -1;
    for (const hint of hints) {
        const typeRank = types.indexOf(hint.Type ?? '');
        if (!hint.Id || typeRank < 0) continue;
        // What the server found is already a match: a name that does not contain the words still counts, last
        const score = (closeness(normalizeName(hint.Name ?? ''), said) * 100) - typeRank;
        if (score > bestScore) {
            best = hint;
            bestScore = score;
        }
    }
    return best;
};
