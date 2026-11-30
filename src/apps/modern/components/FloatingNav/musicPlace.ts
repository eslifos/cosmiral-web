/**
 * Whether the screen is in Music: the music library, or the page of an album, an artist, a song or a music genre
 * (the item page says so with an attribute on <html>, see markMusicPage). There the phone bar is the one of Music
 * (Home, Radio, Search, Your music) and the small player sits on it.
 */
import { useEffect, useState } from 'react';

const ATTRIBUTE = 'data-music-page';
const LAST_LIBRARY = 'jf-music-library';
/** Tabs of the music library (libraryRoutes.ts). */
export const MUSIC_TAB = { home: '1', radio: '8' } as const;

/** The item page tells whether what it shows is music. */
export const markMusicPage = (music: boolean) => {
    if (music) document.documentElement.setAttribute(ATTRIBUTE, 'true');
    else document.documentElement.removeAttribute(ATTRIBUTE);
};

const remembered = () => {
    try {
        return localStorage.getItem(LAST_LIBRARY);
    } catch {
        return null;
    }
};

const remember = (id: string) => {
    try {
        localStorage.setItem(LAST_LIBRARY, id);
    } catch {
        // Private mode: Music still works from the library itself
    }
};

const useMusicAttribute = () => {
    const [ on, setOn ] = useState(() => document.documentElement.hasAttribute(ATTRIBUTE));
    useEffect(() => {
        const read = () => setOn(document.documentElement.hasAttribute(ATTRIBUTE));
        read();

        const observer = new MutationObserver(read);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: [ ATTRIBUTE ] });
        return () => observer.disconnect();
    }, []);
    return on;
};

export interface MusicPlace {
    inMusic: boolean;
    /** The music library (its id), to go to its home and its radio. */
    libraryId: string | null;
    /** The tab of the library on screen. */
    tab: string | null;
}

export const useMusicPlace = (pathname: string, search: URLSearchParams): MusicPlace => {
    const musicPage = useMusicAttribute();
    const inLibrary = pathname === '/music';
    const id = inLibrary ? search.get('topParentId') : null;
    useEffect(() => {
        if (id) remember(id);
    }, [ id ]);
    const inMusic = inLibrary || (pathname === '/details' && musicPage);
    return {
        inMusic,
        libraryId: id ?? (inMusic ? remembered() : null),
        tab: inLibrary ? (search.get('tab') ?? MUSIC_TAB.home) : null
    };
};
