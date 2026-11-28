/**
 * The phone as the remote control and the keyboard of a TV with Jellyfin Cosmic: arrows, OK, Back, Home and Search,
 * play / pause and the volume, and a field whose words appear in the search of the TV as they are typed. Opened from
 * the QR code of the TV (#/control?device=…, straight to that TV) or chosen among the TVs that are on.
 */
import type { SessionInfoDto } from '@jellyfin/sdk/lib/generated-client/models/session-info-dto';
import { GeneralCommandType } from '@jellyfin/sdk/lib/generated-client/models/general-command-type';
import { PlaystateCommand } from '@jellyfin/sdk/lib/generated-client/models/playstate-command';
import { getSessionApi } from '@jellyfin/sdk/lib/utils/api/session-api';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import CircularProgress from '@mui/material/CircularProgress';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import KeyboardArrowLeftRoundedIcon from '@mui/icons-material/KeyboardArrowLeftRounded';
import KeyboardArrowRightRoundedIcon from '@mui/icons-material/KeyboardArrowRightRounded';
import KeyboardArrowUpRoundedIcon from '@mui/icons-material/KeyboardArrowUpRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import TvRoundedIcon from '@mui/icons-material/TvRounded';
import VolumeDownRoundedIcon from '@mui/icons-material/VolumeDownRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import { useQuery } from '@tanstack/react-query';
import React, { type ChangeEvent, type FC, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { chosenTv, controllableTvs, sessionsOfDevice } from 'apps/modern/features/remoteTv/remoteTv';
import toast from 'components/toast/toast';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';

/** The words go to the TV this long after the last key, not on each one. */
const TYPE_DELAY_MS = 350;
/** The TVs are looked for again this often (one may be turned on). */
const REFRESH_MS = 10_000;
/** A list of sessions younger than this is used as it is to send a command. */
const FRESH_MS = 3000;

type Send = (command: GeneralCommandType | 'PlayPause') => void;

interface KeyProps {
    command: GeneralCommandType | 'PlayPause';
    label: string;
    onSend: Send;
    big?: boolean;
    children: ReactNode;
}

/** One key of the remote: large enough for a thumb, with its name for screen readers. */
const Key: FC<KeyProps> = ({ command, label, onSend, big, children }) => {
    const onClick = useCallback(() => onSend(command), [ onSend, command ]);
    return (
        <ButtonBase
            onClick={onClick}
            aria-label={label}
            sx={{
                width: big ? 88 : 64, height: big ? 88 : 64, borderRadius: '50%', color: '#fff',
                background: big ? 'linear-gradient(135deg, #00a4dc, #aa5cc3)' : 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.14)', fontSize: big ? 22 : 16, fontWeight: 800,
                '&:active': { transform: 'scale(0.94)' },
                '& svg': { fontSize: 32 }
            }}
        >
            {children}
        </ButtonBase>
    );
};

interface TvChoiceProps {
    tv: SessionInfoDto;
    onChoose: (deviceId: string) => void;
}

const TvChoice: FC<TvChoiceProps> = ({ tv, onChoose }) => {
    const onClick = useCallback(() => onChoose(tv.DeviceId ?? ''), [ onChoose, tv.DeviceId ]);
    return (
        <ButtonBase
            onClick={onClick}
            sx={{ width: '100%', justifyContent: 'flex-start', gap: 1.5, p: 2, borderRadius: '16px', background: 'rgba(255,255,255,0.06)', color: '#fff' }}
        >
            <TvRoundedIcon sx={{ color: '#00a4dc' }} />
            <Box sx={{ textAlign: 'left' }}>
                <Typography sx={{ fontWeight: 700 }}>{tv.DeviceName}</Typography>
                <Typography sx={{ fontSize: 13, color: 'rgba(255,255,255,0.6)' }}>{tv.Client} · {tv.UserName}</Typography>
            </Box>
        </ButtonBase>
    );
};

