// ClearVoicing — "suono a file": the chords are mixed in JavaScript into a WAV file and played by a plain
// <audio> element. No AudioContext ever produces sound, so the iOS Web Audio wedge (every AudioContext born
// 'suspended' until the phone is restarted, see AI_MEMORY.md §8) cannot silence the app.
//
// What this file does:
//   Campioni  — fetches the same mp3 samples Tone.js used (service-worker cached) and decodes them with an
//               OfflineAudioContext at 22050 Hz. An offline context renders into memory and has no output, so
//               it never opens the audio session; HarmonyArchitect's own on-device logs showed decodeAudioData
//               working even while every real-time context was wedged.
//   rendi     — mixes notes (nearest sample, pitch-shifted by resampling, Tone.Sampler-like envelope), clicks
//               and earcons into one Float32Array, with the same chain Tone had: reverb (decay 1.8 s, wet 0.2)
//               and a lowpass at 8 kHz on the instruments; clicks and earcons dry, as before.
//   Uscita    — one <audio> element (SuonoFile.Lettore) plus "cues": functions fired when the file actually
//               reaches a given time (note highlights, countdown numbers), so the picture follows the sound.
//   LettoreWA — the same player on a Web Audio context, playing the same mix: the second road for when the
//               <audio> element's clock is stuck (iOS 26 Home Screen apps after a close). sondaWA tells, inside
//               a tap, whether a context's clock really runs. audio_engine.js chooses the road (_fileProbe).
//
// No DOM at load time: the Node tests in WebVersion/tests/run.js load it with require().
(function (root) {
    'use strict';
    var SF = root.SuonoFile || (typeof require === 'function' ? require('./suono-file.js') : null);

    var FREQ = 22050;            // output and decode rate: Tone's chain cut everything above 8 kHz anyway
    var MAX_SEC = 4.3;           // longest part of a sample kept: Ultra Slow note (3.69 s) + release, shifted up
    var RILASCIO = 0.1;          // Tone.Sampler default release ...
    var TAU = 0.018;             // ... with its exponential curve (time constant Tone uses for 0.1 s)
    var ATTACCO = 0.002;         // tiny fade-in so a sample never starts with a click
    var MEMORIA_MAX = 48e6;      // bytes of decoded samples kept before background loading stops

    function ATTESA() { return SF.ATTESA; }

    /* ───────────────────────── samples ───────────────────────── */

    // Decoder backed by an OfflineAudioContext: no output, no audio session. Returns null if the browser has none.
    function decoderOffline() {
        var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
        if (!OAC) return null;
        var ctx = null;
        try { ctx = new OAC(1, 1, FREQ); } catch (e) { try { ctx = new OAC(1, 1, 44100); } catch (e2) { return null; } }
        var dec = function (buf) {
            return new Promise(function (ok, ko) {
                var chiuso = false;
                var t = setTimeout(function () { if (!chiuso) { chiuso = true; ko(new Error('decode timeout')); } }, 8000);
                var bene = function (ab) { if (chiuso) return; chiuso = true; clearTimeout(t); ok(ab); };
                var male = function (e) { if (chiuso) return; chiuso = true; clearTimeout(t); ko(e || new Error('decode failed')); };
                try {
                    var p = ctx.decodeAudioData(buf, bene, male);
                    if (p && p.then) p.then(bene, male);
                } catch (e) { male(e); }
            }).then(function (ab) {
                var n = ab.length, ch = ab.numberOfChannels, dati = new Float32Array(n);
                for (var c = 0; c < ch; c++) {
                    var d = ab.getChannelData(c);
                    for (var i = 0; i < n; i++) dati[i] += d[i] / ch;
                }
                return { dati: dati, freq: ab.sampleRate };
            });
        };
        dec.nome = 'OfflineAudioContext ' + ctx.sampleRate + ' Hz';
        return dec;
    }

    // Keeps at most MAX_SEC seconds, fades the cut end, stores as 16 bit to halve the memory.
    function conserva(dec) {
        var max = Math.round(MAX_SEC * dec.freq), n = Math.min(dec.dati.length, max), out = new Int16Array(n);
        var sfuma = dec.dati.length > max ? Math.round(0.02 * dec.freq) : 0;
        for (var i = 0; i < n; i++) {
            var x = dec.dati[i];
            if (sfuma && i >= n - sfuma) x *= (n - i) / sfuma;
            out[i] = x >= 1 ? 32767 : x <= -1 ? -32767 : Math.round(x * 32767);
        }
        return { dati: out, freq: dec.freq, durata: n / dec.freq };
    }

    // Store of decoded samples, by URL. richiedi() puts URLs at the front of the queue (a PLAY is waiting);
    // riscalda() adds them at the back (background warm-up, stops past MEMORIA_MAX).
    function Campioni(opz) {
        opz = opz || {};
        var self = this;
        var carica = opz.carica || function (url) {
            return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
        };
        var ATTESA_RETE = opz.attesaRete || 15000;     // a download that hangs must not hold its slot for ever
        function scarica(url) {
            return new Promise(function (ok, ko) {
                var t = setTimeout(function () { ko(new Error('download timeout')); }, ATTESA_RETE);
                Promise.resolve().then(function () { return carica(url); }).then(function (b) { clearTimeout(t); ok(b); }, function (e) { clearTimeout(t); ko(e); });
            });
        }
        // Two decodes in a row that never answer: the decoder is stuck (it happened nowhere so far, but an
        // iPhone whose audio is broken might do it). Then the rest fail at once and the built-in sound plays.
        var timeoutDiFila = 0, decoderFermo = false;
        var decodifica = opz.decodifica || decoderOffline();
        var registro = opz.registro || function () {};
        var pronti = {}, falliti = {}, attese = {}, coda = [], inCorso = 0, byte = 0, PARALLELI = 2;
        this.decoder = decodifica ? (decodifica.nome || 'personalizzato') : 'nessuno (suono sintetico)';

        function lavora() {
            while (inCorso < PARALLELI && coda.length) {
                var v = coda.shift();
                if (pronti[v.url] || falliti[v.url] || (!v.prioritaria && byte > MEMORIA_MAX)) {
                    delete attese[v.url]; v.fatto(); continue;
                }
                inCorso++;
                (function (v) {
                    var t0 = Date.now();
                    Promise.resolve().then(function () {
                        if (!decodifica) throw new Error('no decoder');
                        if (decoderFermo) throw new Error('decoder stuck');
                        return scarica(v.url);
                    }).then(decodifica).then(function (dec) {
                        var c = conserva(dec);
                        pronti[v.url] = c; byte += c.dati.length * 2; timeoutDiFila = 0;
                        if (v.prioritaria) registro('campione ' + nomeBreve(v.url) + ' pronto in ' + (Date.now() - t0) + ' ms');
                    }, function (e) {
                        falliti[v.url] = (e && e.message) || String(e);
                        if (falliti[v.url] === 'decode timeout' && ++timeoutDiFila >= 2 && !decoderFermo) {
                            decoderFermo = true;
                            registro('decoder FERMO: due decodifiche senza risposta — suono sintetico per i campioni restanti');
                        }
                        registro('campione ' + nomeBreve(v.url) + ' NON decodificato: ' + falliti[v.url] + ' — suono sintetico al suo posto');
                    }).then(function () {
                        inCorso--; delete attese[v.url]; v.fatto(); lavora();
                    });
                })(v);
            }
        }
        function metti(url, prioritaria) {
            if (pronti[url] || falliti[url]) return Promise.resolve();
            var a = attese[url];
            if (a) {
                if (prioritaria && !a.voce.prioritaria) {      // already queued in the background: move it up
                    a.voce.prioritaria = true;
                    var k = coda.indexOf(a.voce);
                    if (k > 0) { coda.splice(k, 1); coda.unshift(a.voce); }
                }
                return a.promessa;
            }
            var voce = { url: url, prioritaria: !!prioritaria, fatto: null };
            var promessa = new Promise(function (r) { voce.fatto = r; });
            attese[url] = { voce: voce, promessa: promessa };
            if (prioritaria) coda.unshift(voce); else coda.push(voce);
            lavora();
            return promessa;
        }
        this.richiedi = function (urls) { return Promise.all(urls.map(function (u) { return metti(u, true); })); };
        this.riscalda = function (urls) { urls.forEach(function (u) { metti(u, false); }); };
        this.pronto = function (url) { return !!(pronti[url] || falliti[url]); };
        this.get = function (url) { return pronti[url] || null; };
        this.conteggio = function () {
            return { pronti: Object.keys(pronti).length, falliti: Object.keys(falliti).length, inCoda: coda.length + inCorso, mb: Math.round(byte / 1e5) / 10, decoderFermo: decoderFermo };
        };
        this._self = self;
    }
    function nomeBreve(url) { return String(url).split('/').slice(-2).join('/'); }

    /* ───────────────────────── mixing ───────────────────────── */

    // One sampled note: resampling gives the pitch, then Tone.Sampler's envelope (no attack, hold for dur,
    // exponential release of 0.1 s).
    function aggiungiCampione(mix, ev, freq) {
        var c = ev.campione, d = c.dati, n = d.length;
        var passo = Math.pow(2, (ev.midi - c.midi) / 12) * c.freq / freq;
        var i = Math.round((ATTESA() + ev.t) * freq);
        var nTenuta = Math.max(1, Math.round(Math.max(0.02, ev.dur) * freq));
        var nRil = Math.round(RILASCIO * freq), nAtt = Math.max(1, Math.round(ATTACCO * freq));
        var cala = Math.exp(-1 / (TAU * freq)), g = ev.gain / 32767, inv = 1, pos = 0, fine = nTenuta + nRil;
        for (var k = 0; k < fine && i < mix.length; k++, i++) {
            var a = pos | 0;
            if (a + 1 >= n) break;
            var x = d[a] + (d[a + 1] - d[a]) * (pos - a);
            if (k < nAtt) mix[i] += x * g * (k / nAtt);
            else if (k < nTenuta) mix[i] += x * g;
            else { inv *= cala; mix[i] += x * g * inv; }
            pos += passo;
        }
    }

    // Sine or band-limited sawtooth partials under an exponential ramp, like the oscillators the app used for
    // clicks and earcons: gain from ev.gain down to 0.001 at ev.dur, partial j starting at ev.ritardi[j].
    function aggiungiTono(mix, ev, freq) {
        var i0 = Math.round((ATTESA() + ev.t) * freq), n = Math.round(ev.dur * freq);
        var r = Math.pow(0.001 / ev.gain, 1 / Math.max(1, n));
        for (var j = 0; j < ev.hz.length; j++) {
            var f = ev.hz[j], ritardo = Math.round(((ev.ritardi && ev.ritardi[j]) || 0) * freq);
            var armoniche = ev.forma === 'dente' ? Math.max(1, Math.floor(freq / 2 * 0.95 / f)) : 1;
            var g = ev.gain;
            for (var k = 0; k < n; k++, g *= r) {
                if (k < ritardo) continue;
                var idx = i0 + k;
                if (idx >= mix.length) break;
                var t = (k - ritardo) / freq, s = 0;
                if (armoniche === 1) s = Math.sin(2 * Math.PI * f * t);
                else for (var h = 1; h <= armoniche; h++) s += (h % 2 ? 1 : -1) * Math.sin(2 * Math.PI * f * h * t) / h;
                if (armoniche > 1) s *= 2 / Math.PI;
                mix[idx] += s * g;
            }
        }
    }

    // Small Schroeder reverb (4 damped combs + 2 allpass), scaled so its impulse response carries the same
    // energy as Tone.Reverb's normalised convolver (≈0.125), mixed equal-power at wet 0.2 like Tone.
    var RIV = { combs: [779, 809, 746, 711], allpass: [278, 221], smorza: 0.25, decadimento: 1.8, preRitardo: 0.01, wet: 0.2 };
    // Works in place, one sample at a time, so a long file (the 5-step blend) needs no second buffer.
    var scalaRiv = {};
    function riverbero(x, freq, soloCoda) {
        var n = x.length, pre = Math.max(1, Math.round(RIV.preRitardo * freq)), preBuf = new Float32Array(pre), pp = 0;
        var combs = RIV.combs.map(function (c) {
            var L = Math.round(c * freq / 22050);
            return { b: new Float32Array(L), p: 0, mem: 0, fb: Math.pow(10, -3 * L / (RIV.decadimento * freq)) };
        });
        var aps = RIV.allpass.map(function (a) { return { b: new Float32Array(Math.round(a * freq / 22050)), p: 0 }; });
        if (!soloCoda && scalaRiv[freq] === undefined) scalaRiv[freq] = taraRiverbero(freq);
        var secco = soloCoda ? 0 : Math.cos(RIV.wet * Math.PI / 2);
        var umido = soloCoda ? 1 : Math.sin(RIV.wet * Math.PI / 2) * scalaRiv[freq];
        var sm = RIV.smorza, c, a, cb, ap, y, w, bv;
        for (var i = 0; i < n; i++) {
            var secca = x[i], ingresso = preBuf[pp];
            preBuf[pp] = secca; if (++pp >= pre) pp = 0;
            w = 0;
            for (c = 0; c < combs.length; c++) {
                cb = combs[c]; y = cb.b[cb.p];
                cb.mem = y * (1 - sm) + cb.mem * sm;
                cb.b[cb.p] = ingresso + cb.mem * cb.fb;
                if (++cb.p >= cb.b.length) cb.p = 0;
                w += y;
            }
            for (a = 0; a < aps.length; a++) {
                ap = aps[a]; bv = ap.b[ap.p];
                ap.b[ap.p] = w + bv * 0.5;
                w = bv - w * 0.5;
                if (++ap.p >= ap.b.length) ap.p = 0;
            }
            x[i] = secca * secco + w * umido;
        }
        return x;
    }
    function taraRiverbero(freq) {
        var imp = new Float32Array(Math.round(2.5 * freq)); imp[0] = 1;
        var ir = riverbero(imp, freq, true), e = 0;
        for (var i = 0; i < ir.length; i++) e += ir[i] * ir[i];
        return e > 0 ? Math.sqrt(0.125 / e) : 0;
    }

    // Biquad lowpass (RBJ), Q = 1, like Tone.Filter(8000, 'lowpass').
    function passaBasso(x, freq, f0) {
        var w = 2 * Math.PI * f0 / freq, cw = Math.cos(w), al = Math.sin(w) / 2;
        var a0 = 1 + al, b0 = (1 - cw) / 2 / a0, b1 = (1 - cw) / a0, b2 = b0, a1 = -2 * cw / a0, a2 = (1 - al) / a0;
        var x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (var i = 0; i < x.length; i++) {
            var v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
            x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
        }
        return x;
    }

    // eventi: { tipo: 'nota', t, dur, gain, midi, campione: { dati, freq, midi } | null, prog }
    //         { tipo: 'tono', t, dur, gain, hz: [..], forma: 'seno' | 'dente', ritardi: [..] }
    // t in seconds from the start of the music (the file starts with SuonoFile.ATTESA of silence).
    // Returns the audio object of SuonoFile (blob, url, durata, attesa, picco, limitati) plus .ms.
    function rendi(eventi, opz) {
        opz = opz || {};
        var t0 = Date.now(), freq = FREQ, fine = 0, i, ev;
        for (i = 0; i < eventi.length; i++) {
            ev = eventi[i];
            var durata = ev.tipo === 'nota' ? (ev.campione ? ev.dur + RILASCIO : SF.fineNota({ t: 0, d: ev.dur, prog: ev.prog })) : ev.dur;
            fine = Math.max(fine, ev.t + durata);
        }
        var haNote = eventi.some(function (e) { return e.tipo === 'nota'; });
        var coda = haNote && opz.riverbero !== false ? RIV.decadimento * 0.6 : 0.15;
        var n = Math.ceil((ATTESA() + fine + coda) * freq);
        var mix = new Float32Array(n), sintetiche = 0;
        for (i = 0; i < eventi.length; i++) {
            ev = eventi[i];
            if (ev.tipo !== 'nota') continue;
            if (ev.campione) aggiungiCampione(mix, ev, freq);
            else { sintetiche++; SF.sintetico(mix, { t: ev.t, d: ev.dur, p: ev.midi, v: 127, prog: ev.prog || 0 }, ev.gain * 0.5, freq); }
        }
        if (haNote) {                                   // instruments through reverb and lowpass ...
            if (opz.riverbero !== false) riverbero(mix, freq);
            passaBasso(mix, freq, 8000);
        }
        for (i = 0; i < eventi.length; i++) {           // ... clicks and earcons dry, as they were
            if (eventi[i].tipo === 'tono') aggiungiTono(mix, eventi[i], freq);
        }
        var audio = SF.daMix(mix, freq, { normalizza: false });
        audio.mix = mix;                                // the same samples, for the Web Audio road (LettoreWA)
        audio.ms = Date.now() - t0;
        audio.sintetiche = sintetiche;
        return audio;
    }

    // The two earcons and the count-in click, as the app played them with oscillators.
    var TONI = {
        giusto: function () { return [{ tipo: 'tono', t: 0, dur: 0.3, gain: 0.15, hz: [523.25, 659.25], ritardi: [0, 0.05], forma: 'seno' }]; },
        sbagliato: function () { return [{ tipo: 'tono', t: 0, dur: 0.25, gain: 0.15, hz: [200, 212], forma: 'dente' }]; },
        clic: function (t, dur) { return { tipo: 'tono', t: t || 0, dur: dur || 0.02, gain: 0.3, hz: [1000], forma: 'seno' }; }
    };

    /* ───────────────────────── output ───────────────────────── */

    // An <audio> element plus cues fired on the file's own clock.
    function Uscita(nome, registro) {
        var lettore = new SF.Lettore();
        var attuale = null, giro = 0, timer = null;
        registro = registro || function () {};
        this.nome = nome;
        this.lettore = lettore;
        this.sbloccato = null;
        var self = this;
        this.sblocca = function (fatto) {
            lettore.sblocca(function (ok) { self.sbloccato = ok; if (fatto) fatto(ok); });
        };
        this.prepara = function () { lettore.prepara(); };
        // segnali: [{ t, fn }] in seconds from the start of the music
        this.suona = function (audio, segnali, fine) {
            var mio = ++giro;
            clearTimeout(timer);
            if (attuale && attuale !== audio && !attuale.tieni) SF.libera(attuale);   // tieni: reused (earcons)
            attuale = audio;
            var lista = (segnali || []).slice().sort(function (a, b) { return a.t - b.t; }), k = 0;
            function scorri() {
                if (mio !== giro) return;
                var pos = lettore.tempo() - audio.attesa;
                while (k < lista.length && lista[k].t <= pos + 0.008) {
                    try { lista[k].fn(); } catch (e) { registro('segnale ' + nome + ' THREW: ' + e.message); }
                    k++;
                }
                if (k < lista.length) timer = setTimeout(scorri, Math.max(4, Math.min(30, (lista[k].t - pos) * 1000 - 4)));
            }
            lettore.suona(audio, {
                inizio: function () { if (mio === giro) scorri(); },
                fine: function (esito) {
                    if (mio !== giro) return;
                    if (esito === 'finito') { while (k < lista.length) { try { lista[k].fn(); } catch (e) { /* niente */ } k++; } }
                    clearTimeout(timer);
                    registro(nome + ': ' + esito + (esito === 'finito' ? '' : ' (passi: ' + lettore.registro().slice(-5).join(' > ') + ')'));
                    if (fine) fine(esito);
                }
            });
        };
        this.ferma = function () {
            giro++;
            clearTimeout(timer);
            lettore.ferma();
            if (attuale && !attuale.tieni) SF.libera(attuale);
            attuale = null;
        };
        this.attuale = function () { return attuale; };
        this.stato = function () { return lettore.stato(); };
        this.tempo = function () { return lettore.tempo(); };
        // Another road: a fresh <audio> element or a LettoreWA. The old player is stopped and taken away.
        this.cambiaLettore = function (nuovo) {
            giro++;
            clearTimeout(timer);
            try { lettore.togli(); } catch (e) { /* niente */ }
            if (attuale && !attuale.tieni) SF.libera(attuale);
            attuale = null;
            lettore = nuovo; self.lettore = nuovo; self.sbloccato = true;
        };
    }

    /* ───────────────────────── the Web Audio road ───────────────────────── */

    // Same interface and outcomes as SuonoFile.Lettore ('finito', 'interrotto', 'errore', 'bloccato'),
    // playing audio.mix through one AudioBufferSourceNode. Several players can share one context.
    function LettoreWA(ctx) {
        var giro = 0, stato = 'fermo', cb = null, sorgente = null, inizio = 0, timer = null, registro = [];
        function nota(s) { registro.push(s); if (registro.length > 40) registro.shift(); }
        function spegni() {
            var s = sorgente; sorgente = null;
            if (!s) return;
            s.onended = null;
            try { s.stop(); } catch (e) { /* niente */ }
            try { s.disconnect(); } catch (e2) { /* niente */ }
        }
        function chiudi(esito) {
            if (stato === 'fermo') return;
            nota('fine: ' + esito);
            var c = cb; cb = null; stato = 'fermo';
            clearTimeout(timer); spegni();
            if (c && c.fine) c.fine(esito);
        }
        function riprendi() {
            try { if (ctx.state !== 'running' && ctx.resume) { var p = ctx.resume(); if (p && p.then) p.then(function () {}, function () {}); } } catch (e) { /* niente */ }
        }
        try {
            ctx.addEventListener('statechange', function () {
                if (stato === 'suona' && ctx.state !== 'running') { nota('contesto: ' + ctx.state); chiudi('interrotto'); }
            });
        } catch (e) { /* niente */ }
        this.sblocca = function (fatto) {
            riprendi();
            try { var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch (e) { /* niente */ }
            if (fatto) fatto(true);
        };
        this.prepara = function () { riprendi(); };
        this.suona = function (audio, richiami) {
            spegni(); clearTimeout(timer);
            var mio = ++giro;
            cb = richiami || {}; stato = 'avvio'; nota('avvio (' + ctx.state + ')');
            riprendi();
            var s;
            try {
                if (!audio.mix) throw new Error('no mix');
                var buf = ctx.createBuffer(1, audio.mix.length, audio.freq);
                if (buf.copyToChannel) buf.copyToChannel(audio.mix, 0); else buf.getChannelData(0).set(audio.mix);
                s = ctx.createBufferSource();
                s.buffer = buf;
                s.connect(ctx.destination);
                inizio = ctx.currentTime + 0.03;
                s.onended = function () { if (mio === giro && sorgente === s) { sorgente = null; chiudi('finito'); } };
                sorgente = s;
                s.start(inizio);
            } catch (e) { nota('avvio: ' + e.message); chiudi('errore'); return; }
            var c0 = ctx.currentTime, t0 = Date.now();
            (function guarda() {
                if (mio !== giro || stato === 'fermo') return;
                var ora = ctx.currentTime;
                if (stato === 'avvio' && ora >= inizio) { stato = 'suona'; nota('suona'); if (cb && cb.inizio) cb.inizio(); }
                if (Date.now() - t0 >= 1500) {
                    if (ora - c0 < 0.25) { nota('orologio fermo (' + ctx.state + ')'); chiudi('bloccato'); }
                    return;                                  // the clock runs: onended takes it from here
                }
                timer = setTimeout(guarda, 40);
            })();
        };
        this.ferma = function () {
            giro++; cb = null;
            clearTimeout(timer);
            if (stato !== 'fermo') nota('fermato');
            stato = 'fermo';
            spegni();
        };
        this.togli = function () { this.ferma(); };
        this.tempo = function () { return stato === 'fermo' ? 0 : Math.max(0, ctx.currentTime - inizio); };
        this.stato = function () { return stato; };
        this.registro = function () { return registro.slice(); };
        this.elemento = null;
    }

    // Inside a tap: does this context's clock really run? Plays 1 s of silence and looks after 0.9 s.
    // If resume() is refused (iOS 26 Home Screen apps: "InvalidStateError: Failed to start the audio device"),
    // tries once suspend() then resume(), a workaround reported to bring such a context back.
    function sondaWA(ctx, fatto) {
        var finito = false, c0 = 0, nota = '';
        function esito(ok, motivo) { if (finito) return; finito = true; fatto(ok, motivo); }
        function nome(e) { return (e && e.name) || '?'; }
        function riprova(e) {
            nota = 'resume refused ' + nome(e);
            try {
                ctx.suspend().then(function () { return ctx.resume(); })
                    .then(function () { nota += ', suspend+resume ok'; }, function (e2) { nota += ', suspend+resume refused ' + nome(e2); });
            } catch (e3) { nota += ', suspend+resume threw'; }
        }
        try {
            if (ctx.resume) {
                var p = ctx.resume();
                if (p && p.then) p.then(function () {}, riprova);
            }
            var s = ctx.createBufferSource();
            s.buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 1.0), ctx.sampleRate);
            s.connect(ctx.destination);
            s.start(0);
            c0 = ctx.currentTime;
        } catch (e) { esito(false, 'exception ' + e.message); return; }
        setTimeout(function () {
            var d = ctx.currentTime - c0;
            if (ctx.state === 'running' && d > 0.3) esito(true, nota);
            else esito(false, (nota ? nota + '; ' : '') + ctx.state + ', clock +' + d.toFixed(2) + ' s');
        }, 900);
    }

    var api = { FREQ: FREQ, MAX_SEC: MAX_SEC, Campioni: Campioni, decoderOffline: decoderOffline, conserva: conserva,
        rendi: rendi, TONI: TONI, Uscita: Uscita, LettoreWA: LettoreWA, sondaWA: sondaWA,
        _riverbero: riverbero, _passaBasso: passaBasso };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.CVFileAudio = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
