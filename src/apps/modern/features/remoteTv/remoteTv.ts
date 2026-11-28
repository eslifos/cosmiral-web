/**
 * Controlling a TV from the phone: which sessions can be moved with arrows and typed in (a Jellyfin Cosmic TV, or any
 * app that takes those commands), and the one to control: the TV of the QR code, else the only one.
 */

export interface RemoteSession {
    Id?: string | null;
    DeviceId?: string | null;
    DeviceName?: string | null;
    Client?: string | null;
    SupportedCommands?: string[] | null;
    LastActivityDate?: string | null;
}

/** The commands that make a session a remote control target: arrows, OK and typing. */
const NEEDED = [ 'MoveUp', 'Select', 'SendString' ];

/**
 * The sessions that can be controlled, without this device, the most recently used first, one per device: signing in
 * gives a TV a new session while the one before stays listed a while, and commands sent to that one are lost.
 */
export const controllableTvs = <T extends RemoteSession>(sessions: T[], ownDeviceId: string | undefined): T[] => {
    const latest = sessions
        .filter(s => s.Id && s.DeviceId !== ownDeviceId && NEEDED.every(c => s.SupportedCommands?.includes(c)))
        .sort((a, b) => (Date.parse(b.LastActivityDate ?? '') || 0) - (Date.parse(a.LastActivityDate ?? '') || 0));
    const seen = new Set<string>();
    return latest.filter(s => {
        const device = s.DeviceId ?? s.Id ?? '';
        if (seen.has(device)) return false;
        seen.add(device);
        return true;
    });
};

/** The ids of every session of a device that takes the commands (a TV just signed in has its session before too). */
export const sessionsOfDevice = (sessions: RemoteSession[], deviceId: string | null | undefined): string[] => sessions
    .filter(s => s.Id && deviceId && s.DeviceId === deviceId && NEEDED.every(c => s.SupportedCommands?.includes(c)))
    .map(s => s.Id!);

/**
 * A short key of a device id for the QR code (FNV-1a, in base 36): the ids of browsers are too long for it (their user
 * agent), and the phone only has to tell apart the devices of one account.
 */
export const deviceKey = (deviceId: string) => {
    let hash = 0x811c9dc5;
    for (let i = 0; i < deviceId.length; i++) {
        hash ^= deviceId.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(36);
};

/** The TV to control: the one asked for (the key in the QR code of that TV), else the only one there is; null to choose. */
export const chosenTv = <T extends RemoteSession>(tvs: T[], wantedKey: string | null): T | null => {
    if (wantedKey) {
        const wanted = tvs.find(s => deviceKey(s.DeviceId ?? '') === wantedKey);
        if (wanted) return wanted;
    }
    return tvs.length === 1 ? tvs[0] : null;
};

/** The address the phone opens from the QR code of a TV: the control screen of this server, for that TV. */
export const controlUrl = (serverAddress: string, deviceId: string) => {
    let base = serverAddress;
    while (base.endsWith('/')) base = base.slice(0, -1);
    return `${base}/web/#/control?device=${deviceKey(deviceId)}`;
};
