/**
 * Music, "Albums" tab: quick filters by kind of release (Albums / Singles & EPs / Compilations / Live / All). It
 * opens on the albums: the singles of a library are thousands and buried them.
 */
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import React, { type FC, type SetStateAction, useCallback } from 'react';

import globalize from 'lib/globalize';
import type { LibraryViewSettings } from 'types/library';
import { ALBUMS_FILTERS, type AlbumsFilter, DEFAULT_ALBUMS_FILTER } from 'utils/releaseType';

import { MIN_TOUCH_PX } from 'apps/modern/components/touchTarget';

interface AlbumsFilterChipsProps {
    libraryViewSettings: LibraryViewSettings;
    setLibraryViewSettings: (action: SetStateAction<LibraryViewSettings>) => void;
}

const AlbumsFilterChip: FC<{ id: AlbumsFilter; label: string; selected: boolean; onSelect: (id: AlbumsFilter) => void }> = ({
    id, label, selected, onSelect
}) => {
    const onClick = useCallback(() => onSelect(id), [ id, onSelect ]);
    return (
        <Chip
            label={globalize.translate(label)}
            color={selected ? 'primary' : 'default'}
            variant={selected ? 'filled' : 'outlined'}
            aria-pressed={selected}
            onClick={onClick}
            sx={{ minHeight: { xs: MIN_TOUCH_PX, sm: 36 }, borderRadius: '999px', fontWeight: 700, flexShrink: 0 }}
        />
    );
};

const AlbumsFilterChips: FC<AlbumsFilterChipsProps> = ({ libraryViewSettings, setLibraryViewSettings }) => {
    const current = libraryViewSettings.AlbumsFilter ?? DEFAULT_ALBUMS_FILTER;

    // Another kind starts from the top of the list
    const onSelect = useCallback((id: AlbumsFilter) => setLibraryViewSettings(prev => ({
        ...prev,
        AlbumsFilter: id,
        StartIndex: 0
    })), [ setLibraryViewSettings ]);

    return (
        <Box
            role='group'
            aria-label={globalize.translate('ReleaseFilter')}
            sx={{
                display: 'flex',
                gap: 1,
                flexBasis: '100%',
                // On a phone they scroll sideways instead of taking several lines
                overflowX: 'auto',
                scrollbarWidth: 'none',
                // Room for the focus ring (the scrolling box clips what goes out of it); no negative margin, which
                // on TV hides the first chip under the side menu
                p: 0.75,
                // A focused card grows: it does not cover the chips
                mb: { xs: 0.5, md: 1.5 }
            }}
        >
            {ALBUMS_FILTERS.map(filter => (
                <AlbumsFilterChip
                    key={filter.id}
                    id={filter.id}
                    label={filter.label}
                    selected={filter.id === current}
                    onSelect={onSelect}
                />
            ))}
        </Box>
    );
};

export default AlbumsFilterChips;
