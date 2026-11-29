// Accesibilidad con axe-core en las pantallas principales, en los dispositivos pedidos.
// Requiere: npm i --no-save axe-core
// Uso: node ux-review/scripts/auditoria/axe.cjs [movil,escritorio,tv,iphone,...]
const fs = require('fs');
const { BASE, login, abrir, api, guardarResultado } = require('./comun.cjs');

const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const DISPOSITIVOS = (process.argv[2] || 'movil,escritorio').split(',');

const analizar = (page) => page.evaluate(async () => (await window.axe.run(document, { resultTypes: [ 'violations' ] })).violations.map(v => ({
    id: v.id, impact: v.impact, n: v.nodes.length,
    ej: v.nodes.slice(0, 2).map(n => n.target.join(' ').slice(0, 80) + ' :: ' + ((n.failureSummary || '').split('\n')[1] || '').slice(0, 110))
})));

(async () => {
    const s = await login('axe');
    const it = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=Movie&Recursive=true&Limit=1&SortBy=DateCreated&SortOrder=Descending`)).Items[0];
    const se = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=Series&Recursive=true&Limit=1&SortBy=DateCreated&SortOrder=Descending`)).Items[0];
    const al = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=MusicAlbum&Recursive=true&Limit=1&SortBy=Random`)).Items[0];
    const musica = (await api(s, `/Users/${s.userId}/Views`)).Items.find(v => v.CollectionType === 'music');
    const rutas = [ 'home', 'movies', `details?id=${it.Id}`, `details?id=${se.Id}`, `details?id=${al?.Id}`, 'search', 'mypreferencesmenu',
        musica ? `music?topParentId=${musica.Id}&collectionType=music` : 'music', 'upcoming', 'universes', 'dashboard', 'dashboard/users', 'dashboard/libraries' ];

    for (const disp of DISPOSITIVOS) {
        const { b, page, perfil } = await abrir(s, disp);
        const total = {};
        for (const r of rutas) {
            await page.goto(BASE + '/web/#/' + r); await page.waitForTimeout(7000);
            await page.addScriptTag({ content: AXE }).catch(() => {});
            const res = await analizar(page).catch(() => []);
            for (const v of res) {
                const k = v.id;
                total[k] ||= { impact: v.impact, n: 0, rutas: [], ej: v.ej };
                total[k].n += v.n;
                if (!total[k].rutas.includes(r.slice(0, 30))) total[k].rutas.push(r.slice(0, 30));
            }
        }
        await b.close();
        const cuenta = (imp) => Object.values(total).filter(v => v.impact === imp).reduce((a, v) => a + v.n, 0);
        const metricas = { criticos: cuenta('critical'), graves: cuenta('serious'), moderados: cuenta('moderate'), menores: cuenta('minor') };
        guardarResultado('accesibilidad', disp, { perfil, metricas, violaciones: total });
        console.log(`\n## ${disp}: ${JSON.stringify(metricas)}`);
        for (const [k, v] of Object.entries(total).sort((a, b) => b[1].n - a[1].n)) {
            console.log(`${(v.impact || '').padEnd(9)} ${k.padEnd(28)} ${String(v.n).padStart(5)} nodos  ${v.rutas.slice(0, 5).join(', ')}\n          ej: ${v.ej.join(' || ')}`);
        }
    }

    // Pantalla de inicio de sesión (sin sesión), en celular
    const { chromium } = require('playwright');
    const b = await chromium.launch();
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-MX' })).newPage();
    await p.goto(BASE + '/web/#/login'); await p.waitForTimeout(6000);
    await p.addScriptTag({ content: AXE }).catch(() => {});
    const lr = await analizar(p).catch(() => []);
    await b.close();
    const cuentaL = (imp) => lr.filter(v => v.impact === imp).reduce((a, v) => a + v.n, 0);
    guardarResultado('accesibilidad', 'login', { perfil: { disp: 'login', grupo: 'celular' }, metricas: { criticos: cuentaL('critical'), graves: cuentaL('serious'), moderados: cuentaL('moderate'), menores: cuentaL('minor') }, violaciones: lr });
    console.log('\nLOGIN:', lr.map(v => `${v.impact} ${v.id} x${v.n}`).join(' | ') || 'sin violaciones');
})().catch(e => { console.error('FALLO', e); process.exit(1); });
