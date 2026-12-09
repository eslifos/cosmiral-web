import { describe, expect, it } from 'vitest';

import {
    arrivedSince,
    itemLabel,
    maxId,
    notificationDetail,
    notificationLink,
    notificationTarget,
    notificationTitle,
    type CosmiralNotification
} from './format';

const t = (key: string, ...args: (string | number)[]) => `${key}(${args.join('|')})`;

const content = (names: string[]): CosmiralNotification => ({
    Id: 5,
    Date: '2026-12-04T20:00:00Z',
    Type: 'NewContent',
    Unread: true,
    Items: names.map((Name, i) => ({ Id: `id${i}`, Name, Type: 'Movie' }))
});

describe('notifications format', () => {
    it('names an episode with its series and number', () => {
        expect(itemLabel({ Id: 'a', Name: 'Ep', Type: 'Episode', SeriesName: 'Andor', ParentIndexNumber: 1, IndexNumber: 5 }))
            .toBe('Andor S01E05');
        expect(itemLabel({ Id: 'b', Name: 'Dune', Type: 'Movie' })).toBe('Dune');
    });

    it('one new title is named, several are counted and listed', () => {
        expect(notificationTitle(content([ 'Dune' ]), t)).toBe('NtfNewOne(Dune)');
        expect(notificationDetail(content([ 'Dune' ]), t)).toBe('');
        const many = content([ 'A', 'B', 'C', 'D', 'E' ]);
        expect(notificationTitle(many, t)).toBe('NtfNewMany(5)');
        expect(notificationDetail(many, t)).toBe('A, B, C NtfAndMore(2)');
        expect(notificationTarget(many)?.Name).toBe('A');
    });

    it('sign-ins name the user, the device and the app', () => {
        const n: CosmiralNotification = {
            Id: 7, Date: '', Type: 'NewDevice', Unread: true, UserName: 'Ana', DeviceName: 'BRAVIA', Client: 'Cosmiral Android', Items: []
        };
        expect(notificationTitle(n, t)).toBe('NtfNewDevice(Ana)');
        expect(notificationDetail(n, t)).toBe('BRAVIA · Cosmiral Android');
        expect(notificationTarget(n)).toBeUndefined();
        expect(notificationTitle({ ...n, Type: 'FirstLogin' }, t)).toBe('NtfFirstLogin(Ana)');
    });

    it('a new version names it and leads to the control panel', () => {
        const n: CosmiralNotification = { Id: 8, Date: '', Type: 'NewVersion', Unread: true, Version: '12.4.0-14', Items: [] };
        expect(notificationTitle(n, t)).toBe('NtfNewVersion(12.4.0-14)');
        expect(notificationDetail(n, t)).toBe('NtfNewVersionDetail()');
        expect(notificationLink(n)).toBe('/dashboard');
        expect(notificationLink(content([ 'Dune' ]))).toBe('/details?id=id0');
    });

    it('only unread notifications newer than the last look are announced', () => {
        const feed = { Items: [ { ...content([ 'X' ]), Id: 9 }, { ...content([ 'Y' ]), Id: 8, Unread: false }, content([ 'Z' ]) ], UnreadCount: 2 };
        expect(arrivedSince(null, feed)).toEqual([]);
        expect(arrivedSince(5, feed).map(n => n.Id)).toEqual([ 9 ]);
        expect(maxId(feed)).toBe(9);
        expect(maxId({ Items: [], UnreadCount: 0 })).toBe(0);
    });
});
