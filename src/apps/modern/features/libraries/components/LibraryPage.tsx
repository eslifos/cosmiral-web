import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

import viewsByKind from 'apps/modern/features/libraries/constants/views';
import { defaultLibraryId, librariesOf } from 'apps/modern/features/libraries/utils/defaultLibrary';
import Page from 'components/Page';
import useCurrentTab from 'hooks/useCurrentTab';
import { useUserViews } from 'hooks/api/useUserViews';

import LibraryPicker, { PICK_LIBRARY } from './LibraryPicker';
import PageTabContent from './PageTabContent';

interface LibraryPageProps {
    type: CollectionType
}

const PAGE_IDS: Record<CollectionType, string> = {
    [CollectionType.Books]: 'booksPage',
    [CollectionType.Boxsets]: 'boxsetsPage',
    [CollectionType.Folders]: 'foldersPage', // unused
    [CollectionType.Homevideos]: 'homevideos',
    [CollectionType.Livetv]: 'liveTvPage',
    [CollectionType.Movies]: 'moviesPage',
    [CollectionType.Music]: 'musicPage',
    [CollectionType.Musicvideos]: 'musicvideos',
    [CollectionType.Photos]: 'photosPage', // unused
    [CollectionType.Playlists]: 'playlistsPage',
    [CollectionType.Trailers]: 'trailersPage', // unused
    [CollectionType.Tvshows]: 'tvshowsPage',
    [CollectionType.Unknown]: 'mixed'
};

const PAGE_BACKDROPS: Partial<Record<CollectionType, BaseItemKind[]>> = {
    [CollectionType.Boxsets]: [BaseItemKind.BoxSet],
    [CollectionType.Homevideos]: [BaseItemKind.Video, BaseItemKind.Photo],
    [CollectionType.Movies]: [BaseItemKind.Movie],
    [CollectionType.Music]: [BaseItemKind.MusicArtist],
    [CollectionType.Musicvideos]: [BaseItemKind.MusicVideo],
    [CollectionType.Tvshows]: [BaseItemKind.Series],
    [CollectionType.Unknown]: [BaseItemKind.Movie, BaseItemKind.Series]
};

const LibraryPage: FC<LibraryPageProps> = ({
    type
}) => {
    const { activeTab, libraryId, collectionType, searchParams, setSearchParams } = useCurrentTab();
    const currentTab = viewsByKind[type][activeTab];
    const { data: userViews } = useUserViews();
    const location = useLocation();
    const libraries = librariesOf(userViews?.Items, type);
    const fallbackId = defaultLibraryId(userViews?.Items, type, libraryId, collectionType);

    // Opened without its library (a link to #/music, its Home tab or going back): the first one of the kind, in the
    // address too, so that the tabs, going back and reloading keep it
    useEffect(() => {
        if (!fallbackId) return;
        const params = new URLSearchParams(searchParams);
        params.set('topParentId', fallbackId);
        setSearchParams(params, { replace: true, state: { [PICK_LIBRARY]: true } });
    }, [ fallbackId, searchParams, setSearchParams ]);

    const showPicker = libraries.length > 1 && Boolean((location.state as Record<string, unknown> | null)?.[PICK_LIBRARY]);
    const libraryName = userViews?.Items?.find(view => {
        if (libraryId) return view.Id === libraryId;
        if (collectionType) return view.CollectionType === collectionType;
        return false;
    })?.Name;

    return (
        <Page
            key={libraryId}
            id={PAGE_IDS[type]}
            className={'mainAnimatedPage libraryPage pageWithAbsoluteTabs withTabs'}
            backDropType={PAGE_BACKDROPS[type]}
            title={libraryName || undefined}
        >
            {showPicker && <LibraryPicker libraries={libraries} libraryId={libraryId} />}
            <PageTabContent
                key={`${currentTab.viewType}-${libraryId}`}
                currentTab={currentTab}
                parentId={libraryId}
            />
        </Page>
    );
};

export default LibraryPage;
