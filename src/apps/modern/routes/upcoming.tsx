/**
 * Coming up — new episodes (and movies with a future release date) of the
 * library, by day, in a month calendar or a list. Uses Jellyfin's own metadata:
 * future episodes exist when the metadata provider (TVDB / TMDb) lists them.
 */
import React, { type FC, useCallback, useMemo, useState } from 'react';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { getImageApi } from '@jellyfin/sdk/lib/utils/api/image-api';
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';
import { useQuery } from '@tanstack/react-query';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import LiveTvRoundedIcon from '@mui/icons-material/LiveTvRounded';
import MovieRoundedIcon from '@mui/icons-material/MovieRounded';
import ViewListIcon from '@mui/icons-material/ViewList';
import { Link } from 'react-router-dom';

import Page from 'components/Page';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import { readPref, writePref } from 'utils/syncedPrefs';

import { type WithTmdbImage, tmdbImageUrl } from '../components/HomeFeed/tmdbImage';
import { touchGroupSx } from '../components/touchTarget';
import { useLiveLibraryRefresh } from '../components/HomeFeed/useLiveLibraryRefresh';
import { TEXT_TERTIARY } from 'themes/cosmic/textColors';
import { minText } from 'utils/tvText';

type View = 'calendar' | 'list';
type Filter = 'all' | 'shows' | 'movies';

const VIEW_KEY = 'upcomingView';
/** Narrower than this a month does not fit: the list by default, and a calendar of one week. */
const NARROW = '(max-width: 699.95px)';
const EP_COLOR = '#3987e5';
const MOVIE_COLOR = '#d95926';
const locale = () => globalize.getCurrentDateTimeLocale();

/** Upcoming release found on TMDb (server: /Discovery/Upcoming). */
interface UpcomingRelease {
    Kind: 'Episode' | 'Movie';
    TmdbId: number;
    Title: string;
    ReleaseDate: string;
    Overview?: string | null;
    ImageUrl?: string | null;
    ImagePath?: string | null;
    SeriesId?: string | null;
    SeriesName?: string | null;
    SeasonNumber?: number | null;
    EpisodeNumber?: number | null;
    CollectionName?: string | null;
    RelatedItemId?: string | null;
}

/** Library item, or a TMDb release shown like one (its picture: the TMDb file, asked to the server). */
type CalItem = BaseItemDto & { Tmdb?: WithTmdbImage | null; Saga?: string | null; LinkId?: string | null };

const normId = (id?: string | null) => (id || '').replace(/-/g, '').toLowerCase();

const fromRelease = (r: UpcomingRelease): CalItem => (r.Kind === 'Episode' ? {
    Id: `tmdb-${r.TmdbId}-${r.SeasonNumber}-${r.EpisodeNumber}`,
    Type: BaseItemKind.Episode,
    Name: r.Title,
    SeriesId: r.SeriesId,
    SeriesName: r.SeriesName,
    ParentIndexNumber: r.SeasonNumber,
    IndexNumber: r.EpisodeNumber,
    PremiereDate: r.ReleaseDate,
    LocationType: 'Virtual'
} : {
    Id: `tmdb-movie-${r.TmdbId}`,
    Type: BaseItemKind.Movie,
    Name: r.Title,
    PremiereDate: r.ReleaseDate,
    LocationType: 'Virtual',
    Tmdb: { ImagePath: r.ImagePath, ImageUrl: r.ImageUrl },
    Saga: r.CollectionName,
    LinkId: r.RelatedItemId
});

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isAvailable = (i: BaseItemDto) => i.LocationType !== 'Virtual';
const episodeKey = (seriesId?: string | null, season?: number | null, episode?: number | null) => `${normId(seriesId)}-${season}-${episode}`;
/** A day and a half: the air date of TMDb and the one of the library can differ by the time zone. */
const NEAR_MS = 36 * 60 * 60 * 1000;

/**
 * The library can keep the "missing" placeholder of an episode after its file arrives: one item per episode, the
 * one with the file when there is one.
 */
const onePerEpisode = (items: CalItem[]) => {
    const real = new Set(items
        .filter(i => i.Type === BaseItemKind.Episode && isAvailable(i))
        .map(i => episodeKey(i.SeriesId, i.ParentIndexNumber, i.IndexNumber)));
    return items.filter(i => i.Type !== BaseItemKind.Episode || isAvailable(i)
        || !real.has(episodeKey(i.SeriesId, i.ParentIndexNumber, i.IndexNumber)));
};

