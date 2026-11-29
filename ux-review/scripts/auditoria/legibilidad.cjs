// Legibilidad y tamaño de toque en las pantallas principales: letra más pequeña visible, botones de menos de 44 px
// en pantallas táctiles, desborde horizontal y textos cortados sin forma de leerlos.
// Uso: node ux-review/scripts/auditoria/legibilidad.cjs [movil,iphone,tablet,escritorio,tv,...]
const { BASE, login, abrir, api, foto, guardarResultado } = require('./comun.cjs');

const DISPOSITIVOS = (process.argv[2] || 'movil,escritorio,tv').split(',');

const medir = (tactil) => {
    const visible = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && cs.visibility !== 'hidden' && cs.opacity !== '0'; };
    let letraMin = 999; const pequenas = [];
    for (const e of document.querySelectorAll('body *')) {
        if (!visible(e)) continue;
        const t = [ ...e.childNodes ].filter(n => n.nodeType === 3 && n.textContent.trim().length > 1).map(n => n.textContent.trim()).join(' ');
        if (!t) continue;
        const fs = parseFloat(getComputedStyle(e).fontSize);
        if (fs < letraMin) letraMin = fs;
        if (fs < 12) pequenas.push(`${Math.round(fs)}px "${t.slice(0, 25)}"`);
    }
    const botonesPequenos = [];
    if (tactil) {
        for (const e of document.querySelectorAll('button, a[href], [role=button], input, select')) {
            if (!visible(e)) continue;
            const r = e.getBoundingClientRect();
            if (r.width < 44 && r.height < 44) botonesPequenos.push(`${Math.round(r.width)}x${Math.round(r.height)} ${(e.getAttribute('aria-label') || e.innerText || e.className || '').toString().trim().slice(0, 25)}`);
        }
    }
    return {
        letraMinPx: letraMin === 999 ? null : Math.round(letraMin * 10) / 10,
        textosMenores12: [ ...new Set(pequenas) ].slice(0, 15),
        botonesMenores44: [ ...new Set(botonesPequenos) ].length,
        ejemplosBotones: [ ...new Set(botonesPequenos) ].slice(0, 10),
        desbordeHorizontal: document.documentElement.scrollWidth > innerWidth + 2 ? document.documentElement.scrollWidth - innerWidth : 0
    };
};

(async () => {
    const s = await login('legibilidad');
    const it = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=Movie&Recursive=true&Limit=1&SortBy=DateCreated&SortOrder=Descending`)).Items[0];
    const al = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=MusicAlbum&Recursive=true&Limit=1&SortBy=Random`)).Items[0];
    const musica = (await api(s, `/Users/${s.userId}/Views`)).Items.find(v => v.CollectionType === 'music');
    const rutas = [ 'home', 'movies', `details?id=${it.Id}`, musica ? `music?topParentId=${musica.Id}&collectionType=music` : 'music', `details?id=${al?.Id}`, 'search', 'mypreferencesmenu', 'dashboard' ];
    for (const disp of DISPOSITIVOS) {
        const { b, page, perfil } = await abrir(s, disp);
        const tactil = /celular|tableta/.test(perfil.grupo);
        const paginas = {};
        for (const r of rutas) {
            await page.goto(BASE + '/web/#/' + r); await page.waitForTimeout(7000);
            const clave = r.split('?')[0] + (r.includes(al?.Id) ? '-album' : '');
            paginas[clave] = await page.evaluate(medir, tactil).catch(e => ({ error: e.message }));
            await foto(page, `legibilidad-${disp}-${clave.replace(/\W/g, '_')}`);
        }
        await b.close();
        const vals = Object.values(paginas).filter(p => p.letraMinPx);
        const metricas = {
            letraMinPx: Math.min(...vals.map(p => p.letraMinPx)),
            botonesMenores44: vals.reduce((a, p) => a + (p.botonesMenores44 || 0), 0),
            desbordeHorizontal: Math.max(0, ...vals.map(p => p.desbordeHorizontal || 0))
        };
        guardarResultado('legibilidad', disp, { perfil, metricas, paginas });
        console.log(`## ${disp}: ${JSON.stringify(metricas)}`);
        for (const [k, v] of Object.entries(paginas)) console.log(`   ${k.padEnd(22)} letra mín ${v.letraMinPx}px · botones <44: ${v.botonesMenores44} · desborde ${v.desbordeHorizontal}px ${v.textosMenores12?.length ? '· pequeños: ' + v.textosMenores12.slice(0, 3).join(', ') : ''}`);
    }
})().catch(e => { console.error('FALLO', e); process.exit(1); });
