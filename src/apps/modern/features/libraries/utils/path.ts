import * as userSettings from 'scripts/settings/userSettings';

import { LibraryRoutes } from '../constants/libraryRoutes';

/**
 * Utility function to check if a path is a details path.
 */
export const isDetailsPath = (path: string) => (
    path === '/details'
);

/**
 * Utility function to check if a path is a library path.
 */
export const isLibraryPath = (path: string) => (
    LibraryRoutes.some(route => route.path === path)
);

/**
 * Utility function to get the default view index for a specified URL path and library.
 */
export const getDefaultViewIndex = (path: string, libraryId?: string | null) => {
    const views = LibraryRoutes.find(route => route.path === path)?.views ?? [];
    // Without the library yet (an address without it, completed a moment later) the default tab too: showing
    // another one first made the whole page jump when the library arrived
    const defaultView = libraryId ? userSettings.get('landing-' + libraryId, false) : null;

    return views.find(view => view.view === defaultView)?.index
        ?? views.find(view => view.isDefault)?.index
        ?? 0;
};