/** Several episodes of one series on the same day are shown as one entry. */
interface Entry {
    key: string;
    item: CalItem;
    count: number;
    lastIndex?: number | null;
    available: boolean;
}

const groupDay = (items: CalItem[]): Entry[] => {
    const map = new Map<string, Entry>();
    items.forEach(i => {
        const key = i.Type === BaseItemKind.Episode ? `s${i.SeriesId}` : `m${i.Id}`;
        const cur = map.get(key);
        if (cur) {
            cur.count++;
            cur.lastIndex = Math.max(cur.lastIndex ?? 0, i.IndexNumber ?? 0);
            cur.available = cur.available && isAvailable(i);
        } else {
            map.set(key, { key, item: i, count: 1, lastIndex: i.IndexNumber, available: isAvailable(i) });
        }
    });
    return Array.from(map.values());
};

const entryLine = (e: Entry) => {
    const i = e.item;
    if (i.Type !== BaseItemKind.Episode) return i.Saga ? globalize.translate('UpcSagaRelease', i.Saga) : globalize.translate('UpcMovieRelease');
    const ep = e.count > 1 ? `E${i.IndexNumber}–${e.lastIndex}` : `E${i.IndexNumber}`;
    const time = i.PremiereDate && !i.PremiereDate.endsWith('T00:00:00.0000000Z') ?
        ` · ${new Date(i.PremiereDate).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })}` : '';
    const many = e.count > 1 ? globalize.translate('UpcEps', e.count) + ' ' : '';
    return `${many}S${i.ParentIndexNumber}·${ep}${time}`;
};

/** Two letters of a title (words that start with a letter or a digit), for an entry without a picture. */
const initials = (name?: string | null) => (name || '?')
    .split(/\s+/)
    .filter(w => (w !== '' && w[0].toLowerCase() !== w[0].toUpperCase()) || /^\d/.test(w))
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase() || '?';

/** Server cache first (w92, w154 on sharp screens); servers without it still have the TMDb address. */
const tmdbSources = (basePath: string, tmdb: WithTmdbImage) => {
    const small = tmdbImageUrl(basePath, tmdb, 'w92');
    const sharp = tmdbImageUrl(basePath, tmdb, 'w154');
    const list: { src: string; srcSet?: string }[] = [];
    if (small) list.push({ src: small, srcSet: small + ' 1x, ' + sharp + ' 2x' });
    if (tmdb.ImageUrl) list.push({ src: tmdb.ImageUrl });
    return list;
};

/**
 * The small poster of an entry: from the library, or the TMDb one from the server cache (w92, w154 on sharp
 * screens; never the original size). If no picture loads: the initials, or the icon of the kind when it is tiny.
 */
const EntryThumb: FC<{ item: CalItem; compact?: boolean; color: string }> = ({ item, compact, color }) => {
    const { api } = useApi();
    const sources = useMemo(() => {
        if (!api) return [];
        if (item.Tmdb) return tmdbSources(api.basePath, item.Tmdb);
        const id = item.Type === BaseItemKind.Episode ? item.SeriesId : item.Id;
        return id && !id.startsWith('tmdb-') ? [ { src: getImageApi(api).getItemImageUrlById(id, ImageType.Primary, { maxHeight: compact ? 60 : 120 }) } ] : [];
    }, [ api, compact, item ]);
    const [ failed, setFailed ] = useState(0);
    const onError = useCallback(() => setFailed(n => n + 1), []);
    const box = { width: compact ? 20 : 36, height: compact ? 30 : 54, borderRadius: '4px', flexShrink: 0 };
    const source = sources[failed];

    if (!source) {
        const Icon = item.Type === BaseItemKind.Episode ? LiveTvRoundedIcon : MovieRoundedIcon;
        return (
            <Box aria-hidden='true' className='upcThumbFallback' sx={{ ...box, display: 'grid', placeItems: 'center', color: '#fff', background: `linear-gradient(160deg, ${color}cc, ${color}55)`, fontSize: minText('0.72rem'), fontWeight: 800 }}>
                {compact ? <Icon sx={{ fontSize: 14 }} /> : initials(item.SeriesName || item.Name)}
            </Box>
        );
    }
    return (
        <Box component='img' key={source.src} src={source.src} srcSet={source.srcSet} alt='' loading='lazy' decoding='async' referrerPolicy='no-referrer' onError={onError}
            sx={{ ...box, objectFit: 'cover', background: 'rgba(255,255,255,0.06)' }} />
    );
};

