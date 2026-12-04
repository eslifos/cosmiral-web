// Convierte los SVG de Cosmiral en los PNG y el .ico que usa la web.
// Uso (desde jellyfin-web): node scripts/marca/logo.cjs <carpeta-svg> y luego
// node scripts/marca/png.cjs <carpeta-svg> src/assets/img/cosmic
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.resolve('node_modules/playwright'));
const [svgDir, dest] = process.argv.slice(2);
const markSvg = fs.readFileSync(path.join(svgDir, 'cosmic-mark.svg'), 'utf8');
const iconSvg = fs.readFileSync(path.join(svgDir, 'cosmic-icon.svg'), 'utf8');
const font = fs.readFileSync(path.resolve('node_modules/@fontsource/noto-sans/files/noto-sans-latin-800-normal.woff2')).toString('base64');

const css = `@font-face{font-family:Marca;font-weight:800;src:url(data:font/woff2;base64,${font}) format('woff2')}
html,body{margin:0;background:transparent}svg{display:block}`;

const markDark = fs.readFileSync(path.join(svgDir, 'cosmic-mark-dark.svg'), 'utf8');
function banner(textFill, m = markSvg) {
    return `<div style="width:1302px;height:378px;display:flex;align-items:center;gap:30px;padding-left:30px;box-sizing:border-box">
<div style="width:330px;height:330px">${m.replace('<svg ', '<svg width="330" height="330" ')}</div>
<div style="font-family:Marca;font-weight:800;font-size:178px;line-height:1;letter-spacing:-2px;padding-bottom:18px;${textFill}">Cosmiral</div></div>`;
}

const light = 'background:linear-gradient(90deg,#ffffff 0%,#7dd3fc 45%,#c4b5fd 100%);-webkit-background-clip:text;background-clip:text;color:transparent';
const dark = 'background:linear-gradient(90deg,#2a1f5c 0%,#5b21b6 55%,#0e7490 100%);-webkit-background-clip:text;background-clip:text;color:transparent';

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
    const sized = (svg, n) => svg.replace('<svg ', `<svg width="${n}" height="${n}" `);
    await shot(banner(light), 1302, 378, path.join(dest, 'banner-light.png'));
    await shot(banner(dark, markDark), 1302, 378, path.join(dest, 'banner-dark.png'));
    await shot(sized(markSvg, 536), 536, 536, path.join(dest, 'icon-transparent.png'));
    const fav = path.join(dest, 'favicons');
    for (const [n, f] of [[72, 'touchicon72.png'], [114, 'touchicon114.png'], [144, 'touchicon144.png'], [180, 'touchicon.png'], [512, 'touchicon512.png'], [256, 'favicon.png']]) {
        await shot(sized(iconSvg, n), n, n, path.join(fav, f));
    }
    // favicon.ico con PNG dentro, en varios tamaños
    const sizes = [16, 24, 32, 48, 64, 128, 256];
    const pngs = [];
    for (const n of sizes) {
        const tmp = path.join(svgDir, `ico-${n}.png`);
        await shot(sized(iconSvg, n), n, n, tmp);
        pngs.push(fs.readFileSync(tmp));
    }
    const head = Buffer.alloc(6 + 16 * sizes.length);
    head.writeUInt16LE(0, 0);
    head.writeUInt16LE(1, 2);
    head.writeUInt16LE(sizes.length, 4);
    let offset = head.length;
    sizes.forEach((n, i) => {
        const e = 6 + i * 16;
        head.writeUInt8(n === 256 ? 0 : n, e);
        head.writeUInt8(n === 256 ? 0 : n, e + 1);
        head.writeUInt16LE(1, e + 4);
        head.writeUInt16LE(32, e + 6);
        head.writeUInt32LE(pngs[i].length, e + 8);
        head.writeUInt32LE(offset, e + 12);
        offset += pngs[i].length;
    });
    fs.writeFileSync(path.join(fav, 'favicon.ico'), Buffer.concat([head, ...pngs]));
    await browser.close();
    console.log('png listos');
})();
