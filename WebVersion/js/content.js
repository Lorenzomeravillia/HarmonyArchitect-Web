// ClearVoicing exercise content, and the pure helpers that work on it.
// No DOM and no app state here: main.js reads everything through
// window.CVContent, and the tests in ../tests load this file in Node.
(function () {
'use strict';

// ── Level pool data ─────────────────────────────────────
const ROOTS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

// ── Guitar-friendly beginner track ──────────────────────────────────────
// Designed to run alongside in-person guitar lessons: the teacher has to be
// able to play every chord the app asks about, in a comfortable position.
const GUITAR_SINGLE_LEVEL = "0: 🎸 Maggiore o minore?";
const GUITAR_PROG_STYLE   = "Chitarra";

// The only roots whose major AND minor triads are both open-position
// chords (A/Am, D/Dm, E/Em). Asking "major or minor?" on C or G would pair
// an open chord with a barre chord the student cannot yet play back.
const GUITAR_QUALITY_ROOTS = ["A", "D", "E"];

// Guitar-comfortable keys. Each minor is the relative of a major above it,
// so the pair shares the same chord shapes (C/Am, G/Em, D/Bm).
const GUITAR_KEYS = [
    { id:"C",  it:"Do maggiore",  en:"C major", root:"C", minor:false },
    { id:"G",  it:"Sol maggiore", en:"G major", root:"G", minor:false },
    { id:"D",  it:"Re maggiore",  en:"D major", root:"D", minor:false },
    { id:"Am", it:"La minore",    en:"A minor", root:"A", minor:true  },
    { id:"Em", it:"Mi minore",    en:"E minor", root:"E", minor:true  },
    { id:"Bm", it:"Si minore",    en:"B minor", root:"B", minor:true  },
];

// A template is minor when its tonic is written Cm (all templates are
// written in C and transposed at runtime).
const isMinorTemplate = (tpl) =>
    tpl.split("|").slice(1).some(c => /^Cm([^a-zA-Z]|$)/.test(c));

const LEVEL_POOLS_SINGLE = {
    // Two answers only. The root is irrelevant to the question (it is shown
    // on every button); it is drawn from GUITAR_QUALITY_ROOTS so both the
    // major and the minor shape are playable on guitar.
    [GUITAR_SINGLE_LEVEL]: ["A", "Am"],
    "1: Basic Triads":    ["C", "Cm", "Cdim", "Caug", "F", "Fm", "G", "Gm", "Bb", "D", "Am"],
    "2: Seventh Chords":  ["Cmaj7", "Cm7", "C7", "Cm7b5", "Fmaj7", "G7", "Bbmaj7", "Ddim7"],
    "3: Jazz Extensions": ["Cmaj9", "C9", "C13", "G7alt", "G7b9", "Bb7#11", "Dm9", "Fm9"],
    "4: Advanced":        ["A7alt", "Db7", "E7#9", "B13b9", "F#7b9"]
};

// ── Progression content, organized by STYLE → lesson ────────────────────
// Style keeps each session inside one coherent idiom, so progressions feel
// curated (you recognize a named pattern) instead of random. Lesson keys
// carry a numeric prefix for difficulty ordering. Templates are written in
// C major / C minor and transposed at runtime.
const PROG_STYLES = {
    // Beginner guitar track. Every template lands on open-position chords
    // once transposed into GUITAR_KEYS. The two exceptions are deliberate
    // and agreed: F in C major, and Bm/F# in G-D-Bm — the teacher plays
    // those for now, and the student grows into them.
    "Chitarra": {
        "1: Due accordi": [
            // With only two chords and no tonic established beforehand, the
            // ear hears the RELATIONSHIP, not the absolute key: a major
            // chord followed by a major chord a fourth up is an authentic
            // cadence, full stop. So "I – IV" (C–F) is indistinguishable
            // from "V – I" (G–C) and the two must never both be offered —
            // whichever the student picked would be a coin flip. Root
            // motion up a fourth is always labelled V – I here. Every pair
            // below is a distinct quality pattern or root motion.
            "I – V|C|G",
            "I – ii|C|Dm",
            "I – vi|C|Am",
            "V – I|G|C",
            "i – VII|Cm|Bb",
            "i – iv|Cm|Fm",
            "i – VI|Cm|Ab",
            "V – i|G|Cm"
        ],
        "2: Tre accordi": [
            "I – IV – V|C|F|G",
            "I – V – vi|C|G|Am",
            "I – vi – IV|C|Am|F",
            "I – IV – I|C|F|C",
            "i – VII – VI|Cm|Bb|Ab",
            "i – iv – V|Cm|Fm|G",
            "i – VI – VII|Cm|Ab|Bb",
            "i – iv – i|Cm|Fm|Cm"
        ],
        "3: Quattro accordi": [
            "I – V – vi – IV|C|G|Am|F",
            "I – vi – IV – V|C|Am|F|G",
            "I – IV – V – I|C|F|G|C",
            "vi – IV – I – V|Am|F|C|G",
            "i – VI – III – VII|Cm|Ab|Eb|Bb",
            "i – iv – VII – III|Cm|Fm|Bb|Eb",
            "i – VII – VI – V|Cm|Bb|Ab|G",
            "i – iv – i – V|Cm|Fm|Cm|G"
        ]
    },
    "Classical": {
        "1: Cadences": [
            "Authentic V–I|G|C",
            "Plagal IV–I|F|C",
            "Deceptive V–vi|G|Am",
            "Half Cadence ii–V|Dm|G"
        ],
        "2: Diatonic Major": [
            "I – IV – V – I|C|F|G|C",
            "I – ii – V – I|C|Dm|G|C",
            "Pachelbel I–V–vi–IV|C|G|Am|F",
            "Circle vi–ii–V–I|Am|Dm|G|C"
        ],
        "3: Minor & Baroque": [
            "Minor i – iv – V – i|Cm|Fm|G|Cm",
            "Lament i – VII – VI – V|Cm|Bb|Ab|G",
            "Folia i – V – VII – III|Cm|G|Bb|Eb",
            "Romanesca I–V–vi–iii|C|G|Am|Em"
        ]
    },
    // Four progressions of each length per level, so every wrong answer comes
    // from the same level (with fewer, the missing ones were borrowed from
    // other levels and could never be right, which gave the answer away).
    // Most new ones differ from an existing one by a single chord, which is
    // what the ear has to catch: ii–V–I vs II7–V7–I, I–vi–ii–V vs I–VI7–ii–V,
    // V13 vs V7b9, subV7 vs the backdoor bVII7.
    "Jazz": {
        "1: ii–V–I": [
            "iim7 - V7 - Imaj7|Dm7|G7|Cmaj7",
            "iiø7 - V7 - im7|Dm7b5|G7|Cm7",
            "iim7 - V7 - vim7|Dm7|G7|Am7",
            "II7 - V7 - Imaj7|D7|G7|Cmaj7",
            "Imaj7 - vim7 - iim7 - V7|Cmaj7|Am7|Dm7|G7",
            "im7 - ivm7 - VII7 - IIImaj7|Cm7|Fm7|Bb7|Ebmaj7",
            "Imaj7 - VI7 - iim7 - V7|Cmaj7|A7|Dm7|G7",
            "iiim7 - VI7 - iim7 - V7|Em7|A7|Dm7|G7"
        ],
        "2: Extensions": [
            "iim9 - V13 - Imaj9|Dm9|G13|Cmaj9",
            "iiø7 - V7alt - im9|Dm7b5|G7alt|Cm9",
            "iim9 - V7b9 - Imaj9|Dm9|G7b9|Cmaj9",
            "iiø7 - V7b9 - im9|Dm7b5|G7b9|Cm9",
            "Imaj9 - VI7alt - iim9 - V13|Cmaj9|A7alt|Dm9|G13",
            "im9 - bVImaj9 - iiø7 - V7alt|Cm9|Abmaj9|Dm7b5|G7alt",
            "Imaj9 - VI7b9 - iim9 - V13|Cmaj9|A7b9|Dm9|G13",
            "iiim7 - VI7b9 - iim9 - V13|Em7|A7b9|Dm9|G13"
        ],
        "3: Advanced": [
            "iim7 - subV7 - Imaj7|Dm7|Db7|Cmaj7",
            "Backdoor ivm7 - bVII7 - Imaj7|Fm7|Bb7|Cmaj7",
            "bVImaj7 - bVII7 - Imaj7|Abmaj7|Bb7|Cmaj7",
            "iiim7 - subV7/ii - iim7|Em7|Eb7|Dm7",
            "V7/ii - iim7 - V7 - Imaj7|A7|Dm7|G7|Cmaj7",
            "Imaj7 - bIII7 - bVImaj7 - subV7|Cmaj7|Eb7|Abmaj7|Db7",
            "Lady Bird Imaj7 - bIIImaj7 - bVImaj7 - bIImaj7|Cmaj7|Ebmaj7|Abmaj7|Dbmaj7",
            "iiim7 - subV7/ii - iim7 - subV7|Em7|Eb7|Dm7|Db7"
        ]
    },
    "Pop": {
        "1: Three-Chord": [
            "I – IV – V|C|F|G",
            "I – V – IV|C|G|F",
            "i – VI – VII|Cm|Ab|Bb",
            "I – vi – IV|C|Am|F"
        ],
        "2: Four-Chord": [
            "I – V – vi – IV|C|G|Am|F",
            "vi – IV – I – V|Am|F|C|G",
            "I – vi – IV – V|C|Am|F|G",
            "I – IV – vi – V|C|F|Am|G"
        ]
    }
};

function getProgPool(style, level) {
    const lessons = PROG_STYLES[style] || PROG_STYLES['Classical'];
    return lessons[level] || lessons[Object.keys(lessons)[0]];
}

// ── Chord transposer ────────────────────────────────────
// Old semitone-only transposition, kept solely as a fallback for the rare
// root that interval spelling would render as a double accidental.
function transposeChordBySemitones(chordStr, targetRoot) {
    const sharpRoots = ['G','D','A','E','B','F#','C#'];
    const chromaticSharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const chromaticFlat  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
    const chromatic = sharpRoots.includes(targetRoot) ? chromaticSharp : chromaticFlat;
    const match = chordStr.match(/^([A-G][b#]?)(.*)/);
    if (!match) return chordStr;
    let idxOrig = chromaticFlat.indexOf(match[1]);
    if (idxOrig === -1) idxOrig = chromaticSharp.indexOf(match[1]);
    let targetIdx = chromaticFlat.indexOf(targetRoot);
    if (targetIdx === -1) targetIdx = chromaticSharp.indexOf(targetRoot);
    return chromatic[(idxOrig + targetIdx + 12) % 12] + match[2];
}

// Templates are written in C (major) or C minor. Transpose each chord root
// by INTERVAL — same letter distance and same semitone distance from the
// tonic — so every root is spelled the way the key demands.
//
// The semitone-only version chose one sharp-or-flat alphabet from the
// tonic alone, so it wrote the VI of D minor as A# (it is Bb: D minor has
// a flat, even though D major has sharps) and the VI of Eb minor as B (it
// is Cb). Interval spelling cannot make that mistake: a minor sixth above
// any tonic lands on the letter a sixth above it, whatever the key.
const TPL_PC = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
function transposeChord(chordStr, targetRoot) {
    const match = chordStr.match(/^([A-G])([b#]?)(.*)$/);
    const me = window.musicEngine;
    if (!match || !me) return transposeChordBySemitones(chordStr, targetRoot);
    const [, letter, acc, typeStr] = match;
    const letterOffset = me.stepMap[letter];                       // letters above C
    const semis = (TPL_PC[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + 12) % 12;
    const root = me.spellNoteDiatonic(targetRoot, semis, letterOffset).name;
    // Only reachable in keys no template is written for (e.g. V/iii in F#
    // would be E#). A double accidental or E#/B#/Fb as a chord ROOT reads
    // as an error to anyone, so use the plain enharmonic there instead.
    if (/##|bb/.test(root) || ['E#', 'B#', 'Fb'].includes(root)) {
        return transposeChordBySemitones(chordStr, targetRoot);
    }
    return me._normalizeRoot(root, typeStr) + typeStr;
}

// ── Reading a chord symbol ──────────────────────────────────────────────
// "Cmaj7" → { root: "C", quality: "maj7" }, "F#m7b5" → { root: "F#", quality:
// "m7b5" }, "Bb" → { root: "Bb", quality: "" }. The quality is everything
// after the root, exactly as the pools write it.
function parseChord(sym) {
    const m = String(sym || '').match(/^([A-G][b#]?)(.*)$/);
    return m ? { root: m[1], quality: m[2] } : null;
}
// Stored and displayed name of a quality: the major triad has an empty
// suffix, which is useless as a label or a key, so it is "M".
const qualityKey = (q) => (q === '' || q == null ? 'M' : q);
const qualityFromKey = (k) => (k === 'M' ? '' : k);

// The distinct qualities a single-chord pool asks about, in pool order.
// The pools repeat some (C, F, G, Bb, D are all major) only to vary the
// written roots; repeating them must not make them more likely.
function qualitiesOf(pool) {
    const out = [];
    for (const sym of pool || []) {
        const p = parseChord(sym);
        if (p && !out.includes(p.quality)) out.push(p.quality);
    }
    return out;
}

// The progression's name: the part of a template before the chords.
const templateLabel = (tpl) => String(tpl).split('|')[0];

// ── Choosing the answers of a single-chord question ─────────────────────
// Pairs that are genuinely easy to mix up by ear. A set of answers that
// contains them is a better question than one that contrasts, say, a major
// triad with an augmented one only.
const CONFUSABLE = [
    ['', 'm'], ['m', 'dim'], ['', 'aug'],
    ['maj7', '7'], ['7', 'm7'], ['maj7', 'm7'], ['m7', 'm7b5'], ['m7b5', 'dim7'],
    ['maj9', '9'], ['9', '13'], ['9', 'm9'], ['maj9', 'm9'], ['13', '7#11'],
    ['7alt', '7#11'], ['7alt', '7b9'],
    ['7', '7b9'], ['7', '7#9'], ['7b9', '13b9'], ['7b9', '7#9'], ['7#9', '7alt'],
];
function confusablePairs(set) {
    let n = 0;
    for (const [a, b] of CONFUSABLE) if (set.includes(a) && set.includes(b)) n++;
    return n;
}
function combinations(list, k) {
    const out = [];
    const rec = (start, acc) => {
        if (acc.length === k) { out.push(acc.slice()); return; }
        for (let i = start; i < list.length; i++) { acc.push(list[i]); rec(i + 1, acc); acc.pop(); }
    };
    rec(0, []);
    return out;
}

// Picks the set of answers FIRST, then the right one at random inside it.
// That order is what makes the question fair: whatever set appears, each
// answer in it is equally likely to be the right one, so nothing can be
// deduced from which options are on screen. (Taking the first three wrong
// qualities of the pool, as before, put the same three on almost every
// level-3 question: whenever the fourth was 7b9, 7#11 or m9, it was the
// answer.) Sets with confusable pairs are favoured. `forced` (Smart
// Practice) fixes the right answer, and the set is drawn around it.
function pickQualityOptions(qualities, { forced = null, size = 4, rng = Math.random } = {}) {
    const all = qualities.slice();
    const hasForced = forced !== null && all.includes(forced);
    let set;
    if (all.length <= size) {
        set = all;
    } else {
        let combos = combinations(all, size);
        if (hasForced) combos = combos.filter(c => c.includes(forced));
        const weights = combos.map(c => 1 + 2 * confusablePairs(c));
        let r = rng() * weights.reduce((a, b) => a + b, 0);
        set = combos[combos.length - 1];
        for (let i = 0; i < combos.length; i++) {
            r -= weights[i];
            if (r < 0) { set = combos[i]; break; }
        }
    }
    const target = hasForced ? forced : set[Math.floor(rng() * set.length)];
    return { target, options: set.slice() };
}

window.CVContent = {
    ROOTS, GUITAR_SINGLE_LEVEL, GUITAR_PROG_STYLE, GUITAR_QUALITY_ROOTS, GUITAR_KEYS,
    isMinorTemplate, LEVEL_POOLS_SINGLE, PROG_STYLES, getProgPool,
    transposeChord, transposeChordBySemitones,
    parseChord, qualityKey, qualityFromKey, qualitiesOf, templateLabel,
    CONFUSABLE, pickQualityOptions,
};
})();
