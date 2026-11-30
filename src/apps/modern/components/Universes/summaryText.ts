import globalize from 'lib/globalize';

interface Counts {
    MovieCount?: number | null;
    SeriesCount?: number | null;
    AlbumCount?: number | null;
}

interface Years {
    FirstYear?: number | null;
    LastYear?: number | null;
}

/** "3 movies", "1 series"… or nothing when there is none. */
const countText = (count: number | null | undefined, one: string, many: string) => {
    if (!count) return '';
    return globalize.translate(count === 1 ? one : many, count);
};

/** How many movies, series and albums a universe has, each when there is any. */
export const countsOf = (u: Counts) => [
    countText(u.MovieCount, 'UniCountMovie', 'UniCountMovies'),
    countText(u.SeriesCount, 'UniCountSeriesOne', 'UniCountSeries'),
    countText(u.AlbumCount, 'UniCountAlbum', 'UniCountAlbums')
].filter(Boolean);

/** The years of a universe: "1977–2019", or the only one. */
export const yearsOf = (u: Years) => {
    if (!u.FirstYear) return '';
    if (u.LastYear && u.LastYear !== u.FirstYear) return `${u.FirstYear}–${u.LastYear}`;
    return String(u.FirstYear);
};

/** Where a universe comes from: found by the server, made by a person, or one of the app. */
export const sourceKey = (source?: string | null) => {
    if (source === 'auto') return 'UniSourceAuto';
    if (source === 'custom') return 'UniSourceCustom';
    return 'UniSourceBuiltin';
};
