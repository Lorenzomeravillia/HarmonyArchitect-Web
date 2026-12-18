// Exercise type "chord": one chord, name its quality. Every answer has the
// same root, so the question is the quality, not the note.
(function () {
'use strict';
const X = window.CVExercises = window.CVExercises || {};

X.chord = {
    type: 'chord',
    // config: { qualities: ['', 'm', 'dim', ...], size: answers on screen (default 4) }
    // env:    { root, forced: a quality Smart Practice wants, or null, rng }
    generate(config, env = {}) {
        const C = window.CVContent;
        const root = env.root;
        const pick = C.pickQualityOptions(config.qualities, {
            forced: typeof env.forced === 'string' ? env.forced : null,
            size: config.size || 4,
            rng: env.rng || Math.random,
        });
        const symbol = root + pick.target;
        return {
            type: 'chord',
            answer: symbol,
            options: pick.options.map(q => root + q),
            symbols: [symbol],
            keyContext: null,
            meta: { mode: 'single', quality: pick.target, root },
            fam: { cat: 'chord', key: C.qualityKey(pick.target) },
            itemKey: C.qualityKey(pick.target),
            label: symbol,
            prompt: config.qualities.length === 2 && config.qualities.includes('') && config.qualities.includes('m') ? 'Maggiore o minore?' : 'Che accordo è?',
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
