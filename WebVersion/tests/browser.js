// Prove nel browser dell'app principale: la pagina vera, con tocchi veri, e un motore audio finto
// (nessun suono, nessuna rete: si registra soltanto che cosa verrebbe suonato).
// Servono Playwright e il suo Chromium; run.js le salta se mancano.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };

function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end('non trovato'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Il motore audio finto. Prende dal motore vero solo l'elenco dei preset, così resta allineato.
function fakeEngine() {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'audio_engine.js'), 'utf8');
  const m = src.match(/this\.PRESETS = (\{[\s\S]*?\n {8}\});/);
  if (!m) throw new Error('non trovo i preset in audio_engine.js');
  return `(function () {
    const PRESETS = ${m[1]};
    const log = window.__audio = [];
    const light = (voiceIdx, freq, ms, chordIdx) => { if (window.gui && window.gui.highlight) window.gui.highlight(voiceIdx, freq, ms, chordIdx); };
    window.audioEngine = {
      ready: true, PRESETS, currentPreset: 'Clear Mix', channels: PRESETS['Clear Mix'].slice(),
      ctx: { state: 'running', currentTime: 0, resume: () => Promise.resolve() }, fallbackCtx: null,
      unlockAndLoad() {}, forceRecover: () => Promise.resolve(), stopAll() {}, playClick() {}, logEvent() {},
      getAudioStatus: () => 'finto', getDebugLog: () => '',
      getUserGain: () => 1, setUserGain() {}, resetUserMix() {},
      applyPreset(name) {
        if (!PRESETS[name]) return;
        this.currentPreset = name; this.channels = PRESETS[name].slice();
        log.push({ preset: name });
        window.dispatchEvent(new CustomEvent('cv-channels-changed'));
      },
      playChord(notes, dur, chordIdx) {
        log.push({ chord: notes.map(n => n.voiceIdx), preset: this.currentPreset, chordIdx });
        notes.forEach(n => light(n.voiceIdx, n.frequency, 300, chordIdx));
      },
      playChordWithVolumes(notes, vol, dur, chordIdx) { this.playChord(notes, dur, chordIdx); },
      playPitch(voiceIdx, freq, dur, chordIdx) { log.push({ pitch: voiceIdx, chordIdx }); light(voiceIdx, freq, 300, chordIdx); },
    };
  })();`;
}

const TOUR_SEEN = ['timbrePresets', 'arpeggioBtn', 'revealBtn', 'soloFrame', 'answerBtns', 'voiceLeading', 'tempo', 'session', 'playBtn',
  'smartPractice', 'userProfile'];

