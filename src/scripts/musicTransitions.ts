/**
 * How one song goes into the next, chosen in the playback settings (kept in this browser):
 *  - gapless (the default): the next song sounds the instant this one ends, without a silence;
 *  - smooth: this one fades out while the next fades in (a few seconds), except between songs of the same album,
 *    which keep their exact transitions (live and concept albums);
 *  - none: as before, the next song starts once it is loaded.
 * The DJ of the music player has its own mix, apart from this.
 */

export type TransitionMode = 'gapless' | 'smooth' | 'none';

export interface Transitions {
    mode: TransitionMode;
    /** How long the smooth transition takes. */
    seconds: number;
}

export const TRANSITION_SECONDS = [ 3, 6, 9, 12 ];

const KEY = 'cosmic-music-transitions';
const DEFAULT: Transitions = { mode: 'gapless', seconds: 6 };

export const getTransitions = (): Transitions => {
    try {
        const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Transitions> | null;
        const mode = saved?.mode && [ 'gapless', 'smooth', 'none' ].includes(saved.mode) ? saved.mode : DEFAULT.mode;
        const seconds = TRANSITION_SECONDS.includes(Number(saved?.seconds)) ? Number(saved?.seconds) : DEFAULT.seconds;
        return { mode, seconds };
    } catch {
        return DEFAULT;
    }
};

export const setTransitions = (value: Transitions) => {
    try {
        localStorage.setItem(KEY, JSON.stringify(value));
    } catch {
        // storage blocked: the default is used
    }
};

interface Song {
    AlbumId?: string | null;
}

/** Whether two songs that follow each other are of the same album (their transition is kept as it is). */
export const sameAlbum = (a: Song | null | undefined, b: Song | null | undefined) => !!a?.AlbumId && a.AlbumId === b?.AlbumId;

/** Whether this song fades into the next one (smooth transitions, not between songs of one album). */
export const fadesInto = (transitions: Transitions, song: Song | null | undefined, next: Song | null | undefined) =>
    transitions.mode === 'smooth' && !!next && !sameAlbum(song, next);

/** Whether the next song is made to sound the instant this one ends (all but "none"). */
export const playsWithoutGap = (transitions: Transitions) => transitions.mode !== 'none';

export type NormalizationMode = 'TrackGain' | 'AlbumGain' | 'Off';

/**
 * The level of a song with the setting "Auto": by album when it is listened to with its album (the song before or
 * after it in the queue is of the same album), so the quiet and loud songs of an album keep their difference; by song
 * in mixes, radios and playlists, so all of them sound alike. Any other setting is used as it is.
 */
export const normalizationFor = (setting: string, queue: Song[], index: number): NormalizationMode => {
    if (setting === 'TrackGain' || setting === 'AlbumGain' || setting === 'Off') return setting;
    const song = queue[index];
    return sameAlbum(song, queue[index - 1]) || sameAlbum(song, queue[index + 1]) ? 'AlbumGain' : 'TrackGain';
};
