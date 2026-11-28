/**
 * The live TV guide for the remote (TV layout): the channels on the left, the hours above, two hours at a time. The
 * arrows go from program to program; going past the edge of the hours moves them by half an hour. The program in focus
 * shows above, with its picture in the corner. OK on what is on now plays the channel; on a later one, its details
 * (to record it).
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { getLiveTvApi } from '@jellyfin/sdk/lib/utils/api/live-tv-api';
import CircularProgress from '@mui/material/CircularProgress';
import { useQueries, useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import { markKeyUsed } from 'apps/modern/components/TvMenu/tvMenu';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import * as datetime from 'scripts/datetime';

import { imageUrl } from '../QuickHome/parts';
import { cellBox, floorToStep, type GuideProgram, inWindow, isOnNow, MINUTE, programAt, SPAN, stepLeft, stepRight, windowFor, windowSteps } from './guideGrid';

import './tvGuide.scss';

/** Height of a channel row and width of the channel column, for a 1080p TV. */
const ROW = 92;
const CHANNEL_COLUMN = 300;
/** Channels whose programs are asked for together. */
const CHUNK = 20;
/** Hours of programs asked for, from the half hour of now. */
const HOURS_AHEAD = 24;

interface Program extends GuideProgram {
    item?: BaseItemDto;
}

const toProgram = (item: BaseItemDto): Program => ({
    id: item.Id ?? '',
    start: Date.parse(item.StartDate ?? ''),
    end: Date.parse(item.EndDate ?? ''),
    item
});

/** A channel without guide: one cell over all the hours, which plays the channel. */
const noGuide = (channelId: string, from: number): Program => ({ id: `none-${channelId}`, start: from, end: from + HOURS_AHEAD * 60 * MINUTE });

const time = (ms: number) => datetime.getDisplayTime(new Date(ms));

const dayLabel = (ms: number) => {
    const date = new Date(ms);
    if (datetime.isRelativeDay(date, 0)) return globalize.translate('TvGuideToday');
    if (datetime.isRelativeDay(date, 1)) return globalize.translate('TvGuideTomorrow');
    return datetime.toLocaleDateString(date, { weekday: 'long', day: 'numeric' });
};

/** Now, again every half minute (the line of now and what is on). */
const useNow = () => {
    const [ now, setNow ] = useState(Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, []);
    return now;
};

interface Focus {
    row: number;
    id: string;
}

/** Where the guide was (the channel and the time), to come back to it from a program's details or a channel. */
let remembered: { row: number; time: number } | null = null;

