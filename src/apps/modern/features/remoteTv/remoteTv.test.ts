import { describe, expect, it } from 'vitest';

import { chosenTv, controllableTvs, controlUrl, deviceKey, sessionsOfDevice } from './remoteTv';

const ALL = [ 'MoveUp', 'Select', 'SendString', 'GoHome' ];
const session = (Id: string, DeviceId: string, SupportedCommands: string[], LastActivityDate = '2026-11-28T10:00:00Z') =>
    ({ Id, DeviceId, SupportedCommands, LastActivityDate });

describe('remoteTv', () => {
    it('keeps the sessions that take arrows, OK and typing, not this device, the latest first', () => {
        const sessions = [
            session('a', 'phone', ALL),
            session('b', 'tv-old', ALL, '2026-11-28T08:00:00Z'),
            session('c', 'browser', [ 'SetVolume' ]),
            session('d', 'tv-new', ALL, '2026-11-28T11:00:00Z')
        ];
        expect(controllableTvs(sessions, 'phone').map(s => s.Id)).toEqual([ 'd', 'b' ]);
    });

    it('keeps only the latest session of each device (the one before signing in stays listed a while)', () => {
        const sessions = [
            session('old', 'tv', ALL, '2026-11-28T09:00:00Z'),
            session('new', 'tv', ALL, '2026-11-28T09:05:00Z')
        ];
        expect(controllableTvs(sessions, 'phone').map(s => s.Id)).toEqual([ 'new' ]);
    });

    it('lists every session of a device, to send to all of them', () => {
        const sessions = [
            session('old', 'tv', ALL),
            session('new', 'tv', ALL),
            session('other', 'tv-2', ALL),
            session('no-commands', 'tv', [ 'SetVolume' ])
        ];
        expect(sessionsOfDevice(sessions, 'tv')).toEqual([ 'old', 'new' ]);
        expect(sessionsOfDevice(sessions, undefined)).toEqual([]);
    });

    it('makes a short key of a device id, always the same, different for other ids', () => {
        const long = 'TW96aWxsYS81LjAgKFdpbmRvd3MgTlQgMTAuMDsgV2luNjQ7IHg2NCkgQXBwbGVXZWJLaXQvNTM3LjM2IChLSFRNTCwgbGlrZSBHZWNrbyk'.repeat(2);
        expect(deviceKey(long)).toBe(deviceKey(long));
        expect(deviceKey(long).length).toBeLessThanOrEqual(7);
        expect(deviceKey('tv-1')).not.toBe(deviceKey('tv-2'));
    });

    it('chooses the TV of the QR code, else the only one, else none', () => {
        const tvs = [ session('b', 'tv-1', ALL), session('d', 'tv-2', ALL) ];
        expect(chosenTv(tvs, deviceKey('tv-2'))?.Id).toBe('d');
        expect(chosenTv(tvs, null)).toBeNull();
        expect(chosenTv(tvs, 'gone')).toBeNull();
        expect(chosenTv([ tvs[0] ], 'gone')?.Id).toBe('b');
        expect(chosenTv([], null)).toBeNull();
    });

    it('makes the address of the QR code, short enough for it with any device id', () => {
        const url = controlUrl('https://cosmic.example:8920/', 'x'.repeat(300));
        expect(url).toBe(`https://cosmic.example:8920/web/#/control?device=${deviceKey('x'.repeat(300))}`);
        expect(url.length).toBeLessThan(80);
    });
});
