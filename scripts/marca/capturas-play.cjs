/* eslint-disable compat/compat -- corre en Node y en el Chromium de Playwright, no en el navegador de quien usa la app */
// Capturas de la ficha de Google Play, contra un servidor de demostración (contenido con licencia libre).
// Uso (desde jellyfin-web): node scripts/marca/capturas-play.cjs <url> <usuario> <archivo-clave> <carpeta fastlane/metadata/android> [textos.json]
// Celular: 1080x1920 (9:16). TV: 1920x1080 (la app de TV dibuja la web a 1920 px de ancho). La interfaz sale en el idioma
// de cada ficha. textos.json (opcional): lo que viene de los metadatos, en el idioma de cada ficha, para que no salga mezclado:
//   { "es": { "titulos": { "<título original>": { "Name": "...", "Overview": "..." } },
//             "generos": { "Animation": "Animación" }, "bibliotecas": { "Movies": "Películas" }, "idioma": "es" }, "en": { ... } }
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require(path.resolve('node_modules/playwright'));

const [base, user, passFile, dest, textosFile] = process.argv.slice(2);
const pass = fs.readFileSync(passFile, 'utf8').trim();
const textos = textosFile ? JSON.parse(fs.readFileSync(textosFile, 'utf8')) : null;
const BASE = base.replace(/\/$/, '');
// El inglés primero: la demo queda al final en español
const IDIOMAS = { 'en-US': 'en-US', 'es-ES': 'es', 'es-419': 'es-MX' };

async function login() {
    const auth = 'MediaBrowser Client="Capturas Play", Device="Playwright", DeviceId="capturas-play", Version="1.0.0"';
    const r = await fetch(BASE + '/Users/AuthenticateByName', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({ Username: user, Pw: pass })
    });
    if (!r.ok) throw new Error('login ' + r.status);
    const a = await r.json();
    const info = await (await fetch(BASE + '/System/Info/Public')).json();
    return { token: a.AccessToken, userId: a.User.Id, serverId: info.Id, auth: `${auth}, Token="${a.AccessToken}"` };
}

async function api(s, p, opts = {}) {
    const r = await fetch(BASE + p, { ...opts, headers: { Authorization: s.auth, 'Content-Type': 'application/json' } });
    if (!r.ok) throw new Error(`${p}: ${r.status}`);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
}

const esperar = ms => new Promise(r => setTimeout(r, ms));

/** Corre una tarea programada y espera a que termine. */
async function correrTarea(s, key) {
    const tarea = (await api(s, '/ScheduledTasks')).find(x => x.Key === key);
    await api(s, `/ScheduledTasks/Running/${tarea.Id}`, { method: 'POST' });
    for (let i = 0; i < 300; i++) {
        await esperar(1000);
        if (i > 1 && (await api(s, `/ScheduledTasks/${tarea.Id}`)).State === 'Idle') return;
    }
}

// Títulos, sinopsis, géneros y nombre de la biblioteca de la demo en el idioma de la ficha
async function aplicarTextos(s, items, lang) {
    const t = textos?.[lang.slice(0, 2)];
    if (!t) return;
    for (const f of await api(s, '/Library/VirtualFolders')) {
        // El servidor guarda los géneros en el idioma de la biblioteca
        if (t.idioma && f.LibraryOptions?.PreferredMetadataLanguage !== t.idioma) {
            await api(s, '/Library/VirtualFolders/LibraryOptions', { method: 'POST', body: JSON.stringify({ Id: f.ItemId, LibraryOptions: { ...f.LibraryOptions, PreferredMetadataLanguage: t.idioma } }) });
        }
        const nuevo = t.bibliotecas?.[f.Name];
        if (nuevo) {
            await api(s, `/Library/VirtualFolders/Name?name=${encodeURIComponent(f.Name)}&newName=${encodeURIComponent(nuevo)}&refreshLibrary=true`, { method: 'POST' });
            await esperar(3000);
            await correrTarea(s, 'RefreshLibrary');
        }
    }
    for (const item of items) {
        const dto = await api(s, `/Items/${item.Id}?userId=${s.userId}`);
        const Genres = (dto.Genres || []).map(g => t.generos?.[g] || g);
        await api(s, `/Items/${item.Id}`, { method: 'POST', body: JSON.stringify({ ...dto, Genres, ...t.titulos?.[item.OriginalTitle] }) });
    }
    // El banner del inicio sale de una foto que prepara una tarea: se prepara de nuevo con los textos nuevos
    await correrTarea(s, 'HomeSnapshot');
}

