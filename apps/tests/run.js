// Prove delle app di intonazione (Rullo, Sirena, Canta con Lu).
// Node semplice, nessuna dipendenza:   node apps/tests/run.js
// Con Playwright installato prova anche le tre app in un browser con un microfono finto
// (per saltare quella parte: node apps/tests/run.js --senza-browser).
// Esce con stato 1 se una prova fallisce. Va lanciato prima di ogni rilascio che tocca apps/.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { SR, phrase, room } = require('./voci.js');

const APPS = path.join(__dirname, '..');
let failed = 0, passed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log('  ok   ' + name); }
  else { failed++; console.log('  FAIL ' + name + (detail ? '\n       ' + detail : '')); }
}
const section = (t) => console.log('\n' + t);

// ---------------------------------------------------------------- il lettore della voce, fuori dal browser
// Carica apps/shared/voce.js in un finto browser e ne usa il lettore: `feed(campioni, secondi)` dà la nota letta.
function reader(opts) {
  let clock = 0, frame = null;
  const noop = () => {};
  const sandbox = { window: { addEventListener: noop }, document: { addEventListener: noop }, navigator: {},
    performance: { now: () => clock * 1000 }, setTimeout, clearTimeout, Math, Float32Array, Number, Promise, Object, Error };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(APPS, 'shared', 'voce.js'), 'utf8'), sandbox);
  const V = sandbox.window.Voce;
  V.ctx = { sampleRate: SR, state: 'running' };
  V.buf = new Float32Array(2048);
  V.analyser = { getFloatTimeDomainData: (dst) => dst.set(frame) };
  const read = V.pitchReader(opts);
  return (x, now) => { clock = now; frame = x; return read().m; };
}
const WIN = 2048, HOP = 800; // la finestra dell'analizzatore e un fotogramma a 60 al secondo
const SIRENA = { gate: -52, fmin: 60 }, RULLO = { gate: -55, fmin: 60 }, LU = { gate: -50, fmin: 70 };
const midi = (f) => 69 + 12 * Math.log2(f / 440);

// Fa leggere una frase al lettore e conta le ottave sbagliate (sopra e sotto) dove la nota c'è da almeno
// 25 ms. La precisione si misura a nota ferma (la stessa da 0,15 s, così cambi di nota e scivolate non
// contano): `steady` fotogrammi, di cui `ok` letti entro un semitono.
function score(sig, opts) {
  const feed = reader(opts), r = { frames: 0, up: 0, down: 0, steady: 0, ok: 0 };
  for (let s = 0; s + WIN <= sig.x.length; s += HOP) {
    const m = feed(sig.x.subarray(s, s + WIN), s / SR);
    const end = s + WIN - 1, tf = sig.truth[end], tf0 = sig.truth[end - 1200], tf1 = end >= 7200 ? sig.truth[end - 7200] : NaN;
    if (Number.isNaN(tf) || Number.isNaN(tf0)) continue;
    r.frames++;
    const e = m - midi(tf), steady = !Number.isNaN(tf1) && Math.abs(midi(tf) - midi(tf1)) < 0.7;
    if (steady) { r.steady++; if (Math.abs(e) <= 1) r.ok++; }
    if (e > 9 && e < 15) r.up++; else if (e < -9 && e > -15) r.down++;
  }
  return r;
}
const sum = (list, k) => list.reduce((a, r) => a + r[k], 0);
const SCALE = (b) => [[b, 0.6], [b + 2, 0.4, 1], [b + 4, 0.4, 1], [b + 7, 0.7, 1], [b + 12, 0.5], [b + 4, 0.4], [b, 0.9]];
const STACCATO = (b) => [[b, 0.9], [b + 4, 0.8], [b + 7, 0.8], [b + 4, 0.6], [b, 1.0]];

section('Rilevamento della nota: voci pulite');
{
  const rs = [];
  for (const [b, fk] of [[44, 1], [50, 1], [61, 1.15], [73, 1.25]]) for (const vowel of ['a', 'u']) {
    rs.push(score(phrase({ notes: SCALE(b), vowel, fk, seed: 1000 + b * 7 + vowel.charCodeAt(0) }), SIRENA));
  }
  const frames = sum(rs, 'frames');
  check('nessuna ottava sbagliata su quattro voci, dal basso alla bambina', sum(rs, 'up') + sum(rs, 'down') === 0,
    `ottava sopra ${sum(rs, 'up')}, sotto ${sum(rs, 'down')} su ${frames} fotogrammi`);
  check('a nota ferma, almeno il 97% dei fotogrammi è letto giusto', sum(rs, 'ok') / sum(rs, 'steady') >= 0.97,
    `giusti ${sum(rs, 'ok')} su ${sum(rs, 'steady')}`);
  const others = [score(phrase({ notes: SCALE(50), seed: 7 }), RULLO), score(phrase({ notes: SCALE(64), fk: 1.25, vowel: 'u', seed: 8 }), LU)];
  check('lo stesso con le impostazioni del Rullo e di Canta con Lu', others.every((r) => r.up + r.down === 0 && r.ok / r.steady >= 0.97),
    JSON.stringify(others));
}

