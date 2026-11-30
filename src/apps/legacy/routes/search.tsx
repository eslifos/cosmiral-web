import type { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebounceValue } from 'usehooks-ts';

import SearchFields from 'apps/legacy/features/search/components/SearchFields';
import SearchResults from 'apps/legacy/features/search/components/SearchResults';
import LyricsMatches, { useLyricsSearch } from 'apps/modern/components/LyricsSearch';
import SearchStart from 'apps/modern/components/SearchStart';
import TvSearch from 'apps/modern/components/TvSearch';
import { addRecentSearch } from 'apps/modern/components/SearchStart/recentSearches';
import Page from 'components/Page';
import layoutManager from 'components/layoutManager';
import { useApi } from 'hooks/useApi';
import useSearchParam from 'hooks/useSearchParam';
import globalize from 'lib/globalize';

const COLLECTION_TYPE_PARAM = 'collectionType';
const PARENT_ID_PARAM = 'parentId';
const QUERY_PARAM = 'query';

const Search: FC = () => {
    const { user } = useApi();
    const [searchParams] = useSearchParams();
    const parentIdQuery = searchParams.get(PARENT_ID_PARAM) || undefined;
    const collectionTypeQuery = (searchParams.get(COLLECTION_TYPE_PARAM) || undefined) as CollectionType | undefined;
    const [ query, setQuery ] = useSearchParam(QUERY_PARAM);
    const [debouncedQuery] = useDebounceValue(query, 500);
    // Songs by their lyrics: in the search of everything and of music (the TV has its own screen)
    const lyricsOn = !layoutManager.tv && (!collectionTypeQuery || collectionTypeQuery === 'music');
    const lyrics = useLyricsSearch(lyricsOn ? debouncedQuery : '');

    // A search is kept among the recent ones when it was used: Enter, or a result opened
    const remember = useCallback((term: string) => addRecentSearch(user?.Id, term), [ user?.Id ]);
    const onResultOpened = useCallback((e: React.MouseEvent<HTMLElement>) => {
        if ((e.target as HTMLElement).closest('a, button, .card, .itemAction')) remember(debouncedQuery);
    }, [ debouncedQuery, remember ]);

    // TV: its own screen, with a keyboard for the remote (also the "Search" of the TV menu)
    if (layoutManager.tv) {
        return (
            <Page id='searchPage' title={globalize.translate('Search')} className='mainAnimatedPage libraryPage allLibraryPage noSecondaryNavPage'>
                <TvSearch />
            </Page>
        );
    }

    return (
        <Page
            id='searchPage'
            title={globalize.translate('Search')}
            className='mainAnimatedPage libraryPage allLibraryPage noSecondaryNavPage'
        >
            <SearchFields query={query} onSearch={setQuery} onCommit={remember} />
            {!debouncedQuery ? (
                <SearchStart parentId={parentIdQuery} onPick={setQuery} />
            ) : (
                // Only listens to the results inside
                <div onClickCapture={onResultOpened}>
                    <LyricsMatches found={lyrics} />
                    <SearchResults
                        parentId={parentIdQuery}
                        collectionType={collectionTypeQuery}
                        query={debouncedQuery}
                        quietWhenEmpty={lyrics.length > 0}
                    />
                </div>
            )}
        </Page>
    );
};

export default Search;
