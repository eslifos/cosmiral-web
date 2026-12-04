// Logo de Cosmiral para la app Android: vectores (ícono, ícono temático, arranque) y PNG.
// Uso (desde jellyfin-web, por Playwright): node android-logo.cjs <res-de-la-app> <carpeta-svg-web>
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.resolve('node_modules/playwright'));
const [res, svgDir] = process.argv.slice(2);

// ---- Vectores (misma geometría que el logo de la web, opción A, en un cuadro de 128) ----
const ring = `<aapt:attr name="android:strokeColor">
                <gradient android:type="linear" android:startX="8" android:startY="0" android:endX="120" android:endY="0">
                    <item android:offset="0" android:color="#FF67E8F9" />
                    <item android:offset="0.5" android:color="#FFFFFFFF" />
                    <item android:offset="1" android:color="#FFC4B5FD" />
                </gradient>
            </aapt:attr>`;
const ellipse = 'M10,68a54,16 0 1,0 108,0a54,16 0 1,0 -108,0';
const front = 'M10,68A54,16 0 0,0 118,68';
const planet = 'M31,62a33,33 0 1,0 66,0a33,33 0 1,0 -66,0Z';
const play = 'M57,46L80,59.5L57,73Z';
const star = 'M105,11Q106.76,20.24 116,22Q106.76,23.76 105,33Q103.24,23.76 94,22Q103.24,20.24 105,11Z';
const glow = 'M91.25,22a13.75,13.75 0 1,0 27.5,0a13.75,13.75 0 1,0 -27.5,0Z';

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

// A color. El anillo pasa por delante del planeta con un hueco del color del fondo (gap).
function color(comment, gap, scale) {
    return vector(comment, `        <group android:pivotX="64" android:pivotY="68" android:rotation="-18">
            <path android:pathData="${ellipse}" android:strokeWidth="6.5" android:strokeAlpha="0.5">
            ${ring}
            </path>
        </group>
        <path android:pathData="${planet}">
            <aapt:attr name="android:fillColor">
                <gradient android:type="linear" android:startX="31" android:startY="29" android:endX="97" android:endY="95">
                    <item android:offset="0" android:color="#FFA78BFA" />
                    <item android:offset="0.5" android:color="#FF6366F1" />
                    <item android:offset="1" android:color="#FF22D3EE" />
                </gradient>
            </aapt:attr>
        </path>
        <path android:pathData="${planet}">
            <aapt:attr name="android:fillColor">
                <gradient android:type="radial" android:centerX="53.4" android:centerY="47.5" android:gradientRadius="52.8">
                    <item android:offset="0" android:color="#8CFFFFFF" />
                    <item android:offset="0.35" android:color="#00FFFFFF" />
                    <item android:offset="0.7" android:color="#000B0F1E" />
                    <item android:offset="1" android:color="#800B0F1E" />
                </gradient>
            </aapt:attr>
        </path>
        <group>
            <clip-path android:pathData="${planet}" />
            <group android:pivotX="64" android:pivotY="68" android:rotation="-18">
                <path android:pathData="${front}" android:strokeColor="${gap}" android:strokeWidth="12" android:strokeLineCap="round" />
            </group>
        </group>
        <path android:pathData="${play}" android:fillColor="#FFFFFFFF" android:strokeColor="#FFFFFFFF" android:strokeWidth="5" android:strokeLineJoin="round" />
        <group android:pivotX="64" android:pivotY="68" android:rotation="-18">
            <path android:pathData="${front}" android:strokeWidth="6.5" android:strokeLineCap="round">
            ${ring}
            </path>
        </group>
        <path android:pathData="${glow}">
            <aapt:attr name="android:fillColor">
                <gradient android:type="radial" android:centerX="105" android:centerY="22" android:gradientRadius="13.75">
                    <item android:offset="0" android:color="#7FFFE082" />
                    <item android:offset="1" android:color="#00FFCA28" />
                </gradient>
            </aapt:attr>
        </path>
        <path android:pathData="${star}" android:fillColor="#FFFFCA28" />`, scale);
}

// Un solo color (ícono temático de Android 13): el botón queda calado
function mono(fill, comment) {
    return vector(comment, `        <group android:pivotX="64" android:pivotY="68" android:rotation="-18">
            <path android:pathData="${ellipse}" android:strokeColor="${fill}" android:strokeWidth="6.5" android:strokeAlpha="0.6" />
        </group>
        <path android:pathData="${planet} ${play}" android:fillColor="${fill}" android:fillType="evenOdd" />
        <group android:pivotX="64" android:pivotY="68" android:rotation="-18">
            <path android:pathData="${front}" android:strokeColor="${fill}" android:strokeWidth="6.5" android:strokeLineCap="round" />
        </group>
        <path android:pathData="${star}" android:fillColor="${fill}" />`, 0.72);
}

