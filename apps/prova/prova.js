// Prova della settimana: la prova sempre uguale, la misura nota per nota, il punteggio, lo storico e la copia
// di sicurezza. Qui c'è solo logica, senza pagina e senza audio: così le prove automatiche (apps/tests/run.js) la
// usano fuori dal browser, con voci sintetiche di cui si conosce l'intonazione vera.
// La prova è congelata (docs/decisioni.md, 18 dicembre 2026): frasi, tempi e punteggio non cambiano, altrimenti
// i numeri di settimana in settimana non si confrontano più.
(function (root) {
  'use strict';

  // Una prova per livello, ognuna sempre uguale: 8 frasi di 3 note, in semitoni dal "do" della prova. Il "do" sta
  // `below` semitoni sotto la nota comoda cantata all'inizio di ogni prova, così la nota comoda sta al centro delle
  // note del livello (livello 1: da 4 sotto a 4 sopra; livello 2: da 6 sotto a 6 sopra).
  // Livello 1, per chi comincia: nessuna frase va oltre la terza, né per salto né in tutto.
  // Livello 2: aggiunge do-mi-sol, la quarta, la quinta e il la in alto.
  var LEVELS = {
    1: { below: 1, desc: 'passi e terze, nessuna frase va oltre la terza.', phrases: [
      { name: 'Passi in su', v: [0, 2, 4] },
      { name: 'Passi in giù', v: [4, 2, 0] },
      { name: 'Su e giù', v: [0, 2, 0] },
      { name: 'Giù e su', v: [4, 2, 4] },
      { name: 'Il mezzo tono', v: [4, 5, 4] },
      { name: 'Terza in su', v: [0, 4, 2] },
      { name: 'Terza in giù', v: [4, 0, 2] },
      { name: 'La terza sotto', v: [0, -3, 0] }
    ] },
    2: { below: 3, desc: 'aggiunge do-mi-sol, la quarta, la quinta e il la in alto.', phrases: [
      { name: 'Passi in su', v: [0, 2, 4] },
      { name: 'Passi in giù', v: [4, 2, 0] },
      { name: 'Salti in su', v: [0, 4, 7] },
      { name: 'Salti in giù', v: [7, 4, 0] },
      { name: 'La quarta', v: [0, 5, 4] },
      { name: 'Fino al la', v: [4, 7, 9] },
      { name: 'La terza sotto', v: [0, -3, 0] },
      { name: 'La quinta', v: [0, 7, 4] }
    ] }
  };
  var LEVEL_UP = 80;                  // media delle ultime 3 prove del livello 1 da cui l'app propone il livello 2
  var ND = 1.2;                       // secondi per ogni nota cantata dall'allievo
  var ARRIVE = 0.35, LEAVE = 0.08;    // ogni nota si misura a voce ferma: da 0,35 s dopo l'inizio a 0,08 s prima della fine
  var MIN_SAMPLES = 5;                // con meno letture la nota resta "non sentita"
  var LDUR = 0.72, LGAP = 0.12;       // note di esempio al pianoforte: durata e pausa
  var CASA_LO = 52, CASA_HI = 79;     // la nota comoda si tiene fra Mi3 e Sol5

  var IT = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
  var SOL = ['do', 'do♯', 're', 're♯', 'mi', 'fa', 'fa♯', 'sol', 'sol♯', 'la', 'la♯', 'si'];
  function noteName(m) { m = Math.round(m); return IT[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }
  function solf(v) { return SOL[((v % 12) + 12) % 12]; }
  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function signed(c) { return (c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c); }

  // Ogni nota vale da 0 a 100: 100 entro 15 cents, poi scende in linea retta fino a 0 a un semitono (100 cents).
  // Una nota non sentita vale 0.
  function noteScore(c) { if (c == null) return 0; var a = Math.abs(c); return a <= 15 ? 100 : a >= 100 ? 0 : Math.round(100 * (100 - a) / 85); }
  function phraseScore(per) { return Math.round(mean(per.map(noteScore))); }

  // ---- La nota di casa ----
  // Si canta all'inizio di ogni prova: la voce cambia da un giorno all'altro e, fra gli 11 e i 14 anni, scende con
  // la muta. È la prima nota tenuta 0,6 secondi senza scostarsi più di un semitono e mezzo; se dopo 4 secondi di
  // voce non c'è ancora, vale il valore centrale di tutto quello che è stato cantato (come in Canta con Lu e Sirena).
  function casaFinder() {
    var first = [], firstT = 0, all = [], sung = 0, lastV = -9;
    var f = { hold: 0, sung: 0, m: NaN };
    // t: secondi, dt: secondi dall'ultima lettura, m: nota letta (NaN se non si sente la voce). Dà la casa o null.
    f.step = function (t, dt, m) {
      var voiced = m === m;
      if (voiced) {
        if (!first.length || Math.abs(m - median(first)) > 1.5) { first = []; firstT = t; }
        first.push(m);
        if (all.length < 600) all.push(m);
        sung += dt;
        lastV = t;
      } else if (t - lastV > 0.3) first = [];
      f.hold = first.length ? Math.min(1, (t - firstT) / 0.6) : 0;
      f.sung = sung;
      f.m = m;
      if (first.length && t - firstT >= 0.6) return median(first);
      if (sung > 4) return median(all);
      return null;
    };
    return f;
  }
  // La casa usata dalla prova (arrotondata al semitono) e il "do" del livello.
  function casaFor(m, level) {
    var casaR = Math.round(clamp(m, CASA_LO, CASA_HI));
    return { casaR: casaR, tonic: casaR - LEVELS[level].below };
  }
  // Le frasi del livello (o solo quelle indicate, per l'esercizio con la guida) nella tonalità di oggi.
  function phrasesFor(level, tonic, only) {
    var list = LEVELS[level].phrases;
    return (only ? only.map(function (i) { return list[i]; }) : list).map(function (t) {
      return { name: t.name, v: t.v, midi: t.v.map(function (v) { return tonic + v; }) };
    });
  }

  // ---- La misura di una frase ----
  // samples: letture {u, m}, u secondi dall'inizio del canto, m nota letta (NaN se non si sente). Per ogni nota lo
  // scarto in cents (negativo = sotto), preso come valore centrale delle letture a voce ferma; un'ottava sopra o
  // sotto vale come la nota giusta (voci che cambiano). null se la voce non si è sentita abbastanza.
  function stats(midi, samples) {
    return midi.map(function (t, k) {
      var d = [];
      samples.forEach(function (q) {
        if (q.m !== q.m) return;
        var kk = Math.floor(q.u / ND), f = q.u - kk * ND;
        if (kk !== k || f < ARRIVE || f > ND - LEAVE) return;
        var m = q.m + 12 * Math.round((t - q.m) / 12);
        d.push((m - t) * 100);
      });
      return d.length >= MIN_SAMPLES ? Math.round(median(d)) : null;
    });
  }

  // ---- Il risultato della prova ----
  // results: per ogni frase { per: [cents, cents, cents] }. Il punteggio è la media delle 24 note.
  function summary(phrases, results) {
    var per = [], items = [];
    results.forEach(function (res, p) {
      var ph = phrases[p];
      res.per.forEach(function (c, k) { per.push(c); items.push({ p: p, k: k, c: c, midi: ph.midi[k], iv: k ? ph.v[k] - ph.v[k - 1] : null }); });
    });
    return {
      score: Math.round(mean(per.map(noteScore))),
      prese: per.filter(function (c) { return c != null && Math.abs(c) <= 50; }).length,
      n: per.length, items: items
    };
  }
  // Ogni livello ha il suo storico: i numeri di due prove diverse non si confrontano.
  function sameLevel(runs, level) { return runs.filter(function (r) { return r.level === level; }); }
  // Confronto con la media delle ultime 3 prove (o meno, se non ci sono): fra una prova e l'altra il punteggio
  // oscilla di qualche punto per caso, quindi l'ultima prova da sola non basta.
  function refAvg(runs) {
    var r = runs.slice(-3);
    if (!r.length) return null;
    return { avg: Math.round(mean(r.map(function (x) { return x.score; }))), n: r.length, last: r[r.length - 1] };
  }
  // L'andamento: media delle ultime 3 contro quella delle (fino a) 3 prima. Da 4 prove in su.
  function trend(scores) {
    if (scores.length < 4) return null;
    var a = mean(scores.slice(-3)), b = scores.slice(-6, -3), mb = mean(b);
    return { now: Math.round(a), before: Math.round(mb), nBefore: b.length, dir: a - mb >= 5 ? 'su' : a - mb <= -5 ? 'giu' : 'stabile' };
  }
  // Livello 2: l'app lo propone quando la media delle ultime 3 prove del livello 1 arriva a 80; decide l'insegnante.
  function levelUp(scores) {
    var l3 = scores.slice(-3);
    if (l3.length < 3) return null;
    var avg = Math.round(mean(l3));
    return avg >= LEVEL_UP ? avg : null;
  }
  // Esercizio con la guida: le frasi sotto i 90 punti, al massimo due, dalla più difficile; se sono tutte sopra, la più bassa.
  function practicePick(scores) {
    var order = scores.map(function (s, p) { return { p: p, s: s }; }).sort(function (a, b) { return a.s - b.s || a.p - b.p; });
    var pick = order.filter(function (x) { return x.s < 90; }).slice(0, 2).map(function (x) { return x.p; });
    return pick.length ? pick : [order[0].p];
  }
  // Su cosa lavorare: il gruppo di note con lo scarto medio più grande, detto a parole, e la frase più difficile.
  // Testi in HTML: i nomi delle frasi sono fissi, scritti qui sopra.
  function work(items, phrases, scores) {
    var groups = [
      { name: 'Nei salti in su', f: function (x) { return x.iv != null && x.iv >= 3; } },
      { name: 'Nei salti in giù', f: function (x) { return x.iv != null && x.iv <= -3; } },
      { name: 'Nei passi vicini', f: function (x) { return x.iv != null && Math.abs(x.iv) <= 2; } },
      { name: 'Sulla prima nota di ogni frase, cantata a memoria', f: function (x) { return x.iv == null; } }
    ].map(function (g) {
      var cs = items.filter(g.f).map(function (x) { return x.c; }).filter(function (c) { return c != null; });
      return { name: g.name, abs: Math.round(mean(cs.map(Math.abs))), sgn: Math.round(mean(cs)), n: cs.length };
    }).filter(function (g) { return g.n; }).sort(function (a, b) { return b.abs - a.abs; });
    var out = [], g = groups[0];
    var unheard = items.filter(function (x) { return x.c == null; }).length;
    if (!g) return ['Non ho sentito la voce: controlla il microfono e la distanza dal telefono.'];
    if (g.abs < 20) out.push('Tutto dentro: in media ' + g.abs + ' cents al massimo. Si può alzare la difficoltà.');
    else if (g.sgn <= -15) out.push(g.name + ' tende a restare <b>sotto</b>: in media ' + Math.abs(g.sgn) + ' cents.');
    else if (g.sgn >= 15) out.push(g.name + ' tende ad andare <b>sopra</b>: in media ' + g.sgn + ' cents.');
    else out.push(g.name + ' è incerto, a volte sopra e a volte sotto: in media ' + g.abs + ' cents lontano.');
    var worst = scores.map(function (s, p) { return { p: p, s: s }; }).sort(function (a, b) { return a.s - b.s; })[0];
    if (worst && worst.s < 80) out.push('La frase più difficile: «' + phrases[worst.p].name + '», ' + worst.s + ' punti.');
    if (unheard) out.push(unheard + (unheard === 1 ? ' nota non sentita: vale 0.' : ' note non sentite: valgono 0.'));
    return out;
  }
  // La casa di oggi accanto a quelle delle ultime prove: se è scesa di 2,5 semitoni o più rispetto alla loro media
  // (con almeno due prove prima), la voce può essere in muta.
  function casaDrop(casaR, prevCasas) {
    if (prevCasas.length < 2) return null;
    var drop = mean(prevCasas) - casaR;
    return drop >= 2.5 ? Math.round(drop) : null;
  }

  // ---- Salvataggio e copia di sicurezza ----
  function num(x, a, b) { if (x === null || x === undefined || x === '') return null; x = Number(x); return isFinite(x) && x >= a && x <= b ? x : null; }
  function pack(students) {
    return { app: 'Prova della settimana', v: 1, students: students.map(function (st) {
      return { id: st.id, name: st.name, level: st.level, runs: st.runs.map(function (r) {
        return { at: r.at.toISOString(), level: r.level, casa: r.casa, score: r.score, items: r.items || null };
      }) };
    }) };
  }
  // Legge i dati salvati o una copia: tiene solo ciò che ha senso e scarta il resto (un file può essere rovinato).
  // Le prove cantate dalla voce finta delle bozze non entrano: non sono di un allievo vero.
  function unpack(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.students)) return null;
    var seen = {}, out = [];
    o.students.forEach(function (s, i) {
      if (!s || typeof s.name !== 'string' || !s.name.trim()) return;
      var id = typeof s.id === 'string' && /^[\w-]{1,40}$/.test(s.id) && !seen[s.id] ? s.id : 'n' + i + '-' + Date.now();
      seen[id] = true;
      var runs = (Array.isArray(s.runs) ? s.runs : []).map(function (r) {
        if (!r || typeof r !== 'object' || r.fake) return null;
        var at = new Date(r.at), score = num(r.score, 0, 100), level = LEVELS[r.level] ? Number(r.level) : null;
        if (isNaN(at.getTime()) || score == null || !level) return null;
        var items = Array.isArray(r.items) ? r.items.map(function (x) {
          return x && typeof x === 'object' ? { p: num(x.p, 0, 20), k: num(x.k, 0, 5), c: num(x.c, -2400, 2400), midi: num(x.midi, 20, 110), iv: num(x.iv, -24, 24) } : null;
        }).filter(function (x) { return x && x.p != null && x.k != null && x.midi != null; }) : null;
        return { at: at, level: level, casa: num(r.casa, 20, 110), score: Math.round(score), items: items };
      }).filter(Boolean).sort(function (a, b) { return a.at - b.at; });
      out.push({ id: id, name: s.name.trim().slice(0, 40), level: LEVELS[s.level] ? Number(s.level) : 1, runs: runs });
    });
    return out;
  }

  root.Prova = { LEVELS: LEVELS, LEVEL_UP: LEVEL_UP, ND: ND, ARRIVE: ARRIVE, LEAVE: LEAVE, MIN_SAMPLES: MIN_SAMPLES, LDUR: LDUR, LGAP: LGAP,
    noteName: noteName, solf: solf, median: median, mean: mean, clamp: clamp, signed: signed,
    noteScore: noteScore, phraseScore: phraseScore, casaFinder: casaFinder, casaFor: casaFor, phrasesFor: phrasesFor, stats: stats,
    summary: summary, sameLevel: sameLevel, refAvg: refAvg, trend: trend, levelUp: levelUp, practicePick: practicePick, work: work,
    casaDrop: casaDrop, pack: pack, unpack: unpack };
})(window);
