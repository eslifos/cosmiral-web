/**
 * A row of the home screen with what the user is in the middle of ("Continue watching", "Next up", "Continue reading",
 * "Continue listening"), with a menu on each card ("⋮", right click or a long press):
 *  - open the series, the album or the details (on TV the card plays; elsewhere its name opens them too);
 *  - mark it as watched, listened or read, and (except "Next up", already not watched) as not watched;
 *  - remove it from the row: its position goes back to 0, or in "Next up" that episode is hidden until another of the
 *    series is watched.
 * Each action takes the card out at once and offers to undo it; the row is read again after.
 */
import type { Api } from '@jellyfin/sdk';
import { getUserDataApi } from '@jellyfin/sdk/lib/utils/api/user-data-api';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import RemoveCircleOutlineRoundedIcon from '@mui/icons-material/RemoveCircleOutlineRounded';
import Button from '@mui/material/Button';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import React, { type FC, useCallback, useMemo, useState } from 'react';

import { appRouter } from 'components/router/appRouter';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import { queryClient } from 'utils/query/queryClient';

import { cardDetails, type ProgressCard, Row, Wide } from './parts';

/** How long the notice (and its undo) stays. */
const NOTICE_MS = 7000;

/** Which row it is: what its menu offers and how it is said. */
export type ProgressKind = 'resume' | 'nextup' | 'reading' | 'listening';

type Action = 'removed' | 'played' | 'unplayed';

interface Notice {
    card: ProgressCard;
    action: Action | 'failed';
}

interface ContinueRowProps {
    id?: string;
    kind?: ProgressKind;
    api: Api;
    cards: ProgressCard[];
    title: string;
    accent?: string;
    serverId?: string;
}

/** The words of each row: watched, listened or read. */
const WORDS: Record<ProgressKind, { mark: string, marked: string, unmark: string, unmarked: string }> = {
    resume: { mark: 'QhMarkWatched', marked: 'QhMarkedWatched', unmark: 'QhMarkUnwatched', unmarked: 'QhMarkedUnwatched' },
    nextup: { mark: 'QhMarkWatched', marked: 'QhMarkedWatched', unmark: 'QhMarkUnwatched', unmarked: 'QhMarkedUnwatched' },
    reading: { mark: 'QhMarkRead', marked: 'QhMarkedRead', unmark: 'QhMarkUnread', unmarked: 'QhMarkedUnread' },
    listening: { mark: 'QhMarkListened', marked: 'QhMarkedListened', unmark: 'QhMarkUnlistened', unmarked: 'QhMarkedUnlistened' }
};

/** What the name of a card opens, as the menu says it. */
const goLabel = (card: ProgressCard) => {
    if (card.Type === 'Episode' && card.SeriesId) return 'QhGoSeries';
    if (card.Type === 'Audio' && card.AlbumId) return 'QhGoAlbum';
    return 'QhGoDetails';
};

