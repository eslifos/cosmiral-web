/**
 * Start screen ("Home" tab) of a library: the fast page prepared on the server (QuickLibrary) for every kind of
 * library (movies, series, anime, kids, music, music videos, home videos); audiobooks (QuickAudiobooks) and books to
 * read (QuickBooks) have their own fast page.
 */
import Box from '@mui/material/Box';
import React, { type FC } from 'react';

import LibraryTabsBar from 'apps/modern/features/libraries/components/LibraryTabsBar';
import { useUserViews } from 'hooks/api/useUserViews';
import { useApi } from 'hooks/useApi';

import MusicHub from '../MusicHub';
import QuickAudiobooks from '../QuickHome/QuickAudiobooks';
import QuickBooks from '../QuickHome/QuickBooks';
import QuickLibrary from '../QuickHome/QuickLibrary';
import { THEME_ACCENT, isAudiobooks, themeOf, useLibraryThemes } from './libraryThemes';
import { useLiveLibraryRefresh } from './useLiveLibraryRefresh';
import { toKind } from './feedParts';

const LibraryFeed: FC<{ parentId?: string | null, collectionType?: string | null }> = ({ parentId, collectionType }) => {
    const { user } = useApi();
    useLiveLibraryRefresh();
    const { data: views } = useUserViews({ userId: user?.Id });
    const themes = useLibraryThemes();

    if (!parentId) return null;
    const view = views?.Items?.find(v => v.Id === parentId);
    const kind = toKind(collectionType && collectionType !== 'unknown' ? collectionType : view?.CollectionType);
    const theme = kind === 'mixed' ? themeOf(view ?? { Id: parentId }, themes) : undefined;
    // Audiobooks: a books library with that type (or named so) has its own start screen
    const audiobooks = kind === 'books' && isAudiobooks({ Id: parentId, Name: view?.Name, CollectionType: 'books' }, themes);

    return (
        <Box className='padded-bottom-page'>
            <LibraryTabsBar floating />
            {kind === 'music' && <MusicHub key={parentId} parentId={parentId} name={view?.Name ?? ''} />}
            {audiobooks && <QuickAudiobooks key={parentId} libraryId={parentId} name={view?.Name ?? ''} />}
            {kind === 'books' && !audiobooks && <QuickBooks key={parentId} libraryId={parentId} name={view?.Name ?? ''} />}
            {kind !== 'music' && kind !== 'books' && (
                <QuickLibrary key={parentId} libraryId={parentId} name={view?.Name ?? ''} accent={theme ? THEME_ACCENT[theme] : undefined} theme={theme} />
            )}
        </Box>
    );
};

export default LibraryFeed;
