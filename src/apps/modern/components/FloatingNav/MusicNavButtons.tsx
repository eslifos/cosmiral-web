/**
 * The phone bar while in Music, as music apps have it: Home (of the app), Radio, Search and Your music (the home of
 * the music library, with its tabs above).
 */
import IconButton from '@mui/material/IconButton';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import LibraryMusicRoundedIcon from '@mui/icons-material/LibraryMusicRounded';
import RadioRoundedIcon from '@mui/icons-material/RadioRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import React, { type FC, type ReactNode, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

import globalize from 'lib/globalize';

import { barBtnSx } from './barStyles';
import { MUSIC_TAB, type MusicPlace } from './musicPlace';

interface Props {
    place: MusicPlace;
    narrow: boolean;
    searchOpen: boolean;
    onSearch: () => void;
}

const NavButton: FC<{ label: string, active: boolean, narrow: boolean, onClick: () => void, children: ReactNode }> = ({ label, active, narrow, onClick, children }) => (
    <IconButton onClick={onClick} aria-label={label} title={label} aria-current={active ? 'page' : undefined} sx={barBtnSx(active, narrow)}>
        {children}
    </IconButton>
);

const MusicNavButtons: FC<Props> = ({ place, narrow, searchOpen, onSearch }) => {
    const navigate = useNavigate();
    const tabOf = useCallback((tab: string) => {
        if (place.libraryId) navigate(`/music?topParentId=${encodeURIComponent(place.libraryId)}&tab=${tab}`);
    }, [ navigate, place.libraryId ]);
    const goHome = useCallback(() => navigate('/home'), [ navigate ]);
    const goRadio = useCallback(() => tabOf(MUSIC_TAB.radio), [ tabOf ]);
    const goMusic = useCallback(() => tabOf(MUSIC_TAB.home), [ tabOf ]);
    const onRadio = place.tab === MUSIC_TAB.radio;
    return (
        <>
            <NavButton label={globalize.translate('Home')} active={false} narrow={narrow} onClick={goHome}><HomeRoundedIcon /></NavButton>
            {place.libraryId && <NavButton label={globalize.translate('MhRadio')} active={onRadio} narrow={narrow} onClick={goRadio}><RadioRoundedIcon /></NavButton>}
            <NavButton label={globalize.translate('Search')} active={searchOpen} narrow={narrow} onClick={onSearch}><SearchRoundedIcon /></NavButton>
            {place.libraryId && (
                <NavButton label={globalize.translate('MhYourMusic')} active={!!place.tab && !onRadio && !searchOpen} narrow={narrow} onClick={goMusic}>
                    <LibraryMusicRoundedIcon />
                </NavButton>
            )}
        </>
    );
};

export default MusicNavButtons;
