// ClearVoicing tests: theory, question generation, Smart Practice and the path.
// Plain Node, no dependencies:   node WebVersion/tests/run.js
// With Playwright installed it also opens the app in a browser, with a fake
// audio engine (to skip that part: node WebVersion/tests/run.js --senza-browser).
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
require(path.join(JS, 'exercises', 'voice.js'));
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
        } else if (u.type === 'voice') {
            // Every pair one voice apart, and all with the same number of voices.
            if (!u.pairs.length || u.pairs.some(([a, b]) => !X.voice.difference(a, b))
                || new Set(u.pairs.flat().map(q => me.CHORD_SPELL[q].length)).size !== 1
                || (u.size && (u.size < 2 || u.size > me.CHORD_SPELL[u.pairs[0][0]].length))) broken.push(u.id);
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

    // The criterion of a step, on the path without timbre ladder (guitar).
    let out;
    for (let i = 0; i < 19; i++) out = CUR.record('chitarra', 'c-mm', i % 2 ? 'M' : 'm', true);
    check('19 risposte giuste non bastano', !out.completedNow && CUR.status('chitarra', 'c-mm') === 'open');
    out = CUR.record('chitarra', 'c-mm', 'm', true);
    check('alla 20ª giusta la tappa è superata e si apre la successiva',
        out.completedNow && out.next && out.next.id === 'c-2' && CUR.currentUnitId('chitarra') === 'c-2'
        && CUR.status('chitarra', 'c-mm') === 'done' && CUR.status('chitarra', 'c-2') === 'open');
    check('una tappa superata resta superata anche sbagliando dopo',
        (CUR.record('chitarra', 'c-mm', 'M', false), CUR.status('chitarra', 'c-mm') === 'done'));
    check('senza scala dei timbri non ci sono gradini', CUR.ladderOf('c-mm') === null && out.rungPassed === null && CUR.stats('c-mm').rungs === 1);

    reset();
    for (let i = 0; i < 20; i++) CUR.record('chitarra', 'c-mm', 'M', true);
    check('non si supera sapendo un solo accordo (l\'altro mai chiesto)', CUR.status('chitarra', 'c-mm') === 'open');
    reset();
    // 17 right out of 20 = 85%: passes, with both items solid.
    for (let i = 0; i < 20; i++) CUR.record('chitarra', 'c-mm', i % 2 ? 'M' : 'm', !(i === 3 || i === 8 || i === 13));
    check('85% sulle ultime 20 (17 su 20) basta', CUR.status('chitarra', 'c-mm') === 'done');
    reset();
    for (let i = 0; i < 20; i++) CUR.record('chitarra', 'c-mm', i % 2 ? 'M' : 'm', !(i === 3 || i === 8 || i === 13 || i === 18));
    check('16 su 20 (80%) non basta', CUR.status('chitarra', 'c-mm') === 'open');
    reset();
    // One item solid, the other right only 6 times in its last 10 (60%): not passed.
    for (let i = 0; i < 10; i++) CUR.record('chitarra', 'c-mm', 'M', true);
    for (let i = 0; i < 10; i++) CUR.record('chitarra', 'c-mm', 'm', i >= 4);
    check('ogni elemento deve stare almeno al 70%', CUR.status('chitarra', 'c-mm') === 'open');
    reset();
    check('i percorsi sono indipendenti', CUR.currentUnitId('chitarra') === 'c-mm' && CUR.getPath('chitarra').guitar === true);
}

