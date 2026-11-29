// Utilidades de la auditoría.
// Variables: COSMIC_URL, COSMIC_USER, COSMIC_PASS, OUT (carpeta de resultados).
//
// Perfiles de dispositivo (DISP): cada prueba acepta el nombre del perfil.
// - Los perfiles de Apple (iphone, iphone-se, ipad) usan WebKit, el motor de Safari, si está instalado
//   (`npx playwright install webkit`). Si no lo está, usan Chromium con el tamaño y el agente de Apple y el resultado
//   queda marcado como "simulado": sirve para el diseño, pero no para el audio, el video ni los gestos de Safari.
// - Los perfiles "gama baja" y "tv-barata" ralentizan el procesador y la red con Chromium, para parecerse a un
//   celular económico o a un aparato de TV de 2 GB (Chromecast, Fire TV Stick).
const playwright = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = (process.env.COSMIC_URL || 'http://localhost:8096').replace(/\/$/, '');
const OUT = process.env.OUT || path.join('ux-review', 'salida', 'auditoria');
fs.mkdirSync(OUT, { recursive: true });

async function login(tag) {
    const auth = `MediaBrowser Client="Revision UX", Device="Playwright", DeviceId="audit-${tag}-${process.pid}", Version="1.0.0"`;
    const r = await fetch(BASE + '/Users/AuthenticateByName', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth }, body: JSON.stringify({ Username: process.env.COSMIC_USER, Pw: process.env.COSMIC_PASS || '' }) });
    if (!r.ok) throw new Error('login ' + r.status);
    const a = await r.json();
    const info = await (await fetch(BASE + '/System/Info/Public')).json();
    return { token: a.AccessToken, userId: a.User.Id, serverId: info.Id, auth: auth + `, Token="${a.AccessToken}"` };
}

async function api(s, p) {
    const r = await fetch(BASE + p, { headers: { Authorization: s.auth } });
    return r.json();
}

const d = playwright.devices;
// motor: chromium | webkit | firefox. cpu: veces más lento. red: perfil de red (ver REDES).
const DISP = {
    // Celulares
    movil: { motor: 'chromium', ...d['Pixel 7'], deviceScaleFactor: 1, grupo: 'celular' },
    'movil-gama-baja': { motor: 'chromium', ...d['Galaxy S9+'], deviceScaleFactor: 1, cpu: 4, red: '4g-lento', grupo: 'celular' },
    'movil-pequeno': { motor: 'chromium', viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, userAgent: d['Pixel 7'].userAgent, grupo: 'celular' },
    iphone: { motor: 'webkit', ...d['iPhone 13'], deviceScaleFactor: 1, grupo: 'celular' },
    'iphone-se': { motor: 'webkit', ...d['iPhone SE'], deviceScaleFactor: 1, grupo: 'celular' },
    // Tabletas
    tablet: { motor: 'chromium', viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true, userAgent: d['Galaxy Tab S4'].userAgent, grupo: 'tableta' },
    ipad: { motor: 'webkit', ...d['iPad (gen 7)'], deviceScaleFactor: 1, grupo: 'tableta' },
    // Computadoras
    escritorio: { motor: 'chromium', viewport: { width: 1440, height: 900 }, grupo: 'computadora' },
    'laptop-pequena': { motor: 'chromium', viewport: { width: 1280, height: 720 }, grupo: 'computadora' },
    'escritorio-firefox': { motor: 'firefox', viewport: { width: 1440, height: 900 }, grupo: 'computadora' },
    'escritorio-safari': { motor: 'webkit', viewport: { width: 1440, height: 900 }, grupo: 'computadora' },
    // Televisores (la app de TV dibuja la web a 1920 px con el diseño de TV)
    tv: { motor: 'chromium', viewport: { width: 1920, height: 1080 }, layout: 'tv', grupo: 'tv' },
    'tv-barata': { motor: 'chromium', viewport: { width: 1920, height: 1080 }, layout: 'tv', cpu: 6, red: 'wifi-lento', grupo: 'tv' }
};

const REDES = {
    'wifi-lento': { latency: 60, downloadThroughput: 8 * 1024 * 1024 / 8, uploadThroughput: 2 * 1024 * 1024 / 8 },
    '4g-lento': { latency: 150, downloadThroughput: 4 * 1024 * 1024 / 8, uploadThroughput: 1 * 1024 * 1024 / 8 },
    '3g': { latency: 300, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 }
};

