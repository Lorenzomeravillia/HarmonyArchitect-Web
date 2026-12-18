// Exercise types share one shape. Each type (chord.js, progression.js, voice.js) adds
// itself to window.CVExercises with:
//   generate(config, env) → a challenge: everything about one question
//   evaluate(challenge, answer) → true when the answer is right
// and the helpers here work on any challenge. No DOM in these files: main.js
// shows and plays the challenge, the tests in ../../tests generate thousands.
//
// A challenge:
//   type        'chord' | 'progression' | 'voice'
//   answer      the right answer, as stored and compared ("Cmaj7",
//               "label\n(C - F - G)" for a progression, "voice:4" for a voice)
//   options     every answer offered, the right one included
//   symbols     the chords to play, in order
//   keyContext  { root, isMajor } for a progression, null for a chord alone
//   style       the progression's style (it names the voices), progressions only
//   meta        what the question is about, for Smart Practice and the
//               database: { mode, quality, root }, { mode, progression, root, key }
//               or { mode, voice, voices, root, pair }
//   fam         { cat, key } for the local progress map
//   itemKey     what the path step is judged on (a quality, a progression, a voice)
//   fixedVoicings  only when the voicing is part of the question (voice.js)
//   ordered     true when the answers have a natural order and are not shuffled
//   soloIsAid   true when hearing one voice alone gives the answer away
//   label       short description ("Cmaj7", "ii–V–I in Bb")
//   prompt      the question in words, shown over the empty staff
//   voicings    filled in by CVExercises.voicings
//   played, lastWrong   set by main.js while the question is on screen
//   notesVisible  false until the answer: the staff and the chord-tone names
//               of the Solo buttons would give the answer away
//   aided       true when the student asked for a help that gives the answer
//               away before answering (the notes; Solo and Arpeggio where
//               soloIsAid): see CVExercises.counts
(function () {
'use strict';
const X = window.CVExercises = window.CVExercises || {};

// The notes of every chord of a challenge, each led smoothly from the one
// before, written in the challenge's key.
X.voicings = function (challenge, drop2) {
    if (challenge.fixedVoicings) return challenge.fixedVoicings;
    const me = window.musicEngine;
    let prev = null;
    return challenge.symbols.map(sym => (prev = me.generateVoicing(sym, 'C3', drop2, prev, challenge.keyContext)));
};

// Whether an answer to this challenge says something about the student's
// ear. With the notes on screen it does not: it is shown as right or wrong,
// but it stays out of the progress map, Smart Practice and the path step.
X.counts = function (challenge) {
    return !!challenge && !challenge.aided;
};

X.evaluate = function (challenge, answer) {
    return !!challenge && answer === challenge.answer;
};
})();