const ControlPage: FC = () => {
    const { api, user } = useApi();
    const [ params ] = useSearchParams();
    const wanted = params.get('device');
    const [ pickedId, setPickedId ] = useState<string | null>(null);
    /** Choosing another TV (there are several). */
    const [ choosing, setChoosing ] = useState(false);
    const [ text, setText ] = useState('');
    const typeTimer = useRef(0);

    const sessions = useQuery({
        queryKey: [ 'RemoteTv', user?.Id ],
        queryFn: async ({ signal }) => (await getSessionApi(api!).getSessions({ controllableByUserId: user!.Id }, { signal })).data,
        enabled: Boolean(api && user?.Id),
        refetchInterval: REFRESH_MS
    });
    const tvs = controllableTvs(sessions.data ?? [], api?.deviceInfo.id);
    const tv = choosing ? null : tvs.find(s => s.DeviceId === pickedId) ?? chosenTv(tvs, wanted);
    const { refetch } = sessions;

    // Every session of that TV: a TV that just signed in (or changed profile) is listed a while with its session
    // before, which takes commands without a word and loses them. Only the session with the TV's connection acts.
    const targets = useRef<string[]>([]);
    targets.current = tv ? sessionsOfDevice(sessions.data ?? [], tv.DeviceId) : [];

    const listedAt = useRef(0);
    listedAt.current = sessions.dataUpdatedAt;
    const deviceId = useRef<string | null | undefined>(null);
    deviceId.current = tv?.DeviceId;

    /**
     * Sends to the TV, with its sessions asked for again first when the list is a few seconds old (the TV may have a
     * new session since); when none takes it, the sessions are asked for again and the person is told.
     */
    const toTv = useCallback(async (sendTo: (sessionId: string) => Promise<unknown>) => {
        if (Date.now() - listedAt.current > FRESH_MS) {
            const fresh = await refetch();
            targets.current = sessionsOfDevice(fresh.data ?? [], deviceId.current);
        }
        const sent = await Promise.allSettled(targets.current.map(sendTo));
        if (!sent.length || sent.every(r => r.status === 'rejected')) {
            void refetch();
            throw new Error('No session of the TV took it');
        }
    }, [ refetch ]);

    const send: Send = useCallback(command => {
        if (!api) return;
        const sessionApi = getSessionApi(api);
        toTv(sessionId => (command === 'PlayPause' ?
            sessionApi.sendPlaystateCommand({ sessionId, command: PlaystateCommand.PlayPause }) :
            sessionApi.sendGeneralCommand({ sessionId, command })
        )).catch(err => {
            console.warn('[Control] the TV did not take the command', err);
            toast(globalize.translate('RemoteTvFailed'));
        });
    }, [ api, toTv ]);

    // The words appear in the search of the TV as they are typed (the whole text each time, so nothing is lost)
    const onType = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setText(value);
        window.clearTimeout(typeTimer.current);
        typeTimer.current = window.setTimeout(() => {
            if (!api) return;
            const sessionApi = getSessionApi(api);
            toTv(sessionId => sessionApi.sendFullGeneralCommand({
                sessionId,
                generalCommand: { Name: GeneralCommandType.SendString, Arguments: { String: value } }
            })).catch(err => console.warn('[Control] the TV did not take the words', err));
        }, TYPE_DELAY_MS);
    }, [ api, toTv ]);
    useEffect(() => () => window.clearTimeout(typeTimer.current), []);

    const onChoose = useCallback((id: string) => {
        setPickedId(id);
        setChoosing(false);
    }, []);
    const onChange = useCallback(() => setChoosing(true), []);

    if (sessions.isPending) {
        return <Box sx={{ display: 'flex', justifyContent: 'center', pt: 12 }}><CircularProgress sx={{ color: '#00a4dc' }} /></Box>;
    }

    return (
        <Box className='padded-left padded-right' sx={{ maxWidth: 440, mx: 'auto', pt: 3, pb: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, color: '#fff' }}>
            <Typography component='h1' sx={{ fontSize: 26, fontWeight: 800, alignSelf: 'stretch' }}>{globalize.translate('RemoteTvTitle')}</Typography>

            {!tvs.length && (
                <Typography sx={{ color: 'rgba(255,255,255,0.7)', alignSelf: 'stretch' }}>{globalize.translate('RemoteTvNone')}</Typography>
            )}

            {tvs.length > 0 && !tv && (
                <Box sx={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    <Typography sx={{ color: 'rgba(255,255,255,0.75)' }}>{globalize.translate('RemoteTvPick')}</Typography>
                    {tvs.map(s => <TvChoice key={s.Id} tv={s} onChoose={onChoose} />)}
                </Box>
            )}

            {tv && (
                <>
                    <Box sx={{ alignSelf: 'stretch', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <TvRoundedIcon sx={{ color: '#00a4dc' }} />
                        <Typography sx={{ fontWeight: 700, flex: 1 }} noWrap>{tv.DeviceName}</Typography>
                        {tvs.length > 1 && (
                            <ButtonBase onClick={onChange} sx={{ color: '#00a4dc', fontWeight: 700, px: 1, py: 0.5, borderRadius: '8px' }}>
                                {globalize.translate('RemoteTvChange')}
                            </ButtonBase>
                        )}
                    </Box>

                    <TextField
                        value={text}
                        onChange={onType}
                        label={globalize.translate('RemoteTvType')}
                        helperText={globalize.translate('RemoteTvTypeHint')}
                        autoComplete='off'
                        fullWidth
                    />

                    {/* The arrows around OK, as on the remote */}
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 88px)', gridTemplateRows: 'repeat(3, 88px)', placeItems: 'center' }}>
                        <Box sx={{ gridColumn: 2, gridRow: 1 }}><Key command={GeneralCommandType.MoveUp} label={globalize.translate('RemoteTvUp')} onSend={send}><KeyboardArrowUpRoundedIcon /></Key></Box>
                        <Box sx={{ gridColumn: 1, gridRow: 2 }}><Key command={GeneralCommandType.MoveLeft} label={globalize.translate('RemoteTvLeft')} onSend={send}><KeyboardArrowLeftRoundedIcon /></Key></Box>
                        <Box sx={{ gridColumn: 2, gridRow: 2 }}><Key command={GeneralCommandType.Select} label={globalize.translate('RemoteTvOk')} onSend={send} big>OK</Key></Box>
                        <Box sx={{ gridColumn: 3, gridRow: 2 }}><Key command={GeneralCommandType.MoveRight} label={globalize.translate('RemoteTvRight')} onSend={send}><KeyboardArrowRightRoundedIcon /></Key></Box>
                        <Box sx={{ gridColumn: 2, gridRow: 3 }}><Key command={GeneralCommandType.MoveDown} label={globalize.translate('RemoteTvDown')} onSend={send}><KeyboardArrowDownRoundedIcon /></Key></Box>
                    </Box>

                    <Box sx={{ display: 'flex', gap: 2 }}>
                        <Key command={GeneralCommandType.Back} label={globalize.translate('ButtonBack')} onSend={send}><ArrowBackRoundedIcon /></Key>
                        <Key command={GeneralCommandType.GoHome} label={globalize.translate('Home')} onSend={send}><HomeRoundedIcon /></Key>
                        <Key command={GeneralCommandType.GoToSearch} label={globalize.translate('Search')} onSend={send}><SearchRoundedIcon /></Key>
                    </Box>

                    <Box sx={{ display: 'flex', gap: 2 }}>
                        <Key command={GeneralCommandType.VolumeDown} label={globalize.translate('RemoteTvVolumeDown')} onSend={send}><VolumeDownRoundedIcon /></Key>
                        <Key command='PlayPause' label={globalize.translate('RemoteTvPlayPause')} onSend={send}><PlayArrowRoundedIcon /></Key>
                        <Key command={GeneralCommandType.VolumeUp} label={globalize.translate('RemoteTvVolumeUp')} onSend={send}><VolumeUpRoundedIcon /></Key>
                    </Box>
                </>
            )}
        </Box>
    );
};

export default ControlPage;