const background = `<?xml version="1.0" encoding="utf-8"?>
<!-- Cosmiral: the night sky behind the app icon -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient android:type="radial" android:centerX="35" android:centerY="27" android:gradientRadius="100">
                <item android:offset="0" android:color="#FF2B1C63" />
                <item android:offset="0.55" android:color="#FF0C1236" />
                <item android:offset="1" android:color="#FF050816" />
            </gradient>
        </aapt:attr>
    </path>
    <path android:pathData="M30,34m-0.7,0a0.7,0.7 0 1,0 1.4,0a0.7,0.7 0 1,0 -1.4,0" android:fillColor="#B3FFFFFF" />
    <path android:pathData="M27,74m-0.6,0a0.6,0.6 0 1,0 1.2,0a0.6,0.6 0 1,0 -1.2,0" android:fillColor="#B3FFFFFF" />
    <path android:pathData="M82,80m-0.7,0a0.7,0.7 0 1,0 1.4,0a0.7,0.7 0 1,0 -1.4,0" android:fillColor="#B3FFFFFF" />
    <path android:pathData="M64,26m-0.5,0a0.5,0.5 0 1,0 1,0a0.5,0.5 0 1,0 -1,0" android:fillColor="#B3FFFFFF" />
</vector>
`;

const nl = '\r\n';
const crlf = s => s.replace(/\r?\n/g, nl);
fs.writeFileSync(path.join(res, 'drawable/ic_launcher_foreground.xml'), crlf(color('the app icon (planet with a ring, play button and star)', '#FF161A4A', 0.72)));
fs.writeFileSync(path.join(res, 'drawable/ic_launcher_monochrome.xml'), crlf(mono('#FFFFFFFF', 'the app icon in one color, for themed icons')));
fs.writeFileSync(path.join(res, 'drawable/ic_splash.xml'), crlf(color('the mark shown while the app opens and connects', '@color/theme_background', 0.72)));
fs.writeFileSync(path.join(res, 'drawable/ic_launcher_background.xml'), crlf(background));

// ---- PNG ----
const markSvg = fs.readFileSync(path.join(svgDir, 'cosmic-mark.svg'), 'utf8');
const iconSvg = fs.readFileSync(path.join(svgDir, 'cosmic-icon.svg'), 'utf8');
const font = fs.readFileSync(path.resolve('node_modules/@fontsource/noto-sans/files/noto-sans-latin-800-normal.woff2')).toString('base64');
const css = `@font-face{font-family:Marca;font-weight:800;src:url(data:font/woff2;base64,${font}) format('woff2')}
html,body{margin:0;background:transparent}svg{display:block}`;
const sized = (svg, w, h = w) => svg.replace('<svg ', `<svg width="${w}" height="${h}" `);
// Silueta blanca para la barra de notificaciones
const whiteMark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128"><rect width="128" height="128" fill="#fff"/><path d="M10 68A54 16 0 0 0 118 68" transform="rotate(-18 64 68)" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round"/><path d="${play.replace(/,/g, ' ')}" fill="#000" stroke="#000" stroke-width="5" stroke-linejoin="round"/></mask></defs>
<ellipse cx="64" cy="68" rx="54" ry="16" transform="rotate(-18 64 68)" fill="none" stroke="#fff" stroke-width="7" opacity="0.6"/>
<circle cx="64" cy="62" r="33" fill="#fff" mask="url(#m)"/>
<path d="M10 68A54 16 0 0 0 118 68" transform="rotate(-18 64 68)" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
<path d="${star.replace(/,/g, ' ')}" fill="#fff"/></svg>`;
const sky = 'background:radial-gradient(circle at 32% 25%,#2b1c63 0%,#0c1236 55%,#050816 100%)';
const lightText = 'background:linear-gradient(90deg,#ffffff 0%,#7dd3fc 45%,#c4b5fd 100%);-webkit-background-clip:text;background-clip:text;color:transparent';
function lockup(w, h, markPx, fontPx, bg) {
    return `<div style="width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center;gap:${Math.round(markPx * 0.08)}px;${bg}">
<div style="width:${markPx}px;height:${markPx}px">${sized(markSvg, markPx)}</div>
<div style="font-family:Marca;font-weight:800;font-size:${fontPx}px;line-height:1;letter-spacing:-1px;padding-bottom:${Math.round(fontPx * 0.1)}px;${lightText}">Cosmiral</div></div>`;
}
const stars = (w, h) => [[0.08, 0.12], [0.92, 0.15], [0.86, 0.85], [0.18, 0.88], [0.6, 0.08]].map(([x, y]) => `<div style="position:absolute;left:${x * w}px;top:${y * h}px;width:${Math.max(2, w / 220)}px;height:${Math.max(2, w / 220)}px;border-radius:50%;background:#fff;opacity:.7"></div>`).join('');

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
        await shot(`<div style="position:relative;width:${w}px;height:${h}px;${sky}">${stars(w, h)}<div style="position:absolute;inset:0">${lockup(w, h, Math.round(h * 0.44), Math.round(h * 0.21), '')}</div></div>`, w, h, path.join(res, `drawable-${d}/banner_tv.png`));
    }
    await shot(lockup(756, 216, 190, 104, ''), 756, 216, path.join(res, 'drawable-xxhdpi/app_logo.png'));
    await browser.close();
    console.log('listo');
})();
