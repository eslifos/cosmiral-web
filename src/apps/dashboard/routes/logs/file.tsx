import React, { type FC, type MouseEvent, memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Paper from '@mui/material/Paper';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import SearchIcon from '@mui/icons-material/Search';
import SensorsIcon from '@mui/icons-material/Sensors';
import VerticalAlignBottomIcon from '@mui/icons-material/VerticalAlignBottom';
import VerticalAlignTopIcon from '@mui/icons-material/VerticalAlignTop';
import WrapTextIcon from '@mui/icons-material/WrapText';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import Toast from 'apps/dashboard/components/Toast';
import { useServerLog } from 'apps/dashboard/features/logs/api/useServerLog';
import { LEVEL_COLORS, LOG_KINDS, type LogLevel, type LogLine, formatSize, logKind, parseLog } from 'apps/dashboard/features/logs/utils/logTypes';
import { Badge } from 'apps/dashboard/features/plugins/components/PluginCosmic';
import Loading from 'components/loading/LoadingComponent';
import Page from 'components/Page';
import globalize from 'lib/globalize';
import { copy } from 'scripts/clipboard';
import { useTargetChecked, useTargetValue } from 'hooks/useHandlers';

/** Lines rendered at once; older ones are hidden behind a button. */
const MAX_LINES = 3000;
const LEVELS: LogLevel[] = [ 'FTL', 'ERR', 'WRN', 'INF', 'DBG' ];
const LEVEL_LABELS: Record<LogLevel, string> = { FTL: 'LogLvlFatal', ERR: 'LogLvlError', WRN: 'LogLvlWarning', INF: 'LogLvlInfo', DBG: 'LogLvlDebug', VRB: 'LogLvlVerbose' };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The pieces of a text split by the search: every second one is a match. Keyed by where they start. */
const piecesOf = (text: string, re: RegExp) => {
    let at = 0;
    return text.split(re).map((p, i) => {
        const piece = { p, at, match: i % 2 === 1 };
        at += p.length;
        return piece;
    });
};

const Highlight: FC<{ text: string; re?: RegExp }> = ({ text, re }) => {
    const pieces = re ? piecesOf(text, re) : [ { p: text, at: 0, match: false } ];
    return (
        <>
            {pieces.map(({ p, at, match }) => (match ?
                <Box key={`m${at}`} component='mark' sx={{ background: '#ffca28', color: '#000', borderRadius: '3px', px: '2px' }}>{p}</Box> :
                <React.Fragment key={`t${at}`}>{p}</React.Fragment>))}
        </>
    );
};

interface LineProps {
    line: LogLine;
    re?: RegExp;
    wrap: boolean;
}

const LineView = ({ line, re, wrap }: LineProps) => {
    const color = line.level ? LEVEL_COLORS[line.level] : 'rgba(255,255,255,0.8)';
    const important = line.level === 'ERR' || line.level === 'FTL';
    return (
        <Box sx={{
            display: 'flex', gap: 1.5, px: 1, minHeight: '1.45em',
            background: important ? 'rgba(239,83,80,0.07)' : (line.level === 'WRN' && 'rgba(255,202,40,0.05)') || 'transparent',
            borderLeft: `2px solid ${line.start && line.level ? color : 'transparent'}`,
            '&:hover': { background: 'rgba(255,255,255,0.04)' }
        }}>
            <Box component='span' sx={{ color: 'rgba(255,255,255,0.25)', userSelect: 'none', minWidth: '4.5ch', textAlign: 'right', flexShrink: 0 }}>{line.n}</Box>
            <Box component='span' sx={{
                color: line.start ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.6)',
                whiteSpace: wrap ? 'pre-wrap' : 'pre', wordBreak: wrap ? 'break-word' : 'normal', flex: 1, minWidth: 0
            }}>
                {line.start && line.level ? (
                    <>
                        <Highlight text={line.text.slice(0, line.text.indexOf(']') + 1)} re={re} />
                        {' '}
                        <Box component='span' sx={{ color, fontWeight: 700 }}>[{line.level}]</Box>
                        <Highlight text={line.text.slice(line.text.indexOf(`[${line.level}]`) + line.level.length + 2)} re={re} />
                    </>
                ) : <Highlight text={line.text} re={re} />}
            </Box>
        </Box>
    );
};
const Line = memo(LineView);
Line.displayName = 'LogLine';

