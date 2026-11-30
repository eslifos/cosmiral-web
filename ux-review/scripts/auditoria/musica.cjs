// Prueba a fondo de la música: biblioteca, álbum, reproducción, cambio de pista, transición natural entre canciones,
// reproductor completo, cola y mezcla instantánea. Reproduce música real en el servidor (cuenta como escuchada).
// Uso: COSMIC_URL=... COSMIC_USER=... COSMIC_PASS=... node ux-review/scripts/auditoria/musica.cjs [escritorio|movil|tv]
const fs = require('fs');
const path = require('path');
const { BASE, OUT, login, abrir, api, guardarResultado } = require('./comun.cjs');

const disp = process.argv[2] || 'escritorio';
const DIR = path.join(OUT, 'musica', disp);
fs.mkdirSync(DIR, { recursive: true });

(async () => {
    const s = await login('musica-' + disp);
    // Un álbum al azar con su número de canciones, en dos consultas baratas: pedirlo todo junto (azar + ChildCount
    // sobre 15,000 álbumes) tardaba de 2 a 20 s, cargaba al servidor y falseaba lo que se mide después
    const azar = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=MusicAlbum&Recursive=true&Limit=40&SortBy=Random`)).Items;
    const albums = (await api(s, `/Users/${s.userId}/Items?Ids=${azar.map(a => a.Id).join(',')}&Fields=ChildCount`)).Items;
    // Que el servidor termine lo que esas consultas dejaron en curso antes de medir
    await new Promise(r => setTimeout(r, 3000));
    const album = albums.find(a => (a.ChildCount || 0) >= 5) || albums[0];
    const artista = (await api(s, `/Artists/AlbumArtists?UserId=${s.userId}&Limit=1&SortBy=PlayCount&SortOrder=Descending`)).Items?.[0];
    const listas = (await api(s, `/Users/${s.userId}/Items?IncludeItemTypes=Playlist&Recursive=true&Limit=5`)).Items || [];
    console.log(`álbum: ${album.Name} (${album.ChildCount} pistas) · artista: ${artista?.Name} · listas: ${listas.map(l => l.Name).join(', ') || '(ninguna)'}`);

    const { b, page, log, perfil } = await abrir(s, disp);
    // Lo que suena puede venir de un <audio> fuera de la página (el reproductor precarga la siguiente canción en uno
    // propio y la hace sonar al terminar la anterior): todo elemento que reproduce se anota para medirlo
    await page.addInitScript(() => {
        window.__medios = new Set();
        const play = HTMLMediaElement.prototype.play;
        // Cuándo termina cada canción y cuándo empieza a sonar la otra, medido en la página (cada 50 ms desde
        // afuera no alcanza para ver menos de 100 ms): "sounding" resta lo que ya avanzó al primer aviso
        window.__eventos = [];
        HTMLMediaElement.prototype.play = function (...args) {
            const el = this;
            window.__medios.add(el);
            if (!el.__vigilado) {
                el.__vigilado = true;
                let sonando = false;
                el.addEventListener('ended', () => window.__eventos.push({ tipo: 'ended', t: performance.now() }));
                el.addEventListener('emptied', () => { sonando = false; });
                el.addEventListener('timeupdate', () => {
                    if (sonando || el.paused || el.muted || el.currentTime <= 0.05) return;
                    sonando = true;
                    window.__eventos.push({ tipo: 'sounding', t: performance.now() - (el.currentTime * 1000) });
                });
            }
            return play.apply(el, args);
        };
    });
    const r = { disp, pasos: [] };
    let n = 0;
    const foto = async (nombre) => { n++; await page.screenshot({ path: path.join(DIR, `${String(n).padStart(2, '0')}-${nombre}.png`) }).catch(() => {}); };
    const estado = () => page.evaluate(() => {
        const todos = [ ...new Set([ ...document.querySelectorAll('audio'), ...(window.__medios || []) ]) ].filter(x => x.tagName === 'AUDIO');
        // Lo que se oye: un elemento con sonido que avanza (no pausado, no terminado, no mudo)
        const a = todos.find(x => x.src && !x.paused && !x.ended && !x.muted && x.volume > 0) || todos.find(x => x.src && !x.paused) || todos.find(x => x.src);
        const titulo = document.querySelector('.abp-mini-title, .abp-title, .mini-title, .nowPlayingBarText, [class*="nowPlaying"] [class*="title"]')?.textContent?.trim().slice(0, 60);
        return a ? { t: +a.currentTime.toFixed(2), dur: +(a.duration || 0).toFixed(1), pausado: a.paused, src: a.src.split('?')[0].slice(-60), titulo, audios: todos.length } : { sinAudio: true, titulo };
    });
    const paso = (k, v) => { r.pasos.push({ k, ...v }); console.log(k.padEnd(34), JSON.stringify(v)); };
    const esperarSonido = async (limite = 20000, distintoDe) => {
        const t0 = Date.now();
        while (Date.now() - t0 < limite) {
            const e = await estado();
            if (!e.sinAudio && !e.pausado && e.t > 0.2 && (!distintoDe || e.src !== distintoDe)) return { ms: Date.now() - t0, ...e };
            await page.waitForTimeout(100);
        }
        return { ms: null, ...(await estado()) };
    };
    const clic = async (selectores, nombre) => {
        for (const sel of selectores) {
            const l = page.locator(sel + ':visible').first();
            if (await l.count()) { await l.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(1200); await foto(nombre); return true; }
        }
        paso('no encontrado: ' + nombre, { selectores: selectores.join(' , ').slice(0, 120) });
        return false;
    };

    // Clic sin esperas, para medir desde el instante del clic
    const clicRapido = async (selectores) => {
        for (const sel of selectores) {
            const l = page.locator(sel + ':visible').first();
            if (await l.count()) { const t = Date.now(); await l.click({ timeout: 4000 }).catch(() => {}); return t; }
        }
        return null;
    };
    const m = { arranqueMs: null, siguienteMs: [], silencioMs: null, mezclaMs: null, controles: {} };

    // 1. Biblioteca de música
    const vista = (await api(s, `/Users/${s.userId}/Views`)).Items.find(v => v.CollectionType === 'music');
    await page.goto(BASE + `/web/#/music?topParentId=${vista?.Id}&collectionType=music`); await page.waitForTimeout(9000); await foto('musica-al-entrar');
    await page.getByRole('tab', { name: /^Inicio$/ }).or(page.getByRole('button', { name: /^Inicio$/ })).first().click().catch(() => {});
    await page.waitForTimeout(8000); await foto('musica-inicio');
    paso('secciones de Música', { texto: await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,[role=tab],.sectionTitle,[class*="title" i]')].filter(e => e.getBoundingClientRect().width).map(e => e.innerText.trim()).filter(Boolean).slice(0, 30).join(' | ')) });
    await page.evaluate(y => (document.scrollingElement || document.body).scrollBy(0, y), 1600); await page.waitForTimeout(1500); await foto('musica-abajo');
    await page.evaluate(y => (document.scrollingElement || document.body).scrollBy(0, y), 2400); await page.waitForTimeout(1500); await foto('musica-mas-abajo');

    // 2. Álbum
    const ta = Date.now();
    await page.goto(BASE + `/web/#/details?id=${album.Id}`);
    await page.getByText(album.Name.slice(0, 15)).first().waitFor({ timeout: 45000 }).catch(() => {});
    paso('álbum visible', { ms: Date.now() - ta });
    await page.waitForTimeout(2500); await foto('album');
    const t0 = (await clicRapido([ '.detailPagePrimaryContainer .btnPlay', '.btnPlay', '[title="Reproducir"]', '[aria-label="Reproducir"]', 'button:has-text("Reproducir")' ])) || Date.now();
    const inicio = await esperarSonido();
    m.arranqueMs = inicio.ms === null ? null : inicio.ms;
    await foto('album-reproducir');
    paso('arranque desde el álbum', { ms: inicio.ms ?? 'NO SONÓ', titulo: inicio.titulo, audios: inicio.audios });
    await page.waitForTimeout(2500); await foto('sonando');
    // ¿El minirreproductor tiene botón Siguiente visible?
    const siguienteEnMini = await page.evaluate(() => { const b = document.querySelector('.abp-mini [aria-label="Siguiente"]'); return !!b && b.getBoundingClientRect().width > 0; });

    // 3. Siguiente pista x3 y anterior: cuánto tarda en sonar la nueva
    for (let i = 1; i <= 3; i++) {
        const antes = await estado();
        const tc = Date.now();
        const ok = !!(await clicRapido([ '.abp-mini [aria-label="Siguiente"]', '.abp-controls [aria-label="Siguiente"]', '[aria-label="Siguiente"]', '[title*="Siguiente" i]', '.btnNextTrack' ]));
        if (!ok) paso('no encontrado: siguiente-' + i, {});
        const e = await esperarSonido(15000, antes.src);
        m.siguienteMs.push(ok ? e.ms : null);
        await foto('siguiente-' + i);
        paso(`siguiente ${i}`, { ok, ms: e.ms ?? 'NO CAMBIÓ', titulo: e.titulo, mismoTitulo: e.titulo === antes.titulo });
    }
    { const antes = await estado(); await clic([ '.abp-mini [aria-label="Anterior"]', '.abp-controls [aria-label="Anterior"]', '[aria-label="Anterior"]', '.btnPreviousTrack' ], 'anterior'); const e = await esperarSonido(15000, antes.src); paso('anterior', { ms: e.ms ?? 'NO CAMBIÓ (¿reinició la pista?)', t: e.t }); }

    // 4. Transición natural al final de una canción: silencio entre pistas
    {
        await page.evaluate(() => { const a = [...document.querySelectorAll('audio')].find(x => x.src && !x.paused); if (a && a.duration) a.currentTime = a.duration - 15; });
        // 15 s antes del final: escuchando, la siguiente se prepara 40 s antes; con 4 s no alcanzaba a cargarse
        const antes = await estado();
        let finVieja = null, inicioNueva = null; const tc = Date.now();
        while (Date.now() - tc < 40000) {
            const e = await estado();
            if (!finVieja && (e.src !== antes.src || e.pausado || e.t < antes.t)) finVieja = Date.now();
            if (e.src !== antes.src && !e.pausado && e.t > 0.05) { inicioNueva = Date.now(); break; }
            await page.waitForTimeout(50);
        }
        // El silencio de verdad: del final de una canción a que suena la siguiente, con los avisos de la página
        const medido = await page.evaluate(() => {
            const ev = window.__eventos || [];
            const fin = [ ...ev ].reverse().find(e => e.tipo === 'ended');
            const sigue = fin && ev.find(e => e.tipo === 'sounding' && e.t > fin.t - 300);
            return fin && sigue ? Math.max(0, Math.round(sigue.t - fin.t)) : null;
        });
        m.silencioMs = medido ?? (inicioNueva && finVieja ? inicioNueva - finVieja : null);
        paso('transición natural', { silencioMs: m.silencioMs ?? 'no pasó a la siguiente', sondeoMs: inicioNueva && finVieja ? inicioNueva - finVieja : null, desdeSaltoMs: inicioNueva ? inicioNueva - tc : null });
        await foto('tras-transicion');
    }

    // 5. Reproductor completo y sus pestañas
    await clic([ '.abp-mini-cover', '.abp-mini-text', '.abp-mini' ], 'abrir-reproductor-completo');
    await page.waitForTimeout(1500); await foto('reproductor-completo');
    m.controles = await page.evaluate(() => {
        const n = [...document.querySelectorAll('button, [role=button], [role=tab]')].filter(e => e.getBoundingClientRect().width).map(e => ((e.getAttribute('aria-label') || '') + ' ' + (e.title || '') + ' ' + e.innerText).toLowerCase());
        const hay = (re) => n.some(t => re.test(t));
        return { aleatorio: hay(/aleatori|shuffle/), repetir: hay(/repetir|repeat/), meGusta: hay(/me gusta|favorit/), agregarLista: hay(/agregar a.*lista|añadir a.*lista/), detener: hay(/detener|stop/), siguiente: hay(/siguiente/), cola: hay(/a continuaci|cola/) };
    });
    m.controles.siguienteEnMini = siguienteEnMini;
    paso('botones del reproductor', { b: await page.evaluate(() => [...document.querySelectorAll('button,[role=tab]')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.top < innerHeight; }).map(e => e.getAttribute('aria-label') || e.title || e.innerText.trim()).filter(Boolean).slice(0, 45).join(' | ')) });
    for (const [t, sel] of [ [ 'letra', 'Letra' ], [ 'ecualizador', 'Ecualizador' ], [ 'dj', 'DJ' ], [ 'analisis', 'Análisis' ], [ 'cola', 'Cola' ] ]) {
        const l = page.getByRole('tab', { name: new RegExp(sel, 'i') }).or(page.getByRole('button', { name: new RegExp('^' + sel, 'i') })).first();
        if (await l.count()) { await l.click().catch(() => {}); await page.waitForTimeout(2000); await foto('pestana-' + t); } else paso('sin pestaña ' + t, {});
    }

    // 6. Mezcla instantánea desde el artista
    if (artista) {
        // Cerrar el reproductor completo (si quedó abierto, tapa la página del artista)
        for (const sel of [ '[aria-label*="Minimizar" i]:visible', '[aria-label*="Cerrar reproductor" i]:visible', '.abp-minimize:visible' ]) {
            if (await page.locator(sel).count()) { await page.locator(sel).first().click().catch(() => {}); break; }
        }
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(800);
        await page.goto(BASE + `/web/#/details?id=${artista.Id}`); await page.getByText(artista.Name).first().waitFor({ timeout: 45000 }).catch(() => {}); await page.waitForTimeout(3000); await foto('artista');
        paso('texto del artista', { t: await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400)) });
        const antes = await estado();
        // Radio del artista (o el Mix instantáneo de Jellyfin si no hay radio); se mide desde el clic
        const tm = await clicRapido([ 'button:has-text("Radio del artista")', '[aria-label*="Radio del artista" i]', '[title*="Radio" i]', '[title*="Mix" i]', '[aria-label*="Mix" i]', '[title*="Mezcla" i]', 'button:has-text("Mix")', '.btnInstantMix' ]);
        if (!tm) paso('no encontrado: radio o mezcla del artista', {});
        await foto('mezcla-instantanea');
        const e = await esperarSonido(20000, antes.src);
        m.mezclaMs = e.ms;
        paso('mezcla instantánea', { ms: e.ms ?? 'NO SONÓ', titulo: e.titulo });
    }

    // 7. Listas de reproducción
    await page.goto(BASE + '/web/#/playlists'); await page.waitForTimeout(7000); await foto('listas');
    if (listas[0]) { await page.goto(BASE + `/web/#/details?id=${listas[0].Id}`); await page.waitForTimeout(7000); await foto('lista-detalle'); }

    // 8. Pausa y detener
    await clic([ '.abp-mini [aria-label="Pausar"]', '[aria-label="Pausar"]', '[title="Pausar"]', '.btnPause' ], 'pausa');
    paso('pausado', await estado());
    await page.evaluate(() => document.querySelectorAll('audio').forEach(a => a.pause()));

    r.log = [...new Set(log)].filter(l => !/TUNNEL|dictionary is empty/.test(l)).slice(0, 20);
    console.log('LOG\n' + r.log.join('\n'));
    fs.writeFileSync(path.join(DIR, 'resultado.json'), JSON.stringify(r, null, 1));
    guardarResultado('musica', disp, { perfil, metricas: m, pasos: r.pasos, log: r.log });
    await b.close();
})().catch(e => { console.error('FALLO', e); process.exit(1); });
