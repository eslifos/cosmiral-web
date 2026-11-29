#!/usr/bin/env node
/**
 * Verificación por dispositivo: corre las pruebas de un área en cada perfil de dispositivo, compara los resultados
 * con ux-review/metas.json y dice qué pasa y qué falla. Termina con código 1 si algo falla.
 *
 * Uso:
 *   COSMIC_URL=... COSMIC_USER=... COSMIC_PASS=... node ux-review/scripts/verificar.cjs --area musica
 *   node ux-review/scripts/verificar.cjs --area tv,legibilidad --disp tv,tv-barata
 *   node ux-review/scripts/verificar.cjs --area todo --completo      (todos los perfiles; tarda horas)
 *   node ux-review/scripts/verificar.cjs --area musica --solo-comparar   (no corre nada: compara lo último guardado)
 *
 * Áreas: recorrido, musica, tv, accesibilidad, legibilidad, conectividad, rendimiento, todo.
 * Perfiles: ver ux-review/scripts/auditoria/comun.cjs (movil, movil-gama-baja, movil-pequeno, iphone, iphone-se,
 * tablet, ipad, escritorio, laptop-pequena, escritorio-firefox, escritorio-safari, tv, tv-barata).
 *
 * Si la red sale por un proxy, agrega NODE_USE_ENV_PROXY=1.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { DISP, OUT } = require('./auditoria/comun.cjs');

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const flag = (n) => args.includes('--' + n);

const AREAS = [ 'recorrido', 'musica', 'tv', 'accesibilidad', 'legibilidad', 'conectividad', 'rendimiento' ];
// Perfiles por defecto (rápido) y completos
const POR_DEFECTO = {
    recorrido: [ 'movil', 'iphone', 'escritorio', 'tv' ],
    musica: [ 'escritorio', 'movil', 'iphone', 'tv' ],
    tv: [ 'tv' ],
    accesibilidad: [ 'movil', 'escritorio', 'tv' ],
    legibilidad: [ 'movil', 'movil-pequeno', 'iphone-se', 'tablet', 'escritorio', 'laptop-pequena', 'tv' ],
    conectividad: [ 'movil', 'escritorio' ],
    rendimiento: [ 'movil', 'escritorio' ]
};
const COMPLETO = {
    recorrido: [ 'movil', 'movil-gama-baja', 'movil-pequeno', 'iphone', 'iphone-se', 'tablet', 'ipad', 'escritorio', 'laptop-pequena', 'escritorio-firefox', 'escritorio-safari', 'tv', 'tv-barata' ],
    musica: [ 'escritorio', 'escritorio-safari', 'movil', 'movil-gama-baja', 'iphone', 'tablet', 'ipad', 'tv', 'tv-barata' ],
    tv: [ 'tv', 'tv-barata' ],
    accesibilidad: [ 'movil', 'iphone', 'tablet', 'escritorio', 'tv' ],
    legibilidad: POR_DEFECTO.legibilidad.concat([ 'iphone', 'ipad', 'tv-barata' ]),
    conectividad: [ 'movil', 'iphone', 'escritorio', 'tv' ],
    rendimiento: [ 'movil', 'escritorio' ]
};

let areas = (opt('area') || 'todo').split(',');
if (areas.includes('todo')) areas = AREAS;
const desconocidas = areas.filter(a => !AREAS.includes(a));
if (desconocidas.length) { console.error('Áreas desconocidas:', desconocidas.join(', ')); process.exit(2); }
const perfilesPedidos = opt('disp') ? opt('disp').split(',') : null;
if (perfilesPedidos) {
    const malos = perfilesPedidos.filter(p => !DISP[p]);
    if (malos.length) { console.error('Perfiles desconocidos:', malos.join(', '), '\nDisponibles:', Object.keys(DISP).join(', ')); process.exit(2); }
}
const perfilesDe = (area) => {
    const base = (flag('completo') ? COMPLETO : POR_DEFECTO)[area];
    return perfilesPedidos ? perfilesPedidos.filter(p => area !== 'tv' || DISP[p].grupo === 'tv') : base;
};

const DIR_RES = path.join(OUT, 'resultados');
const AUD = path.join(__dirname, 'auditoria');
const correr = (cmd, argv, minutos) => {
    console.log(`\n▶ ${cmd} ${argv.join(' ')}`);
    const r = spawnSync(process.execPath, [ cmd, ...argv ], { stdio: 'inherit', env: process.env, timeout: minutos * 60000 });
    if (r.status !== 0) console.log(`  (terminó con código ${r.status}${r.signal ? ', ' + r.signal : ''})`);
};

// 1. Correr las pruebas
if (!flag('solo-comparar')) {
    for (const area of areas) {
        const ps = perfilesDe(area);
        if (!ps.length) continue;
        // Borrar resultados viejos de esta área para no compararlos por error
        for (const p of ps) fs.rmSync(path.join(DIR_RES, `${area}-${p}.json`), { force: true });
        if (area === 'recorrido') {
            const rutas = opt('rutas');
            correr(path.join(__dirname, 'recorrido.mjs'), [ '--solo', ps.join(','), ...(rutas ? [ '--rutas', rutas ] : []) ], 60 * ps.length);
        }
        if (area === 'musica') for (const p of ps) correr(path.join(AUD, 'musica.cjs'), [ p ], 12);
        if (area === 'tv') for (const p of ps) correr(path.join(AUD, 'tv-recorrido.cjs'), [ p ], 20);
        if (area === 'accesibilidad') correr(path.join(AUD, 'axe.cjs'), [ ps.join(',') ], 15 * ps.length);
        if (area === 'legibilidad') correr(path.join(AUD, 'legibilidad.cjs'), [ ps.join(',') ], 10 * ps.length);
        if (area === 'conectividad') for (const p of ps) correr(path.join(AUD, 'conectividad.cjs'), [ p ], 15);
        if (area === 'rendimiento') correr(path.join(AUD, 'lh.mjs'), [ 'home', 'movies' ], 30);
    }
}

// 2. Comparar con las metas
const metas = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'metas.json'), 'utf8'));
const leerValor = (obj, ruta) => ruta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const metasPara = (area, disp) => {
    const m = metas[area] || {};
    const grupo = DISP[disp]?.grupo;
    return { ...(m.todos || {}), ...(m[grupo] || {}), ...(m[disp] || {}) };
};
// Métricas derivadas
const derivar = (area, met) => {
    const r = { ...met };
    if (area === 'musica') r.siguienteMaxMs = (met.siguienteMs || []).length ? (met.siguienteMs.includes(null) ? null : Math.max(...met.siguienteMs)) : null;
    if (area === 'tv') r.quietoPct = met.pasos ? Math.round(100 * met.quieto / met.pasos) : null;
    return r;
};
const evaluar = (meta, v) => {
    if (meta.ignorar) return 'omitido';
    if (v === undefined || v === null) return 'sin dato';
    if ('igual' in meta) return v === meta.igual ? 'pasa' : 'falla';
    if ('max' in meta && v > meta.max) return 'falla';
    if ('min' in meta && v < meta.min) return 'falla';
    return 'pasa';
};
const texto = (meta) => meta.ignorar ? 'no aplica' : 'igual' in meta ? `= ${meta.igual}` : [ 'max' in meta ? `≤ ${meta.max}` : '', 'min' in meta ? `≥ ${meta.min}` : '' ].filter(Boolean).join(' y ');

const filas = [];
let fallas = 0, sinDato = 0, simulados = 0;
for (const area of areas) {
    for (const disp of perfilesDe(area)) {
        const f = path.join(DIR_RES, `${area}-${disp}.json`);
        if (!fs.existsSync(f)) {
            filas.push({ area, disp, metrica: '(prueba)', valor: 'no hay resultado', meta: '', estado: 'sin dato' });
            sinDato++;
            continue;
        }
        const res = JSON.parse(fs.readFileSync(f, 'utf8'));
        const sim = !!res.perfil?.simulado;
        if (sim) simulados++;
        const met = derivar(area, res.metricas || {});
        for (const [clave, meta] of Object.entries(metasPara(area, disp))) {
            if (clave.startsWith('_')) continue;
            // '*' = cada pantalla (rendimiento)
            const claves = clave.startsWith('*.') ? Object.keys(met).map(p => p + clave.slice(1)) : [ clave ];
            for (const c of claves) {
                const v = leerValor(met, c);
                const estado = evaluar(meta, v);
                if (estado === 'falla') fallas++;
                if (estado === 'sin dato') sinDato++;
                filas.push({ area, disp, metrica: c, valor: v, meta: texto(meta), estado: sim && estado === 'pasa' ? 'pasa (simulado)' : estado });
            }
        }
    }
}

// 3. Informe
const icono = { pasa: '✅', 'pasa (simulado)': '🟡', falla: '❌', 'sin dato': '⚪', omitido: '➖' };
let md = `# Verificación por dispositivo — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}\n\n`;
md += `Servidor: ${process.env.COSMIC_URL || '(sin COSMIC_URL)'} · Áreas: ${areas.join(', ')}${flag('completo') ? ' · completo' : ''}\n\n`;
md += `**Resultado: ${fallas ? `❌ ${fallas} metas no se cumplen` : '✅ todas las metas medidas se cumplen'}**`;
md += `${sinDato ? ` · ⚪ ${sinDato} sin dato` : ''}${simulados ? ` · 🟡 ${simulados} pruebas simuladas (motor no instalado): confirmar en el aparato real` : ''}\n\n`;
for (const area of areas) {
    md += `## ${area}\n\n| Dispositivo | Métrica | Valor | Meta | Estado |\n|---|---|---|---|---|\n`;
    for (const r of filas.filter(x => x.area === area)) {
        const v = Array.isArray(r.valor) ? r.valor.join(', ') : typeof r.valor === 'object' && r.valor !== null ? JSON.stringify(r.valor) : r.valor;
        md += `| ${r.disp} | ${r.metrica} | ${v} | ${r.meta} | ${icono[r.estado] || ''} ${r.estado} |\n`;
    }
    md += '\n';
}
md += 'Lo que esta verificación no cubre (pruebas en aparatos reales, lectores de pantalla, gestos, códecs y red real) está en ux-review/matriz-dispositivos.md, sección "Pruebas manuales".\n';
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'verificacion.md'), md);
fs.writeFileSync(path.join(OUT, 'verificacion.json'), JSON.stringify({ fecha: new Date().toISOString(), areas, fallas, sinDato, simulados, filas }, null, 1));

console.log('\n' + md.split('\n').filter(l => /^#|^\*\*|❌|⚪/.test(l)).join('\n'));
console.log(`\nInforme completo: ${path.join(OUT, 'verificacion.md')}`);
process.exit(fallas ? 1 : 0);
