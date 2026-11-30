/**
 * "Live radio" in the Radio tab: the favorite stations of the listener, and the stations of a country, a genre or a
 * name to listen to and to save (see liveStations.ts).
 */
import type { Api } from '@jellyfin/sdk';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { type ChangeEvent, type FC, useCallback, useEffect, useMemo, useState } from 'react';

import toast from 'components/toast/toast';
import globalize from 'lib/globalize';

import { get } from '../QuickHome/parts';
import { countryName, countryOfLocale, LIVE_COUNTRIES, LIVE_GENRES, type LiveStation, playStation, searchPath, stationImage, stationLine } from './liveStations';

import './liveRadio.scss';

const NAME_MIN = 2;
const NAME_WAIT_MS = 400;

const favoritesKey = (userId: string) => [ 'MusicHub', userId, 'live-favorites' ];

const useFavorites = (api: Api, userId: string) => useQuery({
    queryKey: favoritesKey(userId),
    queryFn: ({ signal }) => get<LiveStation[]>(api, '/MusicHub/LiveRadio/Favorites', signal),
    staleTime: 5 * 60 * 1000
});

/** What is typed, once the listener stops typing. */
const useSettled = (text: string) => {
    const [ settled, setSettled ] = useState(text);
    useEffect(() => {
        const timer = setTimeout(() => setSettled(text), NAME_WAIT_MS);
        return () => clearTimeout(timer);
    }, [ text ]);
    return settled;
};

const Logo: FC<{ src?: string }> = ({ src }) => {
    const [ broken, setBroken ] = useState(false);
    const onError = useCallback(() => setBroken(true), []);
    return src && !broken ?
        <img src={src} alt='' loading='lazy' onError={onError} /> :
        <span className='lr-nologo' aria-hidden='true'>📻</span>;
};

const StationCard: FC<{ api: Api, station: LiveStation, favorite: boolean, busy: boolean, onPlay: (s: LiveStation) => void, onFavorite: (s: LiveStation, on: boolean) => void }> = ({
    api, station, favorite, busy, onPlay, onFavorite
}) => {
    const play = useCallback(() => onPlay(station), [ station, onPlay ]);
    const toggle = useCallback(() => onFavorite(station, !favorite), [ station, favorite, onFavorite ]);
    const line = stationLine(station, globalize.getCurrentLocale() || undefined);
    return (
        <li className='lr-card'>
            <button type='button' className='lr-play' onClick={play} disabled={busy} aria-label={globalize.translate('LrListenTo', station.Name)}>
                <Logo src={stationImage(api, station)} />
                <span className='lr-text'>
                    <b>{station.Name}</b>
                    {line && <small>{line}</small>}
                </span>
                <span className='lr-live' aria-hidden='true'>● {globalize.translate('LrLive')}</span>
            </button>
            <button
                type='button'
                className={favorite ? 'lr-fav is-on' : 'lr-fav'}
                onClick={toggle}
                aria-pressed={favorite}
                aria-label={globalize.translate(favorite ? 'LrRemoveFavorite' : 'LrAddFavorite', station.Name)}
                title={globalize.translate(favorite ? 'LrRemoveFavorite' : 'LrAddFavorite', station.Name)}
            >
                {favorite ? '★' : '☆'}
            </button>
        </li>
    );
};

