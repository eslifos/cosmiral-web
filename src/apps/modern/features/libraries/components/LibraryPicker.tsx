/**
 * The libraries of a kind, above the page, when it opened without one (a link to #/music, the Home tab or going back)
 * and the user has several: it shows the first one, and here the others.
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import React, { type FC } from 'react';
import { Link } from 'react-router-dom';

import globalize from 'lib/globalize';

/** In the state of the address: the page came without a library, so it keeps the picker after choosing one. */
export const PICK_LIBRARY = 'pickLibrary';

interface LibraryPickerProps {
    libraries: BaseItemDto[];
    libraryId: string | null;
}

const LibraryPicker: FC<LibraryPickerProps> = ({ libraries, libraryId }) => (
    <Stack
        className='libraryPicker padded-left padded-right'
        component='nav'
        aria-label={globalize.translate('HeaderLibraries')}
        direction='row'
        flexWrap='wrap'
        gap={1}
        sx={{ pt: 1, pb: 1 }}
    >
        {libraries.map(library => {
            const id = library.Id ?? '';
            const current = id === (libraryId ?? '');
            return (
                <Chip
                    key={id}
                    component={Link}
                    to={{ search: `?topParentId=${id}` }}
                    replace
                    state={{ [PICK_LIBRARY]: true }}
                    clickable
                    label={library.Name}
                    color={current ? 'primary' : 'default'}
                    aria-current={current ? 'page' : undefined}
                />
            );
        })}
    </Stack>
);

export default LibraryPicker;
