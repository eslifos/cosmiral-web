/**
 * Library health: albums that join songs of different artists without being a compilation (a folder "Greatest Hits"
 * with songs of B.O.B and of Bob Dylan). The server finds them (/LibraryHealth/MixedArtistAlbums); fixing them is
 * moving the songs to their own folders or correcting the album artist of their files.
 */
import React, { type FC, useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import AlbumIcon from '@mui/icons-material/Album';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { Link } from 'react-router-dom';

import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';

import { SectionCard } from '../../../components/cosmic';

export interface MixedArtistAlbum {
    Id: string;
    Name: string;
    Artists: string[];
    SongCount: number;
}

/** Shown at first; the rest with "Show all". */
const FIRST = 12;
const ARTISTS_SHOWN = 4;

/** "B.O.B · Bob Dylan · y 3 más" */
export const artistsLine = (artists: string[]) => {
    const shown = artists.slice(0, ARTISTS_SHOWN).join(' · ');
    const more = artists.length - ARTISTS_SHOWN;
    return more > 0 ? `${shown} ${globalize.translate('HlthMixedMore', more)}` : shown;
};

export const MIXED_ALBUMS_KEY = [ 'LibraryHealth', 'MixedArtistAlbums' ];

export const useMixedArtistAlbums = () => {
    const { api } = useApi();
    return useQuery({
        queryKey: MIXED_ALBUMS_KEY,
        queryFn: async ({ signal }) => (await api!.axiosInstance.get<MixedArtistAlbum[]>(`${api!.basePath}/LibraryHealth/MixedArtistAlbums`, {
            headers: { Authorization: api!.authorizationHeader },
            signal
        })).data,
        enabled: !!api,
        staleTime: 5 * 60 * 1000
    });
};

const MixedArtistAlbumsCard: FC = () => {
    const { data, isPending, isError, refetch } = useMixedArtistAlbums();
    const [ all, setAll ] = useState(false);
    const albums = data ?? [];
    const shown = all ? albums : albums.slice(0, FIRST);
    const onRetry = useCallback(() => {
        refetch().catch(() => undefined);
    }, [ refetch ]);
    const onToggleAll = useCallback(() => setAll(v => !v), []);

    let body: React.ReactNode;
    if (isPending) {
        body = (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }} role='status'>
                <CircularProgress size={18} />
                <Typography sx={{ fontSize: '0.85rem' }}>{globalize.translate('HlthMixedChecking')}</Typography>
            </Box>
        );
    } else if (isError) {
        body = (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }} role='alert'>
                <Typography sx={{ fontSize: '0.85rem' }}>{globalize.translate('HlthMixedFailed')}</Typography>
                <Button size='small' variant='outlined' onClick={onRetry}>{globalize.translate('Retry')}</Button>
            </Box>
        );
    } else if (!albums.length) {
        body = (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: '#66bb6a' }}>
                <CheckCircleIcon fontSize='small' />
                <Typography sx={{ fontSize: '0.88rem', color: 'inherit' }}>{globalize.translate('HlthMixedNone')}</Typography>
            </Box>
        );
    } else {
        body = (
            <Stack spacing={1}>
                <Typography sx={{ fontSize: '0.85rem', fontWeight: 700 }}>{globalize.translate('HlthMixedCount', albums.length)}</Typography>
                <Box component='ul' sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: 1 }}>
                    {shown.map(a => (
                        <Box component='li' key={a.Id}>
                            <Box
                                component={Link}
                                to={`/details?id=${a.Id}`}
                                sx={{
                                    display: 'block', p: 1.5, borderRadius: '12px', color: 'inherit', textDecoration: 'none',
                                    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                                    '&:hover, &:focus-visible': { background: 'rgba(255,255,255,0.08)', outline: '2px solid #ab47bc', outlineOffset: '1px' }
                                }}
                            >
                                <Typography sx={{ fontSize: '0.9rem', fontWeight: 700 }} noWrap>{a.Name}</Typography>
                                <Typography sx={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.72)' }}>{artistsLine(a.Artists)}</Typography>
                                <Typography sx={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.55)' }}>{globalize.translate('HlthMixedSongs', a.SongCount)}</Typography>
                            </Box>
                        </Box>
                    ))}
                </Box>
                {albums.length > FIRST && (
                    <Box>
                        <Button size='small' onClick={onToggleAll}>
                            {globalize.translate(all ? 'HlthMixedFewer' : 'HlthMixedAll', albums.length)}
                        </Button>
                    </Box>
                )}
                <Typography sx={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.6)', lineHeight: 1.5 }}>{globalize.translate('HlthMixedFix')}</Typography>
            </Stack>
        );
    }

    return (
        <Box sx={{ mt: 2.5 }}>
            <SectionCard title={globalize.translate('HlthMixedTitle')} icon={<AlbumIcon />} accentColor='#ab47bc' description={globalize.translate('HlthMixedHelp')}>
                {body}
            </SectionCard>
        </Box>
    );
};

export default MixedArtistAlbumsCard;