async function shoot(browser, s, { tv, lang, file, ruta, antes }) {
    const ctx = await browser.newContext(tv ?
        { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: lang } :
        { ...devices['Pixel 7'], viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, locale: lang });
    const cred = JSON.stringify({ Servers: [{ Id: s.serverId, AccessToken: s.token, UserId: s.userId, ManualAddress: BASE, LastConnectionMode: 2, DateLastAccessed: Date.now() }] });
    await ctx.addInitScript(([c, l, idioma]) => {
        try {
            localStorage.setItem('jellyfin_credentials', c);
            if (l) localStorage.setItem('layout', l);
            localStorage.setItem('language', idioma);
            // Como si ya se hubiera elegido perfil: la TV no abre "¿Quién está viendo?" antes de la pantalla pedida
            sessionStorage.setItem('cosmicProfileSwitched', '1');
        } catch { /* sin almacenamiento */ }
    }, [cred, tv ? 'tv' : 'mobile', lang]);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/web/#${ruta}`);
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
    await page.waitForTimeout(3500);
    if (antes) await antes(page);
    // Que las imágenes a la vista terminen de cargar (las de más abajo cargan solo al llegar a ellas)
    await page.evaluate(async () => {
        const imgs = Array.from(document.images).filter(i => !i.complete);
        const loaded = Promise.all(imgs.map(i => new Promise(r => {
            i.addEventListener('load', r);
            i.addEventListener('error', r);
        })));
        await Promise.race([ loaded, new Promise(r => setTimeout(r, 6000)) ]);
    });
    await page.waitForTimeout(1200);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file });
    console.log(path.relative(dest, file));
    await ctx.close();
}

(async () => {
    const s = await login();
    const items = (await api(s, `/Items?userId=${s.userId}&recursive=true&includeItemTypes=Movie&fields=OriginalTitle`)).Items;
    const sintel = items.find(i => i.OriginalTitle === 'Sintel' || i.Name === 'Sintel');
    const browser = await chromium.launch();

    for (const [carpeta, lang] of Object.entries(IDIOMAS)) {
        await aplicarTextos(s, items, lang);
        // Después de los textos: al cambiar de nombre, la biblioteca puede cambiar de Id
        const lib = (await api(s, '/Library/VirtualFolders')).find(f => f.CollectionType === 'movies');
        const tel = n => path.join(dest, carpeta, 'images', 'phoneScreenshots', `${n}.png`);
        const tele = n => path.join(dest, carpeta, 'images', 'tvScreenshots', `${n}.png`);
        await shoot(browser, s, { lang, file: tel('1_inicio'), ruta: '/home' });
        // Un poco más abajo, para que se vean los botones de reproducir junto a la sinopsis
        await shoot(browser, s, { lang, file: tel('2_detalle'), ruta: `/details?id=${sintel.Id}`, antes: async page => {
            await page.mouse.move(180, 320);
            await page.mouse.wheel(0, 45);
            await page.waitForTimeout(800);
        } });
        await shoot(browser, s, { lang, file: tel('3_peliculas'), ruta: `/movies?topParentId=${lib.ItemId}` });
        await shoot(browser, s, { lang, file: tel('4_perfiles'), ruta: '/profiles' });
        await shoot(browser, s, { tv: true, lang, file: tele('1_inicio'), ruta: '/home' });
        await shoot(browser, s, { tv: true, lang, file: tele('2_detalle'), ruta: `/details?id=${sintel.Id}` });
        await shoot(browser, s, { tv: true, lang, file: tele('3_perfiles'), ruta: '/profiles' });
    }
    await browser.close();
})();
/* eslint-enable compat/compat */
