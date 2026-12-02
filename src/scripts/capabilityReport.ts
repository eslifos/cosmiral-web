/**
 * What a device can play, as it says it itself, sent to the server's log (Dashboard > Logs, "upload_..."): the video
 * formats its browser decodes (HEVC, Dolby Vision, AV1, 4K, HDR), the sound (Dolby Digital Plus), its screen and the
 * speed of its connection. Sent once each time the app opens on an Xbox (its WebView answers differently from a PC),
 * or on any device where the address has "?capacidades".
 */
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { detectBitrate } from 'utils/bitrateTest';

import browser from './browser';

/** The formats asked about: [label, MIME type with codecs]. */
const VIDEO_TYPES: [string, string][] = [
    ['H.264 1080p', 'video/mp4; codecs="avc1.640028"'],
    ['H.264 4K', 'video/mp4; codecs="avc1.640033"'],
    ['HEVC Main 1080p', 'video/mp4; codecs="hvc1.1.6.L120.90"'],
    ['HEVC Main10 1080p', 'video/mp4; codecs="hvc1.2.4.L120.90"'],
    ['HEVC Main10 4K', 'video/mp4; codecs="hvc1.2.4.L153.90"'],
    ['HEVC Main10 4K60', 'video/mp4; codecs="hvc1.2.4.L156.90"'],
    ['Dolby Vision P8 4K', 'video/mp4; codecs="dvh1.08.06"'],
    ['Dolby Vision P5 4K', 'video/mp4; codecs="dvh1.05.06"'],
    ['AV1 10 bit 1080p', 'video/mp4; codecs="av01.0.08M.10"'],
    ['AV1 10 bit 4K', 'video/mp4; codecs="av01.0.12M.10"'],
    ['VP9 perfil 2', 'video/mp4; codecs="vp09.02.51.10"'],
    ['MKV H.264', 'video/x-matroska; codecs="avc1.640028"'],
    ['MKV HEVC', 'video/x-matroska; codecs="hvc1.2.4.L153.90"']
];

const AUDIO_TYPES: [string, string][] = [
    ['AAC', 'audio/mp4; codecs="mp4a.40.2"'],
    ['Dolby Digital (AC3)', 'audio/mp4; codecs="ac-3"'],
    ['Dolby Digital Plus (E-AC3)', 'audio/mp4; codecs="ec-3"'],
    ['DTS', 'audio/mp4; codecs="dtsc"'],
    ['FLAC', 'audio/mp4; codecs="flac"'],
    ['Opus', 'audio/mp4; codecs="opus"']
];

const yesNo = (value: unknown) => (value ? 'sí' : 'no');

/** canPlayType of a <video>, and isTypeSupported of Media Source (how the web player feeds HLS). */
const formatLine = (video: HTMLVideoElement, label: string, type: string) => {
    const direct = video.canPlayType(type) || 'no';
    // eslint-disable-next-line compat/compat -- MediaSource checked first
    const mse = typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported(type);
    return `  ${label.padEnd(28)} directo=${direct.padEnd(8)} fragmentos(MSE)=${yesNo(mse)}`;
};

/** MediaCapabilities: whether it decodes in hardware (smooth and power efficient), with HDR when asked. */
const decodingLine = async (label: string, contentType: string, hdr: boolean) => {
    // eslint-disable-next-line compat/compat -- checked: without it nothing is asked
    const capabilities = navigator.mediaCapabilities;
    if (!capabilities?.decodingInfo) return `  ${label}: sin MediaCapabilities`;
    try {
        const result = await capabilities.decodingInfo({
            type: 'media-source',
            video: {
                contentType, width: 3840, height: 2160, bitrate: 25000000, framerate: 24,
                ...(hdr ? { hdrMetadataType: 'smpteSt2086', colorGamut: 'rec2020', transferFunction: 'pq' } : {})
            }
        } as MediaDecodingConfiguration);
        return `  ${label.padEnd(28)} soportado=${yesNo(result.supported)} fluido=${yesNo(result.smooth)} hardware=${yesNo(result.powerEfficient)}`;
    } catch (err) {
        return `  ${label}: error ${String(err)}`;
    }
};

export const buildCapabilityReport = async () => {
    const video = document.createElement('video');
    const media = (query: string) => yesNo(window.matchMedia?.(query).matches);
    const lines = [
        'Informe de capacidades de reproducción (Cosmic)',
        `Agente: ${navigator.userAgent}`,
        `Xbox: ${yesNo(browser.xboxOne)}  Xbox Series: ${yesNo(browser.xboxSeries)}  TV: ${yesNo(browser.tv)}`,
        `Pantalla: ${window.screen?.width}x${window.screen?.height} (densidad ${window.devicePixelRatio}), ventana ${window.innerWidth}x${window.innerHeight}`,
        `Pantalla HDR: dynamic-range high=${media('(dynamic-range: high)')}, video-dynamic-range high=${media('(video-dynamic-range: high)')}, gama rec2020=${media('(color-gamut: rec2020)')}`,
        'Video:',
        ...VIDEO_TYPES.map(([label, type]) => formatLine(video, label, type)),
        'Audio:',
        ...AUDIO_TYPES.map(([label, type]) => formatLine(video, label, type)),
        'Decodificación 4K (MediaCapabilities):',
        await decodingLine('HEVC Main10 4K SDR', 'video/mp4; codecs="hvc1.2.4.L153.90"', false),
        await decodingLine('HEVC Main10 4K HDR10', 'video/mp4; codecs="hvc1.2.4.L153.90"', true),
        await decodingLine('Dolby Vision P8 4K', 'video/mp4; codecs="dvh1.08.06"', true),
        await decodingLine('AV1 4K HDR10', 'video/mp4; codecs="av01.0.12M.10"', true),
        await decodingLine('H.264 4K', 'video/mp4; codecs="avc1.640033"', false)
    ];

    const apiClient = ServerConnections.currentApiClient();
    const api = apiClient ? ServerConnections.getApi(apiClient.serverId()) : undefined;
    if (api) {
        try {
            const bitrate = await detectBitrate(api, true);
            lines.push(`Velocidad medida hasta el servidor: ${(bitrate / 1e6).toFixed(1)} Mbps`);
        } catch (err) {
            lines.push(`Velocidad: no se pudo medir (${String(err)})`);
        }
    }
    return lines.join('\n');
};

/** Sends a text to the server's log (Dashboard > Logs, "upload_…"), as the signed in user. */
export const sendToServerLog = async (text: string) => {
    const apiClient = ServerConnections.currentApiClient();
    const api = apiClient?.accessToken() ? ServerConnections.getApi(apiClient.serverId()) : undefined;
    if (!api) throw new Error('no session');
    await api.axiosInstance.post(`${api.basePath}/ClientLog/Document`, text, {
        headers: { 'Content-Type': 'text/plain', Authorization: api.authorizationHeader }
    });
};

let sent = false;

/** Sends the report to the server's log once, when the app runs on an Xbox or the address asks for it. */
export const reportCapabilitiesOnce = () => {
    const asked = /[?&#]capacidades\b/.test(window.location.href);
    if (sent || (!browser.xboxOne && !asked)) return;
    const apiClient = ServerConnections.currentApiClient();
    const api = apiClient?.accessToken() ? ServerConnections.getApi(apiClient.serverId()) : undefined;
    if (!api) return;
    sent = true;
    buildCapabilityReport()
        .then(sendToServerLog)
        .then(() => console.info('[capabilityReport] sent to the server log'))
        .catch(err => {
            sent = false;
            console.warn('[capabilityReport] not sent', err);
        });
};
