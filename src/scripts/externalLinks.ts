/**
 * The app sends no one to other sites: a link to another address does nothing. Only the administrator's dashboard
 * keeps them (plugin repositories, help), since that is where the server is set up.
 */

/** A web address of another site. */
export const isExternalUrl = (url: string | null | undefined) => {
    if (!url) return false;
    try {
        const parsed = new URL(url, window.location.href);
        return /^https?:$/.test(parsed.protocol) && parsed.origin !== window.location.origin;
    } catch {
        return false;
    }
};

const inDashboard = () => /^#\/(dashboard|configurationpage)/i.test(window.location.hash)
    || window.location.pathname.includes('/dashboard');

/** Whether going to this address is kept from happening. */
export const blocksExternalUrl = (url: string | null | undefined) => isExternalUrl(url) && !inDashboard();

let watching = false;

/** From the start of the app: a click on a link to another site does nothing. */
export const keepUsersInApp = () => {
    if (watching) return;
    watching = true;
    document.addEventListener('click', e => {
        const link = (e.target as Element | null)?.closest?.('a[href]');
        if (link instanceof HTMLAnchorElement && blocksExternalUrl(link.href)) {
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);
};
