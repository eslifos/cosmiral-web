// Gráficos de la ficha de Google Play: ícono de 512 (cuadrado completo, Google redondea las esquinas),
// gráfico destacado de 1024x500 por idioma y banner de TV de 1280x720.
// Uso (desde jellyfin-web): node scripts/marca/play.cjs <carpeta fastlane/metadata/android>
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.resolve('node_modules/playwright'));

const [dest] = process.argv.slice(2);
const assets = path.resolve('src/assets/img/cosmic');
const markSvg = fs.readFileSync(path.join(assets, 'cosmic-mark.svg'), 'utf8');
// El ícono de la web sin el recorte redondeado: Google Play aplica su propia máscara
const iconSvg = fs.readFileSync(path.join(assets, 'cosmic-icon.svg'), 'utf8')
    .replace(/<g clip-path="url\(#clip\)">/, '<g>');
const font = fs.readFileSync(path.resolve('node_modules/@fontsource/noto-sans/files/noto-sans-latin-800-normal.woff2')).toString('base64');
const fontText = fs.readFileSync(path.resolve('node_modules/@fontsource/noto-sans/files/noto-sans-latin-500-normal.woff2')).toString('base64');

const css = `@font-face{font-family:Marca;font-weight:800;src:url(data:font/woff2;base64,${font}) format('woff2')}
@font-face{font-family:Texto;font-weight:500;src:url(data:font/woff2;base64,${fontText}) format('woff2')}
html,body{margin:0}svg{display:block}`;

const wordFill = 'background:linear-gradient(90deg,#ffffff 0%,#7dd3fc 45%,#c4b5fd 100%);-webkit-background-clip:text;background-clip:text;color:transparent';
const sized = (svg, n) => svg.replace('<svg ', `<svg width="${n}" height="${n}" `);

// Cielo con estrellas fijas (la misma "semilla" siempre)
function sky(w, h, count) {
    let seed = 7;
    const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    let stars = '';
    for (let i = 0; i < count; i++) {
        const r = 0.6 + rnd() * 1.6;
        stars += `<circle cx="${(rnd() * w).toFixed(1)}" cy="${(rnd() * h).toFixed(1)}" r="${r.toFixed(2)}" fill="#fff" opacity="${(0.25 + rnd() * 0.6).toFixed(2)}"/>`;
    }
    return `<svg width="${w}" height="${h}" style="position:absolute;inset:0"><defs>
<radialGradient id="neb1" cx="0.78" cy="0.3" r="0.6"><stop offset="0" stop-color="#6d28d9" stop-opacity="0.55"/><stop offset="1" stop-color="#6d28d9" stop-opacity="0"/></radialGradient>
<radialGradient id="neb2" cx="0.15" cy="0.85" r="0.55"><stop offset="0" stop-color="#0891b2" stop-opacity="0.4"/><stop offset="1" stop-color="#0891b2" stop-opacity="0"/></radialGradient>
</defs><rect width="${w}" height="${h}" fill="#070a1c"/><rect width="${w}" height="${h}" fill="url(#neb1)"/><rect width="${w}" height="${h}" fill="url(#neb2)"/>${stars}</svg>`;
}

function lockup(w, h, mark, word, tagline) {
    const tag = tagline ?
        `<div style="font-family:Texto;font-weight:500;font-size:${Math.round(word * 0.22)}px;color:#cbd5f5;margin-top:${Math.round(word * 0.12)}px;letter-spacing:0.2px">${tagline}</div>` :
        '';
    return `<div style="position:relative;width:${w}px;height:${h}px;overflow:hidden">${sky(w, h, Math.round(w * h / 2600))}
<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:${Math.round(mark * 0.1)}px">
<div style="width:${mark}px;height:${mark}px;filter:drop-shadow(0 0 ${Math.round(mark * 0.12)}px rgba(99,102,241,0.55))">${sized(markSvg, mark)}</div>
<div><div style="font-family:Marca;font-weight:800;font-size:${word}px;line-height:1;letter-spacing:-2px;${wordFill}">Cosmiral</div>${tag}</div>
</div></div>`;
}

const taglines = {
    'es-419': 'Tu propio streaming, en todas tus pantallas',
    'es-ES': 'Tu propio streaming, en todas tus pantallas',
    'en-US': 'Your own streaming, on every screen'
};

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    async function shot(html, w, h, file) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        await page.setViewportSize({ width: w, height: h });
        await page.setContent(`<style>${css}</style>${html}`);
        // eslint-disable-next-line compat/compat -- corre en el Chromium de Playwright
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: file, clip: { x: 0, y: 0, width: w, height: h } });
        console.log(path.relative(dest, file), `${w}x${h}`);
    }
    for (const [lang, tagline] of Object.entries(taglines)) {
        const images = path.join(dest, lang, 'images');
        await shot(sized(iconSvg, 512), 512, 512, path.join(images, 'icon.png'));
        await shot(lockup(1024, 500, 200, 120, tagline), 1024, 500, path.join(images, 'featureGraphic.png'));
        await shot(lockup(1280, 720, 300, 172, ''), 1280, 720, path.join(images, 'tvBanner.png'));
    }
    await browser.close();
})();