/** A button that shows only the lines of a level (or all again). */
const LevelButton: FC<{ level: LogLevel; on: boolean; count?: number; onToggle: (level: LogLevel) => void }> = ({ level, on, count, onToggle }) => {
    const c = LEVEL_COLORS[level];
    const toggle = useCallback((e: MouseEvent<HTMLElement>) => {
        e.preventDefault();
        onToggle(level);
    }, [ level, onToggle ]);
    return (
        <Box component='button' type='button' aria-pressed={on} onClick={toggle} sx={{
            all: 'unset', cursor: 'pointer', px: 1, py: 0.4, borderRadius: '8px', fontSize: '0.72rem', fontWeight: 700,
            color: on ? '#000' : c, background: on ? c : `${c}17`, border: `1px solid ${c}55`
        }}>
            {globalize.translate(LEVEL_LABELS[level])} · {count}
        </Box>
    );
};

interface LogSearchProps {
    query: string;
    onQuery: (e: { target: { value: string } }) => void;
    matchCount: number;
    onlyMatches: boolean;
    onOnlyMatches: (e: { target: { checked: boolean } }) => void;
}

/** The search in the file, with how many lines match and the switch to show only those. */
const LogSearch: FC<LogSearchProps> = ({ query, onQuery, matchCount, onlyMatches, onOnlyMatches }) => (
    <>
        <TextField
            size='small'
            placeholder={globalize.translate('LogFind')}
            value={query}
            onChange={onQuery}
            sx={{ flex: '1 1 220px' }}
            slotProps={{ input: {
                startAdornment: <InputAdornment position='start'><SearchIcon fontSize='small' /></InputAdornment>,
                endAdornment: query ? <InputAdornment position='end'><Typography sx={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)' }}>{matchCount}</Typography></InputAdornment> : undefined
            } }}
        />
        {query && (
            <Box component='label' sx={{ display: 'flex', alignItems: 'center', fontSize: '0.78rem', color: 'rgba(255,255,255,0.7)', cursor: 'pointer' }}>
                <Switch size='small' checked={onlyMatches} onChange={onOnlyMatches} />
                {globalize.translate('LogOnlyMatches')}
            </Box>
        )}
    </>
);

/** The button that watches the file live, as it looks when on and when off. */
const LIVE_ON = { variant: 'contained', color: 'success', label: 'Unwatch' } as const;
const LIVE_OFF = { variant: 'outlined', color: 'primary', label: 'Watch' } as const;

/** The file: its kind, size, lines and whether it is watched live. */
const LogHeader: FC<{ fileName?: string; log?: string; lineCount: number; live: boolean }> = ({ fileName, log, lineCount, live }) => {
    const kind = LOG_KINDS[logKind(fileName)];
    const bytes = log ? new Blob([ log ]).size : 0;
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
            <Box sx={{
                width: 44, height: 44, borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: `${kind.color}1f`, border: `1px solid ${kind.color}44`, '& svg': { color: kind.color }
            }}>{kind.icon}</Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography component='h1' sx={{ fontFamily: 'monospace', fontSize: { xs: '1rem', md: '1.25rem' }, fontWeight: 700, overflowWrap: 'anywhere' }}>{fileName}</Typography>
                <Box sx={{ display: 'flex', gap: 0.75, mt: 0.5, flexWrap: 'wrap' }}>
                    <Badge label={globalize.translate(kind.labelKey)} color={kind.color} />
                    {log && <Badge label={formatSize(bytes)} color='#aa5cc3' />}
                    {log && <Badge label={globalize.translate('LogLines', lineCount)} color='#26c6da' />}
                    {live && <Badge label={globalize.translate('LogLive')} color='#4caf50' dot />}
                </Box>
            </Box>
        </Box>
    );
};

interface LogViewerProps {
    viewerRef: React.RefObject<HTMLDivElement | null>;
    onScroll: () => void;
    hidden: number;
    onShowOlder: () => void;
    visible: LogLine[];
    re?: RegExp;
    wrap: boolean;
    /** Watching live but scrolled up: a button follows the new lines again. */
    paused: boolean;
    onFollow: () => void;
}