const EntryChip: FC<{ e: Entry; compact?: boolean }> = ({ e, compact }) => {
    const i = e.item;
    const color = i.Type === BaseItemKind.Episode ? EP_COLOR : MOVIE_COLOR;
    const linkId = i.Type === BaseItemKind.Episode ? (i.SeriesId || i.Id) : (i.LinkId || i.Id);
    const isNew = i.Type === BaseItemKind.Episode && i.IndexNumber === 1;

    return (
        <Box component={Link} to={`/details?id=${linkId}`} title={`${i.SeriesName || i.Name} — ${entryLine(e)}`} sx={{
            display: 'flex', alignItems: 'center', gap: 0.75, p: compact ? 0.5 : 1, borderRadius: '8px', textDecoration: 'none', color: 'inherit', minWidth: 0,
            background: e.available ? 'rgba(76,175,80,0.1)' : 'rgba(255,255,255,0.04)', borderLeft: `3px solid ${color}`,
            '&:hover': { background: 'rgba(255,255,255,0.08)' }
        }}>
            <EntryThumb item={i} compact={compact} color={color} />
            <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography noWrap sx={{ fontSize: compact ? minText('0.68rem') : '0.86rem', fontWeight: 700, color: '#fff', lineHeight: 1.25 }}>{i.SeriesName || i.Name}</Typography>
                <Typography noWrap sx={{ fontSize: compact ? minText('0.6rem') : minText('0.74rem'), color: 'rgba(255,255,255,0.55)' }}>{entryLine(e)}</Typography>
                {!compact && i.Type === BaseItemKind.Episode && i.Name && <Typography noWrap sx={{ fontSize: minText('0.72rem'), color: TEXT_TERTIARY }}>{i.Name}</Typography>}
            </Box>
            {isNew && <Box sx={{ px: 0.6, borderRadius: '6px', fontSize: minText('0.56rem'), fontWeight: 800, color: '#fff', background: '#8e44ad', flexShrink: 0 }}>{globalize.translate('UpcNew')}</Box>}
            {e.available && <Typography sx={{ color: '#4caf50', fontSize: compact ? minText('0.7rem') : '0.9rem', flexShrink: 0 }} title={globalize.translate('UpcAvailable')}>✓</Typography>}
        </Box>
    );
};

/** A day of the month grid: today lit, the days of other months darker. */
const cellBackground = (isToday: boolean, inMonth: boolean) => {
    if (isToday) return 'rgba(0,164,220,0.08)';
    return inMonth ? 'transparent' : 'rgba(0,0,0,0.25)';
};

/** The Monday of the week of a day. */
const mondayOf = (day: Date) => {
    const d = new Date(day);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
};

const addDays = (day: Date, n: number) => {
    const d = new Date(day);
    d.setDate(d.getDate() + n);
    return d;
};