// ── 7b. The timbre ladder: three rungs inside every step ────────────────
console.log('Scala dei timbri');
{
    const reset = () => localStorage.removeItem('cv_path_v1');
    const src = fs.readFileSync(path.join(JS, 'audio_engine.js'), 'utf8');
    const presets = eval('(' + src.match(/this\.PRESETS = (\{[\s\S]*?\n {8}\});/)[1] + ')');
    const L = CUR.LADDER;
    check('i gradini usano timbri che il motore ha', L.length === 3 && L.every(r => Array.isArray(presets[r.preset])), L.map(r => r.preset).join(', '));
    // The slots that actually sound: bass 0, upper voices 3, 4, 5, 6.
    const upper = (name) => [3, 4, 5, 6].map(i => presets[name][i]);
    check('dai timbri separati a uno solo: 4 strumenti, poi 1 con il basso a parte, poi 1 per tutti',
        new Set(upper(L[0].preset)).size === 4
        && new Set(upper(L[1].preset)).size === 1 && presets[L[1].preset][0] !== presets[L[1].preset][3]
        && new Set(upper(L[2].preset)).size === 1 && presets[L[2].preset][0] === presets[L[2].preset][3]);
    check('Generale e Voci hanno la scala, Chitarra no',
        !!CUR.ladderOf('g-mm') && !!CUR.ladderOf('v-tri') && CUR.ladderOf('c-mm') === null);

    reset();
    check('si parte dal primo gradino', CUR.currentRung('g-mm') === 0 && CUR.stats('g-mm').window === 10 && CUR.stats('g-mm').rungs === 3);
    let out;
    for (let i = 0; i < 9; i++) out = CUR.record('generale', 'g-mm', i % 2 ? 'M' : 'm', true);
    check('9 risposte non bastano a lasciare un gradino', out.rungPassed === null && CUR.currentRung('g-mm') === 0);
    out = CUR.record('generale', 'g-mm', 'M', true);
    check('con 10 giuste il primo gradino è superato e si passa al secondo',
        out.rungPassed === 0 && out.rung === 1 && !out.completedNow && CUR.currentRung('g-mm') === 1 && CUR.status('generale', 'g-mm') === 'open');
    check('sul gradino nuovo il conto riparte da zero', CUR.stats('g-mm').answered === 0 && CUR.stats('g-mm').passed.join() === 'true,false,false');
    // 8 right out of 10 is enough on a rung before the last; 7 is not.
    for (let i = 0; i < 10; i++) out = CUR.record('generale', 'g-mm', i % 2 ? 'M' : 'm', i >= 3);
    check('7 su 10 non basta', out.rungPassed === null && CUR.currentRung('g-mm') === 1);
    out = CUR.record('generale', 'g-mm', 'M', true);     // the window slides: now 8 of the last 10
    check('8 sulle ultime 10 basta', out.rungPassed === 1 && out.rung === 2 && CUR.status('generale', 'g-mm') === 'open');
    for (let i = 0; i < 19; i++) out = CUR.record('generale', 'g-mm', i % 2 ? 'M' : 'm', true);
    check('sull\'ultimo gradino vale il criterio pieno: 19 non bastano', !out.completedNow && CUR.stats('g-mm').window === 20 && CUR.stats('g-mm').last);
    out = CUR.record('generale', 'g-mm', 'm', true);
    check('la tappa si supera sull\'ultimo gradino, e si apre la successiva',
        out.completedNow && out.rungPassed === 2 && out.next.id === 'g-dim' && CUR.status('generale', 'g-mm') === 'done'
        && CUR.currentUnitId('generale') === 'g-dim' && CUR.currentRung('g-dim') === 0);

    reset();
    check('ogni gradino si può scegliere subito', CUR.setRung('g-mm', 2) === true && CUR.currentRung('g-mm') === 2 && CUR.setRung('g-mm', 3) === false && CUR.setRung('c-mm', 1) === false);
    for (let i = 0; i < 20; i++) out = CUR.record('generale', 'g-mm', i % 2 ? 'M' : 'm', true);
    check('chi va dritto all\'ultimo gradino supera la tappa con 20 risposte', out.completedNow && CUR.status('generale', 'g-mm') === 'done');

    reset();
    for (let i = 0; i < 20; i++) out = CUR.record('generale', 'g-mm', i % 2 ? 'M' : 'm', true, 0);
    check('con i soli timbri separati la tappa non si supera', CUR.status('generale', 'g-mm') === 'open' && !CUR.stats('g-mm').done);
    check('una risposta va al gradino su cui è stata chiesta', CUR.stats('g-mm', undefined, 0).answered === 10 && CUR.stats('g-mm', undefined, 1).answered === 0);

    // What was stored before the ladder existed stays valid.
    reset();
    localStorage.setItem('cv_path_v1', JSON.stringify({ path: 'generale', current: { generale: 'g-dim' },
        units: { 'g-mm': { recent: '1'.repeat(20), items: { M: '1111111111', m: '1111111111' }, done: true, doneAt: 1 },
                 'g-dim': { recent: '1101111111', items: { M: '1111', m: '011', dim: '111' } } } }));
    check('una tappa superata prima della scala resta superata', CUR.status('generale', 'g-mm') === 'done' && CUR.status('generale', 'g-dim') === 'open');
    check('le risposte già date valgono per il primo gradino', CUR.currentRung('g-dim') === 0 && CUR.stats('g-dim').answered === 10 && CUR.stats('g-dim').accuracy === 0.9);
    out = CUR.record('generale', 'g-dim', 'dim', true);
    check('e portano al secondo gradino alla prossima risposta giusta', out.rungPassed === 0 && out.rung === 1);
    reset();
}