/** The lines, with the older ones behind a button. */
const LogViewer: FC<LogViewerProps> = ({ viewerRef, onScroll, hidden, onShowOlder, visible, re, wrap, paused, onFollow }) => (
    <>
        <Box ref={viewerRef} onScroll={onScroll} sx={{
            height: 'calc(100vh - 300px)', minHeight: 320, overflow: 'auto', py: 1,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: '0.76rem', lineHeight: 1.45,
            background: 'rgba(0,0,0,0.35)'
        }}>
            {hidden > 0 && (
                <Box sx={{ textAlign: 'center', py: 1 }}>
                    <Button size='small' onClick={onShowOlder}>{globalize.translate('LogShowOlder', hidden)}</Button>
                </Box>
            )}
            {visible.length ? visible.map(l => <Line key={l.n} line={l} re={re} wrap={wrap} />) : (
                <Typography sx={{ p: 2, color: 'rgba(255,255,255,0.5)', fontSize: '0.82rem' }}>{globalize.translate('LogNoLines')}</Typography>
            )}
        </Box>

        {paused && (
            <Box sx={{ p: 1, textAlign: 'center', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <Button size='small' startIcon={<VerticalAlignBottomIcon />} onClick={onFollow}>{globalize.translate('LogFollow')}</Button>
            </Box>
        )}
    </>
);

export const Component = () => {
    const { file: fileName } = useParams();
    const [ params ] = useSearchParams();
    const viewerRef = useRef<HTMLDivElement | null>(null);
    const [ live, setLive ] = useState(params.get('live') === '1');
    const [ follow, setFollow ] = useState(params.get('live') === '1');
    const [ wrap, setWrap ] = useState(true);
    const [ query, setQuery ] = useState('');
    const [ onlyMatches, setOnlyMatches ] = useState(true);
    const [ levels, setLevels ] = useState<LogLevel[]>([]);
    const [ showAll, setShowAll ] = useState(false);
    const [ toast, setToast ] = useState(false);
    const deferredQuery = useDeferredValue(query);

    const { isError, isPending, data: log, refetch, dataUpdatedAt } = useServerLog(fileName ?? '', live ? 2000 : false);

    const lines = useMemo(() => parseLog(log || ''), [ log ]);

    const counts = useMemo(() => {
        const c: Partial<Record<LogLevel, number>> = {};
        lines.forEach(l => {
            if (l.start && l.level) c[l.level] = (c[l.level] || 0) + 1;
        });
        return c;
    }, [ lines ]);

    const re = useMemo(() => (deferredQuery ? new RegExp(`(${escapeRe(deferredQuery)})`, 'gi') : undefined), [ deferredQuery ]);

    const filtered = useMemo(() => {
        const q = deferredQuery.toLowerCase();
        return lines.filter(l => {
            if (levels.length && (!l.level || !levels.includes(l.level))) return false;
            if (q && onlyMatches && !l.text.toLowerCase().includes(q)) return false;
            return true;
        });
    }, [ deferredQuery, levels, lines, onlyMatches ]);

    const matchCount = useMemo(() => (deferredQuery ? lines.filter(l => l.text.toLowerCase().includes(deferredQuery.toLowerCase())).length : 0), [ deferredQuery, lines ]);
    const hidden = showAll ? 0 : Math.max(0, filtered.length - MAX_LINES);
    const visible = hidden ? filtered.slice(hidden) : filtered;

    const toBottom = useCallback(() => {
        const el = viewerRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, []);
    const toTop = useCallback(() => {
        const el = viewerRef.current;
        if (el) el.scrollTop = 0;
        setFollow(false);
    }, []);

    useEffect(() => {
        if (follow) toBottom();
    }, [ follow, visible.length, dataUpdatedAt, toBottom ]);

    const onScroll = useCallback(() => {
        const el = viewerRef.current;
        if (!el || !live) return;
        const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        setFollow(atBottom);
    }, [ live ]);

    const toggleLive = useCallback(() => {
        if (!live) setFollow(true);
        setLive(!live);
    }, [ live ]);
    const toggleLevel = useCallback((lvl: LogLevel) => setLevels(cur => (cur.includes(lvl) ? cur.filter(x => x !== lvl) : [ ...cur, lvl ])), []);
    const onCopy = useCallback(async () => {
        await copy(filtered.length === lines.length ? (log || '') : filtered.map(l => l.text).join('\n'));
        setToast(true);
    }, [ filtered, lines.length, log ]);
    const onDownload = useCallback(() => {
        if (!log || !fileName) return;
        const url = URL.createObjectURL(new Blob([ log ], { type: 'text/plain' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
    }, [ fileName, log ]);
    const retry = useCallback(() => {
        refetch().catch(err => console.error('[LogPage] could not load the log', err));
    }, [ refetch ]);
    const onQuery = useTargetValue(setQuery);
    const onOnlyMatches = useTargetChecked(setOnlyMatches);
    const followAgain = useCallback(() => {
        setFollow(true);
        toBottom();
    }, [ toBottom ]);
    const closeToast = useCallback(() => setToast(false), []);
    const toggleWrap = useCallback(() => setWrap(v => !v), []);
    const showEverything = useCallback(() => setShowAll(true), []);

    const liveLook = live ? LIVE_ON : LIVE_OFF;
    const copyLabel = globalize.translate(filtered.length === lines.length ? 'Copy' : 'LogCopyFiltered');

    return (
        <Page id='logPage' title={fileName} className='mainAnimatedPage type-interior fullWidthContent'>
            <Toast open={toast} onClose={closeToast} message={globalize.translate('CopyLogSuccess')} />
            <Box className='content-primary' sx={{ pb: 4 }}>
                <Button component={Link} to='/dashboard/logs' startIcon={<ArrowBackIcon />} size='small' sx={{ mb: 1, mt: 1 }}>{globalize.translate('TabLogs')}</Button>

                <LogHeader fileName={fileName} log={log} lineCount={lines.length} live={live} />

                {isError && (
                    <Alert severity='error' sx={{ mb: 2 }} action={<Button color='inherit' size='small' onClick={retry}>{globalize.translate('Retry')}</Button>}>
                        {globalize.translate('LogLoadFailure')}
                    </Alert>
                )}

                {isPending ? <Loading /> : !isError && (
                    <Paper elevation={0} sx={{ borderRadius: '16px', overflow: 'hidden' }}>
                        {/* Toolbar */}
                        <Box sx={{ p: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                            <LogSearch query={query} onQuery={onQuery} matchCount={matchCount} onlyMatches={onlyMatches} onOnlyMatches={onOnlyMatches} />
                            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                                {LEVELS.filter(l => counts[l]).map(l => (
                                    <LevelButton key={l} level={l} on={levels.includes(l)} count={counts[l]} onToggle={toggleLevel} />
                                ))}
                            </Box>
                            <Box sx={{ flex: 1 }} />
                            <Button size='small' variant={liveLook.variant} color={liveLook.color} startIcon={<SensorsIcon />} onClick={toggleLive}>
                                {globalize.translate(liveLook.label)}
                            </Button>
                            <Tooltip title={globalize.translate('LogWrap')}>
                                <IconButton aria-label={globalize.translate('LogWrap')} size='small' onClick={toggleWrap} sx={{ color: wrap ? '#00a4dc' : undefined }}><WrapTextIcon fontSize='small' /></IconButton>
                            </Tooltip>
                            <Tooltip title={globalize.translate('LogTop')}><IconButton aria-label={globalize.translate('LogTop')} size='small' onClick={toTop}><VerticalAlignTopIcon fontSize='small' /></IconButton></Tooltip>
                            <Tooltip title={globalize.translate('LogBottom')}><IconButton aria-label={globalize.translate('LogBottom')} size='small' onClick={toBottom}><VerticalAlignBottomIcon fontSize='small' /></IconButton></Tooltip>
                            <Tooltip title={copyLabel}>
                                <IconButton aria-label={copyLabel} size='small' onClick={onCopy}><ContentCopyIcon fontSize='small' /></IconButton>
                            </Tooltip>
                            <Tooltip title={globalize.translate('Download')}><IconButton aria-label={globalize.translate('Download')} size='small' onClick={onDownload}><FileDownloadIcon fontSize='small' /></IconButton></Tooltip>
                        </Box>

                        {(levels.length > 0 || (query && onlyMatches)) && (
                            <Box sx={{ px: 1.5, py: 0.75, fontSize: '0.74rem', color: 'rgba(255,255,255,0.55)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                {globalize.translate('LogShowing', filtered.length, lines.length)}
                            </Box>
                        )}

                        <LogViewer viewerRef={viewerRef} onScroll={onScroll} hidden={hidden} onShowOlder={showEverything} visible={visible} re={re} wrap={wrap} paused={live && !follow} onFollow={followAgain} />
                    </Paper>
                )}
            </Box>
        </Page>
    );
};

Component.displayName = 'LogPage';