section('Rilevamento della nota: i difetti che ci hanno già ingannato');
{
  // 3 novembre 2026: un controllo aggiunto contro l'ottava sopra leggeva le voci ruvide un'ottava sotto.
  const rough = [];
  for (const fry of [0.1, 0.2]) for (const b of [43, 48, 60]) rough.push(score(phrase({ notes: STACCATO(b), fk: b >= 60 ? 1.15 : 1, fry, seed: 1000 + b }), SIRENA));
  const frames = sum(rough, 'frames');
  check('voce un po’ ruvida: mai letta un’ottava sotto', sum(rough, 'down') <= frames * 0.01,
    `ottava sotto ${sum(rough, 'down')} su ${frames} fotogrammi (con l'errore corretto il 3 novembre erano quasi metà)`);

  // 31 ottobre 2026: brevi salti all'ottava sopra in mezzo a una nota tenuta.
  let through = 0, total = 0;
  for (const b of [45, 52, 60]) for (const blip of [0.1, 0.2, 0.3]) {
    const low = phrase({ notes: [[b, 3]], seed: b * 3 }), high = phrase({ notes: [[b + 12, 3]], seed: b * 3 });
    const s0 = Math.round(1.2 * SR), s1 = s0 + Math.round(blip * SR);
    for (let i = s0; i < s1; i++) low.x[i] = high.x[i]; // per un attimo la stessa voce un'ottava sopra
    const feed = reader(SIRENA);
    for (let s = 0; s + WIN <= low.x.length; s += HOP) {
      const m = feed(low.x.subarray(s, s + WIN), s / SR), end = s + WIN;
      if (end > s0 + WIN && end < s1 && !Number.isNaN(m)) { total++; if (m - b > 9) through++; }
    }
  }
  check('un salto all’ottava sopra di 0,1-0,3 secondi non si vede', through === 0, `passati ${through} fotogrammi su ${total}`);

  // I salti d'ottava cantati davvero devono passare subito.
  const lags = [];
  for (const b of [50, 67]) for (const leg of [0, 1]) {
    const notes = [[b, 1], [b + 12, 1, leg], [b, 1, leg], [b + 12, 1, leg]], sig = phrase({ notes, seed: 5 });
    const feed = reader(SIRENA);
    let seen = 0, pending = null;
    for (let s = 0; s + WIN <= sig.x.length; s += HOP) {
      const now = (s + WIN) / SR, m = feed(sig.x.subarray(s, s + WIN), s / SR), ni = Math.floor(now - 0.1);
      if (!Number.isNaN(sig.truth[s + WIN - 1]) && ni >= 1 && ni < notes.length && ni !== seen) { pending = { at: now, target: notes[ni][0] }; seen = ni; }
      if (pending && !Number.isNaN(m) && Math.abs(m - pending.target) < 1) { lags.push(now - pending.at); pending = null; }
    }
    if (pending) lags.push(9);
  }
  check('un salto d’ottava vero, staccato o legato, si legge entro 0,2 secondi', lags.length === 12 && Math.max(...lags) <= 0.2,
    `ritardi in ms: ${lags.map((l) => Math.round(l * 1000)).join(' ')}`);

  // Limite noto: se la fondamentale manca per tutta la nota, il lettore può stare un'ottava sopra.
  // Il controllo che lo evitava è stato tolto perché rovinava le voci ruvide. Qui si sorveglia che non peggiori.
  const weak = [];
  for (const b of [44, 50]) for (const vowel of ['u', 'i']) weak.push(score(phrase({ notes: SCALE(b), vowel, h1: -15, seed: 1000 + b * 7 + vowel.charCodeAt(0) }), SIRENA));
  const wf = sum(weak, 'frames');
  console.log(`       (limite noto: con la fondamentale a -15 dB, ottava sopra in ${sum(weak, 'up')} fotogrammi su ${wf})`);
  check('fondamentale debole: il limite noto non peggiora', sum(weak, 'up') <= wf * 0.6 && sum(weak, 'down') === 0,
    `ottava sopra ${sum(weak, 'up')}, sotto ${sum(weak, 'down')} su ${wf}`);

  // Rumore di stanza e ronzio della corrente non devono diventare note.
  const hum = room({ seconds: 3 }), feed = reader(SIRENA);
  let ghosts = 0;
  for (let s = 0; s + WIN <= hum.length; s += HOP) if (!Number.isNaN(feed(hum.subarray(s, s + WIN), s / SR))) ghosts++;
  check('rumore di stanza e ronzio a 50 Hz non diventano note', ghosts === 0, `${ghosts} fotogrammi letti come nota`);
}

