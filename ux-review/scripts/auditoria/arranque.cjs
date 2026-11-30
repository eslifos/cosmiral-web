// Arranque en frío: cuánto tarda en verse el Inicio (la portada cargada) desde que se abre la app, con un perfil
// nuevo (sin caché ni datos guardados), y qué pasa en el camino. Uso:
//   node ux-review/scripts/auditoria/arranque.cjs [movil,movil-gama-baja,tv,tv-barata] [veces]
// Para celular y tele normales se simula un aparato real (procesador ×4 o ×6 y 4G) como en el análisis.
const { BASE, login, abrir, guardarResultado, REDES } = require('./comun.cjs');

const DISPS = (process.argv[2] || 'movil,movil-gama-baja,tv,tv-barata').split(',');
const VECES = Number(process.argv[3] || 3);
// Los perfiles sin limitación se miden como un aparato de verdad, no como esta computadora
const SIMULAR = { movil: { cpu: 4, red: '4g-lento' }, tv: { cpu: 4, red: 'wifi-lento' } };

const medir = async (s, disp) => {
    const { b, ctx, page } = await abrir(s, disp, disp.startsWith('tv') ? { layout: 'tv' } : {});
    const extra = SIMULAR[disp];
    if (extra) {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: extra.cpu });
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', { offline: false, ...REDES[extra.red] });
    }
    const marcas = {};
    const t0 = Date.now();
    page.on('request', rq => {
        const u = rq.url();
        if (/\/HomeFeed\/Page/.test(u) && !marcas.homeFeedPide) marcas.homeFeedPide = Date.now() - t0;
        if (/\/UserViews/.test(u) && !marcas.vistasPide) marcas.vistasPide = Date.now() - t0;
    });
    page.on('requestfinished', rq => {
        if (/\/HomeFeed\/Page/.test(rq.url()) && !marcas.homeFeedLlega) marcas.homeFeedLlega = Date.now() - t0;
    });
    await page.goto(`${BASE}/web/#/home`, { waitUntil: 'commit' });
    // La portada a la vista y su imagen descargada
    const ok = await page.waitForFunction(() => {
        const img = document.querySelector('.qh-hero-bg, .qh-hero-bg-tv');
        return !!img && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 60000, polling: 100 }).then(() => true, () => false);
    marcas.portada = ok ? Date.now() - t0 : null;
    marcas.appArranca = await page.evaluate(() => {
        const e = performance.getEntriesByName('cosmic-boot-started')[0];
        return e ? Math.round(e.startTime) : null;
    });
    await b.close();
    return marcas;
};

(async () => {
    const s = await login('arranque');
    for (const disp of DISPS) {
        const veces = [];
        for (let i = 0; i < VECES; i++) veces.push(await medir(s, disp));
        const portadas = veces.map(v => v.portada).filter(x => x != null).sort((x, y) => x - y);
        const mediana = portadas.length ? portadas[Math.floor(portadas.length / 2)] : null;
        console.log(disp, 'portada (mediana):', mediana, 'ms', JSON.stringify(veces));
        guardarResultado('arranque', disp, { metricas: { arranqueMs: mediana }, veces });
    }
})().catch(e => {
    console.error('FALLÓ', e.message);
    process.exit(1);
});
