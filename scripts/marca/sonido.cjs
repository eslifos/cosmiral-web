// Sonido de inicio de Cosmiral, sintetizado (original, sin muestras de terceros).
// Polvo de estrellas: una cascada de notas de cristal que sube de izquierda a derecha, un acorde cálido que
// florece debajo, una campana clara al llegar arriba y destellos que se apagan en una reverberación amplia.
// Uso: node sonido.cjs <archivo.wav>
const fs = require('fs');

const RATE = 44100;
const LENGTH = 3.4;
const n = Math.round(RATE * LENGTH);
const left = new Float64Array(n);
const right = new Float64Array(n);
const TAU = 2 * Math.PI;

// Azar con semilla, para que el sonido sea siempre el mismo
let seed = 20261204;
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
        const v = sample(i / RATE);
        left[s0 + i] += v * gl;
        right[s0 + i] += v * gr;
    }
}

// Celesta: fundamental, octava y un parcial de cristal que se apaga antes; ataque suave para que no golpee
function celesta(freq, amp, decay) {
    return t => {
        const env = Math.min(1, t / 0.006) * Math.exp(-t / decay);
        return amp * env * (
            Math.sin(TAU * freq * t)
            + 0.32 * Math.sin(TAU * freq * 2 * t) * Math.exp(-t / (decay * 0.5))
            + 0.12 * Math.sin(TAU * freq * 4.07 * t) * Math.exp(-t / (decay * 0.18))
        );
    };
}

// Campana de cristal: parciales inharmónicos con un batido lento que la hace brillar
function glassBell(freq, amp, decay) {
    const partials = [[1, 1, 1], [2.0, 0.45, 0.7], [3.01, 0.22, 0.45], [4.17, 0.12, 0.3], [5.43, 0.06, 0.2]];
    return t => {
        const env = Math.min(1, t / 0.003) * Math.exp(-t / decay);
        let v = 0;
        for (const [ratio, a, d] of partials) {
            v += a * Math.sin(TAU * freq * ratio * t) * Math.exp(-t / (decay * d));
        }
        const shimmer = 1 + 0.08 * Math.sin(TAU * 3.1 * t);
        return amp * env * shimmer * v;
    };
}

// Acorde que florece: voces desafinadas apenas (coro), entrada lenta y brillo que se abre
function bloom(freqs, amp, attack, release) {
    return t => {
        const env = Math.pow(Math.min(1, t / attack), 2) * Math.exp(-Math.max(0, t - attack) / release);
        const open = Math.min(1, t / (attack * 1.6));
        let v = 0;
        for (const f of freqs) {
            for (const det of [-0.0025, 0, 0.0031]) {
                const ff = f * (1 + det);
                v += Math.sin(TAU * ff * t) + 0.18 * open * Math.sin(TAU * ff * 2 * t) + 0.06 * open * Math.sin(TAU * ff * 3 * t);
            }
        }
        return amp * env * v / 3;
    };
}

// 1. Cascada: pentatónica de Mi mayor, once notas en poco más de medio segundo, de izquierda a derecha
const run = [76, 78, 80, 83, 85, 88, 90, 92, 95, 97, 100];
run.forEach((m, i) => {
    const t0 = 0.02 + i * 0.052 + 0.004 * Math.sin(i * 1.3);
    const pan = -0.85 + 1.7 * i / (run.length - 1);
    const amp = 0.06 + 0.05 * i / run.length;
    add(t0, LENGTH - t0, pan, celesta(midi(m), amp, 0.55 + 0.25 * (1 - i / run.length)));
});

// 2. Acorde Mi mayor con novena y séptima mayor, cálido, debajo de la cascada
add(0.12, LENGTH - 0.12, 0, bloom([midi(52), midi(59), midi(63), midi(66), midi(68)], 0.032, 0.45, 1.25));
add(0.12, LENGTH - 0.12, 0, t => 0.05 * Math.pow(Math.min(1, t / 0.5), 2) * Math.exp(-Math.max(0, t - 0.5) / 1.1) * Math.sin(TAU * midi(40) * t));

// 3. Campana al llegar arriba: Mi6 y Si6, una a cada lado
add(0.6, LENGTH - 0.6, -0.25, glassBell(midi(88), 0.11, 1.4));
add(0.63, LENGTH - 0.63, 0.3, glassBell(midi(95), 0.07, 1.1));

// 4. Polvo de estrellas: destellos agudos al azar que se van apagando
const dust = [100, 102, 104, 107, 109, 112];
for (let k = 0; k < 46; k++) {
    const t0 = 0.45 + Math.pow(random(), 1.3) * 2.2;
    const fade = Math.exp(-(t0 - 0.45) / 1.1);
    const f = midi(dust[Math.floor(random() * dust.length)]) * (1 + (random() - 0.5) * 0.004);
    add(t0, 0.5, random() * 1.8 - 0.9, celesta(f, 0.018 * fade * (0.5 + random()), 0.12 + random() * 0.12));
}

// Reverberación estéreo (estilo Freeverb: peines con amortiguación y pasa-todo), distinta en cada lado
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
            low = y * 0.7 + low * 0.3;
            buf[p] = x[i] + low * 0.86;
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
for (let i = 0; i < n; i++) {
    // Se apaga del todo en los últimos 0.6 s
    const tail = Math.min(1, (n - i) / (RATE * 0.6));
    const fade = tail * tail;
    mixL[i] = (left[i] * 0.78 + wetL[i] * 0.42) * fade;
    mixR[i] = (right[i] * 0.78 + wetR[i] * 0.42) * fade;
}

// Normaliza a -3 dB con un limitador suave
let peak = 0;
for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(mixL[i]), Math.abs(mixR[i]));
const gain = Math.pow(10, -3 / 20) / peak;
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
console.log(`${process.argv[2]}: ${LENGTH} s, pico -3 dB`);
