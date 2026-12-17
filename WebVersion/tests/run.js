// ClearVoicing tests: theory, question generation and Smart Practice.
// Plain Node, no dependencies:   node WebVersion/tests/run.js
// Exits with status 1 if any check fails.
'use strict';
const fs = require('fs');
const path = require('path');

const JS = path.join(__dirname, '..', 'js');
const store = {};
global.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
};
global.window = {};
// music_engine.js declares its class at top level and assigns window.musicEngine.
eval(fs.readFileSync(path.join(JS, 'music_engine.js'), 'utf8'));
require(path.join(JS, 'content.js'));
require(path.join(JS, 'adaptive.js'));
require(path.join(JS, 'exercises', 'common.js'));
require(path.join(JS, 'exercises', 'chord.js'));
require(path.join(JS, 'exercises', 'progression.js'));
require(path.join(JS, 'curriculum.js'));
const me = window.musicEngine;
const C = window.CVContent;
const AE = window.AdaptiveEngine;
const X = window.CVExercises;
const CUR = window.CVCurriculum;

let failed = 0, passed = 0;
function check(name, ok, detail) {
    if (ok) { passed++; console.log('  ok   ' + name); }
    else { failed++; console.log('  FAIL ' + name + (detail ? '\n       ' + detail : '')); }
}
// Deterministic random numbers, so a failure can be reproduced.
function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const midiOf = (n) => Math.round(69 + 12 * Math.log2(n.frequency / 440));
const allSingleQualities = [...new Set(Object.values(C.LEVEL_POOLS_SINGLE).flatMap(C.qualitiesOf))];

