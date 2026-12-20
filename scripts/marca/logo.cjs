// Genera el logo de Cosmiral (SVG) desde una sola geometría: Órbita.
// Uso: node logo.cjs <carpeta-salida>
const fs = require('fs');
const path = require('path');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });

// Geometría de Órbita, en un cuadro de 128 (la repiten la app Android, el servidor y el receptor):
// una C hecha con una órbita (centro 62,64, radio 44, abierta 50° hacia cada lado de la derecha), el botón de
// reproducir dentro y una luna dorada en la abertura. Plana, sin brillos ni volumen.
const ARC = 'M90.28 97.71A44 44 0 1 1 90.28 30.29';
const PLAY = 'M52 48L77 64L52 80Z';

const LIGHT = { arc: [ '#a78bfa', '#6366f1', '#22d3ee' ], play: '#eeebff', moon: '#ffd08a' };
// Para fondos claros
const DARK = { arc: [ '#7c3aed', '#4f46e5', '#0e7490' ], play: '#1e1b4b', moon: '#d97706' };

function mark(id, colors = LIGHT) {
    return `<defs><linearGradient id="${id}a" x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${colors.arc[0]}"/><stop offset="0.5" stop-color="${colors.arc[1]}"/><stop offset="1" stop-color="${colors.arc[2]}"/></linearGradient></defs>
<path d="${ARC}" fill="none" stroke="url(#${id}a)" stroke-width="13" stroke-linecap="round"/>
<path d="${PLAY}" fill="${colors.play}" stroke="${colors.play}" stroke-width="6" stroke-linejoin="round"/>
<circle cx="108" cy="64" r="8.5" fill="${colors.moon}"/>`;
}

const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${mark('c')}</svg>`;

// Ícono de la app: el símbolo sobre un cielo oscuro liso, con esquinas redondeadas
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs><radialGradient id="bg" cx="0.3" cy="0.22" r="1"><stop offset="0" stop-color="#1d1748"/><stop offset="0.6" stop-color="#0c0b1f"/><stop offset="1" stop-color="#06060d"/></radialGradient>
<clipPath id="clip"><rect width="1024" height="1024" rx="224"/></clipPath></defs>
<g clip-path="url(#clip)"><rect width="1024" height="1024" fill="url(#bg)"/>
<g transform="translate(512 512) scale(5.6) translate(-64 -64)">${mark('i')}</g></g></svg>`;

fs.writeFileSync(path.join(out, 'cosmic-mark.svg'), markSvg);
fs.writeFileSync(path.join(out, 'cosmic-mark-dark.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${mark('d', DARK)}</svg>`);
fs.writeFileSync(path.join(out, 'cosmic-icon.svg'), iconSvg);
console.log('svg listos');
