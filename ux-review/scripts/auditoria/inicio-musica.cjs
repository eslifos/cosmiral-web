// El inicio de Música en tarjetas: en cada aparato, que las tarjetas se vean (una o dos columnas), que nada se salga de
// la pantalla, que estén el Artista del día, la Ruleta y Tu música en números, y que los botones respondan. En la TV,
// que el control llegue a los botones de las tarjetas. Deja una captura de toda la página por aparato.
// Uso: node ux-review/scripts/auditoria/inicio-musica.cjs [movil,tablet,escritorio,tv]
const path = require('path');
const { BASE, OUT, login, api, abrir, guardarResultado } = require('./comun.cjs');

const perfiles = (process.argv[2] || 'movil,iphone,tablet,escritorio,tv').split(',');
const espera = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    const s = await login('inicio-musica');
    const vistas = await api(s, `/UserViews?userId=${s.userId}`);
    const musica = (vistas.Items || []).find(v => v.CollectionType === 'music');
    if (!musica) throw new Error('sin biblioteca de música');
    for (const disp of perfiles) {
        const { b, ctx, page, log, perfil } = await abrir(s, disp);
        const r = { perfil };
        try {
            await page.goto(`${BASE}/web/#/music?topParentId=${musica.Id}`, { waitUntil: 'domcontentloaded' });
            await page.waitForSelector('.mh-board .mh-card', { timeout: 30000 });
            // Bajar poco a poco: las secciones aparecen al llegar a la pantalla
            for (let y = 0; y < 30; y++) {
                await page.mouse.wheel(0, 700).catch(() => {});
                await page.evaluate(() => window.scrollBy(0, 700));
                await espera(250);
            }
            await espera(1500);
            Object.assign(r, await page.evaluate(() => {
                const ancho = window.innerWidth;
                const tablero = document.querySelector('.mh-board');
                const cards = [ ...document.querySelectorAll('.mh-board > .mh-card') ];
                const columnas = new Set(cards.map(c => Math.round(c.getBoundingClientRect().left))).size;
                // Lo que se sale a la derecha de la pantalla (sin contar lo que corre dentro de una fila con scroll)
                const fuera = [ ...document.querySelectorAll('.mh-board *') ].filter(e => {
                    if (e.closest('.mh-row, .mh-wall, .mh-floating')) return false;
                    const b = e.getBoundingClientRect();
                    return b.width > 0 && b.right > ancho + 2;
                }).slice(0, 5).map(e => e.className.toString().slice(0, 60));
                return {
                    scrollLateral: document.documentElement.scrollWidth > ancho + 2,
                    tarjetas: cards.length,
                    columnas,
                    mitades: cards.filter(c => c.classList.contains('is-half')).length,
                    artistaDelDia: !!document.querySelector('.mh-aotd-name'),
                    cancionesArtista: document.querySelectorAll('.mh-aotd + * .mh-li, .mh-aotd .mh-li').length,
                    ruleta: !!document.querySelector('.mh-roulette'),
                    numeros: document.querySelectorAll('.mh-number').length,
                    fuera,
                    anchoTablero: tablero ? Math.round(tablero.getBoundingClientRect().width) : 0
                };
            }));
            // Otra pasada despacio: lo que llegó tarde aparece al pasar por la pantalla
            await page.evaluate(() => window.scrollTo(0, 0));
            for (let y = 0; y < 12; y++) {
                await page.evaluate(() => window.scrollBy(0, 500));
                await espera(300);
            }
            await page.evaluate(() => window.scrollTo(0, 0));
            await espera(1500);
            r.sinAparecer = await page.evaluate(() => [ ...document.querySelectorAll('.mh-board > .mh-section:not(.is-in)') ].map(e => e.querySelector('h2')?.textContent));
            r.mitadesSolas = await page.evaluate(() => { const h = [ ...document.querySelectorAll('.mh-board > .is-half') ]; if (window.innerWidth < 900) return []; return h.filter(a => !a.hasAttribute('data-alone') && !h.some(b => b !== a && Math.abs(b.offsetTop - a.offsetTop) < 4)).map(e => e.querySelector('h2')?.textContent); });
            // En la captura de toda la página, todo a la vista (lo de abajo aparece al bajar, no en la foto)
            await page.addStyleTag({ content: '.mh-reveal{opacity:1!important;transform:none!important}' });
            await page.screenshot({ path: path.join(OUT, `inicio-musica-${disp}.png`), fullPage: true });

            // La ruleta: girar y que elija un álbum
            const girar = page.locator('.mh-roulette .rh-chip').last();
            if (await girar.count()) {
                await girar.scrollIntoViewIfNeeded();
                await girar.click();
                await page.waitForSelector('.mh-roulette-name', { timeout: 10000 }).catch(() => {});
                r.ruletaElige = await page.locator('.mh-roulette-name').count() > 0;
            }
            // Otro artista: cambia el nombre
            const nombre = page.locator('.mh-aotd-name');
            if (await nombre.count()) {
                const antes = await nombre.textContent();
                // Con el teclado, como el control: el foco debe quedarse en el botón mientras llega el siguiente
                await page.locator('.mh-aotd-actions .rh-chip').last().focus();
                await page.keyboard.press('Enter');
                await page.waitForFunction(a => document.querySelector('.mh-aotd-name')?.textContent !== a, antes, { timeout: 15000 }).catch(() => {});
                r.otroArtista = (await nombre.textContent()) !== antes;
                r.focoSigueEnOtro = await page.evaluate(() => document.activeElement === document.querySelector('.mh-aotd-actions .rh-chip:last-child'));
            }

            if (perfil.grupo === 'tv') {
                // El control: desde arriba, bajando, el foco pasa por los botones del Artista del día y de la Ruleta
                await page.evaluate(() => window.scrollTo(0, 0));
                await page.locator('.mh-shuffle').first().focus().catch(() => {});
                const visitados = new Set();
                let fueraDeVista = 0;
                for (let i = 0; i < 40; i++) {
                    await page.keyboard.press('ArrowDown');
                    await espera(180);
                    const info = await page.evaluate(() => {
                        const a = document.activeElement;
                        if (!a) return null;
                        const b = a.getBoundingClientRect();
                        const card = a.closest('.mh-card');
                        return { card: card ? card.className : '', visible: b.top >= -2 && b.bottom <= window.innerHeight + 2 };
                    });
                    if (info?.card) visitados.add(info.card.replace(/mh-section|mh-reveal|is-in|mh-card/g, '').trim());
                    if (info && !info.visible) fueraDeVista++;
                }
                r.tvTarjetasConFoco = visitados.size;
                r.tvFocoFueraDeVista = fueraDeVista;
                await page.screenshot({ path: path.join(OUT, `inicio-musica-${disp}-foco.png`) });
            }
        } catch (e) {
            r.error = e.message.slice(0, 200);
        }
        r.errores = log.filter(l => l.startsWith('EXC') || /MusicHub|Featured/.test(l)).slice(0, 5);
        guardarResultado('inicio-musica', disp, r);
        console.log(disp, JSON.stringify(r));
        await ctx.close();
        await b.close();
    }
})().catch(e => {
    console.error(e);
    process.exit(1);
});