// ---------------------------------------------------------------- lettura dei brani (ABC e MIDI)
section('Canzoniere: lettura di ABC e MIDI');
{
  const sandbox = { window: {}, console, TextDecoder };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(APPS, 'sirena', 'import.js'), 'utf8'), sandbox);
  const SI = sandbox.window.SongImport;
  const notesOf = (song) => song.lines.flat().filter((e) => e[0] != null);

  const abc = ['X:1', 'T:Prova', 'C:Anonimo', 'M:4/4', 'L:1/8', 'Q:1/4=90', 'K:G',
    'D2 | G2 A2 B2 c2 | d4 z2 d2 | e2 d2 c2 B2 | A6 |]',
    'w: U-na sca-la che sa-le su e poi tor-na a ca-sa'].join('\n');
  const tunes = SI.parseAbc(abc), t = tunes[0], song = SI.abcToSong(t, t.voiceList[0], 'prova.abc');
  const ns = notesOf(song);
  check('ABC: titolo, tempo e metro', song.title === 'Prova' && song.bpm === 90 && song.meter === 4, JSON.stringify([song.title, song.bpm, song.meter]));
  check('ABC: le note giuste (Re4 Sol4 La4 Si4 Do5 Re5...)', ns.map((e) => e[0]).join(' ') === '62 67 69 71 72 74 74 76 74 72 71 69',
    ns.map((e) => e[0]).join(' '));
  check('ABC: durate in battiti e levare di un battito', ns[0][1] === 1 && ns[5][1] === 2 && ns[11][1] === 3 && song.pickups[0] === 1,
    JSON.stringify([ns[0][1], ns[5][1], ns[11][1], song.pickups]));
  check('ABC: tonalità di Sol maggiore dal file', song.tonic % 12 === 7 && !song.minor && song.keyFromFile, JSON.stringify([song.tonic, song.minor]));
  check('ABC: le sillabe sotto le note', ns.slice(0, 4).map((e) => e[2]).join('|') === 'U|na|sca|la', ns.map((e) => e[2]).join('|'));

  const abc2 = ['X:1', 'T:Alterazioni', 'M:4/4', 'L:1/8', 'K:F', 'B2 ^F2 F2 A2- | A2 (3ABc d4 |]'].join('\n');
  const t2 = SI.parseAbc(abc2)[0], n2 = t2.voiceList[0].notes;
  check('ABC: bemolle in chiave, diesis che vale per la battuta, legatura e terzina',
    n2.map((n) => n.pitch).join(' ') === '70 66 66 69 69 70 72 74' && Math.abs(n2[3].dur - 2) < 0.01 && Math.abs(n2[4].dur + n2[5].dur + n2[6].dur - 1) < 0.01,
    JSON.stringify(n2.map((n) => [n.pitch, +n.dur.toFixed(3)])));

  // Un piccolo file MIDI di tipo 1: melodia a crome con le sillabe e un basso che suona su ogni battito
  // (quindi sotto una sillaba su due: il testo deve andare alla melodia).
  const vlq = (v) => { const out = [v & 0x7f]; while ((v >>= 7)) out.unshift((v & 0x7f) | 0x80); return out; };
  const track = (events) => {
    const bytes = []; let last = 0;
    for (const [tick, ...data] of events.sort((a, b) => a[0] - b[0])) { bytes.push(...vlq(tick - last), ...data); last = tick; }
    bytes.push(0, 0xff, 0x2f, 0);
    return [0x4d, 0x54, 0x72, 0x6b, (bytes.length >>> 24) & 255, (bytes.length >>> 16) & 255, (bytes.length >>> 8) & 255, bytes.length & 255, ...bytes];
  };
  const text = (type, s) => [0xff, type, s.length, ...Buffer.from(s, 'latin1')];
  const Q = 480, mel = [60, 62, 64, 65, 67, 69, 67, 65, 64, 62, 60, 62], syl = ['Do', 're', 'mi', 'fa', 'sol', 'la', 'sol', 'fa', 'mi', 're', 'do', 're'];
  const t0 = [[0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20], [0, 0xff, 0x58, 4, 3, 2, 24, 8], [0, ...text(3, 'Canzone di prova')]];
  const t1 = [[0, ...text(3, 'Voce')]], t2m = [[0, ...text(3, 'Basso')]];
  mel.forEach((p, i) => { t1.push([i * Q / 2, ...text(5, syl[i])], [i * Q / 2, 0x90, p, 90], [i * Q / 2 + Q / 2 - 20, 0x80, p, 0]); });
  for (let i = 0; i < 6; i++) t2m.push([i * Q, 0x91, 36 + (i % 3) * 7, 80], [i * Q + Q - 20, 0x81, 36 + (i % 3) * 7, 0]);
  const file = Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 3, Q >> 8, Q & 255, ...track(t0), ...track(t1), ...track(t2m)]);
  const m = SI.parseMidi(file.buffer), parts = SI.midiParts(m);
  check('MIDI: tempo 120, metro in 3, titolo e due parti', Math.round(m.bpm) === 120 && m.timeSig.num === 3 && m.title === 'Canzone di prova' && parts.length === 2,
    JSON.stringify([m.bpm, m.timeSig, m.title, parts.map((x) => x.name)]));
  const voce = parts.find((x) => x.name === 'Voce'), basso = parts.find((x) => x.name === 'Basso');
  check('MIDI: il testo va alla melodia, non al basso, e la melodia è quella proposta', voce.hasLyrics && !basso.hasLyrics && voce.suggested === true,
    JSON.stringify(parts.map((x) => [x.name, x.hits, x.hasLyrics, !!x.suggested])));
  const ms = SI.midiToSong(m, voce, 'prova.mid'), mn = notesOf(ms);
  check('MIDI: note, sillabe e metro nel brano', mn.map((e) => e[0]).join(' ') === mel.join(' ') && mn.slice(0, 3).map((e) => e[2]).join('|') === 'Do|re|mi' && ms.meter === 3 && ms.bpm === 120,
    JSON.stringify([mn.map((e) => e[0]).join(' '), mn.slice(0, 3).map((e) => e[2]), ms.meter, ms.bpm]));
}

