// Revisa el banner del inicio: lo que muestra a este usuario y todos los candidatos del servidor con su motivo
// (película del año o serie con episodios nuevos), su última fecha, IMDb, popularidad en TMDb y puntaje.
const { api, login } = require('./comun.cjs');
(async () => {
    const s = await login('banner');
    const page = await api(s, '/HomeFeed/Page');
    const hero = page.Hero || [];
    const picks = await api(s, '/Discovery/Hero?limit=30');
    const ids = [...new Set([...hero.map(h => h.Id), ...picks.map(p => p.ItemId)])];
    const items = (await api(s, `/Users/${s.userId}/Items?Ids=${ids.join(',')}`)).Items;
    const by = Object.fromEntries(items.map(i => [i.Id, i]));
    console.log(`Banner del inicio (${hero.length} títulos, armado ${page.Built || '?'}):`);
    hero.forEach((h, n) => {
        const i = by[h.Id] || {}, ud = i.UserData || {};
        console.log(`${String(n + 1).padStart(2)} ${(i.Name || h.Name || '?').slice(0, 38).padEnd(39)} ${h.Note || '(relleno: bien calificado)'}${h.NoteCount ? ' ' + h.NoteCount + ' ep' : ''}${ud.Played ? ' · YA VISTO' : ''}`);
    });
    console.log('\nCandidatos del servidor, de mayor a menor puntaje:');
    picks.forEach((p, n) => console.log(`${String(n + 1).padStart(2)} ${(by[p.ItemId]?.Name || '?').slice(0, 34).padEnd(35)} ${p.Reason.padEnd(11)} ep=${String(p.NewEpisodes).padEnd(3)} último=${(p.ReleaseDate || '').slice(0, 10).padEnd(10)} imdb=${p.ImdbRating ?? '-'}/${p.ImdbVotes ?? '-'} tmdb=${p.TmdbPopularity != null ? Math.round(p.TmdbPopularity) : '-'} puntaje=${p.Score?.toFixed(2)}`));
})().catch(e => { console.error('error:', e.message); process.exit(1); });
