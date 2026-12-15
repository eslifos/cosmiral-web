import { describe, expect, it } from 'vitest';

import PlayQueueManager from './playqueuemanager';

function queueOf(count) {
    const queue = new PlayQueueManager();
    queue.setPlaylist(Array.from({ length: count }, (_, i) => ({ Id: `song${i}`, PlaylistItemId: `item${i}` })));
    queue.setPlaylistIndex(0);
    return queue;
}

describe('PlayQueueManager.getNextItemInfo', () => {
    it('gives the item after the one playing', () => {
        expect(queueOf(3).getNextItemInfo()?.index).toBe(1);
    });

    it('counts from another item when told (a skip still loading)', () => {
        const queue = queueOf(4);
        expect(queue.getNextItemInfo(2)?.item.PlaylistItemId).toBe('item3');
        expect(queue.getNextItemInfo(3)).toBeNull();
    });

    it('goes back to the start after the last one when repeating all', () => {
        const queue = queueOf(3);
        queue.setRepeatMode('RepeatAll');
        expect(queue.getNextItemInfo(2)?.index).toBe(0);
    });
});
