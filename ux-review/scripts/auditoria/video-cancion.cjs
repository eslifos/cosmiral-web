// El video de una canción en pantalla completa: en cada aparato, al pulsar "Ver video" en el reproductor de música, el
// video ocupa toda la pantalla con sus controles (que se ocultan solos), y Atrás (Escape) vuelve a la canción.
// Uso: node ux-review/scripts/auditoria/video-cancion.cjs [movil,iphone,tablet,escritorio,tv]
const { BASE, login, api, abrir, foto, guardarResultado } = require('./comun.cjs');

const perfiles = (process.argv[2] || 'movil,iphone,tablet,escritorio,tv').split(',');
const espera = ms => new Promise(r => setTimeout(r, ms));

/** Canciones conocidas con video oficial (las primeras de la lista de videos encontrados del servidor). */
const CONOCIDAS = [ 'Locked Out of Heaven', 'The Lazy Song', 'Grenade', 'Hips Don\'t Lie', 'Chantaje', 'Waka Waka' ];

/** Una canción con video: la primera con el video ya listo, o si no, una con video encontrado (se descarga al pedirlo). */
async function cancionConVideo(s) {
    let respaldo = null;
    for (const nombre of CONOCIDAS) {
        const r = await api(s, `/Items?userId=${s.userId}&IncludeItemTypes=Audio&Recursive=true&SearchTerm=${encodeURIComponent(nombre)}&Limit=10&Fields=AlbumArtist`);
        const propias = (r.Items || []).sort((x, y) => Number(/mix|remix|feat/i.test(x.Name)) - Number(/mix|remix|feat/i.test(y.Name)));
        for (const it of propias) {
            const inf = await api(s, `/MusicHub/Songs/${it.Id}`).catch(() => null);
            if (inf?.HasVideo && inf.VideoReady !== false) return it;
            if (inf?.HasVideo) respaldo ??= it;
        }
    }
    return respaldo;
}

/** La sesión del navegador de la prueba (la más reciente del usuario con este aparato). */
async function sesionDe(s, deviceId) {
    for (let i = 0; i < 45; i++) {
        const ses = await api(s, '/Sessions');
        const mia = ses.find(x => x.DeviceId === deviceId && x.SupportsRemoteControl) ?? (i > 10 ? ses.find(x => x.DeviceId === deviceId && x.Client !== "Revision UX") : null);
        if (mia) return mia;
        await espera(1000);
    }
    return null;
}

const medir = page => page.evaluate(() => {
    const vs = document.querySelector('.abp-vs');
    if (!vs) return { pantalla: false };
    const caja = vs.getBoundingClientRect();
    const video = vs.querySelector('video');
    const vb = video?.getBoundingClientRect();
    const boton = sel => {
        const b = vs.querySelector(sel);
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { ancho: Math.round(r.width), dentro: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight };
    };
    return {
        pantalla: true,
        llena: Math.round(caja.width) === innerWidth && Math.round(caja.height) === innerHeight,
        videoLleno: !!vb && Math.round(vb.width) === innerWidth && Math.round(vb.height) === innerHeight,
        reproduce: !!video && !video.paused && video.currentTime > 0,
        controles: vs.classList.contains('is-shown'),
        play: boton('.abp-vs-play'),
        salir: boton('.abp-vs-top .abp-vs-btn'),
        foco: document.activeElement?.className?.toString() || ''
    };
});

(async () => {
    const s = await login('video-cancion');
    const cancion = await cancionConVideo(s);
    if (!cancion) throw new Error('ninguna de las canciones conocidas tiene video');
    console.log('canción con video:', cancion.Name);
    for (const disp of perfiles) {
        const { b, ctx, page, log, perfil } = await abrir(s, disp);
        const r = { perfil, cancion: cancion.Name };
        try {
            await page.goto(`${BASE}/web/#/home`, { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => !!window.ApiClient?.deviceId?.(), null, { timeout: 30000 });
            const deviceId = await page.evaluate(() => window.ApiClient.deviceId());
            const ses = await sesionDe(s, deviceId);
            if (!ses) throw new Error('sin sesión del navegador ' + deviceId + ' / ' + (await api(s, '/Sessions')).map(x => x.DeviceId.slice(0, 12) + ':' + x.Client).join(', '));
            await fetch(`${BASE}/Sessions/${ses.Id}/Playing?playCommand=PlayNow&itemIds=${cancion.Id}`, { method: 'POST', headers: { Authorization: s.auth } });
            // El reproductor completo (en la TV se abre solo)
            await page.waitForSelector('.abp-mini:not(.is-pending), .abp', { timeout: 30000 });
            await espera(800);
            if (!await page.$('.abp')) await page.click('.abp-mini:not(.is-pending) .abp-mini-title').catch(() => page.click('.abp-mini'));
            await page.waitForSelector('.abp .abp-chip', { timeout: 30000 });
            const ver = page.locator('.abp .abp-chip', { hasText: /Ver video/ });
            await ver.first().waitFor({ timeout: 30000 });
            await ver.first().click();
            await page.waitForSelector('.abp-vs', { timeout: 30000 });
            await espera(2500);
            r.alAbrir = await medir(page);
            await foto(page, `video-cancion-${disp}`);
            // Sin tocar nada los controles se van
            await espera(4500);
            r.controlesSeVan = !(await medir(page)).controles;
            await foto(page, `video-cancion-${disp}-sin-controles`);
            // Una tecla los trae de vuelta
            await page.keyboard.press('ArrowUp');
            await espera(400);
            r.teclaLosTrae = (await medir(page)).controles;
            // Atrás vuelve a la canción, que sigue donde iba el video
            const antes = await page.evaluate(() => document.querySelector('.abp-vs video')?.currentTime || 0);
            await page.keyboard.press('Escape');
            await espera(2500);
            r.atrasCierra = !await page.$('.abp-vs');
            r.reproductorSigue = !!await page.$('.abp, .abp-mini');
            r.videoIba = Math.round(antes);
            await foto(page, `video-cancion-${disp}-despues`);
        } catch (e) {
            r.error = e.message.slice(0, 200);
            await foto(page, `video-cancion-${disp}-error`);
        }
        r.consola = log.slice(0, 8);
        console.log(disp, JSON.stringify(r));
        guardarResultado('video-cancion', disp, r);
        await ctx.close();
        await b.close();
    }
})().catch(e => {
    console.error(e);
    process.exit(1);
});
