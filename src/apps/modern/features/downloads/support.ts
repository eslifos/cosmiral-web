/* eslint-disable compat/compat -- downloads are only offered where these browser features exist (support.ts) */
/**
 * Where downloads are offered: phones and tablets, on a secure connection (https), with a browser that can keep
 * encrypted files (IndexedDB) and encrypt them (Web Crypto). Elsewhere the download options are not shown.
 */
import browser from 'scripts/browser';

/** What can be downloaded (folders are expanded to their episodes, tracks or photos). */
export const DOWNLOADABLE_TYPES = new Set([
    'Movie', 'Episode', 'Season', 'Series', 'Video', 'MusicVideo',
    'MusicAlbum', 'Audio', 'AudioBook', 'Playlist',
    'Book', 'Photo', 'PhotoAlbum'
]);

/** Kept as the original file (encrypted, in pieces) instead of being converted: books and photos. */
export const FILE_TYPES = new Set([ 'Book', 'Photo' ]);

export const isFileType = (type?: string | null) => FILE_TYPES.has(type ?? '');

const isMobileDevice = () => {
    const b = browser as Record<string, unknown>;
    return Boolean(b.mobile || b.ipad || b.iOS || b.android) && !b.tv;
};

const canKeepEncryptedFiles = () => typeof window !== 'undefined'
    && window.isSecureContext
    && !!window.crypto?.subtle
    && typeof indexedDB !== 'undefined';

export const downloadsAvailable = () => isMobileDevice() && canKeepEncryptedFiles();

export const canDownloadItem = (item?: { Type?: string | null, CanDownload?: boolean | null } | null) => downloadsAvailable()
    && DOWNLOADABLE_TYPES.has(item?.Type ?? '')
    // A book or photo the server does not let this user download
    && !(isFileType(item?.Type) && item?.CanDownload === false);
/* eslint-enable compat/compat */
