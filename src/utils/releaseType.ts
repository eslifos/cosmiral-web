/**
 * Kinds of release of a music album (the server tells them apart: album, single, EP, compilation, live, remixes) and
 * how the app groups them: the quick filters of "Albums", the sections of the discography of an artist and the other
 * versions of an album (Deluxe, Remastered…).
 */

/** What the server says an album is (ReleaseType of the item; not in the SDK). */
export type ReleaseType = 'Album' | 'Single' | 'EP' | 'Compilation' | 'Live' | 'Remix';

export interface WithReleaseType {
    Name?: string | null;
    ReleaseType?: ReleaseType | null;
}

/** An album not classified yet is an album. */
export const releaseTypeOf = (item: WithReleaseType): ReleaseType => item.ReleaseType ?? 'Album';

/** Translation key of the name of one kind of release ("Single", "Live album"…). */
const RELEASE_TYPE_LABELS: Record<ReleaseType, string> = {
    Album: 'ReleaseTypeAlbum',
    Single: 'ReleaseTypeSingle',
    EP: 'ReleaseTypeEp',
    Compilation: 'ReleaseTypeCompilation',
    Live: 'ReleaseTypeLive',
    Remix: 'ReleaseTypeRemix'
};

export const releaseTypeLabel = (item: WithReleaseType): string => RELEASE_TYPE_LABELS[releaseTypeOf(item)];

export type ReleaseGroupId = 'albums' | 'singles' | 'live' | 'compilations' | 'remixes';

export interface ReleaseGroup {
    id: ReleaseGroupId;
    /** Translation key of its name. */
    label: string;
    types: ReleaseType[];
}

/** In the order a discography shows them. */
export const RELEASE_GROUPS: ReleaseGroup[] = [
    { id: 'albums', label: 'Albums', types: ['Album'] },
    { id: 'singles', label: 'ReleaseSinglesEps', types: ['Single', 'EP'] },
    { id: 'live', label: 'ReleaseLive', types: ['Live'] },
    { id: 'compilations', label: 'ReleaseCompilations', types: ['Compilation'] },
    { id: 'remixes', label: 'ReleaseRemixes', types: ['Remix'] }
];

/** The quick filter of the "Albums" tab: one group, or everything. */
export type AlbumsFilter = ReleaseGroupId | 'all';

/** "Albums" opens on the albums: the singles are thousands and buried them. */
export const DEFAULT_ALBUMS_FILTER: AlbumsFilter = 'albums';

/** The quick filters of the "Albums" tab, in order (remixes go with the singles and EPs there). */
export const ALBUMS_FILTERS: { id: AlbumsFilter; label: string; types: ReleaseType[] }[] = [
    { id: 'albums', label: 'Albums', types: ['Album'] },
    { id: 'singles', label: 'ReleaseSinglesEps', types: ['Single', 'EP', 'Remix'] },
    { id: 'compilations', label: 'ReleaseCompilations', types: ['Compilation'] },
    { id: 'live', label: 'ReleaseLive', types: ['Live'] },
    { id: 'all', label: 'All', types: [] }
];

/** The kinds of release the server is asked for (none: everything). */
export const releaseTypesOfFilter = (filter: AlbumsFilter | undefined): ReleaseType[] =>
    (ALBUMS_FILTERS.find(f => f.id === (filter ?? DEFAULT_ALBUMS_FILTER)) ?? ALBUMS_FILTERS[0]).types;

// What makes a version of the same album: "(Deluxe)", "[Remastered]", "(Bonus Track Version)",
// "(50th Anniversary Deluxe Edition)", "Trapology Deluxe", " - Ep"
const VERSION_WORDS = 'deluxe|remaster(?:ed)?|remasterizad[oa]|expanded|anniversary|aniversario|edition|edici[oó]n|version|versi[oó]n|bonus|special|especial|explicit|clean|collector|platinum|tour|complete|reissue';
// Without the "u" flag: the app is built for old TVs (ES5), whose browsers do not have it
const VERSION_IN_BRACKETS = new RegExp(String.raw`\s*[(\[][^)\]]*\b(?:${VERSION_WORDS})\b[^)\]]*[)\]]`, 'gi');
// They go over the trimmed name, a space before each word (nothing repeated that could backtrack)
const VERSION_AT_END = /\s(?:[-–—]\s)?(?:(?:super\s)?deluxe|remastered|expanded(?:\sedition)?)$/i;
const FORMAT_AT_END = /\s[-–—]\s?(?:ep|single|sencillo)$/i;

// Combining accents, left apart by NFKD ("é" → "e" + "´")
const ACCENTS = /[̀-ͯ]/g;
// Spaces and the punctuation of the ASCII range and of Spanish (the letters of any language stay)
const PUNCTUATION = /[\s!-/:-@[-`{-~¡¿«»“”‘’–—…·]+/g;

/** Lower case, without accents or punctuation: "Déjà Vu!" → "deja vu". */
const simplify = (name: string) => name
    .normalize('NFKD')
    .replace(ACCENTS, '')
    .toLowerCase()
    .replace(PUNCTUATION, ' ')
    .trim();

/** The name of an album without what marks a version, to find its other versions ("delirium" for "Delirium (Deluxe)"). */
export const baseAlbumName = (name: string): string => {
    const base = simplify(name.trim()
        .replace(FORMAT_AT_END, '')
        .replace(VERSION_IN_BRACKETS, '')
        .replace(VERSION_AT_END, ''));
    // A name that is only a version mark ("Deluxe") is its own album
    return base || simplify(name);
};

/** The version of a group shown first: the one not marked as a version, else the first (the newest). */
const mainVersion = <T extends WithReleaseType>(versions: T[]): T =>
    versions.find(v => baseAlbumName(v.Name ?? '') === simplify(v.Name ?? '')) ?? versions[0];

export interface DiscographySection<T> {
    /** Translation key of its title. */
    label: string;
    items: T[];
}

/**
 * The discography of an artist by kind of release (albums, singles and EPs, live, compilations, remixes), each version
 * of an album once; the other versions in their own section. Keeps the order of the albums (newest first).
 */
export const groupDiscography = <T extends WithReleaseType>(albums: T[]): DiscographySection<T>[] => {
    const byBase = new Map<string, T[]>();
    for (const album of albums) {
        const key = `${releaseTypeOf(album)}|${baseAlbumName(album.Name ?? '')}`;
        const versions = byBase.get(key);
        if (versions) versions.push(album);
        else byBase.set(key, [album]);
    }

    const main = new Set<T>();
    for (const versions of byBase.values()) main.add(mainVersion(versions));

    const sections: DiscographySection<T>[] = RELEASE_GROUPS
        .map(group => ({
            label: group.label,
            items: albums.filter(a => main.has(a) && group.types.includes(releaseTypeOf(a)))
        }))
        .filter(section => section.items.length > 0);

    const others = albums.filter(a => !main.has(a));
    if (others.length) sections.push({ label: 'ReleaseOtherVersions', items: others });

    return sections;
};

/** The other versions of an album among the albums of its artist (not itself). */
export const otherVersionsOf = <T extends WithReleaseType & { Id?: string | null }>(album: T, albums: T[]): T[] => {
    const base = baseAlbumName(album.Name ?? '');
    return albums.filter(a => a.Id !== album.Id && baseAlbumName(a.Name ?? '') === base);
};
