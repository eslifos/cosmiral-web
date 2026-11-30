/**
 * "I don't like it" of a song: a low rating of the user, which the server keeps out of their radios, mixes and smart
 * lists. It also stops being a favorite, and if it is playing, the next song comes.
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

import { playbackManager } from 'components/playback/playbackmanager';
import toast from 'components/toast/toast';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import globalize from 'lib/globalize';

// What was chosen in this session: the item a screen holds is not read again from the server
const chosen = new Map<string, boolean>();

export const isDisliked = (item: BaseItemDto) => (item.Id && chosen.has(item.Id) ? !!chosen.get(item.Id) : item.UserData?.Likes === false);

export const canDislike = (item: BaseItemDto) => item.Type === 'Audio' && !!item.Id && !!item.ServerId;

interface Player {
    getCurrentPlayer: () => unknown;
    currentItem: (player: unknown) => BaseItemDto | null;
    nextTrack: (player?: unknown) => void;
}

const player = playbackManager as unknown as Player;

/** Marks or unmarks a song; with the mark, a song that is playing goes on to the next one. */
export const setDisliked = async (item: BaseItemDto, on: boolean) => {
    if (!item.Id || !item.ServerId) return false;
    const apiClient = ServerConnections.getApiClient(item.ServerId);
    if (!apiClient) return false;
    const userId = apiClient.getCurrentUserId();
    try {
        if (on) {
            await apiClient.updateUserItemRating(userId, item.Id, false);
            if (item.UserData?.IsFavorite) await apiClient.updateFavoriteStatus(userId, item.Id, false);
        } else {
            await apiClient.clearUserItemRating(userId, item.Id);
        }
    } catch {
        toast(globalize.translate('DislikeFailed'));
        return false;
    }
    chosen.set(item.Id, on);
    toast(globalize.translate(on ? 'DislikeDone' : 'DislikeUndone', item.Name ?? ''));
    // At the end of the queue there is no next song: it simply goes on
    const current = player.getCurrentPlayer();
    if (on && current && player.currentItem(current)?.Id === item.Id) player.nextTrack(current);
    return true;
};
