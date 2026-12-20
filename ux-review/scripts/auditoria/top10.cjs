// Revisa el Top 10 del inicio: lo que muestra el inicio, lo que el servidor calcula ahora y lo que da
// recalcularlo aquí con las mismas reglas desde las listas de TMDb. No imprime llaves ni tokens.
const fs = require('fs');
const { BASE, login, api } = require('./comun.cjs');
const KEY = fs.readFileSync(require('path').join(__dirname, '../../../../jellyfin/MediaBrowser.Providers/Plugins/Tmdb/TmdbUtils.cs'), 'utf8').match(/ApiKey = "([^"]+)"/)[1];

async function tmdb(path, params) {
    const u = new URL('https://api.themoviedb.org/3' + path);
    u.searchParams.set('api_key', KEY);
    for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
    const r = await fetch(u);
    if (!r.ok) throw new Error('TMDb ' + path + ' ' + r.status);
    return (await r.json()).results;
}

async function lista(series, nombre, lang, country) {
    const tipo = series ? 'tv' : 'movie';
    const path = nombre === 'popular' ? `/${tipo}/popular` : `/trending/${tipo}/${nombre === 'trending-week' ? 'week' : 'day'}`;
    let out = [];
    for (let p = 1; p <= 5; p++) out = out.concat(await tmdb(path, { language: lang, page: p, region: nombre === 'popular' && !series ? country : null }));
    return out;
}

// Lo más popular hoy de un nicho, como el servidor (DiscoveryService.Niche): anime (animación japonesa) o
// familia (películas de familia y animación; series infantiles)
async function nicho(series, cual, lang) {
    const tipo = series ? 'tv' : 'movie';
    const filtro = cual === 'anime' ? { with_genres: '16', with_original_language: 'ja' } : { with_genres: series ? '10762' : '10751|16' };
    let out = [];
    for (let p = 1; p <= 5; p++) out = out.concat(await tmdb(`/discover/${tipo}`, { language: lang, page: p, sort_by: 'popularity.desc', ...filtro }));
    return out;
}

const GENEROS_NINOS = ['familia', 'family', 'infantil', 'kids', 'children', 'niños'];
function nichoDe(items) {
    if (!items.length) return null;
    const mitad = items.length / 2;
    if (items.filter(i => /[\u3040-\u30ff\u4e00-\u9faf]/.test(i.OriginalTitle || '')).length >= mitad) return 'anime';
    return items.filter(i => (i.Genres || []).some(g => GENEROS_NINOS.includes(g.toLowerCase()))).length >= mitad ? 'family' : null;
}

function filas(obj, acc = []) {
    if (Array.isArray(obj)) obj.forEach(o => filas(o, acc));
    else if (obj && typeof obj === 'object') {
        if (/^top10(movies|series)$/.test(obj.Key || obj.key || '')) acc.push(obj);
        Object.values(obj).forEach(v => filas(v, acc));
    }
    return acc;
}

