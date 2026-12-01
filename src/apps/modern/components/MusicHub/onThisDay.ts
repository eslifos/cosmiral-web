/** Albums that came out a day like today, some years ago ("On this day" of the start of Music). */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

import globalize from 'lib/globalize';

/** "3 years ago", over an album that came out a day like today. */
export const yearsAgo = (years: number) => (years === 1 ? globalize.translate('MhYearAgo') : globalize.translate('MhYearsAgo', years));

/** The albums of the library that came out a day like today, in earlier years (with a real date, not just a year). */
export const onThisDay = (albums: BaseItemDto[], today = new Date()) => {
    const month = today.getMonth();
    const day = today.getDate();
    return albums.flatMap(album => {
        if (!album.PremiereDate) return [];
        const date = new Date(album.PremiereDate);
        // Only a year known: the server keeps it as the 1st of January
        const onlyYear = date.getUTCMonth() === 0 && date.getUTCDate() === 1;
        if (onlyYear || date.getUTCMonth() !== month || date.getUTCDate() !== day) return [];
        const years = today.getFullYear() - date.getUTCFullYear();
        return years > 0 ? [ { album, years } ] : [];
    });
};
