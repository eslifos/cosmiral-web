/**
 * The way into the assistant on the home and on each library: a button and a few ready-made questions.
 * Only for the users the administrator enabled it for.
 */
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import type { Api } from '@jellyfin/sdk';
import React, { type FC, useCallback, useState } from 'react';

import layoutManager from 'components/layoutManager';
import globalize from 'lib/globalize';

import { useAssistantStatus } from '../../features/assistant/api';
import { suggestionKeys } from '../../features/assistant/suggestions';
import AssistantDialog from './AssistantDialog';

const ACCENT = '#a78bfa';

export interface AssistantBarProps {
    api: Api;
    serverId?: string;
    libraryId?: string;
    libraryName?: string;
    collectionType?: string | null;
}

const AssistantBar: FC<AssistantBarProps> = ({ api, serverId, libraryId, libraryName, collectionType }) => {
    const { data: status } = useAssistantStatus();
    const [ open, setOpen ] = useState(false);
    const [ question, setQuestion ] = useState<string | null>(null);
    const tv = layoutManager.tv;

    const onOpen = useCallback(() => {
        setQuestion(null);
        setOpen(true);
    }, []);
    const onClose = useCallback(() => setOpen(false), []);
    const onChip = useCallback((e: React.MouseEvent<HTMLElement>) => {
        setQuestion(e.currentTarget.dataset.question ?? null);
        setOpen(true);
    }, []);

    if (!status?.Enabled) return null;

    // On a phone the bar stays small: the button and two questions
    const suggestions = suggestionKeys(collectionType).slice(0, layoutManager.mobile ? 2 : 4).map(key => globalize.translate(key));
    const hint = libraryName ? globalize.translate('AiBarHintIn', libraryName) : globalize.translate('AiBarHint');

    return (
        <Box className='qh-assistant' data-focus-row='' sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap', px: 'var(--qh-pad, 3.3%)', my: tv ? 2 : 1.5 }}>
            <ButtonBase
                onClick={onOpen}
                focusRipple
                sx={{
                    display: 'flex', alignItems: 'center', gap: 1.25, px: 2, py: tv ? 1.25 : 1, borderRadius: '999px', textAlign: 'left',
                    background: 'linear-gradient(135deg, rgba(167,139,250,0.28) 0%, rgba(0,164,220,0.22) 100%)',
                    border: '1px solid rgba(167,139,250,0.45)', color: '#fff', transition: 'transform 0.15s, box-shadow 0.15s',
                    '&:hover, &.Mui-focusVisible, &:focus': { boxShadow: `0 0 0 2px ${ACCENT}`, transform: tv ? 'scale(1.04)' : undefined }
                }}
            >
                <AutoAwesomeRounded sx={{ color: ACCENT }} />
                <Box>
                    <Typography sx={{ fontWeight: 900, fontSize: tv ? '1.15rem' : '0.98rem', lineHeight: 1.2 }}>{globalize.translate('AiAsk')}</Typography>
                    {!layoutManager.mobile && <Typography sx={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.72)' }}>{hint}</Typography>}
                </Box>
            </ButtonBase>
            {suggestions.map(text => (
                <Chip
                    key={text}
                    label={text}
                    onClick={onChip}
                    data-question={text}
                    sx={{
                        fontSize: tv ? '1rem' : '0.85rem', height: tv ? 40 : 32, color: '#fff',
                        background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.14)',
                        '&:hover, &.Mui-focusVisible, &:focus': { background: 'rgba(167,139,250,0.3)', borderColor: ACCENT }
                    }}
                />
            ))}
            <AssistantDialog
                open={open}
                onClose={onClose}
                api={api}
                serverId={serverId}
                libraryId={libraryId}
                libraryName={libraryName}
                collectionType={collectionType}
                question={question}
            />
        </Box>
    );
};

export default AssistantBar;
