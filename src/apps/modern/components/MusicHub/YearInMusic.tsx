/**
 * "Your year in music": a card on the music home that opens the summary of the year (minutes, songs, artists, and
 * the most played songs, albums, artists and genres), with an image to share.
 */
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback, useEffect, useRef, useState } from 'react';

import layoutManager from 'components/layoutManager';
import toast from 'components/toast/toast';
import globalize from 'lib/globalize';
import { formatNumber } from 'utils/localeNumber';

import { get, href } from '../QuickHome/parts';
import { imageOf } from './hubParts';

import './yearInMusic.scss';

export interface YearTop {
    Item?: BaseItemDto | null;
    Name: string;
    Plays: number;
    Minutes: number;
}

export interface MusicYear {
    Year: number;
    Minutes: number;
    Plays: number;
    Songs: number;
    Artists: number;
    TopSongs: YearTop[];
    TopAlbums: YearTop[];
    TopArtists: YearTop[];
    TopGenres: YearTop[];
}

export const useMusicYear = (api?: Api, userId?: string) => useQuery({
    queryKey: [ 'MusicHub', userId, 'year' ],
    queryFn: ({ signal }) => get<MusicYear>(api!, '/MusicHub/Year?top=5', signal),
    enabled: !!api && !!userId,
    staleTime: 30 * 60 * 1000
});

const playsText = (plays: number) => (plays === 1 ? globalize.translate('MhPlaysOne') : globalize.translate('MhPlays', formatNumber(plays)));

/** The image to share: the year, the minutes, the top artist and song and the five artists, drawn on a canvas. */
export const drawYearCard = (year: MusicYear, canvas: HTMLCanvasElement) => {
    const w = 1080;
    const h = 1350;
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    if (!c) return false;
    const bg = c.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#ff5c8a');
    bg.addColorStop(0.5, '#9b6bff');
    bg.addColorStop(1, '#13102a');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    c.textBaseline = 'top';
    const font = (size: number, weight = 800) => `${weight} ${size}px "Noto Sans", system-ui, sans-serif`;
    const fit = (text: string, x: number, y: number, size: number, weight = 800) => {
        let s = size;
        c.font = font(s, weight);
        while (s > 24 && c.measureText(text).width > w - x - 80) {
            s -= 2;
            c.font = font(s, weight);
        }
        c.fillText(text, x, y);
    };
    fit(globalize.translate('MhYearTitle', String(year.Year)), 80, 90, 64, 900);
    c.font = font(190, 900);
    c.fillText(formatNumber(year.Minutes), 80, 200);
    fit(globalize.translate('MhYearMinutes'), 80, 410, 46, 700);
    const topSong = year.TopSongs[0];
    if (topSong) {
        fit(globalize.translate('MhYearTopSong'), 80, 520, 36, 600);
        fit(topSong.Name, 80, 568, 60, 900);
    }
    fit(globalize.translate('MhYearTopArtists'), 80, 700, 36, 600);
    year.TopArtists.slice(0, 5).forEach((a, i) => {
        fit(`${i + 1}. ${a.Name}`, 80, 760 + (i * 82), 56, 800);
    });
    c.globalAlpha = 0.75;
    fit('Jellyfin Cosmic', 80, h - 110, 40, 700);
    c.globalAlpha = 1;
    return true;
};