module.exports = async function browserTests({ chromium }, check) {
  const server = await serve(), base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const engine = fakeEngine();
  const problems = [];

  // Dal benvenuto all'esercizio: la domanda è pronta ma non suona finché non si tocca START.
  const enter = async (page) => {
    await page.locator('#welcome_start').click();
    await page.waitForFunction(() => document.getElementById('start_overlay').style.display === 'none' && window.cvChallenge && window.cvChallenge.voicings, null, { timeout: 5000 });
  };
  const listen = async (page) => {
    await page.locator('#play_btn').click();
    await page.waitForFunction(() => window.cvChallenge && window.cvChallenge.played, null, { timeout: 5000 });
  };
  // Una pagina nuova, come un telefono, con la memoria che si vuole e il giro di presentazione già visto.
  // fresh: come chi apre l'app per la prima volta (si ferma sul benvenuto).
  const open = async (storage = {}, fresh = false) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push('errore: ' + e.message));
    page.on('dialog', (d) => { problems.push('avviso: ' + d.message().slice(0, 200)); d.dismiss(); });
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (!u.startsWith(base)) return route.abort();           // niente rete: librerie, font e database restano fuori
      if (u.includes('/js/audio_engine.js')) return route.fulfill({ body: engine, contentType: 'text/javascript' });
      return route.continue();
    });
    await page.addInitScript(([seen, st]) => {
      if (sessionStorage.getItem('__seeded')) return;           // solo alla prima apertura: un ricaricamento tiene la memoria
      sessionStorage.setItem('__seeded', '1');
      if (seen) localStorage.setItem('coachMarksShown_v2', JSON.stringify(Object.fromEntries(seen.map(id => [id, true]))));
      for (const [k, v] of Object.entries(st)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, [fresh ? null : TOUR_SEEN, storage]);
    await page.goto(base + '/');
    if (fresh) return page;
    await enter(page);
    await listen(page);
    return page;
  };
  const state = (page) => page.evaluate(() => ({
    notes: (window.noteHitboxes || []).length,
    veil: !document.getElementById('staff_veil').hidden,
    prompt: document.getElementById('veil_prompt').textContent,
    showBtn: !document.getElementById('show_notes_btn').hidden,
    solo: [...document.querySelectorAll('.solo-btn')].filter(b => b.style.display !== 'none').map(b => b.textContent),
    answers: [...document.querySelectorAll('.answer-btn')].map(b => b.textContent),
    status: document.getElementById('fb_status').textContent,
    type: window.cvChallenge.type, unit: window.cvChallenge.unitId, aided: !!window.cvChallenge.aided,
    path: JSON.parse(localStorage.getItem('cv_path_v1') || '{}'),
    fam: JSON.parse(localStorage.getItem('cv_familiarity') || '{}'),
    srs: Object.keys(JSON.parse(localStorage.getItem('cv_srs_v1') || '{}')).length,
  }));
  const answer = async (page, right) => {
    await page.evaluate((r) => {
      const ch = window.cvChallenge;
      [...document.querySelectorAll('.answer-btn')].find(b => (b.dataset.answer === ch.answer) === r).click();
    }, right);
    await page.waitForTimeout(1150);                            // il riscontro arriva dopo un secondo
  };
  const next = async (page) => {
    await page.locator('#next_popup_continue').click();
    await page.waitForFunction(() => window.cvChallenge && window.cvChallenge.played && !window.cvChallenge.notesVisible, null, { timeout: 5000 });
  };
  const DEGREE = /^(Root|[b#]*\d+)/;

  try {
    // ── Benvenuto: chi è nuovo sceglie da dove partire, poi niente suona da solo ──
    const look = (page) => page.evaluate(() => {
      const vis = (id) => { const e = document.getElementById(id); return !!e && !e.hidden && e.getBoundingClientRect().height > 0; };
      const mark = document.getElementById('coach_mark');
      return {
        overlay: document.getElementById('start_overlay').style.display !== 'none',
        home: vis('welcome_home'), choice: vis('welcome_choice'),
        cta: document.getElementById('welcome_start').textContent,
        resume: vis('welcome_resume') ? document.getElementById('welcome_resume').textContent : '',
        paths: [...document.querySelectorAll('.welcome-path')].map(b => b.dataset.path + (b.getAttribute('aria-checked') === 'true' ? '*' : '')),
        settings: document.getElementById('settings_collapsible').classList.contains('open'),
        toggle: document.getElementById('settings_toggle').textContent,
        sheet: !document.getElementById('exercise_modal').hidden,
        sounds: (window.__audio || []).filter(e => e.chord || e.pitch !== undefined).length,
        played: !!(window.cvChallenge && window.cvChallenge.played),
        unit: window.cvChallenge ? window.cvChallenge.unitId : null,
        pulse: document.getElementById('play_btn').classList.contains('cta-pulse'),
        sub: document.getElementById('veil_sub').textContent,
        tip: mark.classList.contains('hidden') || mark.style.opacity === '0' ? '' : mark.querySelector('.coach-text').textContent,
        tipStep: (mark.querySelector('.coach-progress') || {}).textContent || '',
        tipNext: (mark.querySelector('.coach-next') || {}).textContent || '',
        seen: Object.keys(JSON.parse(localStorage.getItem('coachMarksShown_v2') || '{}')).sort().join(','),
        fbTip: document.getElementById('fb_tip').hidden ? '' : document.getElementById('fb_tip').textContent,
        glow: [...document.querySelectorAll('.tip-glow')].map(e => e.id).join(','),
      };
    });
    let page = await open({}, true);
    let w = await look(page);
    check('benvenuto: chi è nuovo vede una schermata sola, con «Inizia»', w.overlay && w.home && !w.choice && w.cta === 'Inizia' && !w.resume, JSON.stringify(w));
    check('benvenuto: niente impostazioni e niente suoni prima di iniziare', !w.settings && w.sounds === 0 && !w.tip, JSON.stringify(w));
    await page.locator('#welcome_start').click();
    w = await look(page);
    check('benvenuto: poi una domanda sola, da dove partire (Generale consigliato)',
      w.overlay && !w.home && w.choice && JSON.stringify(w.paths) === JSON.stringify(['generale*', 'voci', 'chitarra']), JSON.stringify(w));
    await page.locator('.welcome-path[data-path="voci"]').click();
    await page.locator('#welcome_go').click();
    await page.waitForFunction(() => document.getElementById('start_overlay').style.display === 'none' && window.cvChallenge && window.cvChallenge.voicings, null, { timeout: 5000 });
    await page.waitForTimeout(1500);                              // il tempo in cui prima partiva da solo
    w = await look(page);
    check('benvenuto: «Inizia il percorso» porta alla prima tappa del percorso scelto', w.unit === 'v-2' && !w.overlay, JSON.stringify(w));
    check('benvenuto: la prima domanda non suona da sola', w.sounds === 0 && !w.played, JSON.stringify(w));
    check('benvenuto: impostazioni chiuse e nessun fumetto all\'ingresso', !w.settings && !w.tip, JSON.stringify(w));
    check('START lampeggia e il velo dice di toccarlo', w.pulse && /^Tocca START per ascoltare\./.test(w.sub), JSON.stringify(w));
    await page.locator('#play_btn').click();
    await page.waitForTimeout(100);
    w = await look(page);
    check('toccato START si sente la domanda e il lampeggio si ferma', w.sounds > 0 && w.played && !w.pulse && /^Ascolta: le note/.test(w.sub), JSON.stringify(w));
    await answer(page, false);
    w = await look(page);
    check('dopo il primo errore, dentro il riscontro, una riga sui pulsanti Solo, che si illuminano',
      /^Per capire l'errore, ascolta una voce alla volta con i pulsanti Solo/.test(w.fbTip) && w.glow === 'solo_buttons_frame' && w.seen === 'soloFrame', JSON.stringify(w));
    check('dopo una risposta nessun fumetto copre il riscontro o le note', !w.tip, w.tip);
    await next(page);
    await answer(page, true);
    w = await look(page);
    check('dopo una risposta giusta nessun suggerimento', !w.fbTip && !w.tip, JSON.stringify(w));
    await next(page);
    await answer(page, false);
    w = await look(page);
    check('al secondo errore il suggerimento dopo: ARPEGGIATOR', /^Prova ARPEGGIATOR/.test(w.fbTip) && w.glow === 'arpeggio_btn' && w.seen === 'arpeggioBtn,soloFrame', JSON.stringify(w));
    await page.reload();
    w = await look(page);
    check('chi torna vede «Continua» e dove era rimasto', w.home && w.cta === 'Continua' && w.resume === 'Riprendi da: percorso Voci · 1. Bicordi', JSON.stringify(w));
    await page.locator('#welcome_start').click();
    await page.waitForFunction(() => document.getElementById('start_overlay').style.display === 'none' && window.cvChallenge && window.cvChallenge.voicings, null, { timeout: 5000 });
    w = await look(page);
    check('chi torna entra subito, senza la domanda sul percorso, e niente suona da solo', !w.overlay && w.unit === 'v-2' && w.sounds === 0 && w.pulse, JSON.stringify(w));
    await page.context().close();

    page = await open({}, true);
    await page.locator('#welcome_start').click();
    await page.locator('#welcome_settings').click();
    await page.waitForTimeout(500);
    w = await look(page);
    check('«Prima le impostazioni» apre le impostazioni con la prima spiegazione', w.settings && w.toggle === '⚙▴' && /^Voice Leading/.test(w.tip) && w.tipStep === '1/4' && w.sounds === 0, JSON.stringify(w));
    await page.context().close();

    page = await open({}, true);
    await page.locator('#welcome_start').click();
    await page.locator('.welcome-path[data-path="chitarra"]').click();
    await page.locator('#welcome_free').click();
    w = await look(page);
    check('«Altri esercizi» apre la scelta dell\'esercizio', w.sheet && !w.overlay && w.unit === 'c-mm' && w.sounds === 0, JSON.stringify(w));
    await page.context().close();

    // Il giro completo dal pulsante «?»: apre le impostazioni e alla fine le richiude.
    page = await open();
    await page.locator('#coach_btn').click();
    await page.waitForTimeout(900);
    w = await look(page);
    check('il giro «?» parte, in italiano, con le impostazioni aperte', w.settings && /^Tocca per ascoltare/.test(w.tip) && w.tipStep === '1/11', JSON.stringify(w));
    for (let i = 0; i < 14 && (await look(page)).tip; i++) { await page.locator('.coach-next').click(); await page.waitForTimeout(800); }
    w = await look(page);
    check('alla fine del giro le impostazioni si richiudono', !w.tip && !w.settings && w.toggle === '⚙', JSON.stringify(w));
    await page.locator('#coach_btn').click();
    await page.waitForTimeout(900);
    await page.locator('.coach-skip').click();
    await page.waitForTimeout(500);
    w = await look(page);
    check('anche «Salta» richiude le impostazioni aperte dal giro', !w.tip && !w.settings, JSON.stringify(w));
    await page.context().close();

    // ── Ascolto al buio ────────────────────────────────────────────────────
    page = await open();
    let s = await state(page);
    check('al buio: prima della risposta il pentagramma è vuoto', s.notes === 0 && s.veil, JSON.stringify(s));
    check('al buio: la scheda dice che cosa si chiede', s.prompt === 'Maggiore o minore?', s.prompt);
    check('al buio: i pulsanti Solo non dicono i gradi', s.solo.length >= 3 && !s.solo.some(t => DEGREE.test(t)), s.solo.join(', '));
    check('al buio: «Mostra le note» è offerto dopo il primo ascolto', s.showBtn);
    const lit = await page.evaluate(async () => {
      document.getElementById('play_btn').click();
      await new Promise(r => setTimeout(r, 60));
      return document.querySelectorAll('.solo-btn.flash-active').length;
    });
    check('al buio: mentre suona si accendono i pulsanti delle voci', lit >= 3, String(lit));

    await answer(page, true);
    s = await state(page);
    check('dopo la risposta compaiono le note', s.notes >= 3 && !s.veil, JSON.stringify({ notes: s.notes, veil: s.veil }));
    check('dopo la risposta i pulsanti Solo dicono i gradi', s.solo.some(t => DEGREE.test(t)), s.solo.join(', '));
    check('una risposta giusta a orecchio conta per la tappa', s.unit === 'g-mm' && s.path.units['g-mm'].recent === '1', JSON.stringify(s.path));
    const famBefore = JSON.stringify(s.fam), srsBefore = s.srs;

    await next(page);
    s = await state(page);
    check('la domanda dopo riparte al buio', s.notes === 0 && s.veil && !s.solo.some(t => DEGREE.test(t)));
    await page.locator('#show_notes_btn').click();
    s = await state(page);
    check('«Mostra le note» fa vedere note e gradi', s.notes >= 3 && !s.veil && s.aided && s.solo.some(t => DEGREE.test(t)));
    await answer(page, true);
    s = await state(page);
    check('con le note in vista la risposta non conta per la tappa', s.path.units['g-mm'].recent === '1', JSON.stringify(s.path));
    check('con le note in vista non entra nei progressi né nel ripasso', JSON.stringify(s.fam) === famBefore && s.srs === srsBefore);
    check('con le note in vista il riscontro lo dice', /non conta per la tappa/.test(s.status), s.status);

    await next(page);
    await page.locator('#reveal_btn').click();
    s = await state(page);
    check('REVEAL fa vedere anche le note', s.notes >= 3 && !s.veil);
    await page.context().close();

    // In una progressione: armatura sì, note no.
    page = await open({ cv_play_mode: 'Progression', cv_prog_style: 'Jazz' });
    s = await state(page);
    check('al buio anche nelle progressioni', s.type === 'progression' && s.notes === 0 && s.veil && s.prompt === 'Che progressione è?', JSON.stringify(s));
    await answer(page, false);
    s = await state(page);
    const expected = await page.evaluate(() => ({ n: window.cvChallenge.voicings.reduce((n, v) => n + v.length, 0), label: window.cvChallenge.label }));
    check('progressione: dopo la risposta compaiono le note di tutti gli accordi', s.notes === expected.n && expected.n >= 6, s.notes + ' su ' + expected.n + ' (' + expected.label + ')');
    await page.context().close();

    // ── Quale voce cambia? (percorso «Voci») ───────────────────────────────
    const lines = (page) => page.evaluate(() => [...document.querySelectorAll('.answer-btn')].map(b => b.innerText.replace(/\n/g, ' / ')));

    // La prima tappa: bicordi, due note e nessun basso.
    page = await open({ cv_path_v1: { path: 'voci', current: {}, units: {} } });
    s = await state(page);
    let labels = await lines(page);
    await page.waitForTimeout(1800);
    let played = await page.evaluate(() => window.__audio.filter(e => e.chord).map(e => e.chord.join('')));
    check('bicordi: il percorso Voci parte da due note sole',
      s.type === 'voice' && s.unit === 'v-2' && played.length >= 2 && played.every(c => c === '36'), s.unit + ' ' + played.join(' '));
    check('bicordi: due risposte, sopra e sotto, con lo strumento',
      JSON.stringify(labels) === JSON.stringify(['Alta / Flauto', 'Voce 2 / Clarinetto']), labels.join(' | '));
    check('bicordi: niente pulsante Solo per il basso', JSON.stringify(s.solo) === JSON.stringify(['Voce 2', 'Alta']), s.solo.join(', '));
    await answer(page, true);
    s = await state(page);
    check('bicordi: dopo la risposta si vedono le quattro note', s.notes === 4 && s.path.units['v-2'].recent === '1', s.notes + ' ' + JSON.stringify(s.path));
    await page.context().close();

    // La terza tappa: triadi con il basso (le prime due già superate).
    const VOCI = { cv_path_v1: { path: 'voci', current: { voci: 'v-tri' },
      units: { 'v-2': { recent: '', items: {}, done: true }, 'v-3': { recent: '', items: {}, done: true } } } };
    page = await open(VOCI);
    s = await state(page);
    check('voci: la domanda è al buio e dice che cosa chiede', s.type === 'voice' && s.unit === 'v-tri' && s.notes === 0 && s.veil && s.prompt === 'Quale voce cambia?', JSON.stringify(s));
    labels = await lines(page);
    check('voci: le risposte sono le voci dall\'alto al basso, con lo strumento',
      JSON.stringify(labels) === JSON.stringify(['Alta / Flauto', 'Voce 2 / Sassofono', 'Voce 3 / Clarinetto']), labels.join(' | '));
    check('voci: i pulsanti Solo hanno gli stessi nomi delle risposte', ['Basso', 'Voce 3', 'Voce 2', 'Alta'].every(t => s.solo.includes(t)), s.solo.join(', '));
    await page.waitForTimeout(1800);                            // il secondo accordo arriva dopo un tempo
    played = await page.evaluate(() => window.__audio.filter(e => e.chord).map(e => e.chord.length + ':' + e.chordIdx));
    check('voci: si sentono i due accordi, uno dopo l\'altro', played.includes('4:0') && played.includes('4:1'), played.join(' '));
    await answer(page, true);
    s = await state(page);
    check('voci: una risposta giusta a orecchio conta per la tappa', s.path.units['v-tri'].recent === '1' && Object.keys(s.path.units['v-tri'].items).length === 1, JSON.stringify(s.path));
    check('voci: entra nei progressi e nel ripasso', Object.keys(s.fam).some(k => /voice/.test(k)) || JSON.stringify(s.fam).includes('voice'), JSON.stringify(s.fam));
    check('voci: dopo la risposta si vedono le note dei due accordi', s.notes === 8 && !s.veil, String(s.notes));
    labels = await lines(page);
    check('voci: la risposta giusta resta scritta con il suo nome', labels.filter(t => /^✓ (Alta|Voce \d)/.test(t)).length === 1, labels.join(' | '));

    await next(page);
    // Solo prima di rispondere: un aiuto, la risposta non conta.
    await page.evaluate(() => window.toggleSolo(6));
    await page.waitForTimeout(150);
    s = await state(page);
    const toast = await page.evaluate(() => document.body.innerText.includes('Solo e Arpeggio qui sono un aiuto'));
    check('voci: Solo prima della risposta è un aiuto, e l\'app lo dice', s.aided && toast);
    await page.evaluate(() => window.cancelActivePlaybacks());
    await answer(page, true);
    s = await state(page);
    check('voci: con l\'aiuto la risposta non conta per la tappa', s.path.units['v-tri'].recent === '1' && /non conta per la tappa/.test(s.status), JSON.stringify(s.path) + ' ' + s.status);

    await next(page);
    await answer(page, false);
    s = await state(page);
    const hear = await page.evaluate(() => {
      const b = document.getElementById('hear_difference_btn');
      return { shown: !!b && b.offsetParent !== null, text: b ? b.textContent.trim() : '' };
    });
    check('voci: dopo un errore si può riascoltare la voce che è cambiata', hear.shown, JSON.stringify(hear));
    const before = await page.evaluate(() => window.__audio.length);
    await page.locator('#hear_difference_btn').click();
    await page.waitForTimeout(700);
    const solo = await page.evaluate((from) => {
      const slot = parseInt(window.cvChallenge.answer.split(':')[1], 10);
      const ev = window.__audio.slice(from);
      return { slot, ev: ev.map(e => (e.pitch !== undefined ? 'p' + e.pitch : e.chord ? 'c' + e.chord.join('') : '')).join(' ') };
    }, before);
    check('voci: «senti la differenza» suona da sola la voce giusta', solo.ev.includes('p' + solo.slot) || solo.ev.includes('c' + solo.slot), JSON.stringify(solo));
    check('voci: un errore conta come errore', s.path.units['v-tri'].recent === '10', JSON.stringify(s.path));
    await page.context().close();

    // Con un solo timbro per tutti, lo strumento non distingue le voci: resta il nome.
    page = await open(VOCI);
    await page.evaluate(() => window.audioEngine.applyPreset('Chitarra'));
    await page.waitForTimeout(100);
    labels = await lines(page);
    check('voci: con un timbro solo le risposte hanno solo il nome della voce', JSON.stringify(labels) === JSON.stringify(['Alta', 'Voce 2', 'Voce 3']), labels.join(' | '));
    await page.context().close();

    // ── Scala dei timbri ───────────────────────────────────────────────────
    const timbre = (page) => page.evaluate(() => {
      const shown = (b) => getComputedStyle(b).display !== 'none';
      return {
        rungs: [...document.querySelectorAll('#voice_instruments_frame .rung-btn')].filter(shown).map(b => b.textContent + (b.classList.contains('active') ? '*' : '')),
        presets: [...document.querySelectorAll('#voice_instruments_frame .preset-btn:not(.rung-btn)')].filter(shown).length,
        preset: window.audioEngine.currentPreset,
        toast: (document.getElementById('cv_toast') || {}).textContent || '',
      };
    });
    page = await open();
    let t = await timbre(page);
    check('scala: nel percorso la riga Timbre mostra i tre gradini, il primo acceso',
      JSON.stringify(t.rungs) === JSON.stringify(['1 Separati*', '2 Uguali', '3 Chitarra']) && t.presets === 0 && t.preset === 'Clear Mix', JSON.stringify(t));
    await page.locator('.rung-btn', { hasText: 'Uguali' }).click();
    await page.waitForFunction(() => window.cvChallenge && window.cvChallenge.rung === 1, null, { timeout: 5000 });
    t = await timbre(page);
    check('scala: scegliere un gradino cambia il timbro e riparte con una domanda nuova',
      t.rungs[1] === '2 Uguali*' && t.preset === 'Clarinetti', JSON.stringify(t));
    await page.locator('#play_btn').click();
    await answer(page, true);
    s = await state(page);
    check('scala: la risposta va al gradino su cui è stata data',
      s.path.units['g-mm'].rungs[1].recent === '1' && s.path.units['g-mm'].recent === '' && s.path.units['g-mm'].rung === 1, JSON.stringify(s.path));
    await page.reload();
    await enter(page);
    await listen(page);
    t = await timbre(page);
    check('chi ha iniziato dal percorso ci resta anche riaprendo l\'app', await page.evaluate(() => window.cvChallenge.unitId === 'g-mm'));
    check('scala: il gradino resta quello anche riaprendo l\'app', t.rungs[1] === '2 Uguali*' && t.preset === 'Clarinetti', JSON.stringify(t));
    await page.context().close();

    // Nove giuste già date sul primo gradino: la decima lo supera.
    page = await open({ cv_path_v1: { path: 'generale', current: {}, units: { 'g-mm': { recent: '111111111', items: { M: '11111', m: '1111' } } } } });
    await answer(page, true);
    t = await timbre(page);
    s = await state(page);
    check('scala: superato un gradino l\'app lo dice e passa al timbro dopo',
      /Gradino «Separati» superato/.test(t.toast) && t.preset === 'Clarinetti' && JSON.stringify(t.rungs) === JSON.stringify(['✓ Separati', '2 Uguali*', '3 Chitarra']), JSON.stringify(t));
    check('scala: la tappa non è ancora superata', !s.path.units['g-mm'].done && s.path.units['g-mm'].rung === 1, JSON.stringify(s.path.units['g-mm']));
    await next(page);
    s = await state(page);
    check('scala: la domanda dopo è sul gradino nuovo', await page.evaluate(() => window.cvChallenge.rung === 1 && window.cvChallenge.unitId === 'g-mm'));
    await page.context().close();

    // L'ultimo gradino: la ventesima giusta supera la tappa e la successiva riparte dai timbri separati.
    page = await open({ cv_path_v1: { path: 'generale', current: {}, units: { 'g-mm': { recent: '', items: {}, rung: 2, passed: { 0: true, 1: true },
      rungs: { 2: { recent: '1'.repeat(19), items: { M: '1111111111', m: '111111111' } } } } } } });
    t = await timbre(page);
    check('scala: sull\'ultimo gradino suona un solo strumento', t.preset === 'Chitarra' && t.rungs[2] === '3 Chitarra*', JSON.stringify(t));
    await answer(page, true);
    t = await timbre(page);
    s = await state(page);
    check('scala: la tappa si supera sull\'ultimo gradino', s.path.units['g-mm'].done === true && /Tappa superata/.test(t.toast), t.toast);
    check('scala: la tappa nuova riparte dai timbri separati', t.preset === 'Clear Mix' && t.rungs[0] === '1 Separati*', JSON.stringify(t));
    await page.context().close();

    // Fuori dal percorso con la scala restano i pulsanti dei timbri.
    page = await open({ cv_play_mode: 'Progression', cv_prog_style: 'Jazz' });
    t = await timbre(page);
    check('scala: in modalità libera ci sono i pulsanti dei timbri, non i gradini', t.rungs.length === 0 && t.presets === 4 && t.preset === 'Clear Mix', JSON.stringify(t));
    await page.context().close();
    page = await open({ cv_path_v1: { path: 'chitarra', current: {}, units: {} } });
    t = await timbre(page);
    check('scala: nel percorso Chitarra niente gradini', t.rungs.length === 0 && t.presets === 4, JSON.stringify(t));
    await page.context().close();

    page = await open({ cv_path_v1: { path: 'voci', current: {}, units: { 'v-2': { recent: '', items: {}, rung: 1 } } } });
    labels = await lines(page);
    t = await timbre(page);
    check('scala + voci: con le voci alte sullo stesso strumento le risposte hanno solo il nome', t.preset === 'Clarinetti' && JSON.stringify(labels) === JSON.stringify(['Alta', 'Voce 2']), labels.join(' | '));
    await page.context().close();

    // ── Niente zoom col doppio tocco (Safari su iPhone) ──────────────────────
    // Chromium non riproduce lo zoom di Safari: qui si controlla l'impostazione
    // che lo toglie, su tutto ciò che si tocca.
    page = await open();
    const touch = await page.evaluate(() => {
      const els = [document.documentElement, document.body, ...document.querySelectorAll('button, select, canvas, .btn')];
      const bad = els.filter(el => !['manipulation', 'pan-y'].includes(getComputedStyle(el).touchAction));
      return { n: els.length, bad: bad.slice(0, 5).map(el => (el.id || el.className || el.tagName) + '=' + getComputedStyle(el).touchAction) };
    });
    check('niente zoom col doppio tocco: pagina, pulsanti e pentagramma', touch.n > 20 && touch.bad.length === 0, touch.n + ' elementi; ' + touch.bad.join(', '));
    const pinch = await page.evaluate(() => document.querySelector('meta[name=viewport]').content);
    check('lo zoom con due dita resta permesso', !/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/.test(pinch), pinch);
    await page.context().close();

    // ── Fine della sessione: l'ultima domanda si può ancora riascoltare ─────
    page = await open();
    for (let i = 0; i < 4; i++) { await answer(page, true); await next(page); }
    await answer(page, false);
    const end = () => page.evaluate(() => ({
      overlay: !document.getElementById('session_overlay').classList.contains('hidden'),
      feedback: document.getElementById('inline_feedback').classList.contains('visible'),
      next: document.getElementById('next_popup_continue').textContent,
      status: document.getElementById('fb_status').textContent,
      label: window.cvChallenge.label, notes: (window.noteHitboxes || []).length,
      chords: window.__audio.filter(e => e.chord).length,
    }));
    let e = await end();
    check('fine sessione: dopo l\'ultima risposta resta il riscontro, non la schermata finale',
      !e.overlay && e.feedback && e.notes >= 3 && /Sessione finita: 4 su 5/.test(e.status), JSON.stringify(e));
    check('fine sessione: il pulsante porta al risultato', e.next === 'Vedi il risultato', e.next);
    const lastLabel = e.label, heard = e.chords;
    await page.locator('#next_popup_replay').click();
    await page.waitForTimeout(300);
    e = await end();
    check('fine sessione: l\'ultima domanda si riascolta', e.chords > heard && e.label === lastLabel, heard + ' → ' + e.chords);
    const hearShown = await page.evaluate(() => document.getElementById('hear_difference_btn').style.display !== 'none');
    check('fine sessione: dopo un errore c\'è anche «Hear the difference»', hearShown);
    await page.locator('#next_popup_continue').click();
    e = await end();
    const result = await page.evaluate(() => document.getElementById('session_detail').textContent);
    check('fine sessione: il risultato si apre a richiesta', e.overlay && /4\/5/.test(result), result);
    await page.locator('#session_back_btn').click();
    e = await end();
    check('fine sessione: dal risultato si torna all\'ultima domanda', !e.overlay && e.feedback && e.label === lastLabel && e.next === 'Vedi il risultato', JSON.stringify(e));
    await page.locator('#next_popup_continue').click();
    await page.locator('#session_restart_btn').click();
    await page.waitForFunction(() => window.cvChallenge && window.cvChallenge.label, null, { timeout: 5000 });
    await page.locator('#play_btn').click();
    await page.waitForTimeout(200);
    await answer(page, true);
    e = await end();
    check('fine sessione: la sessione nuova riparte da zero, con «Play Next»',
      !e.overlay && e.next === 'Play Next' && !/Sessione finita/.test(e.status)
      && (await page.evaluate(() => document.getElementById('progress_text').textContent)).includes('1/5'), JSON.stringify(e));
    await page.context().close();

    // ── Alterazioni sul pentagramma ────────────────────────────────────────
    // Accordi con doppi bemolli (La♭ diminuito: Mi𝄫; Do diminuito 7: Si𝄫), doppi
    // diesis (Sol♯ aumentato: Re𝄪) e alterazioni fitte: nessun segno deve
    // toccare una testa di nota né un altro segno, né uscire dalla battuta.
    // Su iPhone il ♭ è più largo che qui: la prova gira anche con un carattere più grande.
    page = await open();
    const accCheck = (font) => page.evaluate((font) => {
      const me = window.musicEngine, g = window.gui, ctx = g.ctx;
      const before = g.accFont;
      if (font) g.accFont = font;
      const symbols = ['Abdim', 'Cdim7', 'G#aug', 'Ebm7b5', 'C#7#9', 'Gb7b9', 'Fbmaj7'];
      const chords = symbols.map(sym => me.generateVoicing(sym, 'C3', false, null, null));
      window.cvChallenge.notesVisible = true;
      const drawn = [];
      const fill = ctx.fillText.bind(ctx);
      ctx.fillText = (text, x, y) => {
        if (/[♭♯♮x]/.test(text) && text.length <= 2) {
          const w = ctx.measureText(text).width;
          const left = ctx.textAlign === 'right' ? x - w : x;
          drawn.push({ text, left, right: left + w, y });
        }
        return fill(text, x, y);
      };
      const out = { bad: [], seen: [] };
      chords.forEach((c, i) => {
        drawn.length = 0;
        window.noteHitboxes = [];
        g.drawPitches([c], null);
        const heads = window.noteHitboxes.map(h => ({ left: h.x - 11, right: h.x + 11, y: h.y }));
        drawn.forEach(a => {
          out.seen.push(a.text);
          // Un segno è alto circa quanto due righi: tocca una nota se le altezze si sovrappongono.
          heads.forEach(h => { if (Math.abs(h.y - (a.y - 8)) < 14 && a.right > h.left) out.bad.push(symbols[i] + ': ' + a.text + ' sopra la nota'); });
          drawn.forEach(b => { if (b !== a && Math.abs(b.y - a.y) < 30 && a.left < b.right && b.left < a.right) out.bad.push(symbols[i] + ': ' + a.text + ' su ' + b.text); });
          if (a.left < 70) out.bad.push(symbols[i] + ': ' + a.text + ' fuori dalla battuta');
        });
      });
      ctx.fillText = fill;
      g.accFont = before;
      return out;
    }, font);
    let acc = await accCheck(null);
    check('alterazioni: le prove contengono doppi bemolli e doppi diesis', acc.seen.includes('♭♭') && acc.seen.includes('x'), acc.seen.join(' '));
    check('alterazioni: nessun segno cade sopra una nota o sopra un altro segno', acc.bad.length === 0, [...new Set(acc.bad)].slice(0, 6).join('; '));
    acc = await accCheck('bold 32px Arial');
    check('alterazioni: neanche con segni più larghi, come sull\'iPhone', acc.bad.length === 0, [...new Set(acc.bad)].slice(0, 6).join('; '));
    await page.context().close();

    check('nessun errore o avviso nella pagina', problems.length === 0, problems.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
    server.close();
  }
};
