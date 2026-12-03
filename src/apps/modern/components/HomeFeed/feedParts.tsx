/**
 * Shared pieces of the library start screens: the kind of a library and its genres.
 */
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { getGenreApi } from '@jellyfin/sdk/lib/utils/api/genre-api';
import { useQuery } from '@tanstack/react-query';

import { useApi } from 'hooks/useApi';

export type Kind = 'movies' | 'tvshows' | 'mixed' | 'music' | 'books' | 'homevideos' | 'musicvideos';

export const STALE = 15 * 60 * 1000;

export const toKind = (collectionType?: string | null): Kind => {
    switch (collectionType) {
        case 'movies':
        case 'tvshows':
        case 'music':
        case 'books':
        case 'homevideos':
        case 'musicvideos':
            return collectionType;
        case 'photos':
            return 'homevideos';
        default:
            return 'mixed';
    }
};

export const useGenres = (parentId: string, music: boolean) => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'HomeFeed', user?.Id, 'libGenres', parentId, music ],
        queryFn: async ({ signal }) => {
            const params = { userId: user?.Id, parentId, sortBy: [ ItemSortBy.Random ], limit: 30, enableImageTypes: [] };
            // Scoped to a music library this returns its music genres
            return (await getGenreApi(api!).getGenres(params, { signal })).data.Items ?? [];
        },
        enabled: !!api && !!user?.Id,
        staleTime: STALE
    });
};