const TvGuide: FC = () => {
    const { api, user } = useApi();
    const now = useNow();
    const earliest = floorToStep(now);
    const [ windowStart, setWindowStart ] = useState(earliest);
    const [ topRow, setTopRow ] = useState(0);
    const [ visibleRows, setVisibleRows ] = useState(6);
    const [ trackWidth, setTrackWidth ] = useState(1400);
    const [ focus, setFocus ] = useState<Focus | null>(null);
    /** The time the up and down arrows keep (the start of the program chosen with left and right). */
    const cursor = useRef(earliest);
    /** A move made with the arrows here, whose program gets the focus once it shows. */
    const moved = useRef(false);
    const grid = useRef<HTMLDivElement>(null);

    // The hours never start before now
    useEffect(() => setWindowStart(start => Math.max(start, earliest)), [ earliest ]);

    const channelsQuery = useQuery({
        queryKey: [ 'TvGuide', 'channels', user?.Id ],
        queryFn: async ({ signal }) => (await getLiveTvApi(api!).getLiveTvChannels({
            userId: user?.Id,
            enableImages: true,
            imageTypeLimit: 1,
            enableImageTypes: [ ImageType.Primary ],
            enableUserData: false,
            addCurrentProgram: false
        }, { signal })).data.Items ?? [],
        enabled: Boolean(api && user?.Id),
        staleTime: 5 * 60_000
    });
    const channels = useMemo(() => (channelsQuery.data ?? []).filter(c => c.Id), [ channelsQuery.data ]);

    // The programs of the channels on screen (and the next ones), by groups of channels
    const chunks = useMemo(() => {
        const first = Math.floor(topRow / CHUNK);
        const last = Math.floor(Math.min(channels.length - 1, topRow + visibleRows + 1) / CHUNK);
        const list: number[] = [];
        for (let i = first; i <= last; i++) list.push(i);
        return list;
    }, [ topRow, visibleRows, channels.length ]);

    const programQueries = useQueries({
        queries: chunks.map(chunk => ({
            queryKey: [ 'TvGuide', 'programs', user?.Id, chunk, earliest, channels.length ],
            queryFn: async ({ signal }: { signal: AbortSignal }) => {
                const ids = channels.slice(chunk * CHUNK, (chunk + 1) * CHUNK).map(c => c.Id!);
                const items = (await getLiveTvApi(api!).getLiveTvPrograms({
                    userId: user?.Id,
                    channelIds: ids,
                    minEndDate: new Date(earliest).toISOString(),
                    maxStartDate: new Date(earliest + HOURS_AHEAD * 60 * MINUTE).toISOString(),
                    sortBy: [ ItemSortBy.StartDate ],
                    enableImages: true,
                    imageTypeLimit: 1,
                    enableImageTypes: [ ImageType.Primary, ImageType.Thumb ],
                    enableUserData: false,
                    fields: [ ItemFields.Overview ]
                }, { signal })).data.Items ?? [];
                const byChannel = new Map<string, Program[]>(ids.map(id => [ id, [] ]));
                for (const item of items) byChannel.get(item.ChannelId ?? '')?.push(toProgram(item));
                return byChannel;
            },
            enabled: Boolean(api && channels.length),
            staleTime: 5 * 60_000
        }))
    });

    /** The programs of a row, sorted; undefined while they load. */
    const programsOf = useCallback((row: number): Program[] | undefined => {
        const channel = channels[row];
        if (!channel?.Id) return undefined;
        const index = chunks.indexOf(Math.floor(row / CHUNK));
        const loaded = index < 0 ? undefined : programQueries[index]?.data;
        if (!loaded) return undefined;
        const list = (loaded.get(channel.Id) ?? []).filter(p => p.end > earliest);
        return list.length ? list : [ noGuide(channel.Id, earliest) ];
    }, [ channels, chunks, programQueries, earliest ]);

    // Sizes: the rows that fit under the grid's top, and the width of two hours
    useLayoutEffect(() => {
        const measure = () => {
            const el = grid.current;
            if (!el) return;
            const top = el.getBoundingClientRect().top;
            setVisibleRows(Math.max(3, Math.floor((window.innerHeight - top - 40) / ROW)));
            setTrackWidth(Math.max(600, el.clientWidth - CHANNEL_COLUMN));
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [ channels.length ]);
    const pxPerMinute = trackWidth / (SPAN / MINUTE);

    // The row in focus stays on screen
    useEffect(() => {
        if (!focus) return;
        setTopRow(top => {
            if (focus.row < top) return focus.row;
            if (focus.row >= top + visibleRows) return focus.row - visibleRows + 1;
            return top;
        });
    }, [ focus, visibleRows ]);

    // A row reached with up or down while its programs loaded: the one at the kept time, once they are there
    useEffect(() => {
        if (!focus || focus.id) return;
        const list = programsOf(focus.row);
        const target = list && programAt(list, cursor.current);
        if (target) setFocus({ row: focus.row, id: target.id });
    }, [ focus, programsOf ]);

    // The focus follows the program chosen with the arrows
    useEffect(() => {
        if (!focus?.id || !moved.current) return;
        const el = grid.current?.querySelector<HTMLElement>(`[data-row="${focus.row}"][data-program="${focus.id}"]`);
        if (!el) return;
        if (document.activeElement !== el) el.focus({ preventScroll: true });
        moved.current = false;
    });

    const goTo = useCallback((row: number, program: Program | undefined, keep: number) => {
        moved.current = true;
        cursor.current = keep;
        remembered = { row, time: keep };
        setFocus({ row, id: program?.id ?? '' });
    }, []);

    // Back from a program or a channel: the focus where it was
    const restored = useRef(false);
    useEffect(() => {
        if (restored.current || !channels.length) return;
        restored.current = true;
        if (!remembered || remembered.row >= channels.length) return;
        const keep = Math.max(remembered.time, earliest);
        setWindowStart(windowFor(keep, earliest, earliest));
        goTo(remembered.row, undefined, keep);
    }, [ channels.length, earliest, goTo ]);

    /** Left or right in the row in focus. False when left goes on to the menu. */
    const moveAcross = useCallback((current: Focus, right: boolean) => {
        const list = programsOf(current.row) ?? [];
        const index = list.findIndex(p => p.id === current.id);
        const step = right ?
            stepRight(list[index], list[index + 1], windowStart, earliest) :
            stepLeft(list[index], list[index - 1], windowStart, earliest);
        if (!step) return right;
        setWindowStart(step.windowStart);
        goTo(current.row, step.program, Math.max(step.program.start, step.windowStart));
        return true;
    }, [ programsOf, windowStart, earliest, goTo ]);

    /** Up or down to the program at the kept time. False when up goes on to the tabs. */
    const moveDown = useCallback((current: Focus, down: boolean) => {
        const row = current.row + (down ? 1 : -1);
        if (row < 0) return false;
        if (row < channels.length) {
            const list = programsOf(row);
            goTo(row, list && programAt(list, cursor.current), cursor.current);
        }
        return true;
    }, [ programsOf, channels.length, goTo ]);

    const onKeyDown = useCallback((e: KeyboardEvent) => {
        if (!focus?.id) return;
        let handled = false;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') handled = moveAcross(focus, e.key === 'ArrowRight');
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') handled = moveDown(focus, e.key === 'ArrowDown');
        if (!handled) return;
        e.preventDefault();
        // Left that only moved the hours back keeps the focus where it was: not a reason to open the menu
        markKeyUsed(e);
    }, [ focus, moveAcross, moveDown ]);

    // The arrows of the remote, for the whole grid (its cells are the buttons); before the TV navigation of the app,
    // which moves on only when they were not used here
    useEffect(() => {
        const el = grid.current;
        el?.addEventListener('keydown', onKeyDown);
        return () => el?.removeEventListener('keydown', onKeyDown);
    }, [ onKeyDown, channels.length ]);

    const onFocusCell = useCallback((row: number, program: Program, from: EventTarget | null) => {
        if (focus?.row === row && focus.id === program.id) return;
        if (from instanceof Node && grid.current?.contains(from)) {
            // Within the grid (the mouse, a tap): the arrows keep this program's time
            cursor.current = Math.max(program.start, windowStart);
            remembered = { row, time: cursor.current };
            setFocus({ row, id: program.id });
            return;
        }
        // From outside (the tabs, the menu): to the program of the hours on screen in that channel, what is on now
        // when they start now, not the one that happened to be next to where the focus came from
        const keep = Math.max(windowStart, Math.min(Date.now(), windowStart + SPAN - MINUTE));
        const list = programsOf(row);
        goTo(row, (list && programAt(list, keep)) ?? program, keep);
    }, [ focus, windowStart, programsOf, goTo ]);

    const open = useCallback((channel: BaseItemDto, program: Program) => {
        if (!program.item || isOnNow(program, Date.now())) {
            void playbackManager.play({ ids: [ channel.Id! ], serverId: channel.ServerId ?? api?.basePath });
        } else {
            appRouter.showItem(program.item);
        }
    }, [ api ]);

    if (channelsQuery.isPending) return <div className='tvGuide tvGuide--message'><CircularProgress size={56} sx={{ color: '#00a4dc' }} /></div>;
    if (!channels.length) return <div className='tvGuide tvGuide--message'>{globalize.translate('TvGuideEmpty')}</div>;

    const focusedChannel = focus ? channels[focus.row] : undefined;
    const focusedProgram = focus?.id ? programsOf(focus.row)?.find(p => p.id === focus.id) : undefined;
    const nowLeft = ((now - windowStart) / MINUTE) * pxPerMinute;

    return (
        <div className='tvGuide'>
            <Preview api={api} channel={focusedChannel} program={focusedProgram} now={now} />

            <div className='tvGuide-times' style={{ paddingLeft: CHANNEL_COLUMN }}>
                <span className='tvGuide-day' style={{ width: CHANNEL_COLUMN }}>{dayLabel(windowStart)}</span>
                {windowSteps(windowStart).map(step => (
                    <span key={step} className='tvGuide-time' style={{ left: CHANNEL_COLUMN + ((step - windowStart) / MINUTE) * pxPerMinute }}>
                        {time(step)}
                    </span>
                ))}
                {windowStart > earliest && <span className='tvGuide-earlier' aria-hidden='true'>‹</span>}
                <span className='tvGuide-later' aria-hidden='true'>›</span>
            </div>

            <div ref={grid} className='tvGuide-grid' role='region' aria-label={globalize.translate('Guide')}>
                {channels.slice(topRow, topRow + visibleRows).map((channel, i) => {
                    const row = topRow + i;
                    const list = programsOf(row);
                    return (
                        <div key={channel.Id} className='tvGuide-row' style={{ height: ROW }}>
                            <div className='tvGuide-channel' style={{ width: CHANNEL_COLUMN }}>
                                <span className='tvGuide-number'>{channel.ChannelNumber ?? channel.Number}</span>
                                {channel.ImageTags?.Primary ?
                                    <img className='tvGuide-logo' src={imageUrl(api!, channel.Id!, 'Primary', channel.ImageTags.Primary, 160)} alt={channel.Name ?? ''} /> :
                                    <span className='tvGuide-name'>{channel.Name}</span>}
                            </div>
                            <div className='tvGuide-track'>
                                {!list && <div className='tvGuide-loadingCell' />}
                                {list && inWindow(list, windowStart).map(program => (
                                    <GuideCell
                                        key={program.id}
                                        row={row}
                                        channel={channel}
                                        program={program}
                                        windowStart={windowStart}
                                        pxPerMinute={pxPerMinute}
                                        now={now}
                                        onFocusCell={onFocusCell}
                                        onOpen={open}
                                    />
                                ))}
                                {nowLeft >= 0 && nowLeft <= trackWidth && <div className='tvGuide-now' style={{ left: nowLeft }} />}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

interface GuideCellProps {
    row: number;
    channel: BaseItemDto;
    program: Program;
    windowStart: number;
    pxPerMinute: number;
    now: number;
    onFocusCell: (row: number, program: Program, from: EventTarget | null) => void;
    onOpen: (channel: BaseItemDto, program: Program) => void;
}

/** A program in the grid: a button the width of its hours on screen. */
const GuideCell: FC<GuideCellProps> = ({ row, channel, program, windowStart, pxPerMinute, now, onFocusCell, onOpen }) => {
    const onFocus = useCallback((e: React.FocusEvent) => onFocusCell(row, program, e.relatedTarget), [ onFocusCell, row, program ]);
    const onClick = useCallback(() => onOpen(channel, program), [ onOpen, channel, program ]);
    const box = cellBox(program, windowStart, pxPerMinute);
    const classes = [ 'tvGuide-cell' ];
    if (isOnNow(program, now)) classes.push('tvGuide-cell--now');
    if (program.start < windowStart) classes.push('tvGuide-cell--before');
    return (
        <button
            type='button'
            className={classes.join(' ')}
            data-row={row}
            data-program={program.id}
            style={{ left: box.left, width: box.width - 4 }}
            onFocus={onFocus}
            onClick={onClick}
        >
            <span className='tvGuide-title'>{program.item?.Name ?? globalize.translate('TvGuideNoInfo')}</span>
            {program.item && <span className='tvGuide-hours'>{time(program.start)}</span>}
        </button>
    );
};

interface PreviewProps {
    api: ReturnType<typeof useApi>['api'];
    channel?: BaseItemDto;
    program?: Program;
    now: number;
}

/** The program in focus: its channel, title, hours, what is left of it, its summary and its picture in the corner. */
const Preview: FC<PreviewProps> = ({ api, channel, program, now }) => {
    if (!channel || !program || !api) return <div className='tvGuide-preview' />;
    const item = program.item;
    const onNow = isOnNow(program, now);
    const picture = imageUrl(api, item?.Id ?? '', 'Primary', item?.ImageTags?.Primary, 640)
        ?? imageUrl(api, item?.Id ?? '', 'Thumb', item?.ImageTags?.Thumb, 640)
        ?? imageUrl(api, channel.Id!, 'Primary', channel.ImageTags?.Primary, 400);
    const progress = onNow ? (now - program.start) / (program.end - program.start) : 0;
    const left = Math.max(1, Math.round((program.end - now) / MINUTE));

    return (
        <div className='tvGuide-preview' aria-live='polite'>
            <div className='tvGuide-previewText'>
                <div className='tvGuide-previewChannel'>
                    {channel.ChannelNumber ?? channel.Number} · {channel.Name}
                </div>
                <h2 className='tvGuide-previewTitle'>{item?.Name ?? globalize.translate('TvGuideNoInfo')}</h2>
                {item?.EpisodeTitle && <div className='tvGuide-previewEpisode'>{item.EpisodeTitle}</div>}
                {item && (
                    <div className='tvGuide-previewMeta'>
                        {onNow && <span className='tvGuide-live'>{globalize.translate('Live')}</span>}
                        <span>{time(program.start)} – {time(program.end)}</span>
                        {onNow && <span>{globalize.translate('TvGuideMinutesLeft', left)}</span>}
                    </div>
                )}
                {onNow && <div className='tvGuide-progress'><div style={{ width: `${progress * 100}%` }} /></div>}
                {item?.Overview && <p className='tvGuide-previewOverview'>{item.Overview}</p>}
                <div className='tvGuide-hint'>{globalize.translate(onNow || !item ? 'TvGuideWatchHint' : 'TvGuideDetailsHint')}</div>
            </div>
            <div className='tvGuide-previewPicture'>
                {picture ?
                    <img src={picture} alt='' /> :
                    <span className='tvGuide-previewChannelName'>{channel.Name}</span>}
            </div>
        </div>
    );
};

export default TvGuide;
