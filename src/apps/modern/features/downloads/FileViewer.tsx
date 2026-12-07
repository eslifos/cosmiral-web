/**
 * Opens downloaded books and photos (also without connection): a book in the app's reader, photos in a viewer
 * over everything that goes through an album with the arrows, a swipe or the keyboard. The files are decrypted
 * in memory only while they are shown.
 */
import React, { type FC, type TouchEvent, useCallback, useEffect, useRef, useState } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import toast from 'components/toast/toast';
import globalize from 'lib/globalize';
import { renderComponent } from 'utils/reactUtils';

import { readDownloadedFile } from './file';
import type { DownloadRecord } from './store';

import './downloads.scss';

const SWIPE_PX = 50;

const Arrow: FC<{ back?: boolean }> = ({ back }) => (
    <svg viewBox='0 0 24 24' aria-hidden='true'><path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>
);

const PhotoViewer: FC<{ records: DownloadRecord[], start: number, onClose: () => void }> = ({ records, start, onClose }) => {
    const [ index, setIndex ] = useState(start);
    const [ url, setUrl ] = useState<string>();
    const [ failed, setFailed ] = useState(false);
    const touchX = useRef<number>();
    const record = records[index];
    const hasPrevious = index > 0;
    const hasNext = index < records.length - 1;

    useEffect(() => {
        let made: string | undefined;
        let alive = true;
        setUrl(undefined);
        setFailed(false);
        void readDownloadedFile(record?.id).then(blob => {
            if (!alive) return;
            if (!blob) {
                setFailed(true);
                return;
            }
            made = URL.createObjectURL(blob);
            setUrl(made);
        });
        return () => {
            alive = false;
            if (made) URL.revokeObjectURL(made);
        };
    }, [ record?.id ]);

    const previous = useCallback(() => setIndex(i => Math.max(0, i - 1)), []);
    const next = useCallback(() => setIndex(i => Math.min(records.length - 1, i + 1)), [ records.length ]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'GoBack') onClose();
            else if (e.key === 'ArrowLeft') previous();
            else if (e.key === 'ArrowRight') next();
        };
        document.addEventListener('keydown', onKey);
        document.documentElement.classList.add('abp-open');
        return () => {
            document.removeEventListener('keydown', onKey);
            document.documentElement.classList.remove('abp-open');
        };
    }, [ onClose, previous, next ]);

    const onTouchStart = useCallback((e: TouchEvent) => {
        touchX.current = e.touches[0]?.clientX;
    }, []);
    const onTouchEnd = useCallback((e: TouchEvent) => {
        const from = touchX.current;
        const to = e.changedTouches[0]?.clientX;
        touchX.current = undefined;
        if (from == null || to == null || Math.abs(to - from) < SWIPE_PX) return;
        if (to < from) next();
        else previous();
    }, [ next, previous ]);

    if (!record) return null;
    const title = records.length > 1 ? `${record.name} · ${index + 1} / ${records.length}` : record.name;

    return (
        <div className='dl-player dl-photo' role='dialog' aria-modal='true' aria-label={title}>
            <header className='dl-player-top'>
                <span className='dl-player-title'>{title}</span>
                <button type='button' className='dl-round' onClick={onClose} aria-label={globalize.translate('ApClose')}>
                    <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M6 6l12 12M18 6L6 18' /></svg>
                </button>
            </header>
            <div className='dl-photo-stage' onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
                {failed && <p className='dl-player-error'>{globalize.translate('DlCannotOpen')}</p>}
                {url && <img src={url} alt={record.name} className='dl-photo-img' />}
                {hasPrevious && (
                    <button type='button' className='dl-round dl-photo-nav is-previous' onClick={previous} aria-label={globalize.translate('Previous')}>
                        <Arrow back />
                    </button>
                )}
                {hasNext && (
                    <button type='button' className='dl-round dl-photo-nav is-next' onClick={next} aria-label={globalize.translate('Next')}>
                        <Arrow />
                    </button>
                )}
            </div>
        </div>
    );
};

const showPhotos = (records: DownloadRecord[], start: number) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const mounted: { unmount?: () => void } = {};
    const onClose = () => {
        mounted.unmount?.();
        host.remove();
    };
    mounted.unmount = renderComponent(PhotoViewer, { records, start, onClose }, host);
};

/** A downloaded book in the app's reader: the reader finds the copy on the device and opens it. */
const readBook = (record: DownloadRecord) => {
    const item = {
        Id: record.id,
        ServerId: record.serverId,
        Name: record.name,
        Type: 'Book',
        MediaType: 'Book',
        Path: record.fileName,
        UserData: { PlaybackPositionTicks: record.positionTicks, Played: record.played }
    };
    void Promise.resolve(playbackManager.play({ items: [ item ], startPositionTicks: record.played ? 0 : record.positionTicks }))
        .catch(() => toast(globalize.translate('DlCannotOpen')));
};

/** Opens a downloaded book, or the photos of a list starting at one. */
export const openDownloadedFiles = (records: DownloadRecord[], start = 0) => {
    const record = records[start];
    if (!record) return;
    if (record.mediaType === 'Book') {
        readBook(record);
        return;
    }
    const photos = records.filter(r => r.mediaType === 'Photo');
    showPhotos(photos, Math.max(0, photos.indexOf(record)));
};

/** Loads the readers once while there is connection, so a downloaded book also opens without it. */
export const prepareReaders = () => {
    void import('epubjs').catch(() => undefined);
    void import('pdfjs-dist').catch(() => undefined);
};