const shareYear = async (year: MusicYear) => {
    const canvas = document.createElement('canvas');
    if (!drawYearCard(year, canvas)) return;
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return;
    const name = `${globalize.translate('MhYearTitle', String(year.Year))}.png`;
    const file = new File([ blob ], name, { type: 'image/png' });
    // Phones: the menu of the system to share; computers: the image is downloaded
    if (navigator.canShare?.({ files: [ file ] })) {
        await navigator.share({ files: [ file ], title: globalize.translate('MhYearTitle', String(year.Year)) }).catch(() => undefined);
        return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    toast(globalize.translate('MhYearSaved'));
};

const TopList: FC<{ api: Api, title: string, tops: YearTop[], serverId?: string | null, round?: boolean }> = ({ api, title, tops, serverId, round }) => {
    if (!tops.length) return null;
    return (
        <section className='yim-list'>
            <h3>{title}</h3>
            <ol>
                {tops.map((t, i) => {
                    const image = t.Item ? imageOf(api, t.Item, 96) : null;
                    const body = (
                        <>
                            <span className='yim-n'>{i + 1}</span>
                            {image ? <img className={round ? 'is-round' : undefined} src={image} alt='' loading='lazy' /> : <span className='yim-noimg' aria-hidden='true'>♪</span>}
                            <span className='yim-name'>{t.Name}</span>
                            <small>{playsText(t.Plays)}</small>
                        </>
                    );
                    return <li key={t.Item?.Id ?? t.Name}>{t.Item?.Id ? <a href={href(t.Item, serverId ?? undefined)}>{body}</a> : <span className='yim-row'>{body}</span>}</li>;
                })}
            </ol>
        </section>
    );
};

const YearDialog: FC<{ api: Api, year: MusicYear, serverId?: string | null, onClose: () => void }> = ({ api, year, serverId, onClose }) => {
    const close = useRef<HTMLButtonElement>(null);
    const [ sharing, setSharing ] = useState(false);
    useEffect(() => {
        close.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [ onClose ]);
    const onShare = useCallback(() => {
        setSharing(true);
        void shareYear(year).finally(() => setSharing(false));
    }, [ year ]);
    const topSong = year.TopSongs[0];
    return (
        <div className='yim' role='dialog' aria-modal='true' aria-label={globalize.translate('MhYearTitle', String(year.Year))}>
            <div className='yim-body'>
                <header className='yim-head'>
                    <h2>{globalize.translate('MhYearTitle', String(year.Year))}</h2>
                    <div className='yim-actions'>
                        {!layoutManager.tv && <button type='button' className='rh-chip' onClick={onShare} disabled={sharing}>📤 {globalize.translate('Share')}</button>}
                        <button ref={close} type='button' className='rh-chip' onClick={onClose}>{globalize.translate('ButtonClose')}</button>
                    </div>
                </header>
                <div className='yim-stats'>
                    <div className='is-big'><b>{formatNumber(year.Minutes)}</b><span>{globalize.translate('MhYearMinutes')}</span></div>
                    <div><b>{formatNumber(year.Songs)}</b><span>{globalize.translate('MhYearSongs')}</span></div>
                    <div><b>{formatNumber(year.Artists)}</b><span>{globalize.translate('MhYearArtists')}</span></div>
                </div>
                {topSong && (
                    <p className='yim-hero'>
                        {globalize.translate('MhYearTopSong')} <b>{topSong.Name}</b> · {playsText(topSong.Plays)}
                    </p>
                )}
                <div className='yim-grid'>
                    <TopList api={api} title={globalize.translate('MhYearTopArtists')} tops={year.TopArtists} serverId={serverId} round />
                    <TopList api={api} title={globalize.translate('MhYearTopSongs')} tops={year.TopSongs} serverId={serverId} />
                    <TopList api={api} title={globalize.translate('MhYearTopAlbums')} tops={year.TopAlbums} serverId={serverId} />
                    <TopList api={api} title={globalize.translate('MhYearTopGenres')} tops={year.TopGenres} />
                </div>
            </div>
        </div>
    );
};

/** The card on the music home; nothing until the listener has played music this year. */
const YearInMusic: FC<{ api: Api, userId: string, serverId?: string | null }> = ({ api, userId, serverId }) => {
    const { data } = useMusicYear(api, userId);
    const [ open, setOpen ] = useState(false);
    const onOpen = useCallback(() => setOpen(true), []);
    const onClose = useCallback(() => setOpen(false), []);
    if (!data?.Plays) return null;
    const top = data.TopArtists[0];
    return (
        <>
            <button type='button' className='yim-card' onClick={onOpen}>
                <span className='yim-card-year'>{data.Year}</span>
                <span className='yim-card-text'>
                    <b>{globalize.translate('MhYearTitle', String(data.Year))}</b>
                    <small>
                        {globalize.translate('MhYearCardLine', formatNumber(data.Minutes))}
                        {top ? ` · ${top.Name}` : ''}
                    </small>
                </span>
            </button>
            {open && <YearDialog api={api} year={data} serverId={serverId} onClose={onClose} />}
        </>
    );
};

export default YearInMusic;
