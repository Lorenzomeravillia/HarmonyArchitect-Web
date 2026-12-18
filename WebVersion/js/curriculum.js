// The learning path ("Percorso"): ordered steps, each one an exercise with a
// small set of items, unlocked one after the other. Data and progress only,
// no DOM: main.js shows it in the exercise sheet, the tests run it in Node.
//
// A step (unit):
//   type 'chord'        qualities: the chord qualities it asks about ('' = major)
//   type 'progression'  style + level: a lesson of CVContent.PROG_STYLES
//   type 'voice'        pairs: chord qualities one voice apart (see exercises/voice.js)
// The number of answers on screen follows the step: 2 for "major or minor",
// 3 when a third quality arrives, then 4 — the gradual entry the old fixed
// levels lacked (level 1 asked major, minor, diminished and augmented at once).
(function () {
'use strict';

const PATHS = [
    {
        id: 'generale', name: 'Generale', units: [
            { id: 'g-mm', name: 'Maggiore o minore', type: 'chord', qualities: ['', 'm'],
              desc: 'Due risposte: l’accordo è maggiore o minore?' },
            { id: 'g-dim', name: '+ diminuito', type: 'chord', qualities: ['', 'm', 'dim'],
              desc: 'Si aggiunge l’accordo diminuito: tre risposte.' },
            { id: 'g-aug', name: '+ aumentato', type: 'chord', qualities: ['', 'm', 'dim', 'aug'],
              desc: 'Tutte e quattro le triadi.' },
            { id: 'g-cad', name: 'Cadenze', type: 'progression', style: 'Classical', level: '1: Cadences',
              desc: 'Due accordi che chiudono (o non chiudono) una frase.' },
            { id: 'g-pop3', name: 'Tre accordi', type: 'progression', style: 'Pop', level: '1: Three-Chord',
              desc: 'I giri di tre accordi delle canzoni.' },
            { id: 'g-pop4', name: 'Quattro accordi', type: 'progression', style: 'Pop', level: '2: Four-Chord',
              desc: 'I giri di quattro accordi più usati nel pop.' },
            { id: 'g-cl2', name: 'Progressioni classiche', type: 'progression', style: 'Classical', level: '2: Diatonic Major',
              desc: 'Pachelbel, il circolo delle quinte e le cadenze complete.' },
            { id: 'g-cl3', name: 'Minore e barocco', type: 'progression', style: 'Classical', level: '3: Minor & Baroque',
              desc: 'Il lamento, la follia, la romanesca.' },
            { id: 'g-7a', name: 'Settime: maj7 o 7', type: 'chord', qualities: ['maj7', '7'],
              desc: 'Settima maggiore o di dominante: due risposte.' },
            { id: 'g-7b', name: '+ m7', type: 'chord', qualities: ['maj7', '7', 'm7'],
              desc: 'Si aggiunge la settima minore.' },
            { id: 'g-7c', name: '+ m7♭5', type: 'chord', qualities: ['maj7', '7', 'm7', 'm7b5'],
              desc: 'Si aggiunge il semidiminuito.' },
            { id: 'g-7d', name: '+ dim7', type: 'chord', qualities: ['maj7', '7', 'm7', 'm7b5', 'dim7'],
              desc: 'Tutte le settime, compreso il diminuito.' },
            { id: 'g-iivi', name: 'ii–V–I', type: 'progression', style: 'Jazz', level: '1: ii–V–I',
              desc: 'La progressione del jazz, in maggiore e in minore.' },
            { id: 'g-9a', name: 'Estensioni: maj9, 9, m9', type: 'chord', qualities: ['maj9', '9', 'm9'],
              desc: 'Accordi di nona: tre risposte.' },
            { id: 'g-9b', name: '+ 13 e 7♯11', type: 'chord', qualities: ['maj9', '9', 'm9', '13', '7#11'],
              desc: 'Si aggiungono tredicesima e undicesima aumentata.' },
            { id: 'g-jext', name: 'Estensioni nelle progressioni', type: 'progression', style: 'Jazz', level: '2: Extensions',
              desc: 'ii–V–I con none, tredicesime e dominanti alterate.' },
            { id: 'g-alt', name: 'Dominanti alterate', type: 'chord', qualities: ['7', '7b9', '7#9', '7alt'],
              desc: 'La settima di dominante e le sue alterazioni.' },
            { id: 'g-alt2', name: '+ 13♭9', type: 'chord', qualities: ['7', '7b9', '7#9', '7alt', '13b9'],
              desc: 'Si aggiunge la tredicesima con nona bemolle.' },
            { id: 'g-jadv', name: 'Jazz avanzato', type: 'progression', style: 'Jazz', level: '3: Advanced',
              desc: 'Sostituzioni di tritono, backdoor e giri cromatici.' },
        ],
    },
    {
        // Hearing the voices themselves: two chords one voice apart, which
        // voice moved? Its own path, so nobody's place on the other two
        // changes; a step is judged voice by voice (top, 2nd, 3rd…), so it
        // cannot be passed by hearing the top voice only.
        id: 'voci', name: 'Voci', units: [
            { id: 'v-tri', name: 'Triadi: quale voce cambia?', type: 'voice',
              pairs: [['', 'm'], ['', 'aug'], ['m', 'dim']],
              desc: 'Due accordi quasi uguali: una sola voce si sposta. Tre voci fra cui scegliere.' },
            { id: 'v-7', name: 'Settime: quale voce cambia?', type: 'voice',
              pairs: [['maj7', '7'], ['7', 'm7'], ['m7', 'm7b5'], ['m7b5', 'dim7']],
              desc: 'Lo stesso con gli accordi di settima: quattro voci.' },
        ],
    },
    {
        // The beginner guitar track: chords and keys the teacher can play in
        // open position (see GUITAR_QUALITY_ROOTS and GUITAR_KEYS in content.js).
        id: 'chitarra', name: '🎸 Chitarra', guitar: true, units: [
            { id: 'c-mm', name: 'Maggiore o minore', type: 'chord', qualities: ['', 'm'],
              desc: 'La, Re e Mi, maggiori o minori: due risposte.' },
            { id: 'c-2', name: 'Due accordi', type: 'progression', style: 'Chitarra', level: '1: Due accordi',
              desc: 'Coppie di accordi in posizione aperta.' },
            { id: 'c-3', name: 'Tre accordi', type: 'progression', style: 'Chitarra', level: '2: Tre accordi',
              desc: 'Giri di tre accordi.' },
            { id: 'c-4', name: 'Quattro accordi', type: 'progression', style: 'Chitarra', level: '3: Quattro accordi',
              desc: 'Giri di quattro accordi.' },
        ],
    },
];

// When a step is passed: 85% on its last 20 answers, and every item of the
// step answered at least 3 times and right at least 70% of its last 10 —
// so a step can't be passed by being sure of one chord and guessing another.
const CRITERION = { window: 20, accuracy: 0.85, itemMin: 3, itemWindow: 10, itemAccuracy: 0.7 };

const STORE_KEY = 'cv_path_v1';
function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null') || { path: null, current: {}, units: {} }; }
    catch (e) { return { path: null, current: {}, units: {} }; }
}
function save(s) { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) {} }

