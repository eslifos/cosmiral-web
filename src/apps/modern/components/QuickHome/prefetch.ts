/**
 * The home opens sooner: with the session kept on the device, its data and the picture of the banner are asked as
 * soon as the code of the app runs, while the app still loads its words and plugins and greets the server. When the
 * home draws, they are there (the query is the same one the home uses, so it is not asked twice).
 */
import { queryClient } from 'utils/query/queryClient';

import type { HomePage } from './parts';

interface KeptServer {
    AccessToken?: string | null;
    UserId?: string | null;
}

/** Widths of the banner picture (see HERO_WIDTHS in parts.tsx; not imported, to keep this file small). */
const HERO_WIDTHS = [ 720, 1280, 1920 ];

/** Whether the address opens the home: "#/home", "#/" or nothing. */
export const opensHome = (hash: string) => /^#?\/?(home)?([?&].*)?$/.test(hash);

const imageUrl = (basePath: string, id: string, type: string, tag: string, width: number) =>
    `${basePath}/Items/${id}/Images/${type}?tag=${tag}&maxWidth=${width}&quality=85`;

/** The banner picture, at the size the screen will choose (the same srcset and sizes as the banner), and its logo. */
export const preloadHero = (basePath: string, page: HomePage) => {
    const first = page.Hero?.[0];
    if (!first?.Id) return;
    const links: Array<Record<string, string>> = [];
    if (first.BackdropTag) {
        links.push({
            href: imageUrl(basePath, first.Id, 'Backdrop', first.BackdropTag, 1280),
            imagesrcset: HERO_WIDTHS.map(w => `${imageUrl(basePath, first.Id, 'Backdrop', first.BackdropTag ?? '', w)} ${w}w`).join(', '),
            imagesizes: '100vw'
        });
    }
    if (first.LogoTag) links.push({ href: imageUrl(basePath, first.Id, 'Logo', first.LogoTag, 600) });
    for (const attributes of links) {
        const link = document.createElement('link');
        link.rel = 'preload';
        link.as = 'image';
        link.setAttribute('fetchpriority', 'high');
        for (const [ name, value ] of Object.entries(attributes)) link.setAttribute(name, value);
        document.head.appendChild(link);
    }
};

/** Asks for the home now, when the app opens on it with a kept session. The TV draws its banner another way. */
export const prefetchHome = (serverUrl: string | undefined, server: KeptServer | null | undefined, tv: boolean) => {
    const token = server?.AccessToken;
    const userId = server?.UserId;
    if (!serverUrl || !token || !userId || !opensHome(window.location.hash)) return;
    void queryClient.prefetchQuery({
        queryKey: [ 'QuickHome', userId, 'page' ],
        queryFn: async () => {
            const response = await fetch(`${serverUrl}/HomeFeed/Page`, { headers: { Authorization: `MediaBrowser Token="${token}"` } });
            if (!response.ok) throw new Error(`HomeFeed ${response.status}`);
            const page = await response.json() as HomePage;
            if (!tv) preloadHero(serverUrl, page);
            return page;
        },
        staleTime: 5 * 60 * 1000
    });
};
