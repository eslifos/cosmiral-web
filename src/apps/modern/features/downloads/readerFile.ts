/**
 * For the readers of books: the downloaded copy of a book, when this device has it (loaded only when a book
 * opens). The readers open it instead of asking the server, so a downloaded book also opens without connection.
 */
export const offlineFileUrl = (item?: { Id?: string | null } | null): Promise<string | null> => import('./file')
    .then(({ downloadedFileUrl }) => downloadedFileUrl(item?.Id))
    .catch(() => null);

/** Frees the downloaded copy a reader had open. */
export const releaseOfflineFile = (player: { offlineHref?: string | null }) => {
    if (player.offlineHref) URL.revokeObjectURL(player.offlineHref);
    player.offlineHref = null;
};