// ---------------------------------------------------------------- elenco delle versioni
section('Elenco delle versioni');
{
  const sandbox = { window: {}, Date };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(APPS, 'shared', 'versioni.js'), 'utf8'), sandbox);
  const Vs = sandbox.window.Versioni;
  for (const app of ['rullo', 'sirena', 'bimbi']) {
    const html = Vs.html(app), vers = [...html.matchAll(/Versione (\d+)\.(\d+)/g)].map((x) => +x[1] * 1000 + +x[2]);
    check(`${app}: versioni in ordine, dalla più recente (${Vs.current(app)})`, vers.length >= 3 && vers.every((v, i) => !i || v < vers[i - 1]) && html.includes('<li>'),
      vers.join(' '));
  }
}

// ---------------------------------------------------------------- le pagine
section('Pagine delle app');
for (const app of ['rullo', 'sirena', 'bimbi']) {
  const html = fs.readFileSync(path.join(APPS, app, 'index.html'), 'utf8');
  const script = (html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/) || [])[1] || '';
  let syntax = null;
  try { new Function(script); } catch (e) { syntax = e.message; }
  check(`${app}: il codice della pagina non ha errori di sintassi`, script.length > 1000 && !syntax, syntax || 'script non trovato');
  const ids = new Set([...html.matchAll(/\bid="([^"${}]+)"/g)].map((x) => x[1]));
  const used = [...new Set([...script.matchAll(/\$\('([^']+)'\)/g)].map((x) => x[1]))];
  const missing = used.filter((id) => !ids.has(id));
  check(`${app}: ogni elemento che il codice cerca esiste nella pagina (${used.length})`, missing.length === 0, 'mancano: ' + missing.join(', '));
  check(`${app}: usa il codice audio comune`, /<script src="\/shared\/voce\.js"><\/script>/.test(html) && script.includes('window.Voce'));
}

// ---------------------------------------------------------------- nel browser, con un microfono finto
(async () => {
  if (process.argv.includes('--senza-browser')) console.log('\nProve nel browser saltate (--senza-browser).');
  else {
    let playwright = null;
    try { playwright = require('playwright'); } catch (e) {}
    if (!playwright) console.log('\nProve nel browser saltate: Playwright non è installato.');
    else {
      section('Nel browser, con un microfono finto');
      try { await require('./browser.js')(playwright, check); }
      catch (e) { check('le prove nel browser arrivano in fondo', false, e.stack || String(e)); }
    }
  }
  console.log(`\n${passed} prove passate, ${failed} fallite.`);
  process.exit(failed ? 1 : 0);
})();