// ── 8. Listening first: what counts as an answer by ear ─────────────────
console.log('Ascolto al buio');
{
    const ch = X.chord.generate({ qualities: ['', 'm'], size: 2 }, { root: 'A', rng: rng(5) });
    check('una domanda nasce con le note nascoste', ch.notesVisible === false && ch.aided === false);
    check('una risposta a orecchio conta', X.counts(ch) === true);
    ch.aided = true;
    check('una risposta data con le note in vista non conta', X.counts(ch) === false);
    check('ogni domanda dice che cosa chiede', ch.prompt === 'Maggiore o minore?'
        && X.chord.generate({ qualities: ['maj7', '7', 'm7'], size: 3 }, { root: 'C', rng: rng(1) }).prompt === 'Che accordo è?'
        && X.progression.generate({ style: 'Pop', pool: C.getProgPool('Pop', '1: Three-Chord'), minor: null }, { root: 'C', rng: rng(1) }).prompt === 'Che progressione è?');
}

// ── 9. "Which voice changes?": two chords, one voice apart ──────────────
console.log('Quale voce cambia?');
{
    const ROOTS12 = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const units = CUR.PATHS.find(pth => pth.id === 'voci').units;
    const r = rng(11);
    let made = 0;
    const bad = { one: [], order: [], range: [], bass: [], spell: [], answer: [] };
    const hits = {};
    for (const u of units) for (const root of ROOTS12) for (const pair of u.pairs) for (let k = 0; k < 12; k++) {
        const ch = X.voice.generate({ ...CUR.unitConfig(u), pairs: [pair] }, { root, rng: r });
        const [a, b] = X.voicings(ch, true);
        const id = ch.label + ' ' + ch.answer;
        made++;
        const slots = a.map(n => n.voiceIdx);
        const changed = a.filter((n, i) => midiOf(n) !== midiOf(b[i]));
        if (a.length !== b.length || b.some((n, i) => n.voiceIdx !== slots[i]) || changed.length !== 1
            || Math.abs(midiOf(changed[0]) - midiOf(b[a.indexOf(changed[0])])) > 2) bad.one.push(id);
        else if ('voice:' + changed[0].voiceIdx !== ch.answer || !ch.options.includes(ch.answer)) bad.answer.push(id);
        const want = (u.size || me.CHORD_SPELL[u.pairs[0][0]].length) + (u.bass === false ? 0 : 1);
        if (a.length !== want) bad.one.push(id + ' (' + a.length + ' note invece di ' + want + ')');
        for (const v of [a, b]) {
            const m = v.slice().sort((x, y) => x.voiceIdx - y.voiceIdx).map(midiOf);
            if (m.some((x, i) => i && x <= m[i - 1])) bad.order.push(id);
            const up = v.filter(n => n.voiceIdx > 0).map(midiOf);
            if (up.some(x => x < 48 || x > 81) || Math.max(...up) - Math.min(...up) > 12) bad.range.push(id);
        }
        if (u.bass === false ? a.some(n => n.voiceIdx === 0)
            : (midiOf(a[0]) !== midiOf(b[0]) || a[0].voiceIdx !== 0 || a[0].degree !== 1)) bad.bass.push(id);
        // The names are the engine's own for each chord (C → Cm: E becomes Eb, not D#).
        ch.symbols.forEach((sym, i) => {
            const own = new Set(me.generateVoicing(sym, 'C3', false, null, null).map(n => n.name));
            if ([a, b][i].some(n => !own.has(n.name))) bad.spell.push(id);
        });
        const key = u.id + ' ' + ch.meta.voice;
        hits[key] = (hits[key] || 0) + 1;
    }
    check(made + ' domande: una voce sola si muove, di un tono al massimo', bad.one.length === 0, bad.one.slice(0, 4).join('; '));
    check('la risposta è proprio la voce che si muove', bad.answer.length === 0, bad.answer.slice(0, 4).join('; '));
    check('le voci restano in ordine, dal basso all\'alto', bad.order.length === 0, bad.order.slice(0, 4).join('; '));
    check('le voci alte stanno entro un\'ottava, in un registro comodo', bad.range.length === 0, bad.range.slice(0, 4).join('; '));
    check('il basso tiene la fondamentale e non si muove (e manca dove la tappa non lo vuole)', bad.bass.length === 0, bad.bass.slice(0, 4).join('; '));
    check('le note sono scritte come nell\'accordo a cui appartengono', bad.spell.length === 0, bad.spell.slice(0, 4).join('; '));
    // Each voice is the answer about as often as the others (within a third
    // of the fair share), so no position can be guessed.
    const uneven = units.flatMap(u => {
        const ranks = X.voice.ranks(u);
        const total = ranks.reduce((t, k) => t + (hits[u.id + ' ' + k] || 0), 0);
        return ranks.filter(k => Math.abs((hits[u.id + ' ' + k] || 0) - total / ranks.length) > total / ranks.length / 3).map(k => u.id + ' ' + k);
    });
    check('ogni voce è la risposta giusta con la stessa frequenza', uneven.length === 0, uneven.join(', ') + ' ' + JSON.stringify(hits));

    const cm = X.voice.generate({ pairs: [['', 'm']] }, { root: 'C', forced: 'v1', rng: () => 0 });
    const [va, vb] = X.voicings(cm, true);
    const top = (v) => v.find(n => n.voiceIdx === 6);
    check('Do → Do minore con la voce alta: Mi scende a Mi bemolle',
        cm.label === 'C → Cm' && cm.answer === 'voice:6' && top(va).name === 'E' && top(vb).name === 'Eb' && midiOf(top(va)) - midiOf(top(vb)) === 1,
        cm.label + ' ' + cm.answer + ' ' + top(va).name + '→' + top(vb).name);
    check('le risposte sono le voci, dall\'alto al basso, senza il basso',
        JSON.stringify(cm.options) === '["voice:6","voice:4","voice:3"]' && cm.ordered === true
        && JSON.stringify(X.voice.generate({ pairs: [['maj7', '7']] }, { root: 'F', rng: rng(2) }).options) === '["voice:6","voice:5","voice:4","voice:3"]');
    check('si giudica come ogni altra domanda', X.voice.evaluate(cm, 'voice:6') === true && X.voice.evaluate(cm, 'voice:4') === false);
    check('nasce al buio, e Solo qui è un aiuto', cm.notesVisible === false && cm.soloIsAid === true && cm.prompt === 'Quale voce cambia?');
    check('il ripasso può chiedere una voce precisa',
        ['v1', 'v2', 'v3'].every(k => X.voice.generate({ pairs: [['', 'm'], ['m', 'dim']] }, { root: 'G', forced: k, rng: rng(4) }).meta.voice === k));
    check('per il percorso ogni voce è un elemento da sapere',
        JSON.stringify(units.map(u => CUR.itemsOf(u).join(','))) === '["v1,v2","v1,v2,v3","v1,v2,v3","v1,v2,v3,v4"]'
        && cm.itemKey === 'v1', JSON.stringify(units.map(u => CUR.itemsOf(u))));
    check('il percorso aggiunge una nota per tappa: 2, 3, 3 + basso, 4 + basso',
        JSON.stringify(units.map(u => X.voice.setKey(CUR.unitConfig(u)))) === '["2","3","3b","4b"]');

    // Dyads: two notes of the chord, one of them the moving one.
    const dy = X.voice.generate({ pairs: [['', 'm']], size: 2, bass: false }, { root: 'C', forced: 'v2', rng: () => 0 });
    const [da, db] = X.voicings(dy, true);
    check('bicordo: due note, nessun basso, due risposte (sopra e sotto)',
        da.length === 2 && db.length === 2 && !da.some(n => n.voiceIdx === 0)
        && JSON.stringify(dy.options) === '["voice:6","voice:3"]' && dy.answer === 'voice:3',
        JSON.stringify({ a: da.map(n => n.name + n.voiceIdx), b: db.map(n => n.name + n.voiceIdx), ans: dy.answer }));
    check('bicordo: a muoversi è la nota che distingue i due accordi (Mi → Mi bemolle)',
        da.find(n => n.voiceIdx === 3).name === 'E' && db.find(n => n.voiceIdx === 3).name === 'Eb', da.map(n => n.name).join(' ') + ' → ' + db.map(n => n.name).join(' '));
    // With a dyad the other tone is drawn: over many questions both others appear.
    const partners = new Set();
    const r3 = rng(9);
    for (let i = 0; i < 60; i++) {
        const q = X.voice.generate({ pairs: [['', 'm']], size: 2, bass: false }, { root: 'D', rng: r3 });
        X.voicings(q, true).flat().forEach(n => { if (n.degree !== 3) partners.add(n.degree); });
    }
    check('bicordo: la nota ferma è a volte la fondamentale, a volte la quinta', partners.has(1) && partners.has(5), [...partners].join(','));

    // Smart Practice: it learns which voice is weak and asks for it again,
    // without ever leaving the voices the step has.
    localStorage.removeItem('cv_srs_v1');
    const ae = new AE();
    ae.isEnabled = true;
    const T0 = 1_000_000_000_000;
    for (let i = 0; i < 4; i++) ae.recordResult({ mode: 'voice', voice: 'v2', voices: 3, set: '3b', root: 'C' }, 'voice:6', false, T0);
    for (let i = 0; i < 4; i++) ae.recordResult({ mode: 'voice', voice: 'v1', voices: 3, set: '3b', root: 'C' }, 'voice:6', true, T0);
    const asked = {};
    const r2 = rng(3);
    for (let i = 0; i < 200; i++) {
        const o = ae.selectNextChallengeOverrides({ mode: 'voice', voices: ['3b:v1', '3b:v2', '3b:v3'] }, { now: T0 + 100_000, rng: r2 });
        if (o) asked[JSON.stringify(o)] = (asked[JSON.stringify(o)] || 0) + 1;
    }
    check('il ripasso richiama la voce che si sbaglia', Object.keys(asked).length > 0 && Object.keys(asked).every(k => k === '{"forceVoice":"v2"}'), JSON.stringify(asked));
    const other = ae.selectNextChallengeOverrides({ mode: 'voice', voices: ['4b:v1', '4b:v2', '4b:v3', '4b:v4'] }, { now: T0 + 100_000, rng: () => 0.1 });
    check('una voce debole nelle triadi non viene chiesta nelle settime', other === null || !('forceVoice' in other), JSON.stringify(other));
    const bare = ae.selectNextChallengeOverrides({ mode: 'voice', voices: ['3:v1', '3:v2', '3:v3'] }, { now: T0 + 100_000, rng: () => 0.1 });
    check('…né nelle triadi senza basso', bare === null || !('forceVoice' in bare), JSON.stringify(bare));
    localStorage.removeItem('cv_srs_v1');
}

// ── In the browser: the real page, real taps, a fake audio engine ───────
(async () => {
    if (process.argv.includes('--senza-browser')) console.log('\nProve nel browser saltate (--senza-browser).');
    else {
        let playwright = null;
        try { playwright = require('playwright'); } catch (e) {}
        if (!playwright) console.log('\nProve nel browser saltate: Playwright non è installato.');
        else {
            console.log('Nel browser');
            try { await require('./browser.js')(playwright, check); }
            catch (e) { check('le prove nel browser arrivano in fondo', false, e.stack || String(e)); }
        }
    }
    console.log(`\n${passed} superati, ${failed} falliti`);
    process.exit(failed ? 1 : 0);
})();
