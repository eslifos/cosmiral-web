import React, { type FC, useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import DnsIcon from '@mui/icons-material/Dns';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import WifiIcon from '@mui/icons-material/Wifi';
import { useNavigate } from 'react-router-dom';

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import { useCustomLogo } from 'utils/customLogo';

import { ServerConnections } from 'lib/jellyfin-apiclient';
import Dashboard from 'utils/dashboard';
import WizardBackground from 'apps/wizard/components/WizardBackground';
import globalize from 'lib/globalize';
import { useGoTo } from 'hooks/useHandlers';
import { ambientAnimation } from 'utils/reducedMotion';
import { TEXT_TERTIARY } from 'themes/cosmic/textColors';

interface Server {
    Id: string;
    Name: string;
    ManualAddress?: string;
    LocalAddress?: string;
    RemoteAddress?: string;
    DateLastAccessed?: number;
}

/** The address of a saved server, the one it was added with first. */
const serverUrl = (s: Server) => s.ManualAddress || s.LocalAddress || s.RemoteAddress || '';

interface ServerCardProps {
    server: Server;
    connecting: boolean;
    onConnect: (server: Server) => void;
    onMenu: (anchor: HTMLElement, server: Server) => void;
}

/** A saved server: press it to connect, or open its menu. */
const ServerCard: FC<ServerCardProps> = ({ server, connecting, onConnect, onMenu }) => {
    const connect = useCallback(() => onConnect(server), [ onConnect, server ]);
    const menu = useCallback((e: React.MouseEvent<HTMLElement>) => onMenu(e.currentTarget, server), [ onMenu, server ]);
    return (
        <Card sx={{
            background: 'rgba(10,12,22,0.80)', backdropFilter: 'blur(20px)',
            border: '1px solid rgba(0,164,220,0.2)', borderRadius: 3,
            transition: 'all 0.2s',
            '&:hover': { borderColor: 'rgba(0,164,220,0.5)', boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }
        }}>
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <CardActionArea onClick={connect} disabled={connecting} sx={{ flex: 1, p: 0 }}>
                    <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <WifiIcon sx={{ color: '#00a4dc', flexShrink: 0 }} />
                        <Box sx={{ flex: 1, overflow: 'hidden' }}>
                            <Typography sx={{ fontWeight: 600, color: '#fff' }} noWrap>
                                {server.Name}
                            </Typography>
                            <Typography sx={{ fontSize: '0.75rem', color: TEXT_TERTIARY }} noWrap>
                                {serverUrl(server)}
                            </Typography>
                        </Box>
                        {connecting && <CircularProgress size={20} sx={{ color: '#00a4dc' }} />}
                    </CardContent>
                </CardActionArea>
                <IconButton aria-label={globalize.translate('ButtonMore')} onClick={menu} sx={{ color: TEXT_TERTIARY, mr: 1, '&:hover': { color: '#00a4dc' } }}>
                    <MoreVertIcon />
                </IconButton>
            </Box>
        </Card>
    );
};

const SelectServerPage = () => {
    const { bannerUrl: bannerLight } = useCustomLogo();
    const navigate = useNavigate();
    const [ servers, setServers ] = useState<Server[]>([]);
    const [ loading, setLoading ] = useState(true);
    const [ connecting, setConnecting ] = useState<string | null>(null);
    const [ menuAnchor, setMenuAnchor ] = useState<null | HTMLElement>(null);
    const [ menuServer, setMenuServer ] = useState<Server | null>(null);

    useEffect(() => {
        ServerConnections.getAvailableServers()
            .then((result: Server[]) => setServers(result ?? []))
            .catch(() => setServers([]))
            .finally(() => setLoading(false));
    }, []);

    const [ error, setError ] = useState('');

    const connectToServer = useCallback(async (server: Server) => {
        setConnecting(server.Id);
        setError('');
        try {
            const result = await ServerConnections.connectToServer(server);
            switch (result.State) {
                case 'SignedIn':
                    Dashboard.onServerChanged(result.User?.Id, result.AccessToken, result.ApiClient);
                    navigate('/home');
                    break;
                case 'ServerSignIn':
                    navigate(`/login?serverid=${result.ApiClient.serverId()}`);
                    break;
                default:
                    break;
            }
        } catch (err) {
            console.error('[SelectServer] could not connect', err);
            setError(globalize.translate('MessageUnableToConnectToServer'));
        } finally {
            setConnecting(null);
        }
    }, [ navigate ]);

    const deleteServer = useCallback(async (server: Server) => {
        setMenuAnchor(null);
        await ServerConnections.deleteServer(server.Id);
        setServers(prev => prev.filter(s => s.Id !== server.Id));
    }, []);

    const connect = useCallback((server: Server) => {
        connectToServer(server).catch(err => console.error('[SelectServer] could not connect', err));
    }, [ connectToServer ]);
    const openMenu = useCallback((anchor: HTMLElement, server: Server) => {
        setMenuAnchor(anchor);
        setMenuServer(server);
    }, []);
    const closeMenu = useCallback(() => setMenuAnchor(null), []);
    const deleteChosen = useCallback(() => {
        if (!menuServer) return;
        deleteServer(menuServer).catch(err => console.error('[SelectServer] could not delete the server', err));
    }, [ deleteServer, menuServer ]);
    const addServer = useGoTo('/addserver');

    return (
        <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', p: 2 }}>
            <WizardBackground />

            <Box sx={{
                width: 220, height: 56, mb: 2.5, zIndex: 2, position: 'relative',
                backgroundImage: `url(${bannerLight as string})`,
                backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center',
                ...ambientAnimation('jf-logo-glow 3s ease-in-out infinite, jf-float-logo 4s ease-in-out infinite')
            }} />

            <Box sx={{ width: '100%', maxWidth: 560, zIndex: 2, position: 'relative' }}>
                <Typography variant='h5' sx={{ fontWeight: 700, mb: 3, textAlign: 'center', background: 'linear-gradient(135deg, #fff 30%, #00a4dc 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>
                    {globalize.translate('SelectServer')}
                </Typography>

                {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}

                {loading && (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                        <CircularProgress sx={{ color: '#00a4dc' }} />
                    </Box>
                )}
                {!loading && servers.length === 0 && (
                    <Box sx={{ textAlign: 'center', py: 4, color: TEXT_TERTIARY }}>
                        <DnsIcon sx={{ fontSize: '3rem', mb: 1, opacity: 0.4 }} />
                        <Typography>{globalize.translate('HeaderNoServers')}</Typography>
                    </Box>
                )}
                {!loading && servers.length > 0 && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 2 }}>
                        {servers.map(server => (
                            <ServerCard key={server.Id} server={server} connecting={connecting === server.Id} onConnect={connect} onMenu={openMenu} />
                        ))}
                    </Box>
                )}

                <Button
                    onClick={addServer}
                    startIcon={<AddIcon />}
                    fullWidth
                    sx={{
                        mt: 1, border: '1.5px dashed rgba(0,164,220,0.4)', borderRadius: 3, py: 1.5,
                        color: 'rgba(255,255,255,0.6)',
                        '&:hover': { borderColor: '#00a4dc', borderStyle: 'solid', color: '#00a4dc', bgcolor: 'rgba(0,164,220,0.08)' }
                    }}
                >
                    {globalize.translate('ButtonAddServer')}
                </Button>
            </Box>

            <Menu
                anchorEl={menuAnchor}
                open={Boolean(menuAnchor)}
                onClose={closeMenu}
                PaperProps={{ sx: { background: 'rgba(13,14,30,0.95)', backdropFilter: 'blur(20px)', border: '1px solid rgba(0,164,220,0.2)', borderRadius: 2 } }}
            >
                <MenuItem onClick={deleteChosen} sx={{ color: '#ef5350', gap: 1 }}>
                    <DeleteIcon fontSize='small' /> {globalize.translate('ButtonDeleteServer')}
                </MenuItem>
            </Menu>
        </Box>
    );
};

export default SelectServerPage;
