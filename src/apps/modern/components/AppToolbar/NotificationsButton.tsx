import React, { useCallback, useEffect, useRef, useState } from 'react';
import NotificationsRounded from '@mui/icons-material/NotificationsRounded';
import FiberNewRounded from '@mui/icons-material/FiberNewRounded';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import DevicesRounded from '@mui/icons-material/DevicesRounded';
import SystemUpdateAltRounded from '@mui/icons-material/SystemUpdateAltRounded';
import Badge from '@mui/material/Badge';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Popover from '@mui/material/Popover';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import formatDistanceToNow from 'date-fns/formatDistanceToNow';
import { useNavigate } from 'react-router-dom';

import toast from 'components/toast/toast';
import globalize from 'lib/globalize';
import { getLocale } from 'utils/dateFnsLocale';

import { useMarkNotificationsRead, useNotifications } from '../../features/notifications/api';
import {
    arrivedSince,
    maxId,
    notificationDetail,
    notificationLink,
    notificationTitle,
    type CosmiralNotification
} from '../../features/notifications/format';
import { glassPaperSx, popoverPlacement } from './menus/menuStyles';

export const ID = 'app-notifications-menu';

const translate = (key: string, ...args: (string | number)[]) => globalize.translate(key, ...args);

const icon = (n: CosmiralNotification) => {
    switch (n.Type) {
        case 'FirstLogin': return <PersonAddAlt1Rounded />;
        case 'NewDevice': return <DevicesRounded />;
        case 'NewVersion': return <SystemUpdateAltRounded />;
        default: return <FiberNewRounded />;
    }
};

const ago = (date: string) => {
    try {
        return formatDistanceToNow(new Date(date), { addSuffix: true, locale: getLocale() });
    } catch {
        return '';
    }
};

interface NotificationRowProps {
    notification: CosmiralNotification;
    onPick: (n: CosmiralNotification) => void;
}

const NotificationRow = ({ notification: n, onPick }: NotificationRowProps) => {
    const onClick = useCallback(() => onPick(n), [ n, onPick ]);
    const detail = notificationDetail(n, translate);
    return (
        <ListItemButton
            onClick={onClick}
            sx={n.Unread ? { background: 'rgba(0,164,220,0.08)' } : undefined}
        >
            <ListItemIcon sx={n.Unread ? { color: '#22d3ee !important' } : undefined}>{icon(n)}</ListItemIcon>
            <ListItemText
                primary={notificationTitle(n, translate)}
                secondary={[ detail, ago(n.Date) ].filter(Boolean).join(' · ')}
            />
        </ListItemButton>
    );
};

/** The bell of the notification center: how many are new, the list, and a brief notice when one arrives. */
const NotificationsButton = () => {
    const { data: feed } = useNotifications();
    const markRead = useMarkNotificationsRead();
    const navigate = useNavigate();
    const [ anchorEl, setAnchorEl ] = useState<null | HTMLElement>(null);
    const lastSeen = useRef<number | null>(null);

    // A brief notice for what arrives while the page is open (not for what was there before)
    useEffect(() => {
        if (!feed) return;
        const arrived = arrivedSince(lastSeen.current, feed);
        lastSeen.current = Math.max(lastSeen.current ?? 0, maxId(feed));
        if (arrived.length === 1) toast(notificationTitle(arrived[0], translate));
        else if (arrived.length > 1) toast(globalize.translate('NtfSeveral', arrived.length));
    }, [ feed ]);

    const onOpen = useCallback((event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
        if (feed?.UnreadCount) markRead.mutate();
    }, [ feed?.UnreadCount, markRead ]);

    const onClose = useCallback(() => setAnchorEl(null), []);

    const onPick = useCallback((n: CosmiralNotification) => {
        const link = notificationLink(n);
        setAnchorEl(null);
        if (link) navigate(link);
    }, [ navigate ]);

    // The server does not have the notification center yet
    if (feed === null || feed === undefined) return null;

    const unread = feed.UnreadCount;
    const label = unread ?
        globalize.translate('NtfButtonUnread', unread) :
        globalize.translate('NtfButton');

    return (
        <>
            <Tooltip title={label}>
                <IconButton
                    size='large'
                    aria-label={label}
                    aria-controls={ID}
                    aria-haspopup='true'
                    onClick={onOpen}
                    color='inherit'
                >
                    <Badge color='secondary' badgeContent={unread} max={99} invisible={!unread}>
                        <NotificationsRounded />
                    </Badge>
                </IconButton>
            </Tooltip>

            <Popover
                id={ID}
                open={Boolean(anchorEl)}
                anchorEl={anchorEl}
                onClose={onClose}
                {...popoverPlacement(anchorEl)}
                slotProps={{ paper: { sx: { ...glassPaperSx, width: 380, maxWidth: 'calc(100vw - 24px)', maxHeight: 480 } } }}
            >
                <Typography component='h2' sx={{ px: 2.2, pt: 1.6, pb: 0.8, fontWeight: 700, fontSize: '1rem' }}>
                    {globalize.translate('NtfButton')}
                </Typography>
                {feed.Items.length === 0 ? (
                    <Typography sx={{ px: 2.2, pb: 2, color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem' }}>
                        {globalize.translate('NtfEmpty')}
                    </Typography>
                ) : (
                    <List dense sx={{ pt: 0 }}>
                        {feed.Items.map(n => <NotificationRow key={n.Id} notification={n} onPick={onPick} />)}
                    </List>
                )}
            </Popover>
        </>
    );
};

export default NotificationsButton;
