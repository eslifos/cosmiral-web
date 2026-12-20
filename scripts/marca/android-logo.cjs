// Logo de Cosmiral para la app Android: vectores (ícono, ícono temático, arranque) y PNG.
// Uso (desde jellyfin-web, por Playwright): node android-logo.cjs <res-de-la-app> <carpeta-svg-web>
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.resolve('node_modules/playwright'));
const [res, svgDir] = process.argv.slice(2);

// ---- Vectores (la geometría de Órbita del logo de la web, en un cuadro de 128) ----
const arcGradient = `<aapt:attr name="android:strokeColor">
                <gradient android:type="linear" android:startX="16" android:startY="16" android:endX="112" android:endY="112">
                    <item android:offset="0" android:color="#FFA78BFA" />
                    <item android:offset="0.5" android:color="#FF6366F1" />
                    <item android:offset="1" android:color="#FF22D3EE" />
                </gradient>
            </aapt:attr>`;
const arc = 'M90.28,97.71A44,44 0 1,1 90.28,30.29';
const play = 'M52,48L77,64L52,80Z';
const moon = 'M99.5,64a8.5,8.5 0 1,0 17,0a8.5,8.5 0 1,0 -17,0Z';

function vector(comment, body, scale) {
    return `<?xml version="1.0" encoding="utf-8"?>
<!-- Cosmiral: ${comment} -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="128"
    android:viewportHeight="128">
    <group android:pivotX="64" android:pivotY="64" android:scaleX="${scale}" android:scaleY="${scale}">
${body}
    </group>
</vector>
`;
}

// A color: la órbita con degradado, el botón claro y la luna dorada
function color(comment, scale) {
    return vector(comment, `        <path android:pathData="${arc}" android:strokeWidth="13" android:strokeLineCap="round">
            ${arcGradient}
        </path>
        <path android:pathData="${play}" android:fillColor="#FFEEEBFF" android:strokeColor="#FFEEEBFF" android:strokeWidth="6" android:strokeLineJoin="round" />
        <path android:pathData="${moon}" android:fillColor="#FFFFD08A" />`, scale);
}

// Un solo color (ícono temático de Android 13)
function mono(fill, comment) {
    return vector(comment, `        <path android:pathData="${arc}" android:strokeColor="${fill}" android:strokeWidth="13" android:strokeLineCap="round" />
        <path android:pathData="${play}" android:fillColor="${fill}" android:strokeColor="${fill}" android:strokeWidth="6" android:strokeLineJoin="round" />
        <path android:pathData="${moon}" android:fillColor="${fill}" />`, 0.72);
}

const background = `<?xml version="1.0" encoding="utf-8"?>
<!-- Cosmiral: the dark sky behind the app icon -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient android:type="radial" android:centerX="32" android:centerY="24" android:gradientRadius="108">
                <item android:offset="0" android:color="#FF1D1748" />
                <item android:offset="0.6" android:color="#FF0C0B1F" />
                <item android:offset="1" android:color="#FF06060D" />
            </gradient>
        </aapt:attr>
    </path>
</vector>
`;

const nl = '\r\n';
const crlf = s => s.replace(/\r?\n/g, nl);
fs.writeFileSync(path.join(res, 'drawable/ic_launcher_foreground.xml'), crlf(color('the app icon (Orbit: a C made of an orbit, the play button and a moon)', 0.72)));
fs.writeFileSync(path.join(res, 'drawable/ic_launcher_monochrome.xml'), crlf(mono('#FFFFFFFF', 'the app icon in one color, for themed icons')));
fs.writeFileSync(path.join(res, 'drawable/ic_splash.xml'), crlf(color('the mark shown while the app opens and connects', 0.56)));
fs.writeFileSync(path.join(res, 'drawable/ic_launcher_background.xml'), crlf(background));

// ---- PNG ----
const markSvg = fs.readFileSync(path.join(svgDir, 'cosmic-mark.svg'), 'utf8');
const iconSvg = fs.readFileSync(path.join(svgDir, 'cosmic-icon.svg'), 'utf8');
const font = fs.readFileSync(path.resolve('node_modules/@fontsource/noto-sans/files/noto-sans-latin-800-normal.woff2')).toString('base64');
const css = `@font-face{font-family:Marca;font-weight:800;src:url(data:font/woff2;base64,${font}) format('woff2')}
html,body{margin:0;background:transparent}svg{display:block}`;
const sized = (svg, w, h = w) => svg.replace('<svg ', `<svg width="${w}" height="${h}" `);
// Silueta blanca para la barra de notificaciones
const whiteMark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path d="${arc.replace(/,/g, ' ')}" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round"/><path d="${play.replace(/,/g, ' ')}" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><circle cx="108" cy="64" r="9.5" fill="#fff"/></svg>`;
const sky = 'background:radial-gradient(circle at 30% 22%,#1d1748 0%,#0c0b1f 60%,#06060d 100%)';
const lightText = 'color:#f2f0fa';
function lockup(w, h, markPx, fontPx, bg) {
    return `<div style="width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center;gap:${Math.round(markPx * 0.08)}px;${bg}">
<div style="width:${markPx}px;height:${markPx}px">${sized(markSvg, markPx)}</div>
<div style="font-family:Marca;font-weight:800;font-size:${fontPx}px;line-height:1;letter-spacing:-1px;padding-bottom:${Math.round(fontPx * 0.1)}px;${lightText}">Cosmiral</div></div>`;
}

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    async function shot(html, w, h, file) {
        await page.setViewportSize({ width: w, height: h });
        await page.setContent(`<style>${css}</style>${html}`);
        // eslint-disable-next-line compat/compat -- corre en el Chromium de Playwright
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
    }
    const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
    for (const [d, n] of Object.entries(dens)) {
        await shot(sized(iconSvg, n), n, n, path.join(res, `mipmap-${d}/ic_launcher.png`));
        // Redondo: el mismo cielo y logo dentro de un círculo
        await shot(`<div style="width:${n}px;height:${n}px;border-radius:50%;overflow:hidden">${sized(iconSvg.replace('rx="224"', 'rx="512"'), n)}</div>`, n, n, path.join(res, `mipmap-${d}/ic_launcher_round.png`));
    }
    for (const [d, n] of Object.entries({ ldpi: 48, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
        await shot(sized(whiteMark, n), n, n, path.join(res, `drawable-${d}/ic_notification.png`));
    }
    for (const [d, w, h] of [['xhdpi', 320, 180], ['xxxhdpi', 640, 360]]) {
        await shot(`<div style="position:relative;width:${w}px;height:${h}px;${sky}"><div style="position:absolute;inset:0">${lockup(w, h, Math.round(h * 0.44), Math.round(h * 0.21), '')}</div></div>`, w, h, path.join(res, `drawable-${d}/banner_tv.png`));
    }
    await shot(lockup(756, 216, 190, 104, ''), 756, 216, path.join(res, 'drawable-xxhdpi/app_logo.png'));
    await browser.close();
    console.log('listo');
})();