(async () => {
    const s = await login('top10');
    const conf = await api(s, '/System/Configuration');
    const libs = (await api(s, `/Users/${s.userId}/Views`)).Items.filter(l => ['movies', 'tvshows', undefined, 'mixed'].includes(l.CollectionType) && l.CollectionType !== 'boxsets');
    const page = await api(s, '/HomeFeed/Page');
    const nombres = {};
    const usados = new Set();
    for (const lib of libs) {
        const vf = await api(s, `/Library/VirtualFolders`);
        const opt = vf.find(v => v.ItemId === lib.Id)?.LibraryOptions || {};
        const lang = opt.PreferredMetadataLanguage || conf.PreferredMetadataLanguage;
        const country = opt.MetadataCountryCode || conf.MetadataCountryCode || 'US';
        const tipos = lib.CollectionType === 'movies' ? [false] : lib.CollectionType === 'tvshows' ? [true] : [false, true];
        for (const series of tipos) {
            const tipo = series ? 'Series' : 'Movie';
            const items = (await api(s, `/Items?ParentId=${lib.Id}&IncludeItemTypes=${tipo}&Recursive=true&Fields=ProviderIds,PremiereDate,OriginalTitle,CommunityRating,DateCreated,Genres&EnableImageTypes=Primary`)).Items;
            items.forEach(i => { nombres[i.Id] = `${i.Name} (${i.ProductionYear || '?'})`; });
            const porTmdb = new Map(), porNombre = new Map();
            for (const i of items) {
                const t = parseInt(i.ProviderIds?.Tmdb, 10);
                if (t && !porTmdb.has(t)) porTmdb.set(t, i);
                if (i.ProductionYear && !t) for (const n of [i.Name, i.OriginalTitle]) if (n) { const k = n.toLowerCase() + '|' + i.ProductionYear; if (!porNombre.has(k)) porNombre.set(k, i); }
            }
            const match = t => {
                if (porTmdb.has(t.id)) return porTmdb.get(t.id);
                const d = t.release_date || t.first_air_date;
                if (!d) return null;
                const y = '|' + d.slice(0, 4);
                return porNombre.get(((t.title || t.name) || '').toLowerCase() + y) || porNombre.get(((t.original_title || t.original_name) || '').toLowerCase() + y) || null;
            };
            const heat = new Map(), motivo = new Map(), sinPoster = new Set();
            const cual = nichoDe(items);
            const listas = [['trending-week', 1, 'semana'], ['trending-day', 0.8, 'hoy'], ['popular', 0.5, 'popular']];
            if (cual) listas.push([cual, 0.7, cual === 'anime' ? 'anime' : 'niños']);
            for (const [nombre, peso, etiqueta] of listas) {
                const l = nombre === cual ? await nicho(series, cual, lang) : await lista(series, nombre, lang, country); const visto = new Set();
                l.forEach((t, idx) => {
                    const it = match(t);
                    if (!it || visto.has(it.Id)) return; visto.add(it.Id);
                    if (!it.ImageTags?.Primary) { sinPoster.add(it.Id); return; }
                    // En el nicho los clásicos de más de 5 años cuentan la mitad, como en el servidor
                    const viejo = nombre === cual && (!it.PremiereDate || new Date(it.PremiereDate) < new Date(Date.now() - 5 * 365.25 * 864e5));
                    heat.set(it.Id, (heat.get(it.Id) || 0) + peso * (viejo ? 0.5 : 1) * (l.length - idx) / l.length);
                    motivo.set(it.Id, [...(motivo.get(it.Id) || []), `${etiqueta} #${idx + 1}`]);
                });
            }
            const esperado = [...heat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(e => e[0]);
            const enTendencia = heat.size;

            const auto = await api(s, `/Discovery/Top10?series=${series}&auto=true&parentId=${lib.Id}`);
            const efectivo = await api(s, `/Discovery/Top10?series=${series}&parentId=${lib.Id}`);
            const fila = filas(page).find(r => (r.Key || r.key) === (series ? 'top10series' : 'top10movies') && !usados.has(r) && JSON.stringify(r).includes(efectivo[0] || '~'));
            if (fila) usados.add(fila);
            const enInicio = fila ? (fila.Items || fila.items || []).map(c => c.Id || c.id) : null;

            console.log(`\n=== ${lib.Name} · ${series ? 'Series' : 'Películas'} (${items.length} títulos, idioma ${lang}/${country}) ===`);
            console.log(`Nicho: ${cual ? (cual === 'anime' ? 'anime (también lo más popular del anime hoy)' : 'niños (también lo más popular para familias hoy)') : 'ninguno'}`);
            console.log(`Títulos de la biblioteca en tendencia TMDb: ${enTendencia}${sinPoster.size ? ` (+${sinPoster.size} sin póster, descartados)` : ''}`);
            console.log(`Manual: ${JSON.stringify(auto) !== JSON.stringify(efectivo) ? 'SÍ (se muestra la lista elegida a mano)' : 'no'}`);
            const ancho = 46;
            console.log('#  ' + 'En el inicio'.padEnd(ancho) + 'Servidor ahora'.padEnd(ancho) + 'Por qué está (servidor ahora)');
            for (let n = 0; n < 10; n++) {
                const a = enInicio?.[n], b = efectivo[n];
                const por = b ? (motivo.get(b)?.join(', ') || 'relleno (pocos en tendencia)') : '';
                console.log(String(n + 1).padEnd(3) + (a ? nombres[a] || a : '—').slice(0, ancho - 2).padEnd(ancho) + (b ? nombres[b] || b : '—').slice(0, ancho - 2).padEnd(ancho) + por);
            }
            const igualInicio = enInicio && JSON.stringify(enInicio.slice(0, 10)) === JSON.stringify(efectivo.slice(0, 10));
            const igualCalculo = JSON.stringify(esperado.slice(0, Math.min(10, esperado.length))) === JSON.stringify(auto.slice(0, esperado.length > 10 ? 10 : esperado.length));
            console.log(`Inicio = servidor ahora: ${enInicio ? (igualInicio ? 'sí' : 'NO (el inicio se rearma cada 3 h)') : 'fila no encontrada'}`);
            console.log(`Recalculado aquí = automático del servidor: ${igualCalculo ? 'sí' : 'NO'}`);
            if (!igualCalculo) console.log('  recalculado: ' + esperado.slice(0, 10).map(i => nombres[i]).join(' | '));
        }
    }
    console.log('\nInicio armado: ' + (page.Built || page.built || '?'));
})().catch(e => { console.error('error:', e.message); process.exit(1); });
