import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// An Xbox Series X with the official app (WebView2)
vi.mock('./browser', () => ({
    default: { xboxOne: true, xboxSeries: true, edgeChromium: true, chrome: true, tv: true, versionMajor: 150 }
}));

// Settings at their defaults
vi.mock('./settings/appSettings', () => {
    const none = () => null;
    return { default: { alwaysRemuxFlac: none, alwaysRemuxMp3: none, disableVbrAudio: none, enableDts: none, enableHi10p: none, enableTrueHd: none, get: none } };
});
vi.mock('./settings/userSettings', () => ({ allowedAudioChannels: () => '-1', limitSegmentLength: () => null, preferFmp4HlsContainer: () => null }));

import getDeviceProfile from './browserDeviceProfile';

type Condition = { Property: string, Value: string };
type CodecProfile = { Type: string, Codec?: string, Conditions: Condition[] };

/** A video element whose canPlayType answers yes only to the types `plays` accepts. */
const stubVideo = (plays: (type: string) => boolean) => {
    const create = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
        const el = create(tag);
        if (tag === 'video' || tag === 'audio') {
            Object.defineProperty(el, 'canPlayType', { value: (type: string) => (plays(type) ? 'probably' : '') });
        }
        return el;
    });
};

const hevcCondition = (property: string) => {
    const profile = getDeviceProfile({}) as unknown as { CodecProfiles: CodecProfile[] };
    const hevc = profile.CodecProfiles.find(p => p.Type === 'Video' && p.Codec === 'hevc');
    return hevc?.Conditions.find(c => c.Property === property)?.Value;
};

describe('browserDeviceProfile on an Xbox Series', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('does not promise HEVC Main 10 when its WebView does not play it (the app failed with it and it was converted)', () => {
        stubVideo(type => !type.includes('hvc1.2') && !type.includes('hev1.2'));

        expect(hevcCondition('VideoProfile')).toBe('main');
        expect(hevcCondition('VideoRangeType')).not.toContain('DOVIWithHDR10');
    });

    it('takes HEVC Main 10 when its WebView plays it', () => {
        stubVideo(() => true);

        expect(hevcCondition('VideoProfile')).toContain('main 10');
    });
});
