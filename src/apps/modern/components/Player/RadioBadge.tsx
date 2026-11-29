/**
 * In the full player while a radio plays: its name ("Radio of Ed Sheeran") and the personality of its DJ, which
 * decides how the next songs are chosen (faithful, explorer, energy, decades, calm).
 */
import React, { type FC, useCallback, useRef } from 'react';

import actionSheet from 'components/actionSheet/actionSheet';
import globalize from 'lib/globalize';

import { RADIO_DJS, type RadioDj, type RadioSession, setRadioDj, useRadio } from '../MusicHub/radio';

const RadioBadge: FC<{ radio: RadioSession }> = ({ radio }) => {
    const button = useRef<HTMLButtonElement>(null);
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
            <span aria-hidden='true'>📻</span> <span className='abp-radio-name'>{radio.title}</span>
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
        </span>
    );
};

/** What plays: the radio with its DJ while one of its songs plays, else what the player is doing. */
export const TopLabel: FC<{ itemId?: string | null, icon: string, label: string }> = ({ itemId, icon, label }) => {
    const radio = useRadio();
    if (radio && itemId && radio.ids.includes(itemId)) return <RadioBadge radio={radio} />;
    return <span className='abp-top-label'>{icon} {label}</span>;
};

export default RadioBadge;
