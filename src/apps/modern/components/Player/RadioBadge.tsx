/**
 * In the full player while a radio plays: its name ("Radio of Ed Sheeran"), the personality of its DJ, which decides
 * how the next songs are chosen (faithful, explorer, energy, decades, calm), and whether the DJ talks among them.
 */
import React, { type FC, useCallback, useRef } from 'react';

import actionSheet from 'components/actionSheet/actionSheet';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';

import { useDjStatus } from '../../features/dj/api';
import { RADIO_DJS, type RadioDj, type RadioSession, setRadioDj, setRadioVoice, useRadio } from '../MusicHub/radio';

/** The voice of the DJ on or off, for the next songs (those already in the queue keep their talks). */
const VoiceButton: FC<{ on: boolean }> = ({ on }) => {
    const { api } = useApi();
    const onClick = useCallback(() => {
        if (api) void setRadioVoice(api, !on);
    }, [ api, on ]);
    return (
        <button type='button' className={on ? 'abp-chip abp-radio-dj is-on' : 'abp-chip abp-radio-dj'} onClick={onClick} aria-pressed={on}>
            🎙️ {globalize.translate(on ? 'DjVoiceOn' : 'DjVoiceOff')}
        </button>
    );
};

const RadioBadge: FC<{ radio: RadioSession, talking?: boolean }> = ({ radio, talking }) => {
    const button = useRef<HTMLButtonElement>(null);
    const { data: dj } = useDjStatus();
    const current = RADIO_DJS.find(d => d.id === radio.dj) ?? RADIO_DJS[0];
    const djName = globalize.translate(current.label);

    const onDj = useCallback(() => {
        const items = RADIO_DJS.map(d => ({ id: d.id, name: globalize.translate(d.label), selected: d.id === radio.dj }));
        void actionSheet.show({ items, positionTo: button.current, title: globalize.translate('MhRadioDjTitle') }).then(id => {
            if (RADIO_DJS.some(d => d.id === id)) setRadioDj(id as RadioDj);
        }).catch(() => undefined);
    }, [ radio.dj ]);

    return (
        <span className='abp-top-label abp-radio'>
            <span aria-hidden='true'>{talking ? '🎙️' : '📻'}</span> <span className='abp-radio-name'>{radio.title}</span>
            <button
                ref={button}
                type='button'
                className='abp-chip abp-radio-dj'
                onClick={onDj}
                aria-haspopup='menu'
                aria-label={globalize.translate('MhRadioDjChange', djName)}
            >
                {globalize.translate('MhRadioDj', djName)}
            </button>
            {dj?.Enabled && <VoiceButton on={!!radio.talkEvery} />}
        </span>
    );
};

/** What plays: the radio with its DJ while one of its songs (or a talk of the DJ) plays, else what the player is doing. */
export const TopLabel: FC<{ itemId?: string | null, talk?: boolean, icon: string, label: string }> = ({ itemId, talk, icon, label }) => {
    const radio = useRadio();
    if (radio && talk) return <RadioBadge radio={radio} talking />;
    if (radio && itemId && radio.ids.includes(itemId)) return <RadioBadge radio={radio} />;
    return <span className='abp-top-label'>{icon} {label}</span>;
};

export default RadioBadge;
