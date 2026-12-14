// Voci sintetiche per provare il rilevamento della nota senza un cantante vero.
// Una frase è una fila di note [nota MIDI, secondi, legata alla precedente?]: armoniche filtrate sulle
// formanti di una vocale, con vibrato, piccole irregolarità, rumore e, a richiesta, i difetti che in
// passato hanno ingannato il rilevatore: fondamentale debole, voce ruvida, eco della stanza.
// I numeri casuali partono da un seme, così ogni prova si ripete identica.
'use strict';

const SR = 48000;

function rng(seed) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return u - 3; };
  return { rnd, gauss };
}

// formanti (Hz) e larghezze di banda delle vocali, voce adulta; fk le sposta per voci più piccole
const VOWELS = {
  a: [[730, 90], [1090, 110], [2440, 170]], e: [[530, 80], [1840, 120], [2480, 170]], i: [[270, 60], [2290, 120], [3010, 170]],
  o: [[570, 80], [840, 100], [2410, 170]], u: [[300, 60], [870, 100], [2240, 170]],
};
const formant = (f, vw, k) => VOWELS[vw].reduce((g, [F, B]) => g + 1 / (1 + ((f - F * k) / (B * k / 2)) ** 2), 0.12);

// Opzioni: vowel, fk (1 adulto, 1.25 bambino), h1 (dB sulla fondamentale: negativo = debole), h1mod (dB di
// oscillazione lenta della fondamentale), hpFc (passa-alto del microfono), vib (cents), jit (irregolarità),
// snr (dB), tilt (dB per ottava), echo (0..1), scoop (semitoni di attacco da sotto), fry (0..1 voce ruvida:
// un ciclo delle corde vocali più debole del successivo), level (dB), seed.
// Restituisce { x: campioni, truth: frequenza vera campione per campione, NaN nel silenzio }.
function phrase(o) {
  const { notes, vowel = 'a', fk = 1, h1 = 0, hpFc = 120, vib = 40, jit = 0.008, snr = 28, tilt = 12, echo = 0, scoop = 0,
    h1mod = 0, fry = 0, level = 0, seed = 1, lead = 0.1 } = o;
  const { rnd, gauss } = rng(seed);
  const total = notes.reduce((s, n) => s + n[1], 0) + lead + 0.2;
  const n = Math.round(total * SR), x = new Float32Array(n), truth = new Float32Array(n).fill(NaN);
  let phi = 0, sub = 0, j = 0, sh = 1, i = Math.round(lead * SR);
  const phs = Array.from({ length: 80 }, () => rnd() * 6.283);
  for (let q = 0; q < notes.length; q++) {
    const [midi, dur, leg] = notes[q], f0 = 440 * 2 ** ((midi - 69) / 12);
    const prev = q > 0 && leg ? 440 * 2 ** ((notes[q - 1][0] - 69) / 12) : null;
    const len = Math.round(dur * SR), att = leg ? 0 : Math.round(0.04 * SR);
    const rel = notes[q + 1] && notes[q + 1][2] ? 0 : Math.round(0.08 * SR), gap = rel ? Math.round(0.06 * SR) : 0;
    const K = Math.min(80, Math.floor(5000 / f0)), amps = [];
    for (let k = 1; k <= K; k++) {
      const f = k * f0, r = (f / hpFc) ** 4;
      amps.push(10 ** (-tilt * Math.log2(k) / 20) * formant(f, vowel, fk) * Math.sqrt(r / (1 + r)) * (k === 1 ? 10 ** (h1 / 20) : 1));
    }
    const glide = Math.round(0.07 * SR), scoopLen = Math.round(0.1 * SR);
    for (let s = 0; s < len - gap && i < n; s++, i++) {
      if (s % 240 === 0) { j = j * 0.9 + gauss() * jit; sh = 1 + gauss() * 0.04; }
      let f = f0 * 2 ** ((vib / 1200) * Math.sin(2 * Math.PI * 5.5 * s / SR)) * (1 + j);
      if (prev && s < glide) f = prev * (f0 / prev) ** (s / glide);               // legato: scivolata di 70 ms
      else if (!prev && scoop && s < scoopLen) f *= 2 ** (-(scoop / 12) * (1 - s / scoopLen)); // attacco da sotto
      truth[i] = f;
      phi += 2 * Math.PI * f / SR;
      sub += Math.PI * f / SR;
      const env = Math.min(1, att ? s / att : 1, rel ? (len - gap - s) / rel : 1);
      const h1f = h1mod ? 10 ** ((h1mod * (0.5 * Math.sin(2 * Math.PI * 0.9 * i / SR + 1) + 0.5 * Math.sin(2 * Math.PI * 2.3 * i / SR))) / 20) : 1;
      let v = amps[0] * h1f * Math.sin(phi + phs[0]);
      for (let k = 1; k < K; k++) v += amps[k] * Math.sin((k + 1) * phi + phs[k]);
      x[i] = v * sh * env * (fry ? 1 + fry * Math.sin(sub) : 1);
    }
    i += gap;
  }
  if (echo) { // prime riflessioni e una coda: stanza piccola
    const y = Float32Array.from(x);
    for (const [ms, g] of [[6.5, 0.5], [11, 0.4], [17, 0.33], [26, 0.27], [37, 0.2], [53, 0.15]]) {
      const d = Math.round(ms * SR / 1000);
      for (let t = d; t < n; t++) y[t] += echo * g * x[t - d];
    }
    const fb = Math.round(0.061 * SR);
    for (let t = fb; t < n; t++) y[t] += echo * 0.45 * y[t - fb];
    x.set(y);
  }
  let p = 0, c = 0;
  for (let t = 0; t < n; t++) if (!Number.isNaN(truth[t])) { p += x[t] * x[t]; c++; }
  p /= c || 1;
  const noise = Math.sqrt(p / 10 ** (snr / 10)), gain = (0.1 / Math.sqrt(p || 1)) * 10 ** (level / 20); // voce a circa -20 dB
  for (let t = 0; t < n; t++) x[t] = (x[t] + noise * gauss()) * gain;
  return { x, truth };
}

// Solo rumore di stanza e ronzio della corrente, senza voce.
function room({ seconds = 3, noise = -60, hum = -40, humHz = 50, seed = 5 }) {
  const { gauss } = rng(seed);
  const n = Math.round(seconds * SR), x = new Float32Array(n), na = 10 ** (noise / 20), ha = 10 ** (hum / 20);
  for (let i = 0; i < n; i++) {
    let h = 0;
    for (const [k, a] of [[1, 1], [2, 0.7], [3, 0.5], [4, 0.3], [5, 0.2]]) h += a * Math.sin(2 * Math.PI * humHz * k * i / SR + k);
    x[i] = na * gauss() + ha * h;
  }
  return x;
}

// File WAV a 16 bit, per il microfono finto del browser. `silence` aggiunge secondi vuoti all'inizio.
function wav(x, { silence = 0, boost = 2.5 } = {}) {
  const pre = Math.round(silence * SR), n = pre + x.length, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < x.length; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * boost * 32767))), 44 + (pre + i) * 2);
  return buf;
}

module.exports = { SR, phrase, room, wav };
