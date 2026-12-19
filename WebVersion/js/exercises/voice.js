// Exercise type "voice": two chords on the same root that differ by one
// voice only (C → Cm: the third goes down a semitone, everything else stays).
// The question is which voice moved, so the answer is a voice, not a name.
//
// The voicing is part of the question here, so this exercise builds its own
// (close position, the moving note placed in the voice it wants) instead of
// letting the engine choose the smoothest one, and hands it over as
// challenge.fixedVoicings. Spelling, colours and chord-tone names still come
// from the engine: its notes are only moved by whole octaves.
(function () {
'use strict';
const X = window.CVExercises = window.CVExercises || {};

// Voice slots of the upper voices, bottom to top (the engine's convention:
// 0 = bass, 6 = top, inner voices from 3 up; see AI_MEMORY.md). Two voices
// take the outer slots, so in Clear Mix they are clarinet and flute.
const SLOTS = { 2: [3, 6], 3: [3, 4, 6], 4: [3, 4, 5, 6] };
const LOW = 48, HIGH = 81, CENTRE = 72;     // upper voices between C3 and A5, the top near C5

const midiOf = (n) => Math.round(69 + 12 * Math.log2(n.frequency / 440));
const moved = (n, target, slot) => {
    const oct = (target - midiOf(n)) / 12;
    return { ...n, frequency: n.frequency * Math.pow(2, oct), step: n.step + 7 * oct, voiceIdx: slot };
};

// Which chord tone tells the two qualities apart, and by how many semitones
// (b − a). Null unless exactly one tone differs, by a tone at most.
function difference(a, b) {
    const me = window.musicEngine;
    const ta = me.CHORD_SPELL[a], tb = me.CHORD_SPELL[b];
    if (!ta || !tb || ta.length !== tb.length || !SLOTS[ta.length]) return null;
    let diff = null;
    for (let i = 0; i < ta.length; i++) {
        if (ta[i][1] !== tb[i][1]) return null;                 // not the same chord tones
        if (ta[i][0] !== tb[i][0]) {
            if (diff) return null;
            diff = { index: i, degree: ta[i][1] + 1, semitones: tb[i][0] - ta[i][0] };
        }
    }
    return diff && Math.abs(diff.semitones) <= 2 ? diff : null;
}

// How many voices a step uses: `size` upper voices (default: all the chord
// tones), and the bass under them unless bass is false.
const sizeOf = (cfg) => cfg.size || window.musicEngine.CHORD_SPELL[cfg.pairs[0][0]].length;
const hasBass = (cfg) => cfg.bass !== false;

X.voice = {
    type: 'voice',
    difference,
    // The voices a step asks about, as ranks from the top: v1 is the top voice.
    ranks(cfg) {
        return SLOTS[sizeOf(cfg)].map((_, k) => 'v' + (k + 1));
    },
    // The step's set of voices, as a short key: '2', '3', '3b' (three voices
    // and the bass), '4b'. Smart Practice and the progress map keep voices of
    // different sets apart: the second voice of three, alone or over a bass,
    // is not the same thing to hear.
    setKey(cfg) { return sizeOf(cfg) + (hasBass(cfg) ? 'b' : ''); },
    // config: { pairs: [['', 'm'], ['', 'aug'], …]: qualities one voice apart,
    //           size: how many upper voices (2 = a dyad: the moving tone and
    //                 one other tone of the chord), bass: false for none }
    // env:    { root, forced: a rank Smart Practice wants ('v2'), or null, rng }
    generate(config, env = {}) {
        const me = window.musicEngine;
        const C = window.CVContent;
        const rng = env.rng || Math.random;
        const root = env.root;
        const pair = config.pairs[Math.floor(rng() * config.pairs.length)];
        // Either way round: major → minor as often as minor → major.
        const [qa, qb] = rng() < 0.5 ? pair : [pair[1], pair[0]];
        const diff = difference(qa, qb);

        // The engine's own notes for both chords, by chord tone.
        const byDegree = (q) => {
            const v = me.generateVoicing(root + q, 'C3', false, null, null);
            const upper = {};
            v.filter(n => n.voiceIdx > 0).forEach(n => { upper[n.degree] = n; });
            return { upper, bass: v.find(n => n.voiceIdx === 0) };
        };
        const A = byDegree(qa), B = byDegree(qb);
        const all = me.CHORD_SPELL[qa].map(([, lo]) => lo + 1);
        const n = sizeOf(config);
        const bassOn = hasBass(config);
        const slots = SLOTS[n];
        // The chord tones that sound: all of them, or (fewer voices than
        // tones) the moving one and others drawn at random, in chord order.
        const moving = all[diff.index];
        const others = all.filter(d => d !== moving);
        while (others.length > n - 1) others.splice(Math.floor(rng() * others.length), 1);
        const degrees = all.filter(d => d === moving || others.includes(d));
        const at = degrees.indexOf(moving);

        // The voice that moves is chosen FIRST, evenly (or by Smart Practice),
        // then the inversion that puts the moving chord tone there. Left to
        // the engine, the third of a triad would sit on top for three roots
        // out of twelve, and the answer could be guessed from the root.
        const ranks = slots.map((_, k) => 'v' + (k + 1));
        const rank = ranks.includes(env.forced) ? env.forced : ranks[Math.floor(rng() * n)];
        const pos = n - parseInt(rank.slice(1), 10);            // 0 = lowest upper voice
        const rot = (at - pos + n) % n;
        const order = degrees.map((_, k) => degrees[(rot + k) % n]);

        // Close position, each note the next one above; then the octave that
        // brings the top voice nearest to C5 with both chords in range.
        const pcs = order.map(d => midiOf(A.upper[d]) % 12);
        const stackA = [pcs[0]];
        for (let k = 1; k < n; k++) stackA.push(stackA[k - 1] + ((pcs[k] - stackA[k - 1]) % 12 + 12) % 12);
        const stackB = stackA.slice();
        stackB[pos] += diff.semitones;
        let best = null;
        for (let shift = 24; shift <= 84; shift += 12) {
            const lo = Math.min(stackA[0], stackB[0]) + shift, hi = Math.max(stackA[n - 1], stackB[n - 1]) + shift;
            if (lo < LOW || hi > HIGH) continue;
            const cost = Math.abs(stackA[n - 1] + shift - CENTRE);
            if (!best || cost < best.cost) best = { shift, cost };
        }
        const shift = best ? best.shift : 48;
        let bass = midiOf(A.bass);
        while (bass >= Math.min(stackA[0], stackB[0]) + shift) bass -= 12;
        const chord = (side, stack) => (bassOn ? [moved(side.bass, bass, 0)] : [])
            .concat(order.map((d, k) => moved(side.upper[d], stack[k] + shift, slots[k])));

        const slot = slots[pos];
        const symbols = [root + qa, root + qb];
        return {
            type: 'voice',
            answer: 'voice:' + slot,
            // Top voice first, as the voices are counted.
            options: slots.slice().reverse().map(s => 'voice:' + s),
            ordered: true,                 // shown in this order, not shuffled
            soloIsAid: true,               // hearing one voice alone answers the question
            symbols,
            fixedVoicings: [chord(A, stackA), chord(B, stackB)],
            keyContext: null,
            meta: { mode: 'voice', voice: rank, voices: n, bass: bassOn, set: X.voice.setKey(config), root,
                    pair: C.qualityKey(qa) + '→' + C.qualityKey(qb) },
            fam: { cat: 'voice', key: rank + '/' + X.voice.setKey(config) },
            itemKey: rank,
            label: symbols.join(' → '),
            prompt: 'Quale voce cambia?',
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
