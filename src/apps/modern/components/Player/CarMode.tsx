/**
 * Car mode: what plays, with its name big and three big buttons (previous, play / pause, next) to press without
 * looking, and the radio of the library. It covers the player until it is closed ("⋯ → Car mode" opens it).
 */
import type { Api } from '@jellyfin/sdk';
import React, { type FC, useCallback, useEffect, useRef } from 'react';

import globalize from 'lib/globalize';

import { startRadio } from '../MusicHub/radio';

import './carMode.scss';

interface Props {
    api?: Api;
    serverId?: string | null;
    title: string;
    subtitle?: string;
    cover?: string;
    playing: boolean;
    canPrev: boolean;
    canNext: boolean;
    onPrev: () => void;
    onNext: () => void;
    onPlayPause: () => void;
    onClose: () => void;
}

const CarMode: FC<Props> = ({ api, serverId, title, subtitle, cover, playing, canPrev, canNext, onPrev, onNext, onPlayPause, onClose }) => {
    const main = useRef<HTMLButtonElement>(null);
    // The big play button takes the focus (keyboard, remote, screen reader), and Escape closes
    useEffect(() => {
        main.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [ onClose ]);
    const onRadio = useCallback(() => {
        if (api && serverId) void startRadio(api, { kind: 'library', title: globalize.translate('MhRadioLibrary') }, serverId);
    }, [ api, serverId ]);
    const playLabel = globalize.translate(playing ? 'ButtonPause' : 'Play');
    return (
        <div className='abp-car' role='dialog' aria-modal='true' aria-label={globalize.translate('ApCarMode')}>
            {cover && <img className='abp-car-bg' src={cover} alt='' aria-hidden='true' />}
            <header className='abp-car-top'>
                <span>🚗 {globalize.translate('ApCarMode')}</span>
                <button type='button' className='abp-car-close' onClick={onClose}>{globalize.translate('ApCarExit')}</button>
            </header>
            <div className='abp-car-text' aria-live='polite'>
                <h2>{title}</h2>
                {subtitle && <p>{subtitle}</p>}
            </div>
            <div className='abp-car-controls'>
                <button type='button' onClick={onPrev} disabled={!canPrev} aria-label={globalize.translate('ApPrevious')}>⏮</button>
                <button ref={main} type='button' className='is-main' onClick={onPlayPause} aria-label={playLabel}>{playing ? '❚❚' : '▶'}</button>
                <button type='button' onClick={onNext} disabled={!canNext} aria-label={globalize.translate('ApNext')}>⏭</button>
            </div>
            {api && serverId && <button type='button' className='abp-car-radio' onClick={onRadio}>📻 {globalize.translate('MhRadioLibrary')}</button>}
        </div>
    );
};

export default CarMode;
