// Exercise types share one shape. Each type (chord.js, progression.js) adds
// itself to window.CVExercises with:
//   generate(config, env) → a challenge: everything about one question
//   evaluate(challenge, answer) → true when the answer is right
// and the helpers here work on any challenge. No DOM in these files: main.js
// shows and plays the challenge, the tests in ../../tests generate thousands.
//
// A challenge:
//   type        'chord' | 'progression'
//   answer      the right answer, as stored and compared ("Cmaj7", or
//               "label\n(C - F - G)" for a progression)
//   options     every answer offered, the right one included
//   symbols     the chords to play, in order
//   keyContext  { root, isMajor } for a progression, null for a chord alone
//   style       the progression's style (it names the voices), progressions only
//   meta        what the question is about, for Smart Practice and the
//               database: { mode, quality, root } or { mode, progression, root, key }
//   fam         { cat, key } for the local progress map
//   label       short description ("Cmaj7", "ii–V–I in Bb")
//   voicings    filled in by CVExercises.voicings
//   played, lastWrong   set by main.js while the question is on screen
(function () {
'use strict';
const X = window.CVExercises = window.CVExercises || {};

// The notes of every chord of a challenge, each led smoothly from the one
// before, written in the challenge's key.
X.voicings = function (challenge, drop2) {
    const me = window.musicEngine;
    let prev = null;
    return challenge.symbols.map(sym => (prev = me.generateVoicing(sym, 'C3', drop2, prev, challenge.keyContext)));
};

X.evaluate = function (challenge, answer) {
    return !!challenge && answer === challenge.answer;
};
})();
