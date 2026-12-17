/* Suono a file: calcola il suono in memoria (un file WAV) e lo fa suonare a un normale elemento <audio>.

   Perché: su iPhone, soprattutto nelle app aperte dalla schermata Home, Web Audio (AudioContext) a volte resta muto
   e non riparte più finché non si riavvia il telefono. In tutte le prove fatte sul telefono, invece, un elemento
   <audio> ha sempre suonato. Qui quindi Web Audio non si usa proprio: nessun AudioContext viene mai creato.
   In più un elemento <audio> suona anche con l'interruttore del silenzioso inserito.
   La storia completa è in docs/audio-iphone.md del progetto convertitore-abc
   (https://github.com/Lorenzomeravillia/convertitore-abc) e, per ClearVoicing, in WebVersion/AI_MEMORY.md (sezione 8).
   Questa copia aggiunge: daMix() (impacchetta un mix già calcolato, anche senza normalizzarlo), sintetico()
   (una nota col timbro interno, per chi mescola da sé) e Lettore.sblocca() (autorizza l'elemento dentro un tocco).

   Uso:
     var lavoro = SuonoFile.rendi(eventi, { tracce: 4 }, function (audio) { ... });   // calcolo a pezzi, non blocca la pagina
     var lettore = new SuonoFile.Lettore();
     lettore.prepara();                       // dentro un tocco, se il suono non è ancora pronto
     lettore.suona(audio, { inizio: f, fine: f });   // meglio se dentro il tocco
     lettore.ferma();
     lettore.togli();                         // quando non serve più

   eventi: [{ t: inizio in secondi, d: durata in secondi, p: nota MIDI, v: volume 1-127, prog: strumento General MIDI }]
   audio:  { blob, url, durata (secondi), attesa (secondi di silenzio prima della prima nota), picco, freq }

   Scritto in ES5, senza dipendenze, per funzionare anche sui telefoni vecchi. */