/** Opciones de accesibilidad que se pueden pedir en `extra.a11y`: zoom (200 %), movimiento reducido, alto contraste. */
const A11Y = {
    'movimiento-reducido': { reducedMotion: 'reduce' },
    'alto-contraste': { forcedColors: 'active' },
    'tema-claro': { colorScheme: 'light' }
};

async function lanzar(motor) {
    if (motor === 'chromium') return { browser: await playwright.chromium.launch(), simulado: false };
    try {
        return { browser: await playwright[motor].launch(), simulado: false };
    } catch {
        // Motor no instalado: se usa Chromium con el tamaño y el agente del dispositivo
        return { browser: await playwright.chromium.launch(), simulado: true };
    }
}

/**
 * Abre la app ya con la sesión iniciada en el perfil pedido.
 * extra: opciones de contexto de Playwright, más `a11y` (lista de claves de A11Y) y `zoom` (1 = normal, 2 = 200 %).
 * Devuelve { b, ctx, page, log, perfil } donde perfil indica el motor real y si fue simulado.
 */
async function abrir(s, disp = 'escritorio', extra = {}) {
    const def = DISP[disp];
    if (!def) throw new Error(`Perfil desconocido: ${disp}. Disponibles: ${Object.keys(DISP).join(', ')}`);
    const { motor, layout, cpu, red, grupo, defaultBrowserType, ...o } = def;
    const { a11y = [], zoom = 1, ...resto } = extra;
    const { browser: b, simulado } = await lanzar(motor);
    const motorReal = simulado ? 'chromium' : motor;
    const opciones = { ...o, locale: 'es-MX', ...resto };
    for (const k of a11y) Object.assign(opciones, A11Y[k]);
    if (zoom !== 1 && opciones.viewport) {
        // 200 % de zoom = la misma pantalla con la mitad de píxeles CSS
        opciones.viewport = { width: Math.round(opciones.viewport.width / zoom), height: Math.round(opciones.viewport.height / zoom) };
        opciones.deviceScaleFactor = (opciones.deviceScaleFactor || 1) * zoom;
    }
    if (motorReal === 'firefox') delete opciones.isMobile;
    const ctx = await b.newContext(opciones);
    const cred = JSON.stringify({ Servers: [{ Id: s.serverId, AccessToken: s.token, UserId: s.userId, ManualAddress: BASE, LastConnectionMode: 2, DateLastAccessed: Date.now() }] });
    await ctx.addInitScript(([c, l]) => { try { localStorage.setItem('jellyfin_credentials', c); if (l) localStorage.setItem('layout', l); } catch {} }, [cred, layout]);
    const page = await ctx.newPage();
    if (motorReal === 'chromium' && (cpu || red)) {
        const cdp = await ctx.newCDPSession(page);
        if (cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
        if (red) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, ...REDES[red] }); }
    }
    const log = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.type() + ': ' + m.text().slice(0, 200)); });
    page.on('pageerror', e => log.push('EXC: ' + e.message.slice(0, 200)));
    const perfil = { disp, grupo, motor, motorReal, simulado, cpu: cpu || 1, red: red || 'normal', a11y, zoom };
    if (simulado) console.error(`[aviso] ${disp}: ${motor} no está instalado; se simula con Chromium (resultado "simulado").`);
    return { b, ctx, page, log, perfil };
}

async function foto(page, nombre) {
    const f = path.join(OUT, nombre + '.png');
    await page.screenshot({ path: f }).catch(() => {});
    return f;
}

/** Guarda el resultado de una prueba en OUT/resultados/<prueba>-<disp>.json para que verificar.cjs lo compare con las metas. */
function guardarResultado(prueba, disp, datos) {
    const dir = path.join(OUT, 'resultados');
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, `${prueba}-${disp}.json`);
    fs.writeFileSync(f, JSON.stringify({ prueba, disp, fecha: new Date().toISOString(), ...datos }, null, 1));
    return f;
}

module.exports = { BASE, OUT, login, api, abrir, foto, guardarResultado, DISP, REDES, A11Y };
