// Sonido de inicio de Cosmiral, sintetizado (original, sin muestras de terceros).
// Cinematográfico y cálido, nada de caricatura: un soplo de aire que sube, un golpe grave y suave al llegar,
// un acorde de cuerdas sintéticas en Re mayor con novena que se abre despacio, un arpegio corto de piano
// eléctrico encima y una reverberación amplia y oscura que se apaga sola.
// Uso: node sonido.cjs <archivo.wav>
const fs = require('fs');

const RATE = 44100;
const LENGTH = 3.8;
const n = Math.round(RATE * LENGTH);
const left = new Float64Array(n);
const right = new Float64Array(n);
const TAU = 2 * Math.PI;
const HIT = 0.82;

// Azar con semilla, para que el sonido sea siempre el mismo
let seed = 20261219;
const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
};

const midi = m => 440 * Math.pow(2, (m - 69) / 12);

function add(start, dur, pan, sample) {
    const s0 = Math.round(start * RATE);
    const count = Math.min(n - s0, Math.round(dur * RATE));
    const gl = Math.cos((pan + 1) * Math.PI / 4);
    const gr = Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < count; i++) {
        const v = sample(i / RATE, i);
        left[s0 + i] += v * gl;
        right[s0 + i] += v * gr;
    }
}

// 1. Soplo de aire: ruido filtrado cuyo filtro se abre mientras sube, distinto en cada lado
function riser(amp, rise) {
    let low1 = 0;
    let low2 = 0;
    return t => {
        const k = Math.min(1, t / rise);
        const cutoff = 300 + 5200 * k * k;
        const a = 1 - Math.exp(-TAU * cutoff / RATE);
        low1 += a * ((random() * 2 - 1) - low1);
        low2 += a * (low1 - low2);
        const env = Math.pow(k, 2.2) * (t < rise ? 1 : Math.exp(-(t - rise) / 0.18));
        return amp * env * low2;
    };
}
add(0, HIT + 0.9, -0.35, riser(0.22, HIT));
add(0, HIT + 0.9, 0.35, riser(0.22, HIT));

// 2. Golpe grave y suave al llegar: un seno que baja de tono, con un armónico para que se oiga en un celular
add(HIT, 1.6, 0, t => {
    const phase = TAU * (46 * t + 22 * 0.09 * (1 - Math.exp(-t / 0.09)));
    const env = Math.min(1, t / 0.012) * Math.exp(-t / 0.55);
    return 0.42 * env * (Math.sin(phase) + 0.35 * Math.sin(2 * phase) * Math.exp(-t / 0.25));
});

// 3. Cuerdas sintéticas: dientes de sierra suaves (pocos armónicos que se van abriendo), tres voces desafinadas
function strings(freq, amp, attack, release, hold) {
    const voices = [-0.0035, 0, 0.004].map(det => ({ det, phase: random() * TAU }));
    return t => {
        const rise = Math.min(1, t / attack);
        const env = rise * rise * (3 - 2 * rise) * (t < hold ? 1 : Math.exp(-(t - hold) / release));
        const open = 0.35 + 0.65 * rise;
        const vibrato = 1 + 0.0018 * Math.sin(TAU * 4.8 * t) * rise;
        let v = 0;
        for (const { det, phase } of voices) {
            const f = freq * (1 + det) * vibrato;
            for (let k = 1; k <= 7; k++) {
                if (f * k > 6000) break;
                v += Math.sin(TAU * f * k * t + phase * k) / Math.pow(k, 1.9 - 0.5 * open);
            }
        }
        return amp * env * v / voices.length;
    };
}
// Re mayor con novena: Re2, La2, Re3, Mi3... abierto y cálido, del centro hacia los lados
const chord = [[38, 0, 0.05], [45, -0.3, 0.035], [50, 0.3, 0.03], [57, -0.5, 0.026], [62, 0.5, 0.022], [64, -0.15, 0.02], [66, 0.2, 0.018]];
for (const [m, pan, amp] of chord) add(HIT - 0.12, LENGTH - HIT + 0.12, pan, strings(midi(m), amp, 0.55, 0.85, 1.2));

