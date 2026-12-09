/**
 * The Cosmiral notification center (server: Cosmiral/Notifications): what the server sends and how it reads.
 * New content goes to everyone who can see it; first sign-ins, new devices and new versions of Cosmiral only to
 * administrators.
 */

export interface CosmiralNotificationItem {
    Id: string;
    Name: string;
    Type: string;
    SeriesId?: string | null;
    SeriesName?: string | null;
    ParentIndexNumber?: number | null;
    IndexNumber?: number | null;
}

export type CosmiralNotificationType = 'NewContent' | 'FirstLogin' | 'NewDevice' | 'NewVersion';

export interface CosmiralNotification {
    Id: number;
    Date: string;
    Type: CosmiralNotificationType;
    Unread: boolean;
    UserId?: string | null;
    UserName?: string | null;
    DeviceName?: string | null;
    Client?: string | null;
    /** The new version of Cosmiral (new version notifications). */
    Version?: string | null;
    Items: CosmiralNotificationItem[];
}

export interface CosmiralNotificationFeed {
    Items: CosmiralNotification[];
    UnreadCount: number;
}

type Translate = (key: string, ...args: (string | number)[]) => string;

/** How many titles a new content notification names before "and N more". */
export const NAMED_TITLES = 3;

const pad = (n: number) => String(n).padStart(2, '0');

/** A title as it is named: an episode with its series and number ("Andor S01E05"). */
export function itemLabel(item: CosmiralNotificationItem): string {
    if (item.Type === 'Episode' && item.SeriesName) {
        const number = item.ParentIndexNumber != null && item.IndexNumber != null ?
            ` S${pad(item.ParentIndexNumber)}E${pad(item.IndexNumber)}` :
            '';
        return `${item.SeriesName}${number}`;
    }
    return item.Name;
}

/** The first line of a notification. */
export function notificationTitle(n: CosmiralNotification, t: Translate): string {
    const user = n.UserName || '?';
    switch (n.Type) {
        case 'FirstLogin':
            return t('NtfFirstLogin', user);
        case 'NewDevice':
            return t('NtfNewDevice', user);
        case 'NewVersion':
            return t('NtfNewVersion', n.Version || '?');
        default:
            return n.Items.length === 1 ?
                t('NtfNewOne', itemLabel(n.Items[0])) :
                t('NtfNewMany', n.Items.length);
    }
}

/** The second line: the device and app of a sign-in, or the new titles. */
export function notificationDetail(n: CosmiralNotification, t: Translate): string {
    if (n.Type === 'NewVersion') return t('NtfNewVersionDetail');
    if (n.Type !== 'NewContent') {
        return [ n.DeviceName, n.Client ].filter(Boolean).join(' · ');
    }
    if (n.Items.length <= 1) return '';
    const named = n.Items.slice(0, NAMED_TITLES).map(itemLabel).join(', ');
    const rest = n.Items.length - NAMED_TITLES;
    return rest > 0 ? `${named} ${t('NtfAndMore', rest)}` : named;
}

/** The title a notification opens: the only new title, or the first one. */
export function notificationTarget(n: CosmiralNotification): CosmiralNotificationItem | undefined {
    return n.Type === 'NewContent' ? n.Items[0] : undefined;
}

/** Where a notification leads: the new title, or the control panel to install a new version. */
export function notificationLink(n: CosmiralNotification): string | undefined {
    if (n.Type === 'NewVersion') return '/dashboard';
    const target = notificationTarget(n);
    return target ? `/details?id=${target.Id}` : undefined;
}

/**
 * The notifications that arrived since the previous look (for the brief notice): unread ones with a higher id
 * than any seen before. The first look only sets the starting point.
 */
export function arrivedSince(previousMaxId: number | null, feed: CosmiralNotificationFeed): CosmiralNotification[] {
    if (previousMaxId === null) return [];
    return feed.Items.filter(n => n.Unread && n.Id > previousMaxId);
}

/** The highest id of a feed (0 when empty). */
export function maxId(feed: CosmiralNotificationFeed): number {
    return feed.Items.reduce((max, n) => Math.max(max, n.Id), 0);
}
