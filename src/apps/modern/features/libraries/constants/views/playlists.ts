import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import { MediaType } from '@jellyfin/sdk/lib/generated-client/models/media-type';

import { LibraryTab } from 'types/libraryTab';
import type { LibraryTabContent } from 'types/libraryTabContent';

const playlistsTabContent: LibraryTabContent = {
    viewType: LibraryTab.Playlists,
    isBtnNewPlaylistEnabled: true,
    // Only the lists: opened without its folder, the page asked for everything in the server (episodes, songs…)
    itemType: [BaseItemKind.Playlist],
    // The playlists of songs stay in Music (with the ones of other people, as recommendations)
    mediaTypes: [MediaType.Video]
};

const favoritesTabContent: LibraryTabContent = {
    viewType: LibraryTab.Favorites,
    collectionType: CollectionType.Playlists,
    itemType: [BaseItemKind.Playlist],
    mediaTypes: [MediaType.Video]
};

const playlistsViews: Record<number, LibraryTabContent> = {
    0: playlistsTabContent,
    1: favoritesTabContent
};

export default playlistsViews;