// 4. Piano eléctrico (FM suave): un arpegio corto Re4, La4, Re5, Fa#5 al llegar el golpe
function epiano(freq, amp) {
    return t => {
        const env = Math.min(1, t / 0.004) * Math.exp(-t / 1.1);
        const index = 1.6 * Math.exp(-t / 0.25);
        const mod = Math.sin(TAU * freq * t);
        const tine = 0.18 * Math.sin(TAU * freq * 14 * t) * Math.exp(-t / 0.04);
        return amp * env * (Math.sin(TAU * freq * t + index * mod) + tine);
    };
}
[[62, 0], [69, 0.11], [74, 0.22], [78, 0.36]].forEach(([m, dt], i) => {
    add(HIT + dt, LENGTH - HIT - dt, -0.3 + 0.2 * i, epiano(midi(m), 0.07 - 0.008 * i));
});

// 5. Aire alto al final: un susurro brillante que acompaña la cola, sin destellos
add(HIT, LENGTH - HIT, 0, (() => {
    let hp = 0;
    let prev = 0;
    return t => {
        const x = random() * 2 - 1;
        hp = 0.92 * (hp + x - prev);
        prev = x;
        return 0.012 * Math.min(1, t / 0.4) * Math.exp(-t / 1.2) * hp;
    };
})());

// Reverberación estéreo (estilo Freeverb: peines con amortiguación y pasa-todo), oscura y amplia
function reverb(x, spread) {
    const out = new Float64Array(x.length);
    const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
    for (const base of combs) {
        const d = base + spread;
        const buf = new Float64Array(d);
        let p = 0;
        let low = 0;
        for (let i = 0; i < x.length; i++) {
            const y = buf[p];
            low = y * 0.55 + low * 0.45;
            buf[p] = x[i] + low * 0.88;
            p = (p + 1) % d;
            out[i] += y / combs.length;
        }
    }
    for (const base of [556, 441, 341, 225]) {
        const d = base + spread;
        const buf = new Float64Array(d);
        let p = 0;
        for (let i = 0; i < x.length; i++) {
            const b = buf[p];
            const y = -out[i] + b;
            buf[p] = out[i] + b * 0.5;
            p = (p + 1) % d;
            out[i] = y;
        }
    }
    return out;
}

const wetL = reverb(left, 0);
const wetR = reverb(right, 23);
const mixL = new Float64Array(n);
const mixR = new Float64Array(n);
// Filtro paso alto a 30 Hz para no mandar graves que una bocina no puede dar
let hl = 0;
let hr = 0;
let pl = 0;
let pr = 0;
const hpA = 1 / (1 + TAU * 30 / RATE);
for (let i = 0; i < n; i++) {
    // Se apaga del todo en los últimos 0.8 s
    const tail = Math.min(1, (n - i) / (RATE * 0.8));
    const fade = tail * tail;
    const l = (left[i] * 0.8 + wetL[i] * 0.38) * fade;
    const r = (right[i] * 0.8 + wetR[i] * 0.38) * fade;
    hl = hpA * (hl + l - pl);
    pl = l;
    hr = hpA * (hr + r - pr);
    pr = r;
    mixL[i] = hl;
    mixR[i] = hr;
}

// Normaliza a -4 dB con un limitador suave
let peak = 0;
for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(mixL[i]), Math.abs(mixR[i]));
const gain = Math.pow(10, -4 / 20) / peak;
const soft = v => Math.tanh(v * 1.2) / Math.tanh(1.2);

const data = Buffer.alloc(n * 4);
for (let i = 0; i < n; i++) {
    data.writeInt16LE(Math.round(soft(mixL[i] * gain) * 32767 * 0.98), i * 4);
    data.writeInt16LE(Math.round(soft(mixR[i] * gain) * 32767 * 0.98), i * 4 + 2);
}
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + data.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(2, 22);
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 4, 28);
header.writeUInt16LE(4, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(data.length, 40);
fs.writeFileSync(process.argv[2], Buffer.concat([ header, data ]));
console.log(`${process.argv[2]}: ${LENGTH} s, pico -4 dB`);
