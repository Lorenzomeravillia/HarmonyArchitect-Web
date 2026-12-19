// Copione del Reel di prova (circa 30 s, 1080×1920). Vedi video/LEGGIMI.md.
//
// Struttura per Instagram: l'aggancio è una sfida d'ascolto che parte dal primo fotogramma
// (domanda grande, accordi subito, conto alla rovescia, risposta solo dopo); poi tre funzioni,
// un cambio d'inquadratura ogni 2-3 s; alla fine il nome dell'app e l'invito.
// I testi stanno fra 286 e 1250 px dall'alto e lontano dal bordo destro: lì Instagram non mette nulla.
const LOGO = '/WebVersion/assets/logos/cv-logo-full.svg';
const SEEN = ['timbrePresets', 'arpeggioBtn', 'revealBtn', 'soloFrame', 'answerBtns', 'voiceLeading', 'tempo', 'session', 'playBtn',
  'smartPractice', 'userProfile'];

module.exports = {
  uscita: 'clearvoicing-reel.mp4',
  // Il seme dei numeri casuali fissa le domande: con 16 la prima è Sol minore → Sol maggiore,
  // e si muove la voce di mezzo (il sassofono, Si♭ → Si).
  seme: 16,
  memoria: {
    cv_welcome_v1: '1', cv_play_mode: 'Path', cv_theme: 'night',
    coachMarksShown_v2: Object.fromEntries(SEEN.map(i => [i, true])),
    cv_path_v1: { path: 'voci', current: { voci: 'v-3' }, units: { 'v-2': { done: true, recent: '', items: {} } } },
  },
  schermo: { w: 390, h: 844, scala: 1.9 },                        // la finestra mostra 452 px dell'app in altezza

  // Prima del lampo verde (fuori dal video): si entra nell'esercizio, il dito è già su START.
  prepara: async (h) => {
    await h.frame.evaluate(() => document.getElementById('welcome_start').click());
    await h.frame.waitForFunction(() => window.cvChallenge && window.cvChallenge.voicings && document.getElementById('start_overlay').style.display === 'none');
    await h.page.evaluate(u => preloadLogo(u), LOGO);            // logo e suo carattere pronti per il finale
    await h.camera(131, 0);                                          // dalla riga di START in giù
    await h.wait(300);
    await h.cap('Quale voce *si muove*?', 'Alza il volume e ascolta', true);
    await h.dot('#play_btn');
  },

  gira: async (h) => {
    const { cap, say, big, camera, tap, wait, frame } = h;

    // ── 0-6 s · L'aggancio: la sfida ───────────────────────────────────────
    // Il video comincia 0,45 s dopo il lampo: START si tocca a circa 0,4 s, il primo fotogramma
    // mostra la domanda e START che lampeggia.
    await wait(700);
    await tap('#play_btn', { glide: 0, after: 250 });               // gli accordi partono subito
    await camera(336, 700);                                          // si scende sulle risposte
    await wait(1100);
    await say('Alta, Voce 2 o Voce 3?');
    await wait(1000);
    for (const n of ['3', '2', '1']) { await big(n); await wait(600); }
    await big(null);
    const giusta = await frame.evaluate(() => window.cvChallenge.answer);
    await say(null);
    await tap(`.answer-btn[data-answer="${giusta}"]`, { glide: 300, after: 150 });

    // ── 6-9 s · La risposta, e si riascolta guardando le note ──────────────
    await cap('Era la *voce di mezzo*', 'Si♭ → Si: il minore diventa maggiore');
    await camera(266, 700, 1.5);                                     // più largo: note, risposte, Replay e Solo insieme
    await wait(800);
    await tap('#next_popup_replay', { after: 200 });                 // niente silenzio: gli accordi tornano
    await say('Di nuovo, ora con le note');
    await wait(2300);

    // ── 9-12 s · Solo ──────────────────────────────────────────────────────
    await say(null);
    await cap('Non l\'hai sentita?', 'Isolala: tocca Solo');
    await wait(500);
    await tap('#solo_buttons_frame .solo-btn:has-text("Voce 2")', { after: 200 });
    await say('Solo la Voce 2: Si♭… poi Si');
    await wait(2700);
    await h.nodot();

    // ── 12-15 s · Il percorso ──────────────────────────────────────────────
    await say(null);
    await frame.evaluate(() => document.getElementById('exercise_btn').click());   // stacco netto sulla scheda
    await camera(392, 0, 1.9);
    await cap('Si parte da *due note*', 'Poi tre, quattro, cinque');
    await wait(900);
    await h.dot('#path_units .path-unit >> nth=0');
    await wait(700);
    await h.dot('#path_units .path-unit >> nth=1');
    await wait(700);
    await h.dot('#path_units .path-unit >> nth=3');
    await wait(800);
    await h.nodot();

    // ── 15-24 s · La scala dei timbri ──────────────────────────────────────
    await frame.evaluate(() => document.getElementById('exercise_done').click());
    await camera(60, 0);
    await cap('Poi i timbri *spariscono*', 'Strumenti diversi, poi uguali, poi uno solo');
    await wait(500);
    await tap('.rung-btn:has-text("Uguali")', { after: 350 });
    await tap('#play_btn', { after: 200 });
    await say('Ora sono tutti clarinetti');
    await wait(2600);
    await tap('.rung-btn:has-text("Chitarra")', { after: 300 });
    await tap('#play_btn', { after: 200 });
    await say('E alla fine una chitarra sola');
    await wait(2500);
    await h.nodot();

    // ── 24-29 s · Finale ───────────────────────────────────────────────────
    await say(null);
    h.musica = { da: h.at(), livello: 0.2 };                         // la musica entra solo nel finale
    await cap('Senti *ogni voce*', 'Allenamento d\'ascolto, nel browser');
    await h.outro([
      { n: '2→5', t: 'note per accordo', s: 'si aggiunge una voce alla volta' },
      { n: '3', t: 'gradini di timbro', s: 'dagli strumenti all\'orecchio' },
      { n: '0', t: 'app da installare', s: 'basta il browser' },
    ], 'Provala: link in bio', LOGO);
    await wait(4000);
  },
};