// ── 1. Spelling: every chord of every progression, in every key ──────────
console.log('Grafia delle progressioni');
{
    const MINOR_TONIC = { Db: 'C#', Gb: 'F#', Ab: 'G#' };
    const MAJOR_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'];
    const MINOR_KEYS = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#', 'D', 'G', 'C', 'F', 'Bb', 'Eb', 'Ab'];
    // The notes a chord must be written with, from its own spelling table.
    function correctNames(sym) {
        const p = C.parseChord(sym);
        const root = me._normalizeRoot(p.root, p.quality);
        const tbl = me.CHORD_SPELL[p.quality];
        return tbl ? new Set(tbl.map(([iv, lo]) => me.spellNoteDiatonic(root, iv, lo).name)) : null;
    }
    let chords = 0, misspelled = 0, oddRoots = 0;
    const noSig = new Set(), examples = [];
    for (const lessons of Object.values(C.PROG_STYLES)) {
        for (const tpls of Object.values(lessons)) {
            for (const tpl of tpls) {
                for (const r0 of C.ROOTS) {
                    const minor = C.isMinorTemplate(tpl);
                    const root = minor && MINOR_TONIC[r0] ? MINOR_TONIC[r0] : r0;
                    if (!(minor ? MINOR_KEYS : MAJOR_KEYS).includes(root)) noSig.add(root + (minor ? 'm' : ''));
                    const prog = tpl.split('|').slice(1).map(c => C.transposeChord(c, root));
                    const keyContext = { root, isMajor: !minor };
                    let prev = null;
                    for (const sym of prog) {
                        chords++;
                        const rt = C.parseChord(sym).root;
                        if (/##|bb/.test(rt) || ['E#', 'B#', 'Fb'].includes(rt)) oddRoots++;
                        const v = me.generateVoicing(sym, 'C3', true, prev, keyContext);
                        prev = v;
                        const ok = correctNames(sym);
                        if (!ok) continue;
                        const wrong = v.filter(n => !ok.has(n.name));
                        if (wrong.length) {
                            misspelled++;
                            if (examples.length < 5) examples.push(`${root}: ${sym} → ${v.map(n => n.name).join(' ')}`);
                        }
                    }
                }
            }
        }
    }
    check(`${chords} accordi, nessuna nota scritta male`, misspelled === 0, examples.join('; '));
    check('nessuna fondamentale con doppie alterazioni o Mi#/Si#/Fab', oddRoots === 0, oddRoots + ' casi');
    check('ogni tonalità ha un\'armatura reale', noSig.size === 0, [...noSig].join(', '));
}

// ── 2. Voicings stay where the staff and the instruments expect them ────
console.log('Estensione dei voicing');
{
    let outOfRange = [], bassAbove = [];
    for (const root of C.ROOTS) {
        for (const q of allSingleQualities) {
            const v = me.generateVoicing(root + q, 'C3', true, null);
            const m = v.map(midiOf);
            const bass = m[0], upper = m.slice(1);
            if (Math.min(...upper) < 48 || Math.max(...upper) > 81 || bass < 36 || bass > 60) outOfRange.push(root + q);
            if (bass >= Math.min(...upper)) bassAbove.push(root + q);
        }
    }
    check('voci superiori fra Do3 e La5, basso fra Do2 e Do4', outOfRange.length === 0, outOfRange.join(', '));
    check('il basso è sempre sotto le altre voci', bassAbove.length === 0, bassAbove.join(', '));
}

// ── 3. Reading a chord: root and quality come out whole ─────────────────
console.log('Lettura degli accordi');
{
    const bad = [];
    for (const root of [...C.ROOTS, 'C#', 'F#', 'G#']) {
        for (const q of allSingleQualities) {
            const p = C.parseChord(root + q);
            if (!p || p.root !== root || p.quality !== q) bad.push(root + q);
        }
    }
    check('fondamentale e qualità corrette per ogni accordo dei livelli', bad.length === 0, bad.join(', '));
    check('maj7 resta "maj7", non "m"', C.qualityKey(C.parseChord('Cmaj7').quality) === 'maj7');
    check('la triade maggiore si chiama "M"', C.qualityKey(C.parseChord('Bb').quality) === 'M');
}

// ── 4. Single-chord answers: fair, varied, balanced ─────────────────────
console.log('Risposte degli accordi singoli');
for (const [level, pool] of Object.entries(C.LEVEL_POOLS_SINGLE)) {
    const quals = C.qualitiesOf(pool);
    const size = Math.min(4, quals.length);
    const shown = {}, right = {}, asDistractor = {}, asTarget = {};
    quals.forEach(q => { shown[q] = right[q] = asDistractor[q] = asTarget[q] = 0; });
    const r = rng(level.length * 7919);
    const N = 20000;
    let badSize = false;
    for (let i = 0; i < N; i++) {
        const { target, options } = C.pickQualityOptions(quals, { rng: r });
        if (options.length !== size || !options.includes(target) || new Set(options).size !== options.length) badSize = true;
        asTarget[target]++;
        for (const q of options) { shown[q]++; if (q === target) right[q]++; else asDistractor[q]++; }
    }
    const name = level.replace(/^\d+:\s*/, '');
    check(`${name}: ${size} risposte diverse, quella giusta sempre fra loro`, !badSize);
    // Whatever is on screen, each answer must be the right one 1 time in `size`.
    const skew = quals.filter(q => Math.abs(right[q] / shown[q] - 1 / size) > 0.03);
    check(`${name}: nessuna risposta si indovina guardando le opzioni`, skew.length === 0,
        skew.map(q => `${C.qualityKey(q)} giusta ${(100 * right[q] / shown[q]).toFixed(0)}% delle volte che compare`).join(', '));
    if (quals.length > size) {
        const never = quals.filter(q => asDistractor[q] === 0);
        check(`${name}: ogni qualità compare anche come risposta sbagliata`, never.length === 0, never.map(C.qualityKey).join(', '));
    }
    const freq = quals.map(q => asTarget[q] / N);
    const lo = Math.min(...freq), hi = Math.max(...freq);
    check(`${name}: le qualità escono con frequenze simili (${(100 * lo).toFixed(0)}–${(100 * hi).toFixed(0)}%)`,
        lo >= 0.6 / quals.length && hi <= 1.4 / quals.length);
}
{
    // The classic confusion must actually be offered.
    const quals = C.qualitiesOf(C.LEVEL_POOLS_SINGLE['2: Seventh Chords']);
    const r = rng(42);
    let together = 0;
    for (let i = 0; i < 2000; i++) {
        const { options } = C.pickQualityOptions(quals, { rng: r });
        if (options.includes('m7b5') && options.includes('dim7')) together++;
    }
    check(`settime: m7♭5 e dim7 compaiono insieme (${(together / 20).toFixed(0)}% delle domande)`, together > 0);
    const forced = C.pickQualityOptions(quals, { forced: 'dim7', rng: rng(1) });
    check('Smart Practice può fissare la risposta giusta', forced.target === 'dim7' && forced.options.includes('dim7'));
    const junk = C.pickQualityOptions(quals, { forced: 'triad', rng: rng(1) });
    check('una qualità che non è nel livello viene ignorata', quals.includes(junk.target));
}

// ── 5. Smart Practice: local schedule and selection ─────────────────────
console.log('Smart Practice');
{
    const eng = new AE();
    localStorage.removeItem('cv_srs_v1');
    localStorage.removeItem('cv_adaptive_enabled');
    check('attiva se non è mai stata spenta (come mostra il menu)', eng.isEnabled === true);
    eng.isEnabled = false;
    check('spenta resta spenta', eng.isEnabled === false && localStorage.getItem('cv_adaptive_enabled') === 'false');
    eng.isEnabled = true;

    const T0 = 1_000_000_000_000;
    const single = { mode: 'single', qualities: ['maj7', 'm7', '7', 'm7b5', 'dim7'], roots: C.ROOTS, rootPinned: true };
    const always = () => 0.1; // the "practise the weakest" branch
    eng.recordResult({ mode: 'single', quality: 'dim7', root: 'D' }, 'Dm7b5', false, T0);
    eng.recordResult({ mode: 'single', quality: 'maj7', root: 'C' }, 'Cmaj7', true, T0);
    check('un errore non torna subito', eng.selectNextChallengeOverrides(single, { now: T0 + 10_000, rng: always }) === null);
    const later = eng.selectNextChallengeOverrides(single, { now: T0 + 100_000, rng: always });
    check('un errore torna più avanti nella stessa sessione', later && later.forceQuality === 'dim7', JSON.stringify(later));
    // Only the root D is weak here (no level quality is): pinned key → nothing, free key → D.
    const rootsOnly = { mode: 'single', qualities: ['maj7'], roots: C.ROOTS };
    check('con la tonalità scelta a mano non forza la fondamentale',
        eng.selectNextChallengeOverrides({ ...rootsOnly, rootPinned: true }, { now: T0 + 100_000, rng: always }) === null);
    const fr = eng.selectNextChallengeOverrides({ ...rootsOnly, rootPinned: false }, { now: T0 + 100_000, rng: always });
    check('con la tonalità libera ripropone la fondamentale sbagliata', fr && fr.forceRoot === 'D', JSON.stringify(fr));
    const otherLevel = { mode: 'single', qualities: ['', 'm', 'dim', 'aug'], roots: C.ROOTS, rootPinned: true };
    check('non forza qualità di un altro livello', eng.selectNextChallengeOverrides(otherLevel, { now: T0 + 100_000, rng: always }) === null);
    eng.recordResult({ mode: 'single', quality: 'dim7', root: 'D' }, 'Ddim7', true, T0 + 200_000);
    const st = JSON.parse(localStorage.getItem('cv_srs_v1'))['quality|dim7'];
    check('una risposta giusta dopo l\'errore lo rimanda a domani', st.due === T0 + 200_000 + 24 * 3600 * 1000, JSON.stringify(st));

    // Junk like the old cloud rows can never be forced.
    const s = JSON.parse(localStorage.getItem('cv_srs_v1'));
    s['quality|triad'] = { dim: 'quality', value: 'triad', n: 9, ok: 0, recent: '000000000', ease: 1.3, ivl: 0, due: 0 };
    s['root|Cmaj'] = { dim: 'root', value: 'Cmaj', n: 9, ok: 0, recent: '000000000', ease: 1.3, ivl: 0, due: 0 };
    localStorage.setItem('cv_srs_v1', JSON.stringify(s));
    const free = { mode: 'single', qualities: ['', 'm', 'dim', 'aug'], roots: C.ROOTS, rootPinned: false };
    const o = eng.selectNextChallengeOverrides(free, { now: T0 + 300_000, rng: always });
    check('valori non validi ("triad", "Cmaj") non vengono mai proposti', o === null, JSON.stringify(o));

    const prog = { mode: 'progression', progressions: C.getProgPool('Classical', '1: Cadences').map(C.templateLabel), roots: C.ROOTS, rootPinned: true };
    eng.recordResult({ mode: 'progression', progression: 'Deceptive V–vi', root: 'G', key: 'G' }, 'x', false, T0);
    const p = eng.selectNextChallengeOverrides(prog, { now: T0 + 100_000, rng: always });
    check('nelle progressioni ripropone la progressione sbagliata', p && p.forceProgression === 'Deceptive V–vi', JSON.stringify(p));
    eng.isEnabled = false;
    check('spenta non sceglie nulla', eng.selectNextChallengeOverrides(prog, { now: T0 + 100_000, rng: always }) === null);
}


// ── 6. Exercise types: every question is well formed ────────────────────
console.log('Esercizi');
{
    let bad = [];
    const chordConfigs = [
        ...Object.entries(C.LEVEL_POOLS_SINGLE).map(([lv, pool]) => [lv, { qualities: C.qualitiesOf(pool), size: 4 }]),
        ...CUR.PATHS.flatMap(pth => pth.units.filter(u => u.type === 'chord').map(u => [u.id, CUR.unitConfig(u)])),
    ];
    for (const [name, cfg] of chordConfigs) {
        for (const root of C.ROOTS) {
            const ch = X.chord.generate(cfg, { root, rng: rng(root.length + name.length) });
            const size = Math.min(cfg.size, cfg.qualities.length);
            if (ch.options.length !== size || !ch.options.includes(ch.answer)
                || ch.options.some(o => C.parseChord(o).root !== root)
                || ch.meta.root !== root || root + ch.meta.quality !== ch.answer
                || !X.chord.evaluate(ch, ch.answer) || X.chord.evaluate(ch, ch.options.find(o => o !== ch.answer))) bad.push(name + ' ' + root);
        }
    }
    check('accordi singoli: risposte giuste, stessa fondamentale, quante previste', bad.length === 0, bad.slice(0, 5).join(', '));

    bad = [];
    const borrowed = new Set();
    let checked = 0;
    for (const [style, lessons] of Object.entries(C.PROG_STYLES)) {
        for (const [level, pool] of Object.entries(lessons)) {
            for (const minor of style === 'Chitarra' ? [false, true] : [null]) {
                for (const root of C.ROOTS) {
                    for (let k = 0; k < 6; k++) {
                        const ch = X.progression.generate({ style, level, pool, minor }, { root, rng: rng(checked++) });
                        const n = ch.symbols.length;
                        const okShape = ch.options.length >= 2 && ch.options.includes(ch.answer)
                            && new Set(ch.options).size === ch.options.length
                            && ch.options.every(o => (o.split('\n')[1] || '').split(' - ').length === n);
                        if (!okShape) bad.push(`${style} ${level} ${root}`);
                        const levelLabels = pool.map(C.templateLabel);
                        for (const o of ch.options) if (!levelLabels.includes(o.split('\n')[0])) borrowed.add(`${style} · ${level}`);
                        if (ch.meta.progression !== C.templateLabel(ch.answer.split('\n')[0] + '|') || ch.keyContext.root !== ch.meta.root) bad.push('meta ' + style + ' ' + level);
                    }
                }
            }
        }
    }
    check(`progressioni: ${checked} domande ben formate (risposte con lo stesso numero di accordi)`, bad.length === 0, bad.slice(0, 5).join(', '));
    check('progressioni: le risposte sbagliate vengono sempre dallo stesso livello', borrowed.size === 0, [...borrowed].join(', '));

    // Each answer on screen equally likely to be right, Jazz included.
    const skewed = [];
    for (const [style, lessons] of Object.entries(C.PROG_STYLES)) {
        for (const [level, pool] of Object.entries(lessons)) {
            const shown = {}, right = {};
            const r = rng(level.length * 31 + style.length);
            for (let i = 0; i < 4000; i++) {
                const ch = X.progression.generate({ style, level, pool, minor: style === 'Chitarra' ? (i % 2 === 0) : null }, { root: 'C', rng: r });
                for (const o of ch.options) {
                    const l = o.split('\n')[0];
                    shown[l] = (shown[l] || 0) + 1;
                    if (o === ch.answer) right[l] = (right[l] || 0) + 1;
                }
            }
            for (const l of Object.keys(shown)) {
                const ratio = (right[l] || 0) / shown[l];
                if (Math.abs(ratio - 0.25) > 0.04) skewed.push(`${style} ${level}: ${l} ${(100 * ratio).toFixed(0)}%`);
            }
        }
    }
    check('progressioni: nessuna risposta si indovina guardando le opzioni', skewed.length === 0, skewed.slice(0, 6).join('; '));

    const jazz = Object.entries(C.PROG_STYLES.Jazz).map(([lv, pool]) => {
        const byLen = {};
        pool.forEach(t => { const n = t.split('|').length - 1; byLen[n] = (byLen[n] || 0) + 1; });
        return lv + ' ' + JSON.stringify(byLen);
    });
    check('Jazz: 4 progressioni da 3 e 4 da 4 accordi per livello',
        Object.values(C.PROG_STYLES.Jazz).every(pool => [3, 4].every(n => pool.filter(t => t.split('|').length - 1 === n).length === 4)), jazz.join('; '));
}

// ── 7. The path: steps, unlocking, progress ─────────────────────────────
console.log('Percorso a tappe');
{
    const ids = CUR.PATHS.flatMap(pth => pth.units.map(u => u.id));
    check('ogni tappa ha un nome unico', new Set(ids).size === ids.length);
    const broken = [];
    for (const pth of CUR.PATHS) for (const u of pth.units) {
        if (u.type === 'chord') {
            if (!u.qualities.length || u.qualities.some(q => !me.CHORD_SPELL[q])) broken.push(u.id);
        } else if (!(C.PROG_STYLES[u.style] && C.PROG_STYLES[u.style][u.level])) broken.push(u.id);
    }
    check('ogni tappa usa accordi e lezioni che esistono', broken.length === 0, broken.join(', '));
    const gradual = CUR.PATHS[0].units.filter(u => u.type === 'chord').map(u => u.qualities.length);
    check('si parte con 2 risposte e si sale per gradi', gradual[0] === 2 && gradual[1] === 3 && gradual[2] === 4);

    const reset = () => localStorage.removeItem('cv_path_v1');
    reset();
    check('all\'inizio è aperta solo la prima tappa',
        CUR.status('generale', 'g-mm') === 'open' && CUR.status('generale', 'g-dim') === 'locked' && CUR.currentUnitId('generale') === 'g-mm');
    check('una tappa chiusa non si può scegliere', CUR.setCurrentUnit('generale', 'g-dim') === false);
    let out;
    for (let i = 0; i < 19; i++) out = CUR.record('generale', 'g-mm', i % 2 ? 'M' : 'm', true);
    check('19 risposte giuste non bastano', !out.completedNow && CUR.status('generale', 'g-mm') === 'open');
    out = CUR.record('generale', 'g-mm', 'm', true);
    check('alla 20ª giusta la tappa è superata e si apre la successiva',
        out.completedNow && out.next && out.next.id === 'g-dim' && CUR.currentUnitId('generale') === 'g-dim'
        && CUR.status('generale', 'g-mm') === 'done' && CUR.status('generale', 'g-dim') === 'open');
    check('una tappa superata resta superata anche sbagliando dopo',
        (CUR.record('generale', 'g-mm', 'M', false), CUR.status('generale', 'g-mm') === 'done'));

    reset();
    for (let i = 0; i < 20; i++) CUR.record('generale', 'g-mm', 'M', true);
    check('non si supera sapendo un solo accordo (l\'altro mai chiesto)', CUR.status('generale', 'g-mm') === 'open');
    reset();
    // 17 right out of 20 = 85%: passes, with both items solid.
    for (let i = 0; i < 20; i++) CUR.record('generale', 'g-mm', i % 2 ? 'M' : 'm', !(i === 3 || i === 8 || i === 13));
    check('85% sulle ultime 20 (17 su 20) basta', CUR.status('generale', 'g-mm') === 'done');
    reset();
    for (let i = 0; i < 20; i++) CUR.record('generale', 'g-mm', i % 2 ? 'M' : 'm', !(i === 3 || i === 8 || i === 13 || i === 18));
    check('16 su 20 (80%) non basta', CUR.status('generale', 'g-mm') === 'open');
    reset();
    // One item solid, the other right only 6 times in its last 10 (60%): not passed.
    for (let i = 0; i < 10; i++) CUR.record('generale', 'g-mm', 'M', true);
    for (let i = 0; i < 10; i++) CUR.record('generale', 'g-mm', 'm', i >= 4);
    check('ogni elemento deve stare almeno al 70%', CUR.status('generale', 'g-mm') === 'open');
    reset();
    check('i percorsi sono indipendenti', CUR.currentUnitId('chitarra') === 'c-mm' && CUR.getPath('chitarra').guitar === true);
}

// ── 8. Suono a file: mixing, levels, and the engine's scores ────────────
// The file engine (AI_MEMORY.md §8) mixes in JavaScript what Tone.js used
// to play. Measured here on the mix itself: the pitch of every note, when
// it starts and stops, the levels the menus ask for, the limiter, clicks
// and earcons. Real mp3 samples need a browser to decode, so the samples
// here are sine waves AT THE PITCH THEIR FILE NAME SAYS: any slip between
// sample choice, file name and pitch shift shows up as a wrong pitch.
console.log('\n8. Suono a file');
{
    const SF = require(path.join(JS, 'suono-file.js'));
    const FA = require(path.join(JS, 'file_audio.js'));
    const A = SF.ATTESA, R = FA.FREQ;
    // Keep the float mix (after the limiter) next to the packed file.
    const daMix = SF.daMix;
    SF.daMix = (mix, f, o) => { const a = daMix(mix, f, o); a.mix = mix; return a; };

    const sine = (hz, sec, rate, amp = 1) => {
        const d = new Float32Array(Math.round(sec * rate));
        for (let i = 0; i < d.length; i++) d[i] = amp * Math.sin(2 * Math.PI * hz * i / rate);
        return d;
    };
    const hzOf = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const sampleOf = (midi, rate = R, sec = 6) => {
        const c = FA.conserva({ dati: sine(hzOf(midi), sec, rate), freq: rate });
        return { dati: c.dati, freq: c.freq, midi };
    };
    // Frequency from interpolated upward zero crossings between two times.
    const freqIn = (x, t0, t1) => {
        const a = Math.round(t0 * R), b = Math.round(t1 * R), cross = [];
        for (let i = a + 1; i < b; i++) if (x[i - 1] < 0 && x[i] >= 0) cross.push(i - 1 + x[i - 1] / (x[i - 1] - x[i]));
        return cross.length > 2 ? (cross.length - 1) * R / (cross[cross.length - 1] - cross[0]) : 0;
    };
    const cents = (f, ref) => 1200 * Math.log2(f / ref);
    const peakIn = (x, t0, t1) => { let p = 0; for (let i = Math.round(t0 * R); i < Math.min(x.length, Math.round(t1 * R)); i++) p = Math.max(p, Math.abs(x[i])); return p; };
    const rmsIn = (x, t0, t1) => { let s = 0, n = 0; for (let i = Math.round(t0 * R); i < Math.min(x.length, Math.round(t1 * R)); i++, n++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, n)); };
    const goertzel = (x, t0, t1, hz) => {
        const a = Math.round(t0 * R), b = Math.round(t1 * R), w = 2 * Math.PI * hz / R, k = 2 * Math.cos(w);
        let s1 = 0, s2 = 0;
        for (let i = a; i < b; i++) { const s = x[i] + k * s1 - s2; s2 = s1; s1 = s; }
        return Math.sqrt(s1 * s1 + s2 * s2 - k * s1 * s2) / (b - a);
    };
    const firstSound = (x, thr = 0.01) => { for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > thr) return i / R; return -1; };
    const note = (extra) => Object.assign({ tipo: 'nota', t: 0, dur: 1, gain: 0.5, midi: 69, campione: sampleOf(69) }, extra);

    // Pitch: shifted up, shifted down, and from a 44.1 kHz sample.
    let a = FA.rendi([note({ midi: 72 })]);
    check('nota spostata in su: Do5 a 523,25 Hz (entro 2 cent)', Math.abs(cents(freqIn(a.mix, A + 0.3, A + 0.9), hzOf(72))) < 2,
        freqIn(a.mix, A + 0.3, A + 0.9).toFixed(2) + ' Hz');
    a = FA.rendi([note({ midi: 67 })]);
    check('nota spostata in giù: Sol4 a 392 Hz (entro 2 cent)', Math.abs(cents(freqIn(a.mix, A + 0.3, A + 0.9), hzOf(67))) < 2);
    a = FA.rendi([note({ midi: 70, campione: sampleOf(69, 44100) })]);
    check('campione a 44,1 kHz: altezza giusta a 22,05 kHz', Math.abs(cents(freqIn(a.mix, A + 0.3, A + 0.9), hzOf(70))) < 2);

    // Timing and envelope, without reverb so the note's own edges show.
    a = FA.rendi([note({ t: 0.5, dur: 0.6 })], { riverbero: false });
    const on = firstSound(a.mix);
    check('la nota parte all\'istante giusto (entro 3 ms)', Math.abs(on - (A + 0.5)) < 0.003, (on * 1000).toFixed(1) + ' ms');
    const hold = peakIn(a.mix, A + 0.7, A + 1.0);
    check('livello della nota = guadagno chiesto (0,5)', Math.abs(hold - 0.5) < 0.02, hold.toFixed(3));
    check('rilascio come Tone (0,1 s): dopo è silenzio',
        peakIn(a.mix, A + 1.1 + 0.11, A + 1.5) < 0.005 && peakIn(a.mix, A + 1.1, A + 1.12) > 0.1,
        peakIn(a.mix, A + 1.21, A + 1.5).toFixed(4));
    a = FA.rendi([note({ t: 0.5, dur: 0.6 })]);
    check('col riverbero la nota lascia una coda', rmsIn(a.mix, A + 1.25, A + 1.6) > 0.003, rmsIn(a.mix, A + 1.25, A + 1.6).toFixed(4));
    const dry = rmsIn(FA.rendi([note({ t: 0.5, dur: 0.6 })], { riverbero: false }).mix, A + 0.8, A + 1.0);
    const wet = rmsIn(a.mix, A + 0.8, A + 1.0);
    check('col riverbero il livello resta quello di Tone (entro 1,5 dB)', Math.abs(20 * Math.log10(wet / dry)) < 1.5,
        (20 * Math.log10(wet / dry)).toFixed(2) + ' dB');

    // Volume menu (Low 0.45 / High 1.00) scales the mix, and the limiter keeps it under full scale.
    const lo = rmsIn(FA.rendi([note({ gain: 0.45 * 0.6 })]).mix, A + 0.3, A + 0.9);
    const hi = rmsIn(FA.rendi([note({ gain: 1.0 * 0.6 })]).mix, A + 0.3, A + 0.9);
    check('volume Low/High: rapporto 0,45 (entro 2%)', Math.abs(lo / hi - 0.45) < 0.009, (lo / hi).toFixed(3));
    const loud = FA.rendi([48, 55, 60, 64, 67, 72, 76].map(m => note({ midi: m, gain: 1.0, campione: sampleOf(m) })));
    check('sette voci a tutto volume: mai oltre il fondo scala', loud.picco <= 1 && loud.limitati > 0,
        'picco ' + loud.picco.toFixed(3) + ', ' + loud.limitati + ' campioni limitati');
    const quiet = FA.rendi([note({ gain: 0.3 })]);
    check('sotto 0,8 il limitatore non tocca niente', quiet.limitati === 0);

    // Clicks and earcons: frequencies and levels of the old oscillators.
    a = FA.rendi([FA.TONI.clic(0, 0.015)]);
    check('clic: 1000 Hz, parte a 0,3', goertzel(a.mix, A, A + 0.012, 1000) > 5 * goertzel(a.mix, A, A + 0.012, 1500)
        && Math.abs(peakIn(a.mix, A, A + 0.002) - 0.3) < 0.03);
    a = FA.rendi(FA.TONI.giusto());
    check('suono "giusto": Do5 e poi Mi5', goertzel(a.mix, A + 0.06, A + 0.2, 523.25) > 0.01 && goertzel(a.mix, A + 0.06, A + 0.2, 659.25) > 0.01
        && goertzel(a.mix, A, A + 0.045, 659.25) < 0.2 * goertzel(a.mix, A, A + 0.045, 523.25));
    a = FA.rendi(FA.TONI.sbagliato());
    check('suono "sbagliato": dente di sega a 200 e 212 Hz, senza saturare',
        goertzel(a.mix, A, A + 0.2, 200) > 0.01 && goertzel(a.mix, A, A + 0.2, 212) > 0.01 && a.picco <= 0.8);

    // The file itself.
    const Blob0 = global.Blob; global.Blob = undefined;           // makes daMix hand back the bytes
    const w = FA.rendi([note({})]); global.Blob = Blob0;
    const dv = new DataView(w.bytes.buffer);
    const tag = (o) => String.fromCharCode(w.bytes[o], w.bytes[o + 1], w.bytes[o + 2], w.bytes[o + 3]);
    check('file WAV valido: mono, 16 bit, 22050 Hz', tag(0) === 'RIFF' && tag(8) === 'WAVE' && dv.getUint16(22, true) === 1
        && dv.getUint32(24, true) === 22050 && dv.getUint16(34, true) === 16 && dv.getUint32(40, true) === w.mix.length * 2);

    // Sample store: queue order, failures, truncation.
    const order = [];
    const store = new FA.Campioni({
        carica: (u) => { order.push(u); return Promise.resolve(u); },
        decodifica: (u) => u === 'rotto' ? Promise.reject(new Error('non decodificabile')) : Promise.resolve({ dati: sine(440, 6, R), freq: R })
    });
    store.riscalda(['b1', 'b2', 'b3', 'b4']);
    const asked = store.richiedi(['p1', 'rotto']);
    const cut = FA.conserva({ dati: sine(440, 6, R), freq: R });

    // ── The engine itself: what each button's score turns into ──────────
    const noop = () => {};
    const els = { volume_menu: { value: '0.70' } };
    global.document = { addEventListener: noop, getElementById: (id) => els[id] || null, visibilityState: 'visible' };
    window.addEventListener = noop;
    window.dispatchEvent = noop;
    global.CustomEvent = function (t, o) { this.type = t; this.detail = o && o.detail; };
    window.SuonoFile = SF;
    const played = [];
    window.CVFileAudio = Object.assign({}, FA, {
        Uscita: function (name) {
            this.name = name; this.sbloccato = true;
            this.sblocca = (f) => f && f(true); this.prepara = noop; this.stato = () => 'fermo';
            this.suona = (audio, cues) => { this._a = audio; played.push({ name, audio, cues: cues || [] }); };
            this.ferma = noop; this.attuale = () => this._a;
            this.cambiaLettore = (l) => { this.lettore = l; };
        },
        Campioni: function () {
            const cache = {};
            this.decoder = 'prova';
            this.pronto = (u) => !(window.__lenti && window.__lenti[u]);
            this.richiedi = () => window.__lenti ? new Promise(() => {}) : Promise.resolve(); this.riscalda = noop;
            this.conteggio = () => ({ pronti: 0, falliti: 0, inCoda: 0, mb: 0 });
            // a sine at the pitch the FILE NAME says ('Fs2.mp3' → F#2)
            this.get = (url) => {
                if (window.__lenti && window.__lenti[url]) return null;
                if (!cache[url]) {
                    const m = /([A-G])(s?)(-?\d)\.mp3$/.exec(url);
                    const midi = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0) + (+m[3] + 1) * 12;
                    const c = FA.conserva({ dati: sine(hzOf(midi), 6, R), freq: R });
                    cache[url] = { dati: c.dati, freq: c.freq };
                }
                return cache[url];
            };
        }
    });
    const log0 = console.log; console.log = noop;
    eval(fs.readFileSync(path.join(JS, 'audio_engine.js'), 'utf8'));
    const eng = window.audioEngine;
    eng.logEvent = (m) => { eng._log.push(m); if (eng._log.length > 50) eng._log.shift(); };   // quiet
    eng.unlockAndLoad();
    clearTimeout(eng._fileWarmTimer);
    console.log = log0;
    window._playbackSessionId = 0;
    const lights = [];
    window.gui = { highlight: (v, f, ms, c) => lights.push({ v, f, ms, c }) };

    check('motore a file scelto nel browser, pronto dopo START', eng.fileMode && eng.ready && eng.ctx.state === 'running');

    // Every sample of every preset instrument, played at its own and at the
    // neighbouring pitches: the note heard must be the note asked.
    let worst = 0, worstWhat = '', notes = 0;
    const insts = [...new Set([].concat(...Object.values(eng.PRESETS)))];
    insts.forEach(inst => {
        eng.channels[0] = inst;
        const ms = Object.keys(eng.INSTRUMENT_MAPS[inst]).map(n => eng._noteNameToMidi(n));
        const lo = Math.max(28, Math.min(...ms) - 2), hi = Math.min(96, Math.max(...ms) + 2);
        for (let m = lo; m <= hi; m += 1) {
            played.length = 0;
            eng.playScore([{ t: 0, note: { voiceIdx: 0, frequency: hzOf(m) }, dur: 0.8, chordIdx: 0 }], { output: 'tocco' });
            const f = freqIn(played[0].audio.mix, A + 0.25, A + 0.75), c = Math.abs(cents(f, hzOf(m)));
            notes++;
            if (c > worst) { worst = c; worstWhat = inst + ' midi ' + m + ': ' + f.toFixed(2) + ' Hz'; }
        }
    });
    check('ogni strumento, ogni nota: suona l\'altezza scritta (' + notes + ' note, entro 3 cent)', worst < 3, worstWhat);
    eng.applyPreset('Clear Mix');

    // PLAY: one file per question, 30 ms stagger, highlights like Tone's (dur × 800 ms).
    const chordA = [{ voiceIdx: 0, frequency: hzOf(48) }, { voiceIdx: 1, frequency: hzOf(55) }, { voiceIdx: 2, frequency: hzOf(64) }, { voiceIdx: 3, frequency: hzOf(67) }];
    const chordB = chordA.map(n => ({ voiceIdx: n.voiceIdx, frequency: n.frequency * Math.pow(2, 5 / 12) }));
    played.length = 0;
    const realRendi = window.CVFileAudio.rendi;
    let lastEvents = null;
    window.CVFileAudio.rendi = (ev, o) => { lastEvents = ev; return realRendi(ev, o); };
    eng.playScore([{ t: 0, chord: chordA, dur: 1.28, chordIdx: 0 }, { t: 1.56, chord: chordB, dur: 1.28, chordIdx: 1 }]);
    const notesOn = lastEvents.filter(e => e.tipo === 'nota').map(e => e.t);
    check('PLAY: un solo file per tutta la domanda', played.length === 1 && played[0].name === 'musica' && notesOn.length === 8);
    check('PLAY: voci sfalsate di 30 ms dal basso, secondo accordo dopo un tempo',
        JSON.stringify(notesOn.map(t => Math.round(t * 1000))) === JSON.stringify([0, 30, 60, 90, 1560, 1590, 1620, 1650]));
    lights.length = 0;
    played[0].cues.forEach(c => c.fn());
    check('PLAY: ogni voce si illumina sul pentagramma per dur × 800 ms',
        lights.length === 8 && lights.every(l => Math.abs(l.ms - 1024) < 1) && lights[4].c === 1);
    const g = (vol) => {
        els.volume_menu.value = String(vol); played.length = 0;
        eng.playScore([{ t: 0, chord: chordA, dur: 1, chordIdx: 0 }]);
        return lastEvents.filter(e => e.tipo === 'nota').map(e => e.gain);
    };
    const gLo = g(0.45), gHi = g(1.0);
    check('menu Volume: guadagni proporzionali (0,45 / 1,00)', gLo.every((x, i) => Math.abs(x / gHi[i] - 0.45) < 1e-9));
    check('guadagno di voce come Tone: volume × bilanciamento × strumento × mixer',
        Math.abs(gHi[2] - 1.0 * eng._channelGain(2)) < 1e-9 && Math.abs(gHi[0] - eng._channelGain(0)) < 1e-9);
    els.volume_menu.value = '0.70';

    // Blend step: the target at full level, a silent voice is not mixed at all, no stagger.
    played.length = 0;
    eng.playScore([{ t: 0, click: 0.015 }, { t: 0.78, click: 0.015 }, { t: 1.56, chord: chordA, volumeMap: { 0: 0, 1: 0, 2: 1, 3: 0.25 }, dur: 1.28, chordIdx: 0 }]);
    const nb = lastEvents.filter(e => e.tipo === 'nota');
    check('sfumatura: voci a zero escluse, voce scelta piena, niente sfalsamento',
        nb.length === 2 && nb.every(e => Math.abs(e.t - 1.56) < 1e-9) && Math.abs(nb[0].gain - 0.7 * eng._channelGain(2)) < 1e-9
        && Math.abs(nb[1].gain - 0.7 * eng._channelGain(3) * 0.25) < 1e-9);
    check('sfumatura: i due clic nello stesso file, a mezzo tempo', lastEvents.filter(e => e.tipo === 'tono').map(e => e.t).join() === '0,0.78');

    // Staff tap and earcons go to their own elements, so they never cut the music.
    played.length = 0;
    eng.playPitch(2, hzOf(64), 1.0, 0);
    eng.playEarcon(true); eng.playEarcon(false); eng.playEarcon(true);
    check('tocco sul pentagramma e suoni di risposta: elementi propri',
        played.map(p => p.name).join() === 'tocco,segnali,segnali,segnali' && played[1].audio === played[3].audio && played[1].audio.tieni);
    check('stato leggibile nel riquadro dei problemi', /engine=File/.test(eng.getAudioStatus()) && /decoder=prova/.test(eng.getAudioStatus()));
    window.CVFileAudio.rendi = realRendi;

    // Results of the asynchronous store checks above.
    global.__fileAudioPending = asked.then(() => {
        check('campioni: la richiesta di PLAY passa davanti al caricamento di fondo',
            order.indexOf('p1') < order.indexOf('b3') && order.indexOf('rotto') < order.indexOf('b3'), order.join(' '));
        check('campione non decodificabile: segnato, e la nota userà il suono sintetico',
            store.pronto('rotto') && store.get('rotto') === null && store.conteggio().falliti === 1);
        check('campioni tagliati a 4,3 s con la fine sfumata',
            cut.dati.length === Math.round(4.3 * R) && Math.abs(cut.dati[cut.dati.length - 1]) < 400);
        // A note with no decoded sample still sounds, with the synthetic voice.
        const s = FA.rendi([{ tipo: 'nota', t: 0, dur: 0.8, gain: 0.5, midi: 69, campione: null, prog: 71 }]);
        check('nota senza campione: suona lo stesso (voce sintetica), all\'altezza giusta',
            s.sintetiche === 1 && Math.abs(cents(freqIn(s.mix, A + 0.3, A + 0.7), 440)) < 5);
    }).then(() => stradeDiRiserva(eng, played, chordA, noop));
}