const LiveRadio: FC<{ api: Api, userId: string, serverId: string }> = ({ api, userId, serverId }) => {
    const queryClient = useQueryClient();
    const locale = globalize.getCurrentLocale() || 'es-MX';
    const [ country, setCountry ] = useState(() => countryOfLocale(locale));
    const [ tag, setTag ] = useState('');
    const [ name, setName ] = useState('');
    const [ busy, setBusy ] = useState(false);
    const typed = useSettled(name);
    const nameTerm = typed.trim().length >= NAME_MIN ? typed.trim() : '';

    const { data: favorites } = useFavorites(api, userId);
    const favoriteIds = useMemo(() => new Set((favorites ?? []).map(s => s.Id)), [ favorites ]);
    const search = useQuery({
        queryKey: [ 'MusicHub', 'live-search', country, tag, nameTerm ],
        queryFn: ({ signal }) => get<LiveStation[]>(api, searchPath({ country, tag, name: nameTerm }), signal),
        staleTime: 30 * 60 * 1000
    });

    const countries = useMemo(() => {
        const codes = LIVE_COUNTRIES.includes(country) || !country ? LIVE_COUNTRIES : [ country, ...LIVE_COUNTRIES ];
        return codes.map(code => ({ code, name: countryName(code, locale) }));
    }, [ country, locale ]);

    const onPlay = useCallback((station: LiveStation) => {
        setBusy(true);
        void playStation(api, station, serverId, locale).finally(() => setBusy(false));
    }, [ api, serverId, locale ]);

    const onFavorite = useCallback((station: LiveStation, on: boolean) => {
        const key = favoritesKey(userId);
        const path = `${api.basePath}/MusicHub/LiveRadio/Favorites/${station.Id}`;
        const headers = { Authorization: api.authorizationHeader };
        const request = on ? api.axiosInstance.post(path, null, { headers }) : api.axiosInstance.delete(path, { headers });
        // Shown at once; if the server says no, it goes back
        const before = queryClient.getQueryData<LiveStation[]>(key);
        queryClient.setQueryData<LiveStation[]>(key, list => (on ? [ station, ...(list ?? []).filter(s => s.Id !== station.Id) ] : (list ?? []).filter(s => s.Id !== station.Id)));
        request.then(() => {
            toast(globalize.translate(on ? 'LrSaved' : 'LrRemoved', station.Name));
        }, () => {
            queryClient.setQueryData(key, before);
            toast(globalize.translate('LrFavoriteFailed'));
        }).finally(() => {
            void queryClient.invalidateQueries({ queryKey: key });
        });
    }, [ api, userId, queryClient ]);

    const onCountry = useCallback((e: ChangeEvent<HTMLSelectElement>) => setCountry(e.target.value), []);
    const onName = useCallback((e: ChangeEvent<HTMLInputElement>) => setName(e.target.value), []);
    const onTag = useCallback((e: React.MouseEvent<HTMLButtonElement>) => setTag(e.currentTarget.value), []);

    const stations = search.data ?? [];
    const card = (s: LiveStation) => <StationCard key={s.Id} api={api} station={s} favorite={favoriteIds.has(s.Id)} busy={busy} onPlay={onPlay} onFavorite={onFavorite} />;

    return (
        <div className='lr'>
            <p className='lr-help'>{globalize.translate('LrHelp')}</p>

            <h3 className='lr-title'>{globalize.translate('LrFavorites')}</h3>
            {favorites?.length ?
                <ul className='lr-grid focuscontainer-x'>{favorites.map(card)}</ul> :
                <p className='lr-empty'>{globalize.translate('LrNoFavorites')}</p>}

            <h3 className='lr-title'>{globalize.translate('LrFind')}</h3>
            <div className='lr-filters'>
                <label className='lr-field'>
                    <span>{globalize.translate('LrCountry')}</span>
                    <select value={country} onChange={onCountry}>
                        <option value=''>{globalize.translate('LrAllCountries')}</option>
                        {countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
                    </select>
                </label>
                <label className='lr-field is-name'>
                    <span>{globalize.translate('LrName')}</span>
                    <input type='search' value={name} onChange={onName} placeholder={globalize.translate('LrNamePlaceholder')} />
                </label>
            </div>
            <div className='rh-chips lr-genres focuscontainer-x' role='group' aria-label={globalize.translate('LrGenre')}>
                <button type='button' className={tag ? 'rh-chip' : 'rh-chip is-on'} value='' onClick={onTag} aria-pressed={!tag}>{globalize.translate('LrAllGenres')}</button>
                {LIVE_GENRES.map(([ value, key ]) => (
                    <button key={value} type='button' className={tag === value ? 'rh-chip is-on' : 'rh-chip'} value={value} onClick={onTag} aria-pressed={tag === value}>
                        {globalize.translate(key)}
                    </button>
                ))}
            </div>

            <div aria-live='polite'>
                {search.isPending && <p className='lr-empty'>{globalize.translate('LrSearching')}</p>}
                {search.isError && <p className='lr-empty'>{globalize.translate('LrSearchFailed')}</p>}
                {search.isSuccess && !stations.length && <p className='lr-empty'>{globalize.translate('LrNothing')}</p>}
            </div>
            {!!stations.length && <ul className='lr-grid focuscontainer-x'>{stations.map(card)}</ul>}
        </div>
    );
};

export default LiveRadio;
