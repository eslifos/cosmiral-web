import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';

/** The kinds of library a page needs one of; Collections, Playlists and Live TV work without it. */
const NEED_LIBRARY: CollectionType[] = [
    CollectionType.Movies, CollectionType.Tvshows, CollectionType.Music, CollectionType.Musicvideos,
    CollectionType.Books, CollectionType.Homevideos
];

/** The libraries of the user of one kind (music, movies…), in the order of their menu. */
export const librariesOf = (views: BaseItemDto[] | null | undefined, type: CollectionType) =>
    (views ?? []).filter(view => view.Id && view.CollectionType === type);

/**
 * The library a page of a kind opened without one (a link to #/music, its Home tab or going back) shows: the first of
 * that kind. Null when the page has its library, works without one (Collections, Playlists, Live TV) or there is none.
 */
export const defaultLibraryId = (
    views: BaseItemDto[] | null | undefined,
    type: CollectionType,
    libraryId: string | null,
    collectionType: string | null
) => {
    if (libraryId || collectionType || !NEED_LIBRARY.includes(type)) return null;
    return librariesOf(views, type)[0]?.Id ?? null;
};
