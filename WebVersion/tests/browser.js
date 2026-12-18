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

  // Una pagina nuova, come un telefono, con la memoria che si vuole e il giro di presentazione già visto.
  const open = async (storage = {}) => {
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
      localStorage.setItem('coachMarksShown_v2', JSON.stringify(Object.fromEntries(seen.map(id => [id, true]))));
      for (const [k, v] of Object.entries(st)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, [TOUR_SEEN, storage]);
    await page.goto(base + '/');
    await page.locator('#start_overlay button').click();
    await page.waitForFunction(() => window.cvChallenge && window.cvChallenge.played, null, { timeout: 5000 });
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
    // ── Ascolto al buio ────────────────────────────────────────────────────
    let page = await open();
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

    check('nessun errore o avviso nella pagina', problems.length === 0, problems.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
    server.close();
  }
};