const accuracy = (r) => (r && r.length ? r.split('').filter(c => c === '1').length / r.length : 0);

const getPath = (id) => PATHS.find(p => p.id === id) || PATHS[0];
function unitById(id) {
    for (const p of PATHS) for (const u of p.units) if (u.id === id) return u;
    return null;
}
const pathOfUnit = (id) => PATHS.find(p => p.units.some(u => u.id === id)) || null;

// What the exercise generator needs for a step.
function unitConfig(unit) {
    const C = window.CVContent;
    if (unit.type === 'chord') return { qualities: unit.qualities.slice(), size: Math.min(4, unit.qualities.length) };
    if (unit.type === 'voice') return { pairs: unit.pairs.map(p => p.slice()) };
    return { style: unit.style, level: unit.level, pool: C.getProgPool(unit.style, unit.level) };
}
// The items a step is judged on: its qualities, its progressions' names, or
// its voices (v1 = the top one).
function itemsOf(unit) {
    const C = window.CVContent;
    if (unit.type === 'chord') return unit.qualities.map(C.qualityKey);
    if (unit.type === 'voice') return window.CVExercises.voice.ranks(unit.pairs);
    return C.getProgPool(unit.style, unit.level).map(C.templateLabel);
}

function stats(unitId, s = load()) {
    const unit = unitById(unitId);
    const st = s.units[unitId] || { recent: '', items: {} };
    const items = itemsOf(unit).map(key => {
        const r = st.items[key] || '';
        return { key, answered: r.length, accuracy: accuracy(r.slice(-CRITERION.itemWindow)) };
    });
    return {
        done: !!st.done,
        answered: st.recent.length,
        accuracy: accuracy(st.recent),
        items,
    };
}

