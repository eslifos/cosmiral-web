// Todas las violaciones graves y críticas de axe, agrupadas para corregirlas: el contraste por clase y colores, y las
// demás reglas por elemento. Uso: node ux-review/scripts/auditoria/axe-detalle.cjs [movil|escritorio|...] [ruta,...]
const fs = require('fs');
const path = require('path');
const { BASE, OUT, login, abrir, api } = require('./comun.cjs');

const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const disp = process.argv[2] || 'escritorio';

(async () => {
    const s = await login('axed');
    const it = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=Movie&Recursive=true&Limit=1&SortBy=DateCreated&SortOrder=Descending`)).Items[0];
    const se = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=Series&Recursive=true&Limit=1&SortBy=DateCreated&SortOrder=Descending`)).Items[0];
    const al = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=MusicAlbum&Recursive=true&Limit=1&SortBy=Random`)).Items[0];
    const musica = (await api(s, `/Users/${s.userId}/Views`)).Items.find(v => v.CollectionType === 'music');
    const rutas = process.argv[3] ? process.argv[3].split(',') : [ 'home', 'movies', `details?id=${it.Id}`, `details?id=${se.Id}`, `details?id=${al?.Id}`, 'search?query=amor', 'mypreferencesmenu',
        musica ? `music?topParentId=${musica.Id}&collectionType=music` : 'music', 'upcoming', 'universes', 'dashboard', 'dashboard/users', 'dashboard/libraries' ];
    const { b, page } = await abrir(s, disp);
    const grupos = {};
    for (const r of rutas) {
        await page.goto(BASE + '/web/#/' + r);
        await page.waitForTimeout(7000);
        await page.addScriptTag({ content: AXE }).catch(() => {});
        const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: [ 'violations' ] })).violations
            .filter(x => x.impact === 'serious' || x.impact === 'critical')
            .flatMap(x => x.nodes.map(n => {
                const data = n.any?.[0]?.data || {};
                const el = document.querySelector(n.target[0]);
                const clase = el ? (el.tagName.toLowerCase() + '.' + [ ...el.classList ].filter(c => !/^css-/.test(c)).slice(0, 3).join('.')) : n.target.join(' ');
                const clave = x.id === 'color-contrast' ? `${clase} ${data.fgColor}/${data.bgColor} ${data.contrastRatio}:1 ${data.fontSize} ${data.fontWeight}` : `${clase} :: ${(n.failureSummary || '').split('\n')[1]?.trim().slice(0, 100)}`;
                return { id: x.id, impact: x.impact, clave, texto: (el?.innerText || '').trim().slice(0, 40) };
            }))).catch(() => []);
        for (const n of v) {
            const k = n.id + ' | ' + n.clave;
            grupos[k] ||= { id: n.id, impact: n.impact, clave: n.clave, n: 0, rutas: new Set(), texto: n.texto };
            grupos[k].n++;
            grupos[k].rutas.add(r.split('?')[0]);
        }
        console.error('hecho', r, v.length);
    }
    const lista = Object.values(grupos).sort((a, c) => a.id.localeCompare(c.id) || c.n - a.n)
        .map(g => `${g.impact.padEnd(8)} ${String(g.n).padStart(4)} ${g.id.padEnd(28)} ${g.clave}  «${g.texto}»  [${[ ...g.rutas ].join(',')}]`);
    fs.writeFileSync(path.join(OUT, `axe-detalle-${disp}.txt`), lista.join('\n'));
    console.log(lista.join('\n'));
    console.log('TOTAL', Object.values(grupos).reduce((t, g) => t + g.n, 0));
    await b.close();
})().catch(e => { console.error('FALLÓ', e.message); process.exit(1); });