/** A day of the week calendar: its initial, its number and a dot per release (blue episodes, orange movies). */
const WeekDay: FC<{ day: Date; dayKeyOf: string; entries: Entry[]; today: boolean; selected: boolean; onPick: (k: string) => void }> = ({
    day, dayKeyOf, entries, today, selected, onPick
}) => {
    const onClick = useCallback(() => onPick(dayKeyOf), [ dayKeyOf, onPick ]);
    const long = day.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
    let border = '1px solid transparent';
    if (selected) border = '1px solid #00a4dc';
    else if (today) border = '1px solid rgba(0,164,220,0.5)';
    return (
        <Box
            component='button'
            type='button'
            onClick={onClick}
            aria-pressed={selected}
            sx={{
                all: 'unset', boxSizing: 'border-box', cursor: 'pointer', minWidth: 0, minHeight: 72, py: 1, borderRadius: '12px',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5,
                background: selected ? 'rgba(0,164,220,0.18)' : 'rgba(255,255,255,0.04)', border,
                '&:focus-visible': { outline: '3px solid #fff', outlineOffset: 2 }
            }}
        >
            <Typography component='span' aria-hidden='true' sx={{ fontSize: minText('0.72rem'), fontWeight: 700, textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>
                {day.toLocaleDateString(locale(), { weekday: 'narrow' })}
            </Typography>
            <Typography component='span' sx={{ fontSize: '1.05rem', fontWeight: 800, color: today ? '#00a4dc' : '#fff' }}>
                {day.getDate()}
                {/* Read "30 · Monday, November 30: 3 releases": the number seen, then the whole day */}
                <span className='clipForScreenReader'> · {globalize.translate('UpcDayN', long, entries.length)}</span>
            </Typography>
            <Box aria-hidden='true' sx={{ display: 'flex', gap: '3px', minHeight: 7 }}>
                {entries.slice(0, 3).map(e => (
                    <Box key={e.key} sx={{ width: 7, height: 7, borderRadius: '50%', background: e.item.Type === BaseItemKind.Episode ? EP_COLOR : MOVIE_COLOR }} />
                ))}
            </Box>
        </Box>
    );
};

/** Phones: one week at a time, its seven days complete, and the releases of the day chosen below. */
const WeekCalendar: FC<{ week: Date; onWeek: (monday: Date) => void; byDay: Map<string, CalItem[]>; todayKey: string }> = ({ week, onWeek, byDay, todayKey }) => {
    const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [ week ]);
    const keys = days.map(dayKey);
    const [ chosen, setChosen ] = useState<string | null>(null);
    let selected = keys.find(k => byDay.has(k)) ?? keys[0];
    if (keys.includes(todayKey)) selected = todayKey;
    if (chosen && keys.includes(chosen)) selected = chosen;
    const onPrev = useCallback(() => onWeek(addDays(week, -7)), [ onWeek, week ]);
    const onNext = useCallback(() => onWeek(addDays(week, 7)), [ onWeek, week ]);
    const label = `${days[0].toLocaleDateString(locale(), { day: 'numeric', month: 'short' })} – ${days[6].toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}`;
    const entries = groupDay(byDay.get(selected) || []);
    const selectedDay = days[keys.indexOf(selected)];
    return (
        <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <IconButton onClick={onPrev} aria-label={globalize.translate('UpcPrevWeek')}><ChevronLeftIcon /></IconButton>
                <Typography aria-live='polite' sx={{ flex: 1, fontSize: '1.05rem', fontWeight: 800, color: '#fff', textAlign: 'center' }}>{label}</Typography>
                <IconButton onClick={onNext} aria-label={globalize.translate('UpcNextWeek')}><ChevronRightIcon /></IconButton>
            </Box>
            <Box role='group' aria-label={label} sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 0.5, mb: 2 }}>
                {days.map((d, i) => (
                    <WeekDay key={keys[i]} day={d} dayKeyOf={keys[i]} entries={groupDay(byDay.get(keys[i]) || [])} today={keys[i] === todayKey} selected={keys[i] === selected} onPick={setChosen} />
                ))}
            </Box>
            <Typography sx={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '1.2px', textTransform: 'uppercase', color: selected === todayKey ? '#00a4dc' : 'rgba(255,255,255,0.6)', mb: 1 }}>
                {selected === todayKey ? globalize.translate('StsToday') : selectedDay.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}
            </Typography>
            {entries.length ? (
                <Stack spacing={1}>{entries.map(e => <EntryChip key={e.key} e={e} />)}</Stack>
            ) : (
                <Typography sx={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem' }}>{globalize.translate('UpcNothingDay')}</Typography>
            )}
        </>
    );
};

