import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import { describe, expect, it } from 'vitest';

import { defaultLibraryId, librariesOf } from './defaultLibrary';

const views = [
    { Id: 'movies', CollectionType: CollectionType.Movies },
    { Id: 'music-1', CollectionType: CollectionType.Music },
    { Id: 'music-2', CollectionType: CollectionType.Music },
    { Id: 'playlists', CollectionType: CollectionType.Playlists },
    { Id: 'collections', CollectionType: CollectionType.Boxsets },
    { CollectionType: CollectionType.Music }
];

describe('defaultLibrary', () => {
    it('lists the libraries of one kind, in their order', () => {
        expect(librariesOf(views, CollectionType.Music).map(v => v.Id)).toEqual([ 'music-1', 'music-2' ]);
        expect(librariesOf(undefined, CollectionType.Music)).toEqual([]);
    });

    it('uses the first library of the kind when the page came without one', () => {
        expect(defaultLibraryId(views, CollectionType.Music, null, null)).toBe('music-1');
        expect(defaultLibraryId(views, CollectionType.Movies, null, null)).toBe('movies');
    });

    it('keeps the library asked for, pages that are not libraries and kinds the user has none of', () => {
        expect(defaultLibraryId(views, CollectionType.Music, 'music-2', null)).toBeNull();
        expect(defaultLibraryId(views, CollectionType.Livetv, null, 'livetv')).toBeNull();
        expect(defaultLibraryId(views, CollectionType.Books, null, null)).toBeNull();
        expect(defaultLibraryId(views, CollectionType.Playlists, null, null)).toBeNull();
        expect(defaultLibraryId(views, CollectionType.Boxsets, null, null)).toBeNull();
        expect(defaultLibraryId(undefined, CollectionType.Music, null, null)).toBeNull();
    });
});
