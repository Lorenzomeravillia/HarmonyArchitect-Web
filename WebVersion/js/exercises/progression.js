// Exercise type "progression": a few chords in a key, name the progression.
// Templates are written in C major / C minor ("label|C|F|G") and transposed.
(function () {
'use strict';
const X = window.CVExercises = window.CVExercises || {};

// Db, Gb and Ab minor are theoretical or near-theoretical keys (8, 9 and 7
// flats): Db minor needs an Fb for its own third. Standard practice writes
// them as C#, F# and G# minor. The tonic is respelled before anything is
// transposed, so the answer labels, the staff and the key signature agree.
const MINOR_TONIC = { Db: 'C#', Gb: 'F#', Ab: 'G#' };

const shuffle = (list, rng) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
};

X.progression = {
    type: 'progression',
    // config: { style, pool: templates of this level, minor: true / false /
    //           null (the key's mode, when the key is fixed) }
    // env:    { root, forced: a progression label Smart Practice wants, or null, rng }
    generate(config, env = {}) {
        const C = window.CVContent;
        const rng = env.rng || Math.random;
        const label = C.templateLabel;
        const asked = (tpl, root) => label(tpl) + "\n(" + tpl.split("|").slice(1).map(c => C.transposeChord(c, root)).join(" - ") + ")";

        let pool = config.pool;
        // A chosen key carries its mode: a minor key must not be handed a
        // major template (or the announced tonality would be a lie).
        const modeOk = (tpl) => config.minor == null || C.isMinorTemplate(tpl) === config.minor;
        const sameMode = pool.filter(modeOk);
        if (sameMode.length) pool = sameMode;

        const item = (env.forced && pool.find(p => label(p) === env.forced)) || pool[Math.floor(rng() * pool.length)];
        const isMinor = C.isMinorTemplate(item);
        const key = env.root;                       // before the respelling: what Smart Practice may force back
        const root = isMinor && MINOR_TONIC[key] ? MINOR_TONIC[key] : key;
        const symbols = item.split("|").slice(1).map(c => C.transposeChord(c, root));
        const length = symbols.length;

        // Wrong answers: same number of chords, same key, from this level first,
        // in a random order (not always the same three when there are more).
        // Only if the level has too few are they borrowed from the style's
        // other levels, never from another style (a giveaway idiom).
        const wrong = shuffle(pool.filter(p => p !== item && p.split("|").length - 1 === length), rng).slice(0, 3);
        if (wrong.length < 3) {
            const used = new Set([label(item), ...wrong.map(label)]);
            for (const lvlPool of Object.values(C.PROG_STYLES[config.style] || {})) {
                for (const p of lvlPool) {
                    if (wrong.length >= 3) break;
                    if (p.split("|").length - 1 === length && modeOk(p) && !used.has(label(p))) {
                        used.add(label(p));
                        wrong.push(p);
                    }
                }
            }
        }
        const answer = asked(item, root);
        return {
            type: 'progression',
            style: config.style,
            answer,
            options: [answer, ...wrong.map(p => asked(p, root))],
            symbols,
            keyContext: { root, isMajor: !isMinor },
            meta: { mode: 'progression', progression: label(item), root, key },
            fam: { cat: 'prog', key: label(item) },
            itemKey: label(item),
            label: label(item) + " in " + root,
            prompt: 'Che progressione è?',
            voicings: [],
            played: false,
            lastWrong: null,
            notesVisible: false,
            aided: false,
        };
    },
    evaluate(challenge, answer) { return X.evaluate(challenge, answer); },
};
})();
