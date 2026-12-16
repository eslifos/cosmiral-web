/**
 * What suits each computer, for whoever sets the DJ up for the first time: nothing to install (Gemini and the Piper that
 * comes with Cosmiral), everything at home (Ollama), or a natural voice (the Cosmiral IA package).
 */
import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import React, { type FC } from 'react';

import globalize from 'lib/globalize';

import { SectionCard } from '../../components/cosmic';

const ACCENT = '#22d3ee';
export const GUIDE_URL = 'https://github.com/eslifos/cosmiral#dj-y-asistente-con-ia';

const Option: FC<{ title: string, text: string }> = ({ title, text }) => (
    <Box component='li' sx={{ mb: 1 }}>
        <Typography component='span' sx={{ fontWeight: 600 }}>{title}</Typography>{' '}
        <Typography component='span'>{text}</Typography>
    </Box>
);

export const Guide: FC = () => (
    <SectionCard title={globalize.translate('DjGuideTitle')} icon={<HelpOutlineRounded />} accentColor={ACCENT} description={globalize.translate('DjGuideHint')}>
        <Box component='ul' sx={{ m: 0, pl: 2.5 }}>
            <Option title={globalize.translate('DjGuideEasyTitle')} text={globalize.translate('DjGuideEasy')} />
            <Option title={globalize.translate('DjGuideHomeTitle')} text={globalize.translate('DjGuideHome')} />
            <Option title={globalize.translate('DjGuideVoiceTitle')} text={globalize.translate('DjGuideVoice')} />
        </Box>
        <Link href={GUIDE_URL} target='_blank' rel='noopener noreferrer'>{globalize.translate('DjGuideLink')}</Link>
    </SectionCard>
);