(function (root) {
  'use strict';

  var ATTESA = 0.15;        // silenzio prima della prima nota: l'avvio di <audio> può mangiare i primi millisecondi
  var CODA = 0.35;          // silenzio dopo l'ultima nota
  var TAB = 2048;           // lunghezza delle tabelle d'onda
  var PICCO = 0.85;         // livello massimo del file (1 = fondo scala)
  var ATTESA_AVVIO = 3000;  // millisecondi concessi all'elemento <audio> per partire
  var PROVA_OROLOGIO = 1500; // dopo la partenza: se in questo tempo il file non è andato avanti, il suono è bloccato

  /* ---------- timbro: triangolo + un po' di ottava sopra, senza frequenze oltre il limite del file ---------- */
  var tabelle = {};
  function tabella(pizz, f, freq) {
    var arm = Math.floor(freq / 2 * 0.92 / f);          // armoniche che stanno sotto il limite
    if (arm < 1) arm = 1; if (arm > 31) arm = 31;
    var chiave = (pizz ? 'p' : 's') + arm;
    if (tabelle[chiave]) return tabelle[chiave];
    var tab = new Float32Array(TAB + 1), ottava = pizz ? 0.35 : 0.18, k, n, i;
    for (i = 0; i <= TAB; i++) {
      var x = 2 * Math.PI * i / TAB, s = 0;
      for (k = 0, n = 1; n <= arm; k++, n += 2) s += (k % 2 ? -1 : 1) * Math.sin(n * x) / (n * n);
      s *= 8 / (Math.PI * Math.PI);
      if (arm >= 2) s += ottava * Math.sin(2 * x);
      tab[i] = s;
    }
    tabelle[chiave] = tab;
    return tab;
  }
  // strumenti "pizzicati": pianoforti, chitarre, pizzicato, arpa, strumenti a corde pizzicate
  function pizzicato(prog) { return (prog >= 0 && prog <= 15) || (prog >= 24 && prog <= 31) || prog === 45 || prog === 46 || (prog >= 104 && prog <= 108); }

  function fineNota(ev) {
    var d = Math.max(0.05, ev.d * 0.96);
    return ev.t + (pizzicato(ev.prog) ? Math.min(2.4, Math.max(0.5, d + 0.5)) : d + 0.09);
  }

  function aggiungiNota(mix, ev, vol, freq) {
    var f = 440 * Math.pow(2, (ev.p - 69) / 12);
    if (!(f > 8) || f > freq / 2 * 0.92) return;
    var d = Math.max(0.05, ev.d * 0.96);
    var v = Math.max(0.0002, vol * ((ev.v || 90) / 127));
    var pizz = pizzicato(ev.prog), tab = tabella(pizz, f, freq), tratti;
    if (pizz) {
      var coda = Math.min(2.4, Math.max(0.5, d + 0.5));
      tratti = [[0.006, 0.0001, v * 1.3], [coda - 0.006, v * 1.3, 0.0005]];
    } else {
      var att = Math.min(0.05, d / 3), tenuta = Math.max(att, d - 0.06);
      tratti = [[att, 0.0001, v], [tenuta - att, v, v], [d + 0.09 - tenuta, v, 0.0005]];
    }
    var i = Math.round((ATTESA + ev.t) * freq), fase = 0, passo = f * TAB / freq, n = mix.length;
    if (i < 0) i = 0;
    for (var s = 0; s < tratti.length; s++) {
      var quanti = Math.round(tratti[s][0] * freq);
      if (quanti <= 0) continue;
      var g = tratti[s][1], r = tratti[s][1] === tratti[s][2] ? 1 : Math.pow(tratti[s][2] / tratti[s][1], 1 / quanti);
      for (var k = 0; k < quanti && i < n; k++, i++) {
        var a = fase | 0;
        mix[i] += (tab[a] + (tab[a + 1] - tab[a]) * (fase - a)) * g;
        g *= r; fase += passo; if (fase >= TAB) fase -= TAB;
      }
    }
  }

  /* ---------- file WAV (16 bit, mono) ---------- */
  function wavBytes(campioni, freq, scala) {
    var n = campioni.length, buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
    function testo(p, s) { for (var i = 0; i < s.length; i++) dv.setUint8(p + i, s.charCodeAt(i)); }
    testo(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); testo(8, 'WAVE'); testo(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, freq, true); dv.setUint32(28, freq * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    testo(36, 'data'); dv.setUint32(40, n * 2, true);
    for (var i = 0, p = 44; i < n; i++, p += 2) {
      var x = campioni[i] * scala;
      dv.setInt16(p, x > 1 ? 32767 : x < -1 ? -32767 : Math.round(x * 32767), true);
    }
    return new Uint8Array(buf);
  }
  function base64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 3072) s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + 3072)));
    return root.btoa(s);
  }
  // Limitatore dolce: sotto SOGLIA il suono passa com'è, sopra si piega verso 1 senza mai superarlo.
  var SOGLIA = 0.8;
  function limita(mix) {
    var sopra = 0;
    for (var i = 0; i < mix.length; i++) {
      var x = mix[i], a = x < 0 ? -x : x;
      if (a > SOGLIA) { sopra++; var y = SOGLIA + (1 - SOGLIA) * tanh((a - SOGLIA) / (1 - SOGLIA)); mix[i] = x < 0 ? -y : y; }
    }
    return sopra;
  }
  function tanh(x) { var e = Math.exp(2 * x); return (e - 1) / (e + 1); }
  function impacchetta(mix, freq, opz) {
    var picco = 0, i, scala = 1, limitati = 0;
    if (opz && opz.normalizza === false) limitati = limita(mix);
    for (i = 0; i < mix.length; i++) { var a = mix[i] < 0 ? -mix[i] : mix[i]; if (a > picco) picco = a; }
    if (!(opz && opz.normalizza === false)) scala = picco > 0.0001 ? PICCO / picco : 1;
    var bytes = wavBytes(mix, freq, scala);
    var blob = null, url = null;
    try { blob = new Blob([bytes], { type: 'audio/wav' }); } catch (e) { blob = null; }
    try { if (blob && root.URL && root.URL.createObjectURL) url = root.URL.createObjectURL(blob); } catch (e2) { url = null; }
    return { blob: blob, url: url, bytes: blob ? null : bytes, durata: mix.length / freq, attesa: ATTESA, picco: picco * scala, freq: freq, limitati: limitati };
  }
  // Un mix calcolato altrove (Float32Array a "freq" campioni al secondo, con ATTESA secondi di silenzio all'inizio)
  // diventa un file. opz.normalizza = false: livello lasciato com'è, solo il limitatore dolce sopra 0,8.
  function daMix(mix, freq, opz) { return impacchetta(mix, freq, opz); }

  /* ---------- dall'elenco delle note al file ---------- */
  // opz: { tracce: quante voci suonano insieme (per il volume), subito: true per calcolare tutto in un colpo }
  // Senza "subito" il calcolo va a pezzi di pochi millisecondi e chiama fatto(audio) alla fine; fatto(null) se non riesce.
  // Restituisce un "lavoro": lavoro.annullato = true lo ferma.
  function rendi(eventi, opz, fatto) {
    opz = opz || {};
    var lavoro = { annullato: false }, fine = 0, i;
    for (i = 0; i < eventi.length; i++) fine = Math.max(fine, fineNota(eventi[i]));
    var durata = ATTESA + fine + CODA;
    var freq = durata > 480 ? 11025 : 22050;             // brani molto lunghi: metà qualità, metà memoria
    var vol = 0.22 / Math.sqrt(Math.max(1, opz.tracce || 1));
    var mix;
    try { mix = new Float32Array(Math.ceil(durata * freq)); }
    catch (e) { if (opz.subito) return null; root.setTimeout(function () { fatto(null); }, 0); return lavoro; }
    i = 0;
    if (opz.subito) {
      for (; i < eventi.length; i++) aggiungiNota(mix, eventi[i], vol, freq);
      return impacchetta(mix, freq);
    }
    function pezzo() {
      if (lavoro.annullato) return;
      var t0 = Date.now();
      while (i < eventi.length && Date.now() - t0 < 14) { aggiungiNota(mix, eventi[i], vol, freq); i++; }
      if (i < eventi.length) { root.setTimeout(pezzo, 0); return; }
      var audio = null;
      try { audio = impacchetta(mix, freq); } catch (e) { audio = null; }
      fatto(audio);
    }
    root.setTimeout(pezzo, 0);
    return lavoro;
  }
  function libera(audio) {
    try { if (audio && audio.url && root.URL && root.URL.revokeObjectURL) root.URL.revokeObjectURL(audio.url); } catch (e) { /* niente */ }
  }
  // un suono di prova: una nota sola
  function bip(nota, durata) { return rendi([{ t: 0, d: durata || 0.5, p: nota || 69, v: 100, prog: 73 }], { subito: true }); }

  var silenzio = null, silenzioLungo = null;
  function silenzioUri() {
    if (!silenzio) silenzio = 'data:audio/wav;base64,' + base64(wavBytes(new Float32Array(1102), 22050, 1));
    return silenzio;
  }
  // 0,8 secondi di silenzio a 8000 Hz (13 KB): per la sonda, che guarda se l'orologio dell'elemento avanza
  function silenzioLungoUri() {
    if (!silenzioLungo) silenzioLungo = 'data:audio/wav;base64,' + base64(wavBytes(new Float32Array(6400), 8000, 1));
    return silenzioLungo;
  }

  /* ---------- lettore: un elemento <audio> ---------- */
  // richiami di suona(): inizio() quando parte davvero, fine(esito) con esito:
  //   'finito'      arrivato in fondo
  //   'interrotto'  fermato dal telefono (telefonata, altro suono, comandi sulla schermata di blocco)
  //   'gesto'       il browser vuole un tocco: richiamare suona() dentro il tocco
  //   'errore'      non riesce a suonare questo file
  //   'bloccato'    il telefono dice che suona ma il file non va avanti (succede alle app aperte dalla
  //                 schermata Home su iOS 26 dopo una chiusura): serve un'altra strada, vedi sonda()
  function Lettore(opz) {
    opz = opz || {};
    var doc = root.document, el = doc.createElement('audio');
    el.preload = 'auto';
    el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', '');
    el.style.display = 'none';
    (doc.body || doc.documentElement).appendChild(el);

    var giro = 0, stato = 'fermo', cb = null, attuale = null, ripiego = 0;   // ripiego: 0 indirizzo blob, 1 in preparazione, 2 data URI
    var guardia = null;      // se dopo l'avvio non succede nulla (né suono né errore) non si resta ad aspettare per sempre
    var orologio = null;     // controllo che, partito, il file vada davvero avanti
    var accettato = false;   // play() ha detto di sì
    var registro = [];
    function nota(s) { registro.push(s); if (registro.length > 40) registro.shift(); }
    function svuota() {
      try { el.pause(); } catch (e) { /* niente */ }
      try { el.removeAttribute('src'); el.load(); } catch (e2) { /* niente */ }
    }

    function chiudi(esito) {
      if (stato === 'fermo') return;
      nota('fine: ' + esito);
      var c = cb; cb = null; stato = 'fermo';
      root.clearTimeout(guardia); root.clearTimeout(orologio);
      if (esito === 'bloccato') { giro++; attuale = null; svuota(); }   // niente resta appeso a un elemento che non va
      if (c && c.fine) c.fine(esito);
    }
    function avvia(src, mio) {
      root.clearTimeout(guardia);
      accettato = false;
      guardia = root.setTimeout(function () {
        if (mio !== giro || stato !== 'avvio') return;
        nota('nessuna partenza in ' + (ATTESA_AVVIO / 1000) + ' s' + (accettato ? ' (play accettato)' : ' (play senza risposta)'));
        // Né suono né errore: è il telefono, non il file (un file che non va dà un errore, e lì si riprova
        // come data URI). Sull'iPhone del 17/12/2026 play() restava senza risposta: riprovare costava 3 s in più.
        chiudi('bloccato');
      }, ATTESA_AVVIO);
      try {
        el.src = src;
        var p = el.play();
        if (p && p.then) p.then(function () { if (mio === giro) accettato = true; }, function (e) {
          if (mio !== giro || stato === 'fermo') return;
          var nome = (e && e.name) || 'Errore';
          nota('play rifiutato: ' + nome);
          if (nome === 'AbortError') return;                 // sostituito da un nuovo avvio
          if (nome === 'NotAllowedError') { chiudi('gesto'); return; }
          erroreSorgente();
        });
      } catch (e) { nota('play: eccezione'); chiudi('errore'); }
    }
    // l'indirizzo "blob:" non va: stessa musica come data URI, una volta sola
    function erroreSorgente() {
      if (stato === 'fermo' || ripiego === 1) return;
      if (ripiego === 0 && attuale) {
        var mio = giro;
        if (attuale.bytes) { ripiego = 2; avvia('data:audio/wav;base64,' + base64(attuale.bytes), mio); return; }
        if (attuale.blob && root.FileReader) {
          ripiego = 1; nota('ripiego: data URI');
          var fr = new root.FileReader();
          fr.onload = function () { if (mio !== giro || stato === 'fermo') return; ripiego = 2; avvia(fr.result, mio); };
          fr.onerror = function () { if (mio === giro) { ripiego = 2; chiudi('errore'); } };
          fr.readAsDataURL(attuale.blob);
          return;
        }
      }
      chiudi('errore');
    }
    el.addEventListener('playing', function () {
      if (stato !== 'avvio') return;
      stato = 'suona'; nota('suona');
      root.clearTimeout(guardia);
      var mio = giro, t0 = el.currentTime || 0;
      root.clearTimeout(orologio);
      orologio = root.setTimeout(function () {
        // (el.paused is not trusted here: a pause by the phone already closed with 'interrotto')
        if (mio !== giro || stato !== 'suona' || el.ended) return;
        var t = el.currentTime || 0;
        if (t - t0 >= 0.25) return;
        nota('orologio fermo: ' + t0.toFixed(2) + ' > ' + t.toFixed(2) + ' s in ' + (PROVA_OROLOGIO / 1000) + ' s');
        chiudi('bloccato');
      }, PROVA_OROLOGIO);
      if (cb && cb.inizio) cb.inizio();
    });
    el.addEventListener('ended', function () {
      if (stato !== 'suona' && stato !== 'avvio') return;
      // un "ended" rimasto dal suono di prima (il silenzio di prepara) non deve fermare il suono appena partito
      if (!el.ended && !(el.duration > 0 && el.currentTime >= el.duration - 0.3)) return;
      chiudi('finito');
    });
    el.addEventListener('pause', function () { if (stato === 'suona' && el.paused && !el.ended) chiudi('interrotto'); });
    el.addEventListener('error', function () {
      if (stato !== 'avvio' && stato !== 'suona') return;
      nota('errore sorgente ' + (el.error ? el.error.code : '?'));
      erroreSorgente();
    });

    // Da chiamare dentro un tocco quando il suono vero non è ancora pronto: fa partire un istante di silenzio,
    // così il browser accetta che questo elemento suoni anche un momento dopo, fuori dal tocco.
    this.prepara = function () {
      if (stato !== 'fermo') return;
      stato = 'preparo'; nota('preparo');
      try { el.src = silenzioUri(); var p = el.play(); if (p && p.then) p.then(function () {}, function () {}); } catch (e) { /* niente */ }
    };
    this.suona = function (audio, richiami) {
      giro++; cb = richiami || {}; stato = 'avvio'; attuale = audio; ripiego = 0;
      nota('avvio');
      try {
        if (opz.app && root.navigator && root.navigator.mediaSession && root.MediaMetadata) {
          root.navigator.mediaSession.metadata = new root.MediaMetadata({ title: cb.titolo || opz.app, artist: cb.titolo ? opz.app : '' });
        }
      } catch (e) { /* facoltativo */ }
      if (audio.url) avvia(audio.url, giro); else erroreSorgente();
    };
    // Ferma e toglie la sorgente: il telefono non resta con una sessione audio aperta.
    this.ferma = function () {
      giro++; cb = null;
      root.clearTimeout(guardia); root.clearTimeout(orologio);
      if (stato !== 'fermo') nota('fermato');
      stato = 'fermo'; attuale = null;
      svuota();
    };
    // Dentro un tocco: fa partire 0,8 s di silenzio e guarda se l'orologio dell'elemento avanza davvero.
    // fatto(true) se sì; fatto(false, motivo) se il browser rifiuta o se il file resta fermo.
    // Così si sa se questa strada suona prima di affidarle la musica.
    this.sonda = function (fatto) {
      if (stato !== 'fermo') this.ferma();
      var mio = ++giro, finito = false, t0 = 0;
      stato = 'sonda'; nota('sonda');
      function esito(ok, motivo) {
        if (finito) return; finito = true;
        if (mio === giro) { stato = 'fermo'; svuota(); }
        nota('sonda: ' + (ok ? 'va' : 'NON va (' + motivo + ')'));
        if (fatto) fatto(ok, motivo);
      }
      try {
        el.src = silenzioLungoUri();
        var p = el.play();
        if (p && p.then) p.then(function () {}, function (e) { esito(false, 'rifiutato ' + ((e && e.name) || '?')); });
      } catch (e) { esito(false, 'eccezione'); return; }
      root.setTimeout(function () {
        var t = el.currentTime || 0;
        if (el.ended || t - t0 > 0.3) esito(true);
        else esito(false, 'orologio fermo a ' + t.toFixed(2) + ' s');
      }, 700);
    };
    // Dentro un tocco: fa partire un istante di silenzio, così il browser autorizza questo elemento a suonare
    // anche più tardi, fuori dal tocco. fatto(true) se il browser l'ha accettato, fatto(false) se no.
    this.sblocca = function (fatto) {
      if (stato !== 'fermo') { if (fatto) fatto(true); return; }
      try {
        el.src = silenzioUri();
        var p = el.play();
        nota('sblocco');
        if (p && p.then) p.then(function () { nota('sbloccato'); if (fatto) fatto(true); }, function (e) { nota('sblocco rifiutato: ' + ((e && e.name) || '?')); if (fatto) fatto(false); });
        else if (fatto) fatto(true);
      } catch (e) { nota('sblocco: eccezione'); if (fatto) fatto(false); }
    };
    // Toglie l'elemento dalla pagina: da chiamare se il lettore non serve più.
    this.togli = function () {
      this.ferma();
      try { if (el.parentNode) el.parentNode.removeChild(el); } catch (e) { /* niente */ }
    };
    this.tempo = function () { return el.currentTime || 0; };            // secondi dall'inizio del file
    this.stato = function () { return stato; };
    this.registro = function () { return registro.slice(); };
    this.elemento = el;
  }

  // Una nota col timbro interno, aggiunta a un mix (ev.t in secondi dall'inizio della musica, cioè dopo ATTESA).
  function sintetico(mix, ev, vol, freq) { aggiungiNota(mix, ev, vol, freq); }

  var api = { rendi: rendi, libera: libera, bip: bip, pizzicato: pizzicato, Lettore: Lettore, ATTESA: ATTESA,
    daMix: daMix, sintetico: sintetico, fineNota: fineNota };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SuonoFile = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
