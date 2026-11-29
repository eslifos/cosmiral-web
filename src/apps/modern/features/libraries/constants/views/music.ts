import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import { MediaType } from '@jellyfin/sdk/lib/generated-client/models/media-type';

import { LibraryTab } from 'types/libraryTab';
import type { LibraryTabContent } from 'types/libraryTabContent';

const albumArtistsTabContent: LibraryTabContent = {
    viewType: LibraryTab.AlbumArtists,
    collectionType: CollectionType.Music,
    isBtnSortEnabled: false
};

const albumsTabContent: LibraryTabContent = {
    viewType: LibraryTab.Albums,
    collectionType: CollectionType.Music,
    isBtnPlayAllEnabled: true,
    isBtnShuffleEnabled: true,
    itemType: [BaseItemKind.MusicAlbum]
};

const artistsTabContent: LibraryTabContent = {
    viewType: LibraryTab.Artists,
    collectionType: CollectionType.Music,
    isBtnSortEnabled: false
};

const playlistsTabContent: LibraryTabContent = {
    viewType: LibraryTab.Playlists,
    isBtnFilterEnabled: false,
    isBtnGridListEnabled: false,
    isBtnNewPlaylistEnabled: true,
    isAlphabetPickerEnabled: false,
    itemType: [BaseItemKind.Playlist],
    // The playlists of songs of the user (not everything in the library)
    mediaTypes: [MediaType.Audio],
    noItemsMessage: 'MessageNoPlaylistsAvailable'
};

const songsTabContent: LibraryTabContent = {
    viewType: LibraryTab.Songs,
    isBtnShuffleEnabled: true,
    isBtnGridListEnabled: false,
    isAlphabetPickerEnabled: false,
    itemType: [BaseItemKind.Audio]
};

const genresTabContent: LibraryTabContent = {
    viewType: LibraryTab.Genres,
    collectionType: CollectionType.Music,
    itemType: [BaseItemKind.MusicAlbum]
};

const collectionsTabContent: LibraryTabContent = {
    viewType: LibraryTab.Collections,
    collectionType: CollectionType.Music,
    isBtnNewCollectionEnabled: true,
    itemType: [BaseItemKind.BoxSet],
    noItemsMessage: 'MessageNoCollectionsAvailable'
};

/** Start screen of the library, like the home screen: top 10, recently added, genres… */
const homeTabContent: LibraryTabContent = {
    viewType: LibraryTab.Home,
    collectionType: CollectionType.Music
};

/** Endless radios: the library, deep cuts, years, adventures, moods, genres and artists */
const radioTabContent: LibraryTabContent = {
    viewType: LibraryTab.Radio,
    collectionType: CollectionType.Music
};

const musicViews: Record<number, LibraryTabContent> = {
    0: albumsTabContent,
    1: homeTabContent,
    2: albumArtistsTabContent,
    3: artistsTabContent,
    4: playlistsTabContent,
    5: songsTabContent,
    6: genresTabContent,
    7: collectionsTabContent,
    8: radioTabContent
};

export default musicViews;