const UpcomingPage: FC = () => {
    const { api, user } = useApi();
    // New episodes get the check as soon as the scan adds them
    useLiveLibraryRefresh();
    const narrow = useMediaQuery(NARROW, { noSsr: true });
    // What the person chose; without a choice, the list on a phone (a month does not fit) and the calendar elsewhere
    const [ view, setView ] = useState<View>(() => {
        let saved: View | null = null;
        try {
            saved = readPref(VIEW_KEY) as View | null;
        } catch {
            // storage blocked
        }
        return saved || (window.matchMedia?.(NARROW).matches ? 'list' : 'calendar');
    });
    const [ week, setWeek ] = useState(() => mondayOf(new Date()));
    const [ filter, setFilter ] = useState<Filter>('all');
    const [ month, setMonth ] = useState(() => {
        const d = new Date();
        return new Date(d.getFullYear(), d.getMonth(), 1);
    });
    const [ expanded, setExpanded ] = useState<string | null>(null);

    // Calendar grid: Monday of the first week to Sunday of the last week of the month.
    const gridStart = useMemo(() => {
        const d = new Date(month);
        d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
        return d;
    }, [ month ]);
    const gridEnd = useMemo(() => {
        const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
        const d = new Date(last);
        d.setDate(d.getDate() + (6 - ((d.getDay() + 6) % 7)));
        d.setHours(23, 59, 59);
        return d;
    }, [ month ]);

    // List view: from today up to 3 months ahead.
    const range = useMemo(() => {
        if (view === 'calendar' && narrow) {
            const to = addDays(week, 6);
            to.setHours(23, 59, 59);
            return { from: week, to };
        }
        if (view === 'calendar') return { from: gridStart, to: gridEnd };
        const from = new Date();
        from.setHours(0, 0, 0, 0);
        const to = new Date(from);
        to.setMonth(to.getMonth() + 3);
        return { from, to };
    }, [ gridEnd, gridStart, narrow, view, week ]);

    const { data: items, isFetching } = useQuery({
        queryKey: [ 'Upcoming', user?.Id, range.from.toISOString(), range.to.toISOString() ],
        queryFn: async ({ signal }) => {
            const res = await getLibraryApi(api!).getItems({
                userId: user?.Id,
                recursive: true,
                includeItemTypes: [ BaseItemKind.Episode, BaseItemKind.Movie ],
                minPremiereDate: range.from.toISOString(),
                maxPremiereDate: range.to.toISOString(),
                sortBy: [ ItemSortBy.PremiereDate, ItemSortBy.SortName ],
                fields: [ ItemFields.PrimaryImageAspectRatio ],
                enableUserData: false,
                imageTypeLimit: 1,
                limit: 5000
            }, { signal });
            return res.data.Items || [];
        },
        enabled: !!api && !!user,
        staleTime: 5 * 60 * 1000
    });

    // Announced on TMDb but not in the library yet: next episodes of running series and future saga movies
    const { data: releases, isFetching: isFetchingTmdb } = useQuery({
        queryKey: [ 'UpcomingTmdb', user?.Id, range.from.toISOString(), range.to.toISOString() ],
        queryFn: async ({ signal }) => {
            try {
                const res = await api!.axiosInstance.get<UpcomingRelease[]>(`${api!.basePath}/Discovery/Upcoming`, {
                    headers: { Authorization: api!.authorizationHeader },
                    params: { from: range.from.toISOString(), to: range.to.toISOString() },
                    signal
                });
                return res.data || [];
            } catch {
                return [] as UpcomingRelease[]; // server without the endpoint
            }
        },
        enabled: !!api && !!user,
        staleTime: 30 * 60 * 1000
    });

    const merged = useMemo<CalItem[]>(() => {
        const library = onePerEpisode((items || []) as CalItem[]);
        const known = new Set(library
            .filter(i => i.Type === BaseItemKind.Episode)
            .map(i => episodeKey(i.SeriesId, i.ParentIndexNumber, i.IndexNumber)));
        // TMDb may count the episodes another way (anime: one long season): an episode of the same series in the
        // library a day around is the same one
        const near = (r: UpcomingRelease) => library.some(i => i.Type === BaseItemKind.Episode
            && normId(i.SeriesId) === normId(r.SeriesId) && !!i.PremiereDate
            && Math.abs(new Date(i.PremiereDate).getTime() - new Date(r.ReleaseDate).getTime()) <= NEAR_MS);
        const extra = (releases || [])
            .filter(r => r.Kind !== 'Episode' || (!known.has(episodeKey(r.SeriesId, r.SeasonNumber, r.EpisodeNumber)) && !near(r)))
            .map(fromRelease);
        return [ ...library, ...extra ];
    }, [ items, releases ]);

    const filtered = useMemo(() => merged.filter(i =>
        filter === 'all' || (filter === 'shows' ? i.Type === BaseItemKind.Episode : i.Type === BaseItemKind.Movie)), [ filter, merged ]);

    const byDay = useMemo(() => {
        const map = new Map<string, CalItem[]>();
        filtered.forEach(i => {
            if (!i.PremiereDate) return;
            const k = dayKey(new Date(i.PremiereDate));
            map.set(k, [ ...(map.get(k) || []), i ]);
        });
        return map;
    }, [ filtered ]);

    const counts = useMemo(() => ({
        episodes: filtered.filter(i => i.Type === BaseItemKind.Episode).length,
        movies: filtered.filter(i => i.Type === BaseItemKind.Movie).length,
        available: filtered.filter(isAvailable).length
    }), [ filtered ]);
    const isAdmin = !!user?.Policy?.IsAdministrator;

    const onView = useCallback((_: React.MouseEvent<HTMLElement>, v: View | null) => {
        if (!v) return;
        setView(v);
        try {
            writePref(VIEW_KEY, v);
        } catch {
            // storage blocked
        }
    }, []);
    const onFilter = useCallback((_: React.MouseEvent<HTMLElement>, v: Filter | null) => {
        if (v) setFilter(v);
    }, []);
    const onPrevMonth = useCallback(() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1)), []);
    const onNextMonth = useCallback(() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1)), []);
    // "N more" of a day, and "less"
    const onToggleDay = useCallback((e: React.MouseEvent<HTMLElement>) => {
        const day = e.currentTarget.dataset.day ?? null;
        setExpanded(cur => (cur === day ? null : day));
    }, []);

    const todayKey = dayKey(new Date());
    const cells: Date[] = [];
    for (let d = new Date(gridStart); d <= gridEnd; d.setDate(d.getDate() + 1)) cells.push(new Date(d));
    const listDays = Array.from(byDay.keys()).sort();

    const chip = (label: string, color: string) => (
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, px: 1.25, py: 0.4, borderRadius: '20px', fontSize: minText('0.74rem'), fontWeight: 700, color: '#fff', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <Box sx={{ width: 8, height: 8, borderRadius: '50%', background: color }} />{label}
        </Box>
    );

    return (
        <Page id='upcomingPage' title={globalize.translate('UpcTitle')} className='mainAnimatedPage libraryPage noSecondaryNavPage'>
            <Box sx={{ px: { xs: '4%', md: '3.3%' }, pb: 14 }}>
                <Typography component='h1' sx={{ fontSize: { xs: '1.6rem', md: '2rem' }, fontWeight: 800, color: '#fff' }}>{globalize.translate('UpcTitle')}</Typography>
                <Typography sx={{ fontSize: '0.86rem', color: 'rgba(255,255,255,0.55)', mb: 2 }}>{globalize.translate('UpcSubtitle')}</Typography>

                <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
                    <ToggleButtonGroup size='small' exclusive value={view} onChange={onView} sx={touchGroupSx}>
                        <ToggleButton value='list' sx={{ gap: 0.75, textTransform: 'none' }}><ViewListIcon fontSize='small' />{globalize.translate('UpcList')}</ToggleButton>
                        <ToggleButton value='calendar' sx={{ gap: 0.75, textTransform: 'none' }}><CalendarMonthIcon fontSize='small' />{globalize.translate('UpcCalendar')}</ToggleButton>
                    </ToggleButtonGroup>
                    <ToggleButtonGroup size='small' exclusive value={filter} onChange={onFilter} sx={touchGroupSx}>
                        <ToggleButton value='all' sx={{ textTransform: 'none' }}>{globalize.translate('All')}</ToggleButton>
                        <ToggleButton value='shows' sx={{ textTransform: 'none' }}>{globalize.translate('Shows')}</ToggleButton>
                        <ToggleButton value='movies' sx={{ textTransform: 'none' }}>{globalize.translate('Movies')}</ToggleButton>
                    </ToggleButtonGroup>
                    {(isFetching || isFetchingTmdb) && <CircularProgress size={18} />}
                    <Box sx={{ flex: 1 }} />
                    {chip(globalize.translate('UpcEpisodesN', counts.episodes), EP_COLOR)}
                    {chip(globalize.translate('UpcMoviesN', counts.movies), MOVIE_COLOR)}
                    {/* "0 available" says nothing: only shown when something is already in the library */}
                    {counts.available > 0 && chip(`✓ ${globalize.translate('UpcAvailableN', counts.available)}`, '#4caf50')}
                </Box>

                {view === 'calendar' && narrow && <WeekCalendar week={week} onWeek={setWeek} byDay={byDay} todayKey={todayKey} />}
                {view === 'calendar' && !narrow && (
                    <>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                            <IconButton onClick={onPrevMonth} aria-label={globalize.translate('Previous')}><ChevronLeftIcon /></IconButton>
                            <Typography sx={{ fontSize: '1.3rem', fontWeight: 800, color: '#fff', minWidth: 200, textAlign: 'center', '&::first-letter': { textTransform: 'uppercase' } }}>
                                {month.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}
                            </Typography>
                            <IconButton onClick={onNextMonth} aria-label={globalize.translate('Next')}><ChevronRightIcon /></IconButton>
                        </Box>
                        <Paper elevation={0} sx={{ borderRadius: '16px', overflow: 'hidden', overflowX: 'auto' }}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(120px, 1fr))', minWidth: 840 }}>
                                {cells.slice(0, 7).map(d => (
                                    <Typography key={`h${d.getDay()}`} sx={{ px: 1, py: 0.75, fontSize: minText('0.7rem'), fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                                        {d.toLocaleDateString(locale(), { weekday: 'short' })}
                                    </Typography>
                                ))}
                                {cells.map(d => {
                                    const k = dayKey(d);
                                    const entries = groupDay(byDay.get(k) || []);
                                    const inMonth = d.getMonth() === month.getMonth();
                                    const isToday = k === todayKey;
                                    const open = expanded === k;
                                    const shown = open ? entries : entries.slice(0, 4);
                                    return (
                                        <Box key={k} sx={{
                                            minHeight: 130, p: 0.75, borderRight: '1px solid rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.05)',
                                            background: cellBackground(isToday, inMonth),
                                            outline: isToday ? '1px solid rgba(0,164,220,0.6)' : 'none', outlineOffset: -1
                                        }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
                                                <Typography sx={{ fontSize: '0.8rem', fontWeight: 700, color: inMonth ? '#fff' : TEXT_TERTIARY }}>{d.getDate()}</Typography>
                                                {isToday && <Box sx={{ px: 0.75, borderRadius: '6px', fontSize: minText('0.6rem'), fontWeight: 800, color: '#fff', background: '#0277bd' }}>{globalize.translate('StsToday')}</Box>}
                                                {entries.length > 0 && <Typography sx={{ ml: 'auto', fontSize: minText('0.62rem'), color: TEXT_TERTIARY }}>{entries.length}</Typography>}
                                            </Box>
                                            <Stack spacing={0.5}>
                                                {shown.map(e => <EntryChip key={e.key} e={e} compact />)}
                                                {entries.length > 4 && (
                                                    <Typography component='button' data-day={k} onClick={onToggleDay} sx={{ all: 'unset', cursor: 'pointer', fontSize: minText('0.66rem'), color: '#00a4dc', px: 0.5 }}>
                                                        {open ? globalize.translate('UpcLess') : globalize.translate('UpcMore', entries.length - 4)}
                                                    </Typography>
                                                )}
                                            </Stack>
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Paper>
                    </>
                )}
                {view === 'list' && listDays.length === 0 && (
                    <Paper elevation={0} sx={{ p: 4, textAlign: 'center', borderRadius: '16px' }}>
                        <Typography sx={{ color: 'rgba(255,255,255,0.6)' }}>{globalize.translate('UpcNothing')}</Typography>
                    </Paper>
                )}
                {view === 'list' && listDays.map(k => {
                    const d = new Date(`${k}T12:00:00`);
                    return (
                        <Box key={k} sx={{ mb: 2.5 }}>
                            <Typography sx={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '1.2px', textTransform: 'uppercase', color: k === todayKey ? '#00a4dc' : 'rgba(255,255,255,0.6)', mb: 1 }}>
                                {k === todayKey ? globalize.translate('StsToday') : d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}
                            </Typography>
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: 1 }}>
                                {groupDay(byDay.get(k) || []).map(e => <EntryChip key={e.key} e={e} />)}
                            </Box>
                        </Box>
                    );
                })}

                {isAdmin && !isFetching && !(items || []).some(i => i.Type === BaseItemKind.Episode && !isAvailable(i)) && (
                    <Paper elevation={0} sx={{ p: 2, mt: 2, borderRadius: '16px', border: '1px dashed rgba(0,164,220,0.45)', background: 'rgba(0,164,220,0.06)' }}>
                        <Typography sx={{ fontSize: '0.84rem', color: 'rgba(255,255,255,0.8)' }}>{globalize.translate('UpcEnableHint')}</Typography>
                    </Paper>
                )}
                <Typography sx={{ fontSize: minText('0.72rem'), color: TEXT_TERTIARY, mt: 2 }}>{globalize.translate('UpcNote')}</Typography>
            </Box>
        </Page>
    );
};

export default UpcomingPage;
