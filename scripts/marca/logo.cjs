// Genera el logo de Cosmiral (SVG y PNG) desde una sola geometría.
// Uso: node logo.cjs <carpeta-salida>
const fs = require('fs');
const path = require('path');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });

function mark(id, ring = ['#7dd3fc', '#ffffff', '#c4b5fd']) {
    // Planeta con anillo, botón de reproducir y estrella, en un cuadro de 128.
    return `<defs>
<linearGradient id="${id}p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#22d3ee"/></linearGradient>
<linearGradient id="${id}r" x1="10" y1="0" x2="118" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${ring[0]}"/><stop offset="0.5" stop-color="${ring[1]}"/><stop offset="1" stop-color="${ring[2]}"/></linearGradient>
<mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128"><rect width="128" height="128" fill="#fff"/><path d="M12 66A52 15 0 0 0 116 66" transform="rotate(-20 64 66)" fill="none" stroke="#000" stroke-width="10" stroke-linecap="round"/></mask>
</defs>
<ellipse cx="64" cy="66" rx="52" ry="15" transform="rotate(-20 64 66)" fill="none" stroke="url(#${id}r)" stroke-width="5" opacity="0.55"/>
<g mask="url(#${id}m)">
<circle cx="64" cy="64" r="31" fill="url(#${id}p)"/>
<path d="M57.5 46.5L77 59L57.5 71.5Z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>
</g>
<path d="M12 66A52 15 0 0 0 116 66" transform="rotate(-20 64 66)" fill="none" stroke="url(#${id}r)" stroke-width="5" stroke-linecap="round"/>
<path d="M104 17Q105.6 26.4 115 28Q105.6 29.6 104 39Q102.4 29.6 93 28Q102.4 26.4 104 17Z" fill="#ffca28"/>`;
}

const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${mark('c')}</svg>`;

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs><radialGradient id="bg" cx="0.32" cy="0.25" r="0.95"><stop offset="0" stop-color="#2b1c63"/><stop offset="0.55" stop-color="#0c1236"/><stop offset="1" stop-color="#050816"/></radialGradient>
<clipPath id="clip"><rect width="1024" height="1024" rx="224"/></clipPath></defs>
<g clip-path="url(#clip)"><rect width="1024" height="1024" fill="url(#bg)"/>
<g fill="#fff" opacity="0.7"><circle cx="150" cy="160" r="5"/><circle cx="120" cy="760" r="4"/><circle cx="900" cy="820" r="5"/><circle cx="330" cy="880" r="3"/><circle cx="640" cy="110" r="3"/></g>
<g transform="translate(512 512) scale(6.9) translate(-64 -64)">${mark('i')}</g></g></svg>`;

fs.writeFileSync(path.join(out, 'cosmic-mark.svg'), markSvg);
// Para fondos claros: anillo oscuro
fs.writeFileSync(path.join(out, 'cosmic-mark-dark.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${mark('d', ['#0e7490', '#6d28d9', '#7c3aed'])}</svg>`);
fs.writeFileSync(path.join(out, 'cosmic-icon.svg'), iconSvg);
console.log('svg listos');