function passes(unitId, s = load()) {
    const st = stats(unitId, s);
    return st.answered >= CRITERION.window
        && st.accuracy >= CRITERION.accuracy
        && st.items.every(it => it.answered >= CRITERION.itemMin && it.accuracy >= CRITERION.itemAccuracy);
}

function isUnlocked(pathId, unitId, s = load()) {
    const units = getPath(pathId).units;
    const i = units.findIndex(u => u.id === unitId);
    if (i < 0) return false;
    if (i === 0 || (s.units[unitId] && s.units[unitId].done)) return true;
    const prev = s.units[units[i - 1].id];
    return !!(prev && prev.done);
}

// 'done' | 'open' | 'locked'
function status(pathId, unitId, s = load()) {
    if (s.units[unitId] && s.units[unitId].done) return 'done';
    return isUnlocked(pathId, unitId, s) ? 'open' : 'locked';
}

function currentPathId() {
    const s = load();
    return s.path && PATHS.some(p => p.id === s.path) ? s.path : PATHS[0].id;
}
function setCurrentPath(pathId) {
    const s = load();
    s.path = getPath(pathId).id;
    save(s);
}
// The step being practised on a path: the chosen one if still open, else the
// first one not yet passed.
function currentUnitId(pathId = currentPathId(), s = load()) {
    const path = getPath(pathId);
    const chosen = s.current[path.id];
    if (chosen && isUnlocked(path.id, chosen, s)) return chosen;
    const firstOpen = path.units.find(u => status(path.id, u.id, s) === 'open');
    return (firstOpen || path.units[path.units.length - 1]).id;
}
function setCurrentUnit(pathId, unitId) {
    const s = load();
    if (!isUnlocked(pathId, unitId, s)) return false;
    s.current[getPath(pathId).id] = unitId;
    save(s);
    return true;
}

// Records one answer on a step. When it makes the step pass for the first
// time, the step is marked done, the next one opens and becomes current.
// Returns { completedNow, next }, next being the step that just opened.
function record(pathId, unitId, itemKey, correct) {
    const s = load();
    const st = s.units[unitId] || { recent: '', items: {} };
    st.recent = (st.recent + (correct ? '1' : '0')).slice(-CRITERION.window);
    st.items[itemKey] = ((st.items[itemKey] || '') + (correct ? '1' : '0')).slice(-CRITERION.itemWindow);
    s.units[unitId] = st;
    let completedNow = false, next = null;
    if (!st.done && passes(unitId, s)) {
        st.done = true;
        st.doneAt = Date.now();
        completedNow = true;
        const units = getPath(pathId).units;
        const i = units.findIndex(u => u.id === unitId);
        next = units[i + 1] || null;
        if (next) s.current[getPath(pathId).id] = next.id;
    }
    save(s);
    return { completedNow, next };
}

const unitNumber = (pathId, unitId) => getPath(pathId).units.findIndex(u => u.id === unitId) + 1;

window.CVCurriculum = {
    PATHS, CRITERION, getPath, unitById, pathOfUnit, unitConfig, itemsOf, stats, passes,
    isUnlocked, status, currentPathId, setCurrentPath, currentUnitId, setCurrentUnit, record, unitNumber,
};
})();
