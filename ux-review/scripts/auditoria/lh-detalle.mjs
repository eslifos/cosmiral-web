// Lighthouse en modo celular con el detalle para trabajar el rendimiento: el elemento de la imagen principal (LCP) y
// sus fases, qué mueve la página (CLS), el JavaScript sin usar, lo que bloquea el hilo principal y lo que pesa más.
// Uso: node ux-review/scripts/auditoria/lh-detalle.mjs home movies   (COSMIC_URL, COSMIC_USER, COSMIC_PASS)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { login, BASE, OUT } = require('./comun.cjs');
const lighthouse = (await import('lighthouse')).default;

const s = await login('lhd');
const perfil = path.join(OUT, 'perfil-lhd');
fs.rmSync(perfil, { recursive: true, force: true });
const port = 9334;
const b = await chromium.launchPersistentContext(perfil, { args: [ `--remote-debugging-port=${port}` ] });
const p = b.pages()[0] || await b.newPage();
const cdp = await b.newCDPSession(p);
const cred = JSON.stringify({ Servers: [ { Id: s.serverId, AccessToken: s.token, UserId: s.userId, ManualAddress: BASE, LastConnectionMode: 2, DateLastAccessed: Date.now() } ] });
// The session goes in before the app starts (set later, the app overwrites it with its own empty one and Lighthouse
// measures the sign-in screen); it is checked before measuring
await b.addInitScript(c => { try { if (!localStorage.getItem('jellyfin_credentials')?.includes('AccessToken')) localStorage.setItem('jellyfin_credentials', c); } catch {} }, cred);
await p.goto(BASE + '/web/#/home');
await p.waitForTimeout(8000);
const sinSesion = await p.locator('#txtManualName, input[type=password]').count();
if (sinSesion) throw new Error('Lighthouse mediría la pantalla de inicio de sesión: la sesión no se abrió');
console.error('sesión abierta: se mide la app');
const corto = u => u.replace(BASE, '').replace(/\?.*$/, '').slice(0, 90);
const salida = {};
for (const r of process.argv.slice(2)) {
    await cdp.send('Network.clearBrowserCache');
    const { lhr } = await lighthouse(BASE + '/web/#/' + r, { port, output: 'json', logLevel: 'error', disableStorageReset: true, onlyCategories: [ 'performance' ] });
    const a = lhr.audits;
    const items = id => a[id]?.details?.items ?? [];
    salida[r] = {
        perf: Math.round(lhr.categories.performance.score * 100),
        FCP: a['first-contentful-paint'].displayValue, LCP: a['largest-contentful-paint'].displayValue, TBT: a['total-blocking-time'].displayValue, CLS: a['cumulative-layout-shift'].displayValue, SI: a['speed-index'].displayValue,
        lcp: JSON.stringify(a['lcp-breakdown-insight']?.details ?? null).replace(/"(type|valueType|granularity)":"[^"]*",?/g, '').slice(0, 900),
        lcpDescubrir: JSON.stringify(a['lcp-discovery-insight']?.details ?? null).slice(0, 600),
        clsCausas: JSON.stringify(a['cls-culprits-insight']?.details ?? null).slice(0, 900),
        saltos: items('layout-shifts').map(i => ({ score: +(i.score ?? 0).toFixed(3), nodo: (i.node?.snippet ?? '').slice(0, 140) })).slice(0, 6),
        bloqueanRender: items('render-blocking-resources').map(i => corto(i.url) + ' ' + Math.round(i.wastedMs) + 'ms').slice(0, 6),
        jsSinUsar: items('unused-javascript').map(i => corto(i.url) + ' ' + Math.round(i.wastedBytes / 1024) + '/' + Math.round(i.totalBytes / 1024) + 'KB').slice(0, 10),
        cssSinUsar: items('unused-css-rules').map(i => corto(i.url) + ' ' + Math.round(i.wastedBytes / 1024) + '/' + Math.round(i.totalBytes / 1024) + 'KB').slice(0, 5),
        arranqueJs: items('bootup-time').map(i => corto(i.url) + ' ' + Math.round(i.total) + 'ms (script ' + Math.round(i.scripting) + ')').slice(0, 8),
        hilo: items('mainthread-work-breakdown').map(i => i.groupLabel + ' ' + Math.round(i.duration) + 'ms'),
        tareasLargas: items('long-tasks').map(i => corto(i.url) + ' @' + Math.round(i.startTime) + ' ' + Math.round(i.duration) + 'ms').slice(0, 10),
        pesados: items('network-requests').sort((x, y) => y.transferSize - x.transferSize).slice(0, 12).map(i => corto(i.url) + ' ' + Math.round(i.transferSize / 1024) + 'KB ' + i.resourceType),
        imagenes: items('uses-responsive-images').map(i => corto(i.url) + ' ' + Math.round(i.wastedBytes / 1024) + 'KB de más').slice(0, 6),
        elementos: a['dom-size']?.displayValue
    };
    console.error('hecho', r);
}
fs.writeFileSync(path.join(OUT, 'lh-detalle.json'), JSON.stringify(salida, null, 1));
console.log(JSON.stringify(salida, null, 1));
await b.close();
