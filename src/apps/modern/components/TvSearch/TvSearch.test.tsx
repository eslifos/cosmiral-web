import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TvSearch from './index';

// React checks this flag to run act() without warnings
Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);

/** The answers of the server, one per search term, that the test lets arrive when it wants. */
const pending = new Map<string, (names: string[]) => void>();
const answers = new Map<string, Promise<string[]>>();
const answerFor = (term: string) => {
    let promise = answers.get(term);
    if (!promise) {
        promise = new Promise<string[]>(resolve => pending.set(term, resolve));
        answers.set(term, promise);
    }
    return promise;
};

let query = '';
const setQuery = vi.fn((value: string) => {
    query = value;
});

vi.mock('lib/globalize', () => ({
    default: { translate: (key: string, ...args: unknown[]) => [ key, ...args ].join(' '), getCurrentLocale: () => 'es' }
}));
vi.mock('hooks/useApi', () => ({
    useApi: () => ({ api: {}, user: { Id: 'u1' }, __legacyApiClient__: { serverId: () => 's1' } })
}));
vi.mock('hooks/useSearchParam', () => ({ default: () => [ query, setQuery ] }));
vi.mock('usehooks-ts', () => ({ useDebounceValue: (value: string) => [ value ] }));
/** Only the movies come from the answers of the test; the other groups are empty. */
const getItems = async ({ searchTerm, includeItemTypes }: { searchTerm: string, includeItemTypes: string[] }) => {
    if (includeItemTypes[0] !== 'Movie') return { data: { Items: [] } };
    const names = await answerFor(searchTerm);
    return { data: { Items: names.map(Name => ({ Id: Name, Name })) } };
};

vi.mock('@jellyfin/sdk/lib/utils/api/library-api', () => ({ getLibraryApi: () => ({ getItems }) }));
vi.mock('@jellyfin/sdk/lib/utils/api/genre-api', () => ({
    getGenreApi: () => ({ getGenres: () => Promise.resolve({ data: { Items: [] } }) })
}));
vi.mock('apps/modern/components/QuickHome/parts', () => ({
    Row: ({ title, children }: { title: string, children: React.ReactNode }) => <section data-row={title}>{children}</section>,
    Card: ({ card }: { card: { Name: string } }) => <span className='card'>{card.Name}</span>,
    toCard: (item: { Name: string }) => item,
    hashColor: () => '#000'
}));
vi.mock('apps/modern/components/SearchStart', () => ({ default: () => <div className='start' /> }));
vi.mock('apps/modern/components/SearchStart/recentSearches', () => ({
    addRecentSearch: vi.fn(),
    normalizeSearch: (text: string) => text.trim()
}));
vi.mock('../LyricsSearch', () => ({ default: () => null, useLyricsSearch: () => [] }));
vi.mock('./PhoneControlCard', () => ({ default: () => null }));

let host: HTMLDivElement;
let root: Root;
let client: QueryClient;

const show = () => act(() => {
    root.render(<QueryClientProvider client={client}><TvSearch /></QueryClientProvider>);
});
const arrive = async (term: string, names: string[]) => {
    await act(async () => {
        pending.get(term)?.(names);
        await answers.get(term);
        // react-query tells React a moment later (a timeout)
        await new Promise(resolve => setTimeout(resolve, 20));
    });
};
const searching = () => host.querySelector('.tvs-searching')?.textContent;
const cards = () => [ ...host.querySelectorAll('.card') ].map(c => c.textContent);
const stale = () => !!host.querySelector('.tvs-stale');

beforeEach(() => {
    query = '';
    pending.clear();
    answers.clear();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
});

afterEach(() => {
    act(() => root.unmount());
    host.remove();
});

describe('TvSearch', () => {
    it('says it is searching while the first results have not arrived, then shows them', async () => {
        query = 'black';
        show();

        expect(searching()).toBe('TvSearching black');
        expect(cards()).toEqual([]);

        await arrive('black', [ 'Black Adam' ]);

        expect(searching()).toBeUndefined();
        expect(cards()).toEqual([ 'Black Adam' ]);
        expect(stale()).toBe(false);
    });

    it('dims the results of the term before until those of the new term arrive', async () => {
        query = 'black';
        show();
        await arrive('black', [ 'Black Adam' ]);

        query = 'z';
        show();

        // The old results stay (the screen does not jump), dimmed, under "searching"
        expect(searching()).toBe('TvSearching z');
        expect(cards()).toEqual([ 'Black Adam' ]);
        expect(stale()).toBe(true);

        await arrive('z', [ 'Zama' ]);

        expect(searching()).toBeUndefined();
        expect(cards()).toEqual([ 'Zama' ]);
        expect(stale()).toBe(false);
    });

    it('says nothing was found only when the search has finished', async () => {
        query = 'qqq';
        show();

        expect(host.querySelector('.tvs-empty')).toBeNull();

        await arrive('qqq', []);

        expect(searching()).toBeUndefined();
        expect(host.querySelector('.tvs-empty')?.textContent).toBe('SearchResultsEmpty qqq');
    });
});
