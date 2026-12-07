/**
 * Opens a downloaded book or photo: its pieces are decrypted in memory and joined into a file that only exists
 * inside the app while it is open (an object URL, freed when the reader or the viewer closes).
 */
import { getDownloads, loadDownloads } from './engine';
import { decrypt, readPiece } from './store';
import { downloadsAvailable } from './support';

const MIME_TYPES: Record<string, string> = {
    epub: 'application/epub+zip',
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    avif: 'image/avif',
    heic: 'image/heic',
    bmp: 'image/bmp',
    svg: 'image/svg+xml'
};

const mimeOf = (fileName?: string) => MIME_TYPES[fileName?.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

/** The downloaded file of a book or photo, or null when it is not on this device. */
export const readDownloadedFile = async (id?: string | null): Promise<Blob | null> => {
    if (!id || !downloadsAvailable()) return null;
    try {
        await loadDownloads();
        const record = getDownloads()[id];
        if (record?.status !== 'done' || (record.mediaType !== 'Book' && record.mediaType !== 'Photo')) return null;
        const parts: ArrayBuffer[] = [];
        for (let index = 0; index < record.done; index++) {
            const piece = await readPiece(id, index);
            if (!piece) return null;
            parts.push(await decrypt(piece));
        }
        return new Blob(parts, { type: mimeOf(record.fileName) });
    } catch (err) {
        console.error('[Downloads] could not open the downloaded file', err);
        return null;
    }
};

/** An address to the downloaded file, for the readers; free it with URL.revokeObjectURL when closing. */
export const downloadedFileUrl = async (id?: string | null) => {
    const blob = await readDownloadedFile(id);
    return blob ? URL.createObjectURL(blob) : null;
};
