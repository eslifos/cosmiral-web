import React, { type FormEvent, type MouseEvent, useCallback, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardActionArea from '@mui/material/CardActionArea';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import DeleteIcon from '@mui/icons-material/Delete';
import MovieIcon from '@mui/icons-material/Movie';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import TvIcon from '@mui/icons-material/Tv';
import BookIcon from '@mui/icons-material/Book';
import PhotoIcon from '@mui/icons-material/Photo';
import FolderIcon from '@mui/icons-material/Folder';

import globalize from 'lib/globalize';

import { useVirtualFolders, useAddVirtualFolder, useDeleteVirtualFolder } from '../api/useVirtualFolders';
import { useGoTo, useSetTo, useTargetValue } from 'hooks/useHandlers';

import WizardLayout from '../components/WizardLayout';
import { TEXT_TERTIARY } from 'themes/cosmic/textColors';

/** The value goes to the server; the label key is translated when shown (the language can change). */
const COLLECTION_TYPES = [
    { value: 'movies', labelKey: 'Movies', icon: <MovieIcon /> },
    { value: 'tvshows', labelKey: 'Series', icon: <TvIcon /> },
    { value: 'music', labelKey: 'TabMusic', icon: <MusicNoteIcon /> },
    { value: 'books', labelKey: 'Books', icon: <BookIcon /> },
    { value: 'homevideos', labelKey: 'HomeVideosPhotos', icon: <PhotoIcon /> },
    { value: 'mixed', labelKey: 'MixedMoviesShows', icon: <FolderIcon /> }
];

/** Only an example of how a folder path looks. */
const PATH_EXAMPLE = '/media/movies';

const getIcon = (type?: string) => {
    const found = COLLECTION_TYPES.find(t => t.value === type);
    return found?.icon ?? <FolderIcon />;
};

const WizardLibraryPage = () => {
    const { data: folders = [], isPending } = useVirtualFolders();
    const { mutateAsync: addFolder, isPending: adding } = useAddVirtualFolder();
    const { mutateAsync: deleteFolder } = useDeleteVirtualFolder();

    const [ open, setOpen ] = useState(false);
    const [ name, setName ] = useState('');
    const [ type, setType ] = useState('movies');
    const [ path, setPath ] = useState('');

    const handleAdd = useCallback(async (e: FormEvent) => {
        e.preventDefault();
        await addFolder({ name, collectionType: type, paths: path ? [ path ] : [] });
        setOpen(false);
        setName('');
        setType('movies');
        setPath('');
    }, [ addFolder, name, path, type ]);
    const onDelete = useCallback((e: MouseEvent<HTMLButtonElement>) => {
        deleteFolder(e.currentTarget.dataset.name ?? '')
            .catch(err => console.error('[WizardLibraryPage] could not delete the library', err));
    }, [ deleteFolder ]);
    const openDialog = useSetTo(setOpen, true);
    const closeDialog = useSetTo(setOpen, false);
    const onType = useTargetValue(setType);
    const onName = useTargetValue(setName);
    const onPath = useTargetValue(setPath);
    const goBack = useGoTo('/wizard/user');
    const goNext = useGoTo('/wizard/settings');

    return (
        <WizardLayout maxWidth={860}>
            {/* Header */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                <Typography
                    variant='h5'
                    sx={{
                        fontWeight: 700,
                        background: 'linear-gradient(135deg, #fff 30%, #00a4dc 100%)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        backgroundClip: 'text'
                    }}
                >
                    {globalize.translate('HeaderSetupLibrary')}
                </Typography>
                <Button variant='text'
                    href='https://jellyfin.org/docs/general/server/libraries'
                    target='_blank'
                    rel='noopener noreferrer'
                    size='small'
                    sx={{
                        color: 'rgba(255,255,255,0.6)',
                        border: '1px solid rgba(255,255,255,0.13)',
                        borderRadius: 2,
                        fontSize: '0.78rem',
                        '&:hover': { borderColor: 'rgba(0,164,220,0.4)', color: '#00a4dc', bgcolor: 'rgba(0,164,220,0.08)' }
                    }}
                >
                    {globalize.translate('Help')}
                </Button>
            </Box>

            {/* Grid de tarjetas */}
            {isPending ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                    <CircularProgress sx={{ color: '#00a4dc' }} />
                </Box>
            ) : (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 3 }}>
                    {/* Tarjetas de bibliotecas existentes */}
                    {folders.map(folder => (
                        <Card
                            key={folder.ItemId}
                            sx={{
                                width: 180,
                                background: 'rgba(10,14,28,0.75)',
                                border: '1px solid rgba(0,164,220,0.25)',
                                borderRadius: 3,
                                backdropFilter: 'blur(12px)',
                                transition: 'transform 0.2s, box-shadow 0.2s',
                                '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 12px 32px rgba(0,0,0,0.5), 0 0 0 1px rgba(0,164,220,0.5)' }
                            }}
                        >
                            <Box sx={{
                                height: 100,
                                background: 'linear-gradient(135deg, rgba(0,60,90,0.9), rgba(80,0,110,0.7))',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '2.5rem',
                                color: 'rgba(255,255,255,0.9)',
                                filter: 'drop-shadow(0 2px 8px rgba(0,164,220,0.4))'
                            }}>
                                {getIcon(folder.CollectionType)}
                            </Box>
                            <CardContent sx={{ p: 1.5, textAlign: 'center', background: 'rgba(8,10,22,0.85)', borderTop: '1px solid rgba(0,164,220,0.12)', '&:last-child': { pb: 1.5 } }}>
                                <Typography sx={{ fontSize: '0.85rem', fontWeight: 700, color: '#fff', mb: 0.25 }} noWrap>
                                    {folder.Name}
                                </Typography>
                                <Typography sx={{ fontSize: '0.7rem', color: TEXT_TERTIARY }} noWrap>
                                    {folder.Locations?.[0] ?? ''}
                                </Typography>
                                <IconButton
                                    size='small'
                                    aria-label={globalize.translate('Delete')}
                                    title={globalize.translate('Delete')}
                                    data-name={folder.Name ?? ''}
                                    onClick={onDelete}
                                    sx={{ color: TEXT_TERTIARY, mt: 0.5, '&:hover': { color: '#ef5350' } }}
                                >
                                    <DeleteIcon fontSize='small' />
                                </IconButton>
                            </CardContent>
                        </Card>
                    ))}

                    {/* Add button */}
                    <Card
                        sx={{
                            width: 180,
                            background: 'transparent',
                            border: '1.5px dashed rgba(0,164,220,0.45)',
                            borderRadius: 3,
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            '&:hover': { background: 'rgba(0,164,220,0.08)', borderColor: '#00a4dc', borderStyle: 'solid', boxShadow: '0 0 20px rgba(0,164,220,0.2)' }
                        }}
                    >
                        <CardActionArea
                            onClick={openDialog}
                            sx={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, py: 3 }}
                        >
                            <AddCircleOutlineIcon sx={{ color: '#00a4dc', fontSize: '2rem' }} />
                            <Typography sx={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.82rem', fontWeight: 500, textAlign: 'center', px: 1 }}>
                                {globalize.translate('ButtonAddMediaLibrary')}
                            </Typography>
                        </CardActionArea>
                    </Card>
                </Box>
            )}

            {/* Navigation */}
            <Box className='wizardNav' sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Button variant='text'
                    onClick={goBack}
                    startIcon={<ArrowBackIcon />}
                    sx={{ color: 'rgba(255,255,255,0.6)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 2, '&:hover': { borderColor: 'rgba(0,164,220,0.35)', color: '#00a4dc', bgcolor: 'rgba(0,164,220,0.08)' } }}
                >
                    {globalize.translate('Previous')}
                </Button>
                <Button
                    onClick={goNext}
                    variant='contained'
                    endIcon={<ArrowForwardIcon />}
                    sx={{ background: 'linear-gradient(135deg, #00a4dc, #0077b6)', borderRadius: 2, px: 3, fontWeight: 600, '&:hover': { background: 'linear-gradient(135deg, #00b8f0, #0090d0)', transform: 'translateY(-2px)', boxShadow: '0 8px 24px rgba(0,164,220,0.45)' } }}
                >
                    {globalize.translate('Next')}
                </Button>
            </Box>

            {/* Dialog to add a library */}
            <Dialog
                className='wizardTouch'
                open={open}
                onClose={closeDialog}
                maxWidth='sm'
                fullWidth
                PaperProps={{
                    sx: {
                        background: 'rgba(8,8,18,0.9)',
                        backdropFilter: 'blur(28px)',
                        border: '1px solid rgba(0,164,220,0.2)',
                        borderRadius: 3,
                        '&::before': { content: '""', position: 'absolute', top: 0, left: '2rem', right: '2rem', height: '2px', background: 'linear-gradient(90deg, transparent, #00a4dc 40%, #aa5cc3 60%, transparent)' }
                    }
                }}
            >
                <DialogTitle sx={{ bgcolor: 'rgba(0,0,0,0.25)', borderBottom: '1px solid rgba(0,164,220,0.12)', fontWeight: 700, background: 'linear-gradient(135deg, #fff 30%, #00a4dc 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>
                    {globalize.translate('ButtonAddMediaLibrary')}
                </DialogTitle>
                <DialogContent sx={{ pt: 3 }}>
                    <Box component='form' id='add-library-form' onSubmit={handleAdd}>
                        <TextField
                            select
                            label={globalize.translate('LabelContentType')}
                            value={type}
                            onChange={onType}
                            fullWidth
                            variant='filled'
                            sx={{ mb: 2 }}
                        >
                            {COLLECTION_TYPES.map(t => (
                                <MenuItem key={t.value} value={t.value}>{globalize.translate(t.labelKey)}</MenuItem>
                            ))}
                        </TextField>
                        <TextField
                            label={globalize.translate('LabelDisplayName')}
                            value={name}
                            onChange={onName}
                            required
                            fullWidth
                            variant='filled'
                            sx={{ mb: 2 }}
                        />
                        <TextField
                            label={globalize.translate('LabelFolder')}
                            value={path}
                            onChange={onPath}
                            fullWidth
                            variant='filled'
                            helperText={globalize.translate('LabelFolderPathExample', PATH_EXAMPLE)}
                        />
                    </Box>
                </DialogContent>
                <DialogActions sx={{ background: 'rgba(0,0,0,0.2)', borderTop: '1px solid rgba(0,164,220,0.1)', p: 2 }}>
                    <Button variant='text' onClick={closeDialog} sx={{ color: 'rgba(255,255,255,0.6)' }}>{globalize.translate('ButtonCancel')}</Button>
                    <Button
                        type='submit'
                        form='add-library-form'
                        variant='contained'
                        disabled={adding}
                        endIcon={adding ? <CircularProgress size={14} color='inherit' /> : null}
                        sx={{ background: 'linear-gradient(135deg, #00a4dc, #0077b6)', borderRadius: 2, px: 3, fontWeight: 600 }}
                    >
                        {globalize.translate('ButtonOk')}
                    </Button>
                </DialogActions>
            </Dialog>
        </WizardLayout>
    );
};

export default WizardLibraryPage;
