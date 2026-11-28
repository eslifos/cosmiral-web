/** What a voice request of the Assistant asked for (what it understood), or any kind. */
export type VoiceKind = 'any' | 'artist' | 'album' | 'song' | 'genre' | 'playlist';

const VOICE_KINDS: VoiceKind[] = [ 'any', 'artist', 'album', 'song', 'genre', 'playlist' ];

export type TvLink =
    | { action: 'play' | 'details', id: string }
    | { action: 'search', kind: VoiceKind, query: string };

/**
 * A link of the TV app into its action: "play/<id>" or "details/<id>" (the Android TV home screen), or
 * "search/<kind>/<words>" (a voice request of the Assistant, the words URL encoded); null otherwise.
 */
export const parseTvLink = (link: string | null): TvLink | null => {
    const item = /^(play|details)\/([0-9a-f-]{32,36})$/i.exec(link ?? '');
    if (item) return { action: item[1].toLowerCase() as 'play' | 'details', id: item[2] };
    const voice = /^search\/([a-z]+)\/(.*)$/.exec(link ?? '');
    if (!voice || !VOICE_KINDS.includes(voice[1] as VoiceKind)) return null;
    try {
        return { action: 'search', kind: voice[1] as VoiceKind, query: decodeURIComponent(voice[2]).trim() };
    } catch {
        return null;
    }
};
