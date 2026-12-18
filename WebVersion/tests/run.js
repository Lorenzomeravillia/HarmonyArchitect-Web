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