// ── 9. Suono fermo: accorgersene e cambiare strada ───────────────────────
// iOS 26, app aperta dalla schermata Home dopo una chiusura: play() dice di
// sì ma il file non va avanti (niente suono, niente note illuminate). Qui:
// il lettore Web Audio e la sonda su un contesto finto il cui orologio corre
// o resta fermo; il magazzino dei campioni con decodifiche e download che
// non rispondono; il motore che, dopo un silenzio, prova le altre strade.
function stradeDiRiserva(eng, played, chordA, noop) {
    console.log('\n9. Suono fermo e strade di riserva');
    const FA = require(path.join(JS, 'file_audio.js'));
    const aspetta = (ms) => new Promise(r => setTimeout(r, ms));
    function Ctx(corre) {
        const t0 = Date.now();
        this.state = corre ? 'running' : 'suspended'; this.sampleRate = 44100; this.destination = {};
        Object.defineProperty(this, 'currentTime', { configurable: true, get: () => corre ? (Date.now() - t0) / 1000 : 0 });
        this.sources = [];
        this.createBuffer = (ch, n, fr) => { const d = new Float32Array(n); return { length: n, sampleRate: fr, getChannelData: () => d, copyToChannel: (x) => d.set(x) }; };
        this.createBufferSource = () => { const src = { connect: noop, disconnect: noop, stop: noop, start: (w) => { src.at = w; } }; this.sources.push(src); return src; };
        this.resume = () => Promise.resolve(); this.addEventListener = noop;
    }
    const audio = FA.rendi([{ tipo: 'nota', t: 0, dur: 0.3, gain: 0.5, midi: 69, campione: null, prog: 0 }]);
    const lavori = [];

    // Web Audio road: same samples, same rate; finishes on 'ended'; a stuck clock is reported.
    const c1 = new Ctx(true), wa = new FA.LettoreWA(c1), esiti1 = [];
    let partito = false;
    wa.suona(audio, { inizio: () => { partito = true; }, fine: (e) => esiti1.push(e) });
    const buf = c1.sources[0].buffer;
    check('strada Web Audio: stesso mix, stessa frequenza', buf.sampleRate === audio.freq && buf.length === audio.mix.length
        && buf.getChannelData(0)[Math.round((audio.attesa + 0.1) * audio.freq)] === audio.mix[Math.round((audio.attesa + 0.1) * audio.freq)]);
    lavori.push(aspetta(120).then(() => {
        c1.sources[0].onended();
        check('strada Web Audio: parte col suo orologio e finisce con "ended"', partito && esiti1.join() === 'finito' && wa.stato() === 'fermo');
    }));
    const c2 = new Ctx(false), wa2 = new FA.LettoreWA(c2), esiti2 = [];
    wa2.suona(audio, { fine: (e) => esiti2.push(e) });
    lavori.push(aspetta(1700).then(() => check('strada Web Audio: orologio fermo → "bloccato" in 1,5 s', esiti2.join() === 'bloccato')));
    const sonde = [];
    FA.sondaWA(new Ctx(true), (ok) => sonde.push('corre:' + ok));
    FA.sondaWA(new Ctx(false), (ok, why) => sonde.push('fermo:' + ok + ' ' + why));
    lavori.push(aspetta(1000).then(() => check('sonda Web Audio: sì se l\'orologio corre, no se è fermo',
        sonde.sort().join('|') === 'corre:true|fermo:false suspended, clock +0.00 s', sonde.join('|'))));
    // iOS 26 Home Screen app: resume() refused with InvalidStateError; suspend() then resume() brings it back.
    const ctxRifiuta = new Ctx(false);
    let tentativi = 0, partenza = 0;
    Object.defineProperty(ctxRifiuta, 'currentTime', { get: () => partenza ? (Date.now() - partenza) / 1000 : 0 });
    ctxRifiuta.resume = () => ++tentativi === 1
        ? Promise.reject({ name: 'InvalidStateError' })
        : (ctxRifiuta.state = 'running', partenza = Date.now(), Promise.resolve());
    ctxRifiuta.suspend = () => Promise.resolve();
    const sonde2 = [];
    FA.sondaWA(ctxRifiuta, (ok, why) => sonde2.push(ok + ' ' + why));
    lavori.push(aspetta(1000).then(() => check('sonda Web Audio: "resume" rifiutato → suspend e resume, e se riparte va bene',
        sonde2.join() === 'true resume refused InvalidStateError, suspend+resume ok' && tentativi === 2, sonde2.join())));

    // Sample store: two decodes that never answer stop the decoder; a download that hangs is dropped.
    const righe = [];
    const st = new FA.Campioni({ carica: (u) => Promise.resolve(u), decodifica: () => Promise.reject(new Error('decode timeout')), registro: (m) => righe.push(m) });
    lavori.push(st.richiedi(['a', 'b', 'c']).then(() => check('decodifica ferma due volte: il resto passa subito al suono sintetico',
        st.conteggio().decoderFermo && st.conteggio().falliti === 3 && righe.some(r => /c NON decodificato: decoder stuck/.test(r)), righe.join(' / '))));
    const righe2 = [];
    const st2 = new FA.Campioni({ carica: (u) => u === 'lento' ? new Promise(() => {}) : Promise.resolve(u),
        decodifica: () => Promise.resolve({ dati: new Float32Array(10), freq: 22050 }), attesaRete: 60, registro: (m) => righe2.push(m) });
    lavori.push(st2.richiedi(['lento', 'ok']).then(() => check('download che non risponde: lasciato dopo il tempo massimo',
        st2.pronto('lento') && !st2.get('lento') && !!st2.get('ok') && righe2.some(r => /download timeout/.test(r)), righe2.join(' / '))));

    // The engine: after a silent play, the next tap probes the other roads and plays on the one that runs.
    const eventi = [];
    window.dispatchEvent = (e) => eventi.push(e.type);
    const fresh = [], ctxs = [];
    let elementoVa = false, webAudioVa = true, rifiuta = false;
    window.SuonoFile = Object.assign({}, window.SuonoFile, {
        Lettore: function () {
            fresh.push(this);
            this.sblocca = noop; this.togli = () => { this.tolto = true; };
            this.sonda = (f) => setTimeout(() => f(elementoVa, elementoVa ? '' : (rifiuta ? 'rifiutato NotAllowedError' : 'clock stuck at 0.00 s')), 5);
        }
    });
    window.AudioContext = function () { ctxs.push(this); this.close = () => { this.chiuso = true; return Promise.resolve(); }; };
    window.CVFileAudio.sondaWA = (ctx, f) => setTimeout(() => f(webAudioVa, webAudioVa ? '' : 'suspended, clock +0.00 s'), 5);
    window.CVFileAudio.LettoreWA = function (ctx) { this.ctx = ctx; this.wa = true; };
    const score = [{ t: 0, chord: chordA, dur: 1, chordIdx: 0 }];
    const musica = () => eng._file.uscite.musica;
    const tipi = [];
    navigator.audioSession = { set type(v) { tipi.push(v); }, get type() { return tipi[tipi.length - 1] || 'auto'; } };
    const detti = () => eng._log.filter(l => /told:/.test(l));

    eng._fileOutcome('musica', 'bloccato', {});
    check('silenzio rilevato: segnato, e il prossimo tocco cambierà strada', eng._fileBroken && /clock stuck/.test(eng.lastAudioError));
    played.length = 0;
    eng.playScore(score);
    check('tocco dopo il silenzio: prima la prova delle strade, niente musica alla cieca', played.length === 0 && fresh.length === 3 && ctxs.length === 1);
    lavori.push(aspetta(40).then(() => {
        check('elemento nuovo fermo, Web Audio va: la musica parte su Web Audio',
            played.length === 1 && musica().lettore.wa && musica().lettore.ctx === ctxs[0] && !ctxs[0].chiuso
            && fresh.every(f => f.tolto) && /^webaudio, session playback$/.test(eng._fileVia) && !eng._fileBroken
            && /via=webaudio/.test(eng.getAudioStatus()) && tipi.join() === 'playback');
        // Silent again, and now nothing runs: first the other sound mode, then the message.
        eng._fileOutcome('musica', 'bloccato', {});
        webAudioVa = false; played.length = 0; eventi.length = 0;
        eng.playScore(score);
        return aspetta(40);
    }).then(() => {
        check('nessuna strada va col modo normale: niente allarme, "provo in un altro modo"',
            played.length === 0 && eventi.length === 0 && /Ancora niente.*\(2 di 2\)/.test(detti().pop()) && ctxs[1].chiuso);
        eng.playScore(score);
        return aspetta(40);
    }).then(() => {
        check('nemmeno col modo "ambient": messaggio chiaro, niente musica, contesti chiusi',
            played.length === 0 && eventi.join() === 'cv-audio-trouble' && /file-muted/.test(eng.lastAudioError)
            && ctxs[2].chiuso && ctxs[0].chiuso && tipi.join() === 'playback,playback,ambient', tipi.join());
        // Next tap, a fresh element runs: it takes over.
        elementoVa = true; played.length = 0;
        eng.playScore(score);
        return aspetta(40);
    }).then(() => {
        const n = fresh.length;
        check('elemento nuovo che va: preferito, Web Audio chiuso, si riparte dal modo normale',
            played.length === 1 && musica().lettore === fresh[n - 3] && !fresh[n - 3].tolto && ctxs[3].chiuso
            && eng._fileVia === 'element (fresh), session playback' && tipi[tipi.length - 1] === 'playback');
        // Stopped while the probe runs (Next question): nothing plays afterwards.
        eng._fileOutcome('musica', 'bloccato', {});
        played.length = 0;
        const h = eng.playScore(score);
        h.stop();
        return aspetta(40);
    }).then(() => {
        check('fermato durante la prova: dopo non suona nulla', played.length === 0);
        // The browser refuses the new players (no tap): ask for a tap, no alarm about iOS.
        eng._fileOutcome('musica', 'bloccato', {});
        elementoVa = false; webAudioVa = false; rifiuta = true; eventi.length = 0; played.length = 0;
        eng.playScore(score);
        return aspetta(40);
    }).then(() => {
        check('prova rifiutata (nessun tocco): chiede un tocco, nessun allarme',
            played.length === 0 && eventi.length === 0 && !eng._fileProbeFailed && eng._fileBroken
            && eng._log.some(l => /told: Tocca ▶ PLAY per ascoltare/.test(l)));
        elementoVa = true; rifiuta = false;
        // Samples that never arrive: play anyway after the wait, with the built-in sound for them.
        window.__lenti = {};
        eng._fileUrls(chordA).forEach(u => { window.__lenti[u] = true; });
        eng.fileSampleWait = 50;
        played.length = 0;
        eng.playScore(score);
        const subito = played.length;
        return aspetta(120).then(() => {
            check('campioni che non arrivano: dopo l\'attesa massima suona lo stesso (voce sintetica)',
                subito === 0 && played.length === 1 && played[0].audio.sintetiche === 4);
            window.__lenti = null;
        });
    }));
    return Promise.all(lavori);
}

Promise.resolve(global.__fileAudioPending).then(() => {
    console.log(`\n${passed} superati, ${failed} falliti`);
    process.exit(failed ? 1 : 0);
});
