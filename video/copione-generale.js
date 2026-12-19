// Copione del video di presentazione generale (circa 35 s, 1080×1920). Vedi video/LEGGIMI.md.
//   node video/registra.js video/copione-generale.js
//
// Struttura (marketing): problema → agitazione → desiderio → guida → piano in tre passi → invito.
// Il protagonista è chi guarda; l'app è la guida che gli dà un metodo. Prima il bisogno, poi il prodotto.
// Le scene disegnate sono in grafiche.js; i suoni delle grafiche sono pianoforte (campioni dell'app).
const LOGO = '/WebVersion/assets/logos/cv-logo-full.svg';
const SEEN = ['timbrePresets', 'arpeggioBtn', 'revealBtn', 'soloFrame', 'answerBtns', 'voiceLeading', 'tempo', 'session', 'playBtn',
  'smartPractice', 'userProfile'];

// ii–V–I in Do a quattro voci (MIDI, dal basso al soprano): Rem7 → Sol7 → Domaj7.
// Le voci interne si muovono di mezzo tono (Do → Si, Fa → Mi): proprio quello che di solito sfugge.
const VL = [[50, 43, 48], [60, 59, 59], [65, 65, 64], [69, 67, 67]];
const NOMI = ['Il basso', 'Il tenore', 'Il contralto', 'Il soprano'];
const accordo = (i, g = [1, 1, 1, 1]) => VL.map((v, k) => ({ v: k, m: v[i], g: g[k] }));
const NOTA = 300;                                                     // ms per nota, quando una voce suona da sola