const ContinueRow: FC<ContinueRowProps> = ({ id, kind = 'resume', api, cards, title, accent, serverId }) => {
    const { user } = useApi();
    const userId = user?.Id;
    const words = WORDS[kind];
    const [ hidden, setHidden ] = useState<ReadonlySet<string>>(new Set());
    const [ menu, setMenu ] = useState<{ card: ProgressCard, anchor: HTMLElement } | null>(null);
    const [ notice, setNotice ] = useState<Notice | null>(null);

    const shown = useMemo(() => cards.filter(c => !hidden.has(c.Id)), [ cards, hidden ]);
    // The rows of the user on the home screen and inside each library
    const refresh = useCallback(() => queryClient.invalidateQueries({
        predicate: q => (q.queryKey[0] === 'QuickHome' || q.queryKey[0] === 'QuickLibrary') && q.queryKey[1] === userId && q.queryKey.includes('personal')
    }), [ userId ]);
    const hide = useCallback((cardId: string, value: boolean) => setHidden(prev => {
        const next = new Set(prev);
        if (value) next.add(cardId);
        else next.delete(cardId);
        return next;
    }), []);

    const openMenu = useCallback((card: ProgressCard, anchor: HTMLElement) => setMenu({ card, anchor }), []);
    const closeMenu = useCallback(() => setMenu(null), []);
    const closeNotice = useCallback(() => setNotice(null), []);

    const userData = useMemo(() => getUserDataApi(api), [ api ]);
    const setPosition = useCallback((card: ProgressCard, ticks: number) => userData.updateItemUserData({
        itemId: card.Id,
        userId,
        updateUserItemDataDto: { PlaybackPositionTicks: ticks }
    }), [ userData, userId ]);
    const setNextUpHidden = useCallback((card: ProgressCard, value: boolean) => api.axiosInstance.request({
        method: value ? 'POST' : 'DELETE',
        url: `${api.basePath}/HomeFeed/NextUp/${card.Id}/Hidden`,
        headers: { Authorization: api.authorizationHeader }
    }), [ api ]);

    // Each action leaves the row at once; if the server says no, the card comes back with a notice
    const run = useCallback(async (card: ProgressCard, action: Action, work: () => Promise<unknown>) => {
        setMenu(null);
        hide(card.Id, true);
        try {
            await work();
            setNotice({ card, action });
            void refresh();
        } catch {
            hide(card.Id, false);
            setNotice({ card, action: 'failed' });
        }
    }, [ hide, refresh ]);

    const remove = useCallback(() => {
        if (!menu) return;
        const { card } = menu;
        void run(card, 'removed', () => (kind === 'nextup' ? setNextUpHidden(card, true) : setPosition(card, 0)));
    }, [ kind, menu, run, setNextUpHidden, setPosition ]);
    const markPlayed = useCallback(() => {
        if (menu) void run(menu.card, 'played', () => userData.markPlayedItem({ itemId: menu.card.Id, userId }));
    }, [ menu, run, userData, userId ]);
    const markUnplayed = useCallback(() => {
        if (menu) void run(menu.card, 'unplayed', () => userData.markUnplayedItem({ itemId: menu.card.Id, userId }));
    }, [ menu, run, userData, userId ]);
    const goTo = useCallback(() => {
        if (!menu) return;
        const target = cardDetails(menu.card, serverId);
        setMenu(null);
        void appRouter.show(target.replace(/^#/, ''));
    }, [ menu, serverId ]);

    // Undo: the card as it was (its position again puts it back in its place in the row)
    const undo = useCallback(async () => {
        if (!notice || notice.action === 'failed') return;
        const { card, action } = notice;
        setNotice(null);
        try {
            if (kind === 'nextup') {
                if (action === 'removed') await setNextUpHidden(card, false);
                else await userData.markUnplayedItem({ itemId: card.Id, userId });
            } else {
                if (action === 'played') await userData.markUnplayedItem({ itemId: card.Id, userId });
                await setPosition(card, card.PositionTicks);
            }
            hide(card.Id, false);
            void refresh();
        } catch {
            setNotice({ card, action: 'failed' });
        }
    }, [ hide, kind, notice, refresh, setNextUpHidden, setPosition, userData, userId ]);

    let message = '';
    if (notice?.action === 'removed') message = globalize.translate('QhRemovedFrom', title);
    else if (notice?.action === 'played') message = globalize.translate(words.marked);
    else if (notice?.action === 'unplayed') message = globalize.translate(words.unmarked);
    else if (notice) message = globalize.translate('QhActionFailed');

    if (!shown.length && !notice) return null;

    return (
        <>
            {shown.length > 0 && (
                <Row id={id} title={title} accent={accent}>
                    {shown.map(c => <Wide key={c.Id} api={api} card={c} serverId={serverId} onMenu={openMenu} />)}
                </Row>
            )}
            <Menu
                open={!!menu}
                anchorEl={menu?.anchor}
                onClose={closeMenu}
                slotProps={{ paper: { sx: { borderRadius: '14px', minWidth: 240 } } }}
            >
                {menu && (
                    <MenuItem onClick={goTo} sx={{ minHeight: 48 }}>
                        <ListItemIcon><InfoOutlinedIcon fontSize='small' /></ListItemIcon>
                        {globalize.translate(goLabel(menu.card))}
                    </MenuItem>
                )}
                <MenuItem onClick={markPlayed} sx={{ minHeight: 48 }}>
                    <ListItemIcon><CheckCircleOutlineRoundedIcon fontSize='small' /></ListItemIcon>
                    {globalize.translate(words.mark)}
                </MenuItem>
                {kind !== 'nextup' && (
                    <MenuItem onClick={markUnplayed} sx={{ minHeight: 48 }}>
                        <ListItemIcon><RadioButtonUncheckedRoundedIcon fontSize='small' /></ListItemIcon>
                        {globalize.translate(words.unmark)}
                    </MenuItem>
                )}
                <MenuItem onClick={remove} sx={{ minHeight: 48 }}>
                    <ListItemIcon><RemoveCircleOutlineRoundedIcon fontSize='small' /></ListItemIcon>
                    {globalize.translate('QhRemoveFrom', title)}
                </MenuItem>
            </Menu>
            <Snackbar
                open={!!notice}
                message={message}
                autoHideDuration={NOTICE_MS}
                onClose={closeNotice}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                // Above the floating bottom bar
                sx={{ bottom: 'calc(var(--jf-bottom-bar-space, 24px) + 8px) !important' }}
                action={notice && notice.action !== 'failed' ? (
                    <Button color='primary' onClick={undo} sx={{ minHeight: 44, fontWeight: 800 }}>
                        {globalize.translate('QhUndo')}
                    </Button>
                ) : undefined}
            />
        </>
    );
};

export default ContinueRow;
