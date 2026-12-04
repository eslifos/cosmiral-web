// Genera el logo de Cosmiral (SVG y PNG) desde una sola geometría.
// Uso: node logo.cjs <carpeta-salida>
const fs = require('fs');
const path = require('path');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });

function mark(id, ring = ['#67e8f9', '#ffffff', '#c4b5fd']) {
    // Opción A: planeta con luz y sombra, anillo con hueco al pasar por delante, botón de reproducir
    // y estrella dorada con un brillo suave, en un cuadro de 128.
    return `<defs>
<linearGradient id="${id}p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a78bfa"/><stop offset="0.5" stop-color="#6366f1"/><stop offset="1" stop-color="#22d3ee"/></linearGradient>
<radialGradient id="${id}s" cx="0.34" cy="0.28" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.35" stop-color="#fff" stop-opacity="0"/><stop offset="0.7" stop-color="#0b0f1e" stop-opacity="0"/><stop offset="1" stop-color="#0b0f1e" stop-opacity="0.5"/></radialGradient>
<linearGradient id="${id}r" x1="8" y1="0" x2="120" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${ring[0]}"/><stop offset="0.5" stop-color="${ring[1]}"/><stop offset="1" stop-color="${ring[2]}"/></linearGradient>
<radialGradient id="${id}g"><stop offset="0" stop-color="#ffe082" stop-opacity="0.9"/><stop offset="1" stop-color="#ffca28" stop-opacity="0"/></radialGradient>
<mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128"><rect width="128" height="128" fill="#fff"/><path d="M10 68A54 16 0 0 0 118 68" transform="rotate(-18 64 68)" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round"/></mask>
</defs>
<ellipse cx="64" cy="68" rx="54" ry="16" transform="rotate(-18 64 68)" fill="none" stroke="url(#${id}r)" stroke-width="6.5" opacity="0.5"/>
<g mask="url(#${id}m)"><circle cx="64" cy="62" r="33" fill="url(#${id}p)"/><circle cx="64" cy="62" r="33" fill="url(#${id}s)"/></g>
<path d="M57 46L80 59.5L57 73Z" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>
<path d="M10 68A54 16 0 0 0 118 68" transform="rotate(-18 64 68)" fill="none" stroke="url(#${id}r)" stroke-width="6.5" stroke-linecap="round"/>
<circle cx="105" cy="22" r="13.75" fill="url(#${id}g)" opacity="0.55"/>
<path d="M105 11Q106.76 20.24 116 22Q106.76 23.76 105 33Q103.24 23.76 94 22Q103.24 20.24 105 11Z" fill="#ffca28"/>`;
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
