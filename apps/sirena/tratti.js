// Tratti di Sirena: la misura nota per nota, il percorso a tappe e la sessione del giorno.
// Qui c'è solo logica, senza pagina e senza audio: così le prove automatiche (apps/tests/run.js) la usano
// fuori dal browser, con voci sintetiche di cui si conosce l'intonazione vera.
(function (root) {
  'use strict';

  // Un tratto è una fila breve di note, in semitoni dalla "casa" (la nota comoda di chi canta), ognuna lunga
  // `nd` secondi. Ogni nota si misura da ARRIVE secondi dopo il suo inizio (il tempo di arrivarci) a LEAVE
  // secondi prima della fine (quando la voce sta già partendo per la successiva).
  var ARRIVE = 0.3, LEAVE = 0.06, MIN_SAMPLES = 5;
  var NOTE_DUR = { base: 1.4, medio: 1.2, avanzato: 1.0, esperto: 1.0 };
  var PASS = 60; // per cento nella scia che apre la tappa successiva del percorso
  function noteDur(levelId) { return NOTE_DUR[levelId] || 1.2; }

  // Un campione della voce dentro un tratto: `u` secondi dall'inizio del tratto, `m` nota cantata in semitoni
  // dalla casa (NaN se non si sente la voce), `tol` tolleranza in cents.
  function sample(notes, nd, u, m, tol) {
    var k = Math.max(0, Math.min(notes.length - 1, Math.floor(u / nd))), f = u - k * nd, heard = m === m;
    return { u: u, m: m, k: k, settled: f > ARRIVE && f < nd - LEAVE, inside: heard && Math.abs(m - notes[k]) * 100 <= tol };
  }
  function median(a) {
    var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }
  function mean(a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; }

  // La misura di un tratto. Per ogni nota lo scarto in cents (negativo = calante), preso come valore centrale
  // di tutte le letture a nota ferma: il vibrato e una lettura sbagliata ogni tanto non lo spostano. `null` se
  // su quella nota la voce non si è sentita. `pct` è la parte del tempo, a nota ferma, passata dentro la tolleranza.
  function stats(notes, samples, tol) {
    var set = samples.filter(function (q) { return q.settled; });
    var per = notes.map(function (v, k) {
      var d = [];
      set.forEach(function (q) { if (q.k === k && q.m === q.m) d.push((q.m - v) * 100); });
      return d.length >= MIN_SAMPLES ? Math.round(median(d)) : null;
    });
    var ins = set.filter(function (q) { return q.inside; }).length;
    return { notes: notes, samples: samples, per: per, pct: set.length ? Math.round(100 * ins / set.length) : 0, tol: tol };
  }

  // Una frase su com'è andato un tratto; `names[k]` è il nome della nota k.
  // Oltre un semitono e mezzo non si è più "calanti": si è su un'altra nota, e lo si dice in semitoni.
  function far(c) { return Math.abs(c) >= 150; }
  function semis(c) { var n = Math.round(Math.abs(c) / 100); return n + (n === 1 ? ' semitono' : ' semitoni'); }
  function describe(s, names) {
    var worst = -1, sung = 0, unheard = [];
    s.per.forEach(function (c, k) {
      if (c == null) { if (unheard.indexOf(names[k]) < 0) unheard.push(names[k]); return; }
      sung++;
      if (Math.abs(c) > s.tol && (worst < 0 || Math.abs(c) > Math.abs(s.per[worst]))) worst = k;
    });
    if (!sung) return 'Non ho sentito la voce in questo tratto.';
    var text = s.pct + '% nella scia.';
    if (worst >= 0 && far(s.per[worst])) text += ' Sul ' + names[worst] + ' eri circa ' + semis(s.per[worst]) + (s.per[worst] < 0 ? ' sotto' : ' sopra') + ': è un\u2019altra nota.';
    else if (worst >= 0) text += ' Sul ' + names[worst] + ' eri ' + (s.per[worst] < 0 ? 'calante' : 'crescente') + ' di ' + Math.abs(s.per[worst]) + ' cents.';
    else if (!unheard.length) text += ' Tutte le note dentro la tolleranza.';
    if (unheard.length) text += ' Non ho sentito: ' + unheard.join(', ') + '.';
    return text;
  }

  // Scarto medio di ogni nota su più tratti: [{ v: semitoni dalla casa, c: cents, n: quante volte }].
  function noteAverages(list) {
    var by = {};
    list.forEach(function (s) { s.notes.forEach(function (v, k) { if (s.per[k] != null) (by[v] = by[v] || []).push(s.per[k]); }); });
    return Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (v) {
      return { v: v, c: Math.round(mean(by[v])), n: by[v].length };
    });
  }
  // Lo stesso sulle ultime partite salvate: `log` è [{ at, per: { semitoni: cents } }], dalla più recente.
  function logAverages(log, runs) {
    var by = {};
    log.slice(0, runs || 8).forEach(function (r) {
      Object.keys(r.per || {}).forEach(function (v) { if (typeof r.per[v] === 'number') (by[v] = by[v] || []).push(r.per[v]); });
    });
    return Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (v) {
      return { v: v, c: Math.round(mean(by[v])), n: by[v].length };
    });
  }
  // La nota su cui lavorare: quella che nelle ultime partite è stata più lontana (almeno due volte, almeno 15 cents).
  function weakNote(log) {
    var best = null;
    logAverages(log, 8).forEach(function (n) {
      if (n.n >= 2 && Math.abs(n.c) >= 15 && (!best || Math.abs(n.c) > Math.abs(best.c))) best = n;
    });
    return best;
  }

  // Da una lista di disegni (file di note) ai tratti di una partita: ogni disegno prima con la cometa in vista,
  // poi al buio. L'ultimo è al buio totale: sparisce anche il percorso.
  function stretchesFor(pats) {
    var out = [];
    pats.forEach(function (p, i) {
      out.push({ notes: p, dark: 0 });
      out.push({ notes: p, dark: i === pats.length - 1 ? 2 : 1 });
    });
    return out;
  }

  // ---- Sessione del giorno: i disegni del passo "Precisione" ----
  // Con una nota debole si lavora su quella: ci si arriva da sotto, con un salto da casa, da sopra.
  var FOCUS = {
    0: [[0, 2, 0, 4, 0], [0, 7, 0, 4, 0], [4, 2, 0, 2, 0]],
    2: [[0, 2, 0, 2, 4], [4, 2, 0, 2, 0], [0, 4, 2, 4, 2]],
    4: [[0, 2, 4, 2, 4], [0, 4, 0, 4, 2], [7, 4, 2, 4, 0]],
    5: [[0, 2, 4, 5, 4], [0, 5, 4, 5, 7], [7, 5, 4, 5, 0]],
    7: [[0, 4, 7, 4, 7], [0, 7, 0, 7, 4], [9, 7, 4, 7, 0]],
    9: [[4, 7, 9, 7, 9], [0, 4, 9, 7, 9], [7, 9, 7, 4, 0]],
    11: [[7, 9, 11, 12, 11], [12, 11, 9, 11, 12], [7, 11, 12, 11, 7]],
    12: [[7, 9, 11, 12, 7], [0, 4, 7, 12, 7], [12, 7, 12, 7, 0]]
  };
  // Senza una nota debole: disegni adatti al livello, che ruotano di giorno in giorno.
  var GENERAL = {
    base: [[0, 2, 4, 2, 0], [0, 2, 0, 2, 4], [4, 2, 0, 2, 0], [0, 2, 4, 5, 4], [0, 4, 2, 4, 0], [0, 2, 4, 5, 7]],
    medio: [[0, 2, 4, 5, 7], [0, 4, 7, 4, 0], [7, 5, 4, 2, 0], [0, 4, 2, 5, 4], [0, 7, 4, 7, 0], [4, 7, 5, 4, 0]],
    avanzato: [[0, 4, 7, 12, 7], [0, 5, 2, 7, 4], [7, 4, 9, 5, 0], [0, 7, 5, 9, 7], [12, 7, 4, 7, 0], [0, 9, 7, 4, 5]]
  };
  function sessionPats(levelId, weak, day) {
    if (weak != null && FOCUS[weak]) return FOCUS[weak];
    var pool = GENERAL[levelId] || GENERAL.avanzato, out = [];
    for (var i = 0; i < 3; i++) out.push(pool[(((day + i) % pool.length) + pool.length) % pool.length]);
    return out;
  }

  // ---- Percorso: tappe che si aprono una dopo l'altra ----
  // `pats`: tappa a tratti. `ex`: un esercizio della palestra, in Allenati. `song`: un brano del canzoniere.
  var PERCORSO = [
    { id: 'casa', name: 'Casa', text: 'La nota di casa, tenuta ferma.', pats: [[0, 0, 0], [0, 0, 0]] },
    { id: 'passi', name: 'Passi vicini', text: 'Do, re e mi: passi piccoli.', pats: [[0, 2, 4, 2, 0], [0, 2, 0, 2, 4]] },
    { id: 'terze', name: 'Terze', text: 'Salti di terza fra do e mi.', pats: [[0, 4, 0, 4, 2], [0, 2, 4, 0, 4]] },
    { id: 'quinte', name: 'Quinte', text: 'Do, mi e sol: fino alla quinta.', pats: [[0, 4, 7, 4, 0], [0, 7, 0, 4, 7]] },
    { id: 'onde', name: 'Onde', text: 'Piccole onde fra due note vicine, in Allenati.', ex: 'onde' },
    { id: 'scala', name: 'La scala', text: 'Cinque note di fila, a salire e a scendere.', pats: [[0, 2, 4, 5, 7], [7, 5, 4, 2, 0]] },
    { id: 'sirena', name: 'Sirena', text: 'Grandi giri lenti dal grave all’acuto, in Allenati.', ex: 'sirena' },
    { id: 'salti', name: 'Salti', text: 'Salti più larghi, fino alla sesta.', pats: [[0, 7, 4, 9, 7], [0, 5, 2, 7, 4]] },
    { id: 'ottava', name: 'Fino all’ottava', text: 'L’accordo di casa fino al do di sopra.', pats: [[0, 4, 7, 12, 7], [12, 7, 4, 7, 0]] },
    { id: 'brano', name: 'Bella ciao', text: 'Un brano intero, riga per riga, in Allenati.', song: 'bella-ciao' }
  ];

  // ---- Progressi ----
  // `history`: le partite salvate, [{ at, acc (0..1), mode }]. Media della parte nella scia per settimana:
  // l'ultima voce è la settimana in corso (gli ultimi 7 giorni), prima le precedenti.
  function weeks(history, now, count) {
    var W = 7 * 864e5, out = [];
    for (var i = 0; i < count; i++) out.push([]);
    history.forEach(function (h) {
      if (typeof h.acc !== 'number' || typeof h.at !== 'number') return;
      var w = Math.floor((now - h.at) / W);
      if (w >= 0 && w < count) out[count - 1 - w].push(h.acc);
    });
    return out.map(function (a) { return { pct: a.length ? Math.round(100 * mean(a)) : null, n: a.length }; });
  }

  root.Tratti = { ARRIVE: ARRIVE, LEAVE: LEAVE, PASS: PASS, PERCORSO: PERCORSO, noteDur: noteDur, sample: sample, stats: stats,
    describe: describe, far: far, semis: semis, noteAverages: noteAverages, logAverages: logAverages, weakNote: weakNote, stretchesFor: stretchesFor,
    sessionPats: sessionPats, weeks: weeks };
})(window);