module.exports = {
  uscita: 'clearvoicing-presentazione.mp4',
  copertina: 2.6,                                                     // la fascia bianca sotto la domanda: incuriosisce senza svelare
  seme: 16,                                                           // nell'app: Sol minore → Sol maggiore (vedi copione.js)
  memoria: {
    cv_welcome_v1: '1', cv_play_mode: 'Path', cv_theme: 'night',
    coachMarksShown_v2: Object.fromEntries(SEEN.map(i => [i, true])),
    cv_path_v1: { path: 'voci', current: { voci: 'v-3' }, units: { 'v-2': { done: true, recent: '', items: {} } } },
  },
  schermo: { w: 390, h: 844, scala: 1.9 },

  prepara: async (h) => {
    const { page, frame } = h;
    await frame.evaluate(() => document.getElementById('welcome_start').click());
    await frame.waitForFunction(() => window.cvChallenge && window.cvChallenge.voicings && document.getElementById('start_overlay').style.display === 'none');
    await page.evaluate(u => preloadLogo(u), LOGO);
    await h.camera(131, 0);
    await page.evaluate(() => app(false));                            // l'app entra solo dopo, con il piano in tre passi
    await page.evaluate(cfg => voci.prepara(cfg), { voci: VL, nomi: ['Rem7', 'Sol7', 'Domaj7'] });
    await h.cap('Quante note *senti*?', 'Alza il volume', true);
    await h.wait(600);
  },

  gira: async (h) => {
    const { cap, say, wait, page, tap } = h;
    const ev = (fn, arg) => page.evaluate(fn, arg);

    // ── 0-4 s · Aggancio: una domanda d'ascolto, e la risposta che sorprende ──
    await wait(600);                                                  // il video comincia 0,45 s dopo il lampo
    for (let i = 0; i < 3; i++) {
      await h.suona(accordo(i), { dur: 0.85 });
      await ev(i => voci.rivela(i), i);
      await wait(i < 2 ? 740 : 650);
    }
    await cap('Sono *quattro*', 'E ognuna fa la sua strada');
    await ev(() => voci.dividi(1000));
    await wait(500);

    // ── 4-9 s · Il problema, e non è colpa di chi guarda ───────────────────
    await ev(() => voci.evidenzia(3));
    await cap('Senti *la più alta*', 'Le altre si fondono in un suono solo');
    for (let i = 0; i < 3; i++) {
      await h.suona(accordo(i, [0.45, 0.45, 0.45, 1.3]), { dur: 0.7 });
      await ev(i => voci.lampo(i), i);
      await wait(120);
    }
    await wait(300);
    const sottofondo = { da: h.at() + 0.1, livello: 0.26 };           // musica piano mentre si legge, via prima delle note
    await cap('Non è *colpa tua*', 'L\'orecchio dà la precedenza alla voce più alta');
    await ev(t => fonte(t), 'Fonte: Trainor e colleghi, Hearing Research, 2014');
    await wait(2000);

    // ── 9-13 s · Cosa costa, nella vita di un musicista ────────────────────
    await ev(() => { fonte(null); voci.via(); });
    await cap('Il resto *ti sfugge*', 'E lì si nasconde l\'armonia');
    await ev(items => carte(items), [
      { i: 'chitarra', t: 'Suoni a orecchio', s: 'e prendi solo la melodia' },
      { i: 'spartito', t: 'Trascrivi un brano', s: 'e gli accordi restano un mistero' },
      { i: 'coro', t: 'Canti in un coro', s: 'e la tua parte si perde tra le altre' },
    ]);
    await wait(3000);

    // ── 13-20 s · Il desiderio: sentire ogni voce ─────────────────────────
    await ev(() => carte(null));
    await ev(cfg => voci.prepara(cfg), { voci: VL, nomi: ['Rem7', 'Sol7', 'Domaj7'] });
    await ev(() => voci.dividi(1));
    await ev(() => voci.evidenzia(-1, 1));                              // tutte spente
    sottofondo.a = h.at() + 0.25;
    await cap('Immagina di sentirle *tutte*');
    await wait(450);
    for (let v = 0; v < 4; v++) {
      await say(NOMI[v]);
      await ev(v => voci.evidenzia(v, 180), v);
      const corsa = ev(([v, ms]) => voci.suonaVoce(v, ms), [v, NOTA]);
      for (let i = 0; i < 3; i++) {
        await h.suona([{ v, m: VL[v][i] }], { k: 'pitch', dur: NOTA / 1000 * 0.95 });
        await wait(NOTA);
      }
      await corsa;
    }
    await say(null);
    await ev(() => voci.evidenzia(null, 250));
    await cap('Ogni voce, *chiara*');
    for (let i = 0; i < 3; i++) {
      await h.suona(accordo(i), { dur: 0.75 });
      await ev(i => voci.lampo(i), i);
      await wait(120);
    }
    await wait(350);

    // ── 20-23 s · La guida ────────────────────────────────────────────────
    const musica = [sottofondo, { da: h.at(), livello: 0.32 }];        // la musica torna con la soluzione
    h.musica = musica;
    await ev(() => voci.via());
    await cap('L\'orecchio *si allena*');
    await ev(u => logoGrande(u, 'L\'allenamento d\'ascolto\nper sentire *ogni voce*'), LOGO);
    await wait(2200);

    // ── 23-32 s · Il piano in tre passi, con l'app vera ────────────────────
    await ev(() => logoGrande(null));
    await wait(350);
    await ev(() => app(true));
    await cap('*Ascolta* due accordi', 'Passo 1 di 3');
    await h.dot('#play_btn');
    await wait(500);
    musica[1].a = h.at() + 0.05;                                       // via la musica: ora suonano gli accordi
    await tap('#play_btn', { glide: 0, after: 250 });
    await h.camera(336, 700);
    await wait(2400);
    await cap('Quale voce *si muove*?', 'Passo 2 di 3 · le note arrivano dopo');
    const giusta = await h.frame.evaluate(() => window.cvChallenge.answer);
    await tap(`.answer-btn[data-answer="${giusta}"]`, { glide: 300, after: 150 });
    musica.push({ da: h.at(), livello: 0.32 });
    await h.nodot();
    await h.camera(232, 700);
    await wait(1700);
    await cap('*Sali* di livello', 'Passo 3 di 3 · da 2 a 5 voci');
    await ev(() => { app(false); scala(); });
    await wait(2800);

    // ── 32-36 s · Invito ──────────────────────────────────────────────────
    await ev(() => scala(null));
    await cap('Senti *ogni voce*', 'Prova il primo esercizio, adesso');
    await h.outro([
      { n: '3', t: 'percorsi', s: 'accordi e giri, voci, chitarra' },
      { n: '2→5', t: 'voci da seguire', s: 'una in più alla volta' },
      { n: '0', t: 'app da installare', s: 'basta il browser' },
    ], 'Link in bio', LOGO);
    await wait(3700);
  },
};
