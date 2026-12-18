// Prove nel browser: le app aperte con le stesse regole di indirizzo di Vercel e un microfono finto
// che "canta" una voce sintetica. Servono Playwright e il suo Chromium; run.js le salta se mancano.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { phrase, wav } = require('./voci.js');

const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.css': 'text/css' };

// Un piccolo server che applica le riscritture di vercel.json (prima i file che esistono, poi le regole in ordine).
function serve() {
  const rewrites = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).rewrites
    .map((r) => [new RegExp('^' + r.source + '$'), r.destination]);
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    const exists = (q) => { const f = path.join(ROOT, q); return f.startsWith(ROOT) && fs.existsSync(f) && fs.statSync(f).isFile(); };
    if (!exists(p)) for (const [rx, dest] of rewrites) if (rx.test(p)) { p = p.replace(rx, dest); break; }
    if (!exists(p)) { res.writeHead(404); res.end('non trovato'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    res.end(fs.readFileSync(path.join(ROOT, p)));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

module.exports = async function browserTests({ chromium }, check) {
  const server = await serve(), base = 'http://127.0.0.1:' + server.address().port;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voci-'));
  // un Sol3 tenuto a lungo, lo stesso Sol3 calante di 34 cents, e una bambina che parte dal Sol4, sale e scende
  const steady = path.join(dir, 'sol3.wav'), flat = path.join(dir, 'sol3-calante.wav'), child = path.join(dir, 'bambina.wav');
  fs.writeFileSync(steady, wav(phrase({ notes: [[55, 60]], vib: 25, seed: 3 }).x));
  fs.writeFileSync(flat, wav(phrase({ notes: [[54.66, 40]], vib: 25, seed: 3 }).x));
  fs.writeFileSync(child, wav(phrase({ notes: [[67, 1.6], [69, 0.9], [71, 0.9], [74, 0.9], [67, 0.8], [65, 0.9], [63, 0.9], [67, 0.8], [69, 0.8], [77, 1.1], [61, 1.1], [67, 2.5]],
    vowel: 'u', fk: 1.25, vib: 30, seed: 9 }).x, { silence: 3.8 }));
  const launch = (file) => chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + file] });
  const errors = [];
  const open = async (browser, url, init, arg) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on('pageerror', (e) => errors.push(url + ': ' + e.message));
    if (init) await page.addInitScript(init, arg);
    await page.goto(base + url);
    await page.waitForTimeout(500);
    return page;
  };
  const hide = (page, hidden) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  // Sirena con la casa già scelta (Sol3) e il livello dato: si entra dritti nel menu.
  const known = ([level]) => {
    localStorage.setItem('sirena.settings.v2', JSON.stringify({ level, wavesV2: true }));
    localStorage.setItem('sirena.center.v1', '55');
  };
  // Prova della settimana: al posto del microfono un oscillatore che canta le note della prova, lette dalla pagina
  // (la nota comoda quando la chiede, poi la nota della frase indicata in basso), con lo scarto in cents scelto.
  const singer = ({ cents, casa }) => {
    let level = 1;
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext(), o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), dest = ctx.createMediaStreamDestination();
      o.type = 'sawtooth'; lp.type = 'lowpass'; lp.frequency.value = 1800; g.gain.value = 0;
      o.connect(lp).connect(g).connect(dest); o.start();
      setInterval(() => {
        const $ = (id) => document.getElementById(id), P = window.Prova, lv = /Livello (\d)/.exec($('hStep').textContent);
        if (lv) level = +lv[1];
        let m = null;
        if (/Canta una nota comoda/.test($('pill').textContent)) m = casa;
        else if (!$('strip').hidden) {
          const k = +(/nota (\d)/.exec($('hear').textContent) || [0, 1])[1] - 1;
          const ph = P.LEVELS[1].phrases.concat(P.LEVELS[2].phrases).filter((x) => x.name === $('hName').textContent)[0];
          if (ph) m = P.casaFor(casa, level).tonic + ph.v[k] + cents / 100;
        }
        if (m == null) g.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
        else { o.frequency.setTargetAtTime(440 * 2 ** ((m - 69) / 12), ctx.currentTime, 0.005); g.gain.setTargetAtTime(0.25, ctx.currentTime, 0.01); }
      }, 10);
      return dest.stream;
    };
  };
  const turn = (page, text, ms) => page.waitForFunction((t) => document.getElementById('turn').textContent === t, text, { timeout: ms });

  // Ogni gruppo ha il suo browser (e la sua voce): girano insieme, i risultati escono nell'ordine scritto qui.
  const groups = [
    [steady, async (browser, check) => {
      // Rullo: legge la nota, rilascia l'audio in background, riparte
      let page = await open(browser, '/rullo');
      await page.click('#play');
      await page.waitForTimeout(2500);
      const note = await page.textContent('#hudNote');
      check('Rullo: legge il Sol3 cantato dal microfono finto', note === 'Sol3', 'ha letto: ' + note);
      await hide(page, true);
      await page.waitForTimeout(2800);
      const released = await page.evaluate(() => window.Voce.ctx === null && !window.Voce.micReady);
      check('Rullo: dopo 2,5 secondi in background rilascia audio e microfono', released && (await page.textContent('#playLbl')) === 'Avvia');
      await hide(page, false);
      await page.click('#play');
      await page.waitForTimeout(1800);
      check('Rullo: al ritorno riparte e legge di nuovo', (await page.textContent('#hudNote')) === 'Sol3');
      await page.close();

      // Sirena: prima apertura, le tre sezioni, la casa, un esercizio, Esplora, lo Studio di un brano
      page = await open(browser, '/sirena');
      check('Sirena: alla prima apertura chiede il livello', await page.isVisible('#levelPanel'));
      await page.click('.pick[data-level="medio"]');
      const tabs = await page.$$eval('#tabs button', (bs) => bs.map((b) => b.textContent.trim()).join(', '));
      check('Sirena: il menu ha le tre sezioni Sessione, Percorso, Palestra', tabs === 'Sessione, Percorso, Palestra', tabs);
      check('Sirena: si apre sulla sessione di oggi, in tre passi', (await page.isVisible('#sesStart')) && (await page.$$eval('#sesSteps li', (l) => l.length)) === 3);
      await page.click('#tab-palestra');
      const order = await page.$$eval('.exrow b', (bs) => bs.map((b) => b.textContent).join(', '));
      check('Sirena: in Palestra l’ordine è Esplora, Gradini, Onde, Sirena, Tempesta', order === 'Esplora, Gradini, Onde, Sirena, Tempesta', order);
      await page.click('.exrow[data-ex="gradini"]');
      await page.waitForSelector('#hud:not([hidden])', { timeout: 15000 });
      const casa = await page.evaluate(() => localStorage.getItem('sirena.center.v1'));
      check('Sirena: la prima volta riconosce la nota tenuta come casa e parte l’esercizio', (await page.textContent('#scoreLabel')) === 'allenamento' && casa === '55', 'casa: ' + casa);
      await page.click('#pauseBtn');
      await page.click('#quit');
      await page.click('.exrow[data-ex="esplora"]');
      await page.waitForSelector('#exploreBar:not([hidden])', { timeout: 6000 });
      check('Sirena: con la casa già scelta Esplora parte con un tocco, con i sei intervalli da scoprire', (await page.$$eval('#exploreBar span', (s) => s.length)) === 6);
      await page.click('#exploreEnd');
      await page.click('#toMenu');
      await page.click('#openBook');
      await page.click('[data-song="bella-ciao"]');
      await page.click('#songStudio');
      await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
      check('Sirena: lo Studio di Bella ciao parte', (await page.textContent('#scoreLabel')) === 'studio');
      await page.close();
    }],
    [steady, async (browser, check) => {
      // Sirena, prima tappa del percorso con una voce intonata: quattro tratti, due al buio, poi la tappa si apre
      const page = await open(browser, '/sirena', known, ['medio']);
      await page.click('#tab-percorso');
      await page.click('.node[data-node="0"]');
      await page.click('#nodeGo');
      await turn(page, 'Ascolta', 8000);
      await turn(page, 'Tocca a te', 15000);
      await turn(page, 'Al buio', 25000);
      check('Sirena, tratti: dopo il tratto in vista arriva lo stesso tratto al buio', true);
      await page.waitForSelector('#reveal:not([hidden])', { timeout: 20000 });
      const first = await page.textContent('#revText');
      check('Sirena, tratti: una voce intonata al buio risulta dentro la tolleranza', /Tutte le note dentro la tolleranza/.test(first) && parseInt(first, 10) >= 75, first);
      await page.click('#revNext');
      await turn(page, 'Buio totale', 40000);
      await page.waitForSelector('#reveal:not([hidden])', { timeout: 20000 });
      await page.click('#revNext');
      await page.waitForSelector('#trattiPanel:not([hidden])', { timeout: 15000 });
      const say = await page.textContent('#say'), note = await page.textContent('#flowNote'), main = await page.textContent('#trattiMain');
      const saved = await page.evaluate(() => ({ path: JSON.parse(localStorage.getItem('sirena.settings.v2')).path, h: JSON.parse(localStorage.getItem('sirena.history.v2'))[0] }));
      const cents = parseInt(String(saved.h && saved.h.notes).replace('−', '-').replace(/^\D+/, ''), 10);
      check('Sirena, tratti: a fine tappa la nota di casa risulta centrata (entro 10 cents)', Math.abs(cents) <= 10 && !/tendi a/.test(say), `${say} · ${saved.h && saved.h.notes}`);
      check('Sirena, percorso: con più del 60% nella scia la tappa è superata e si passa alla successiva',
        saved.path === 1 && /Tappa superata/.test(note) && /Prossima tappa: Passi vicini/.test(main), `${note} · pulsante: ${main} · tappe aperte: ${saved.path}`);
      check('Sirena, tratti: la partita finisce nello storico con le note misurate', !!saved.h && saved.h.ex === 'tratti' && saved.h.acc >= 0.6, JSON.stringify(saved.h));
      await page.close();
    }],
    [flat, async (browser, check) => {
      // La stessa tappa con la voce 34 cents sotto: la misura deve dirlo, con il numero giusto
      const page = await open(browser, '/sirena', known, ['avanzato']);
      await page.click('#tab-percorso');
      await page.click('.node[data-node="0"]');
      await page.click('#nodeGo');
      await page.waitForSelector('#reveal:not([hidden])', { timeout: 60000 });
      const text = await page.textContent('#revText'), m = /calante di (\d+) cents/.exec(text);
      check('Sirena, tratti: una voce 34 cents sotto risulta calante di circa 34 cents (fra 28 e 40)', !!m && +m[1] >= 28 && +m[1] <= 40, text);
      await page.close();
    }],
    [child, async (browser, check) => {
      // Canta con Lu: la tappa dei regali con la voce di bambina
      const page = await open(browser, '/bimbi');
      check('Canta con Lu: «Gioca» propone la tappa dei regali', (await page.textContent('#playNextTitle')) === 'I regali di Lu');
      await page.click('#playNext');
      await page.waitForSelector('#reward:not([hidden])', { timeout: 40000 });
      const stars = await page.$$eval('#rewardStars span', (ss) => ss.filter((s) => !s.classList.contains('off')).length);
      const range = await page.evaluate(() => JSON.parse(localStorage.getItem('lu.settings.v1')).range);
      check('Canta con Lu: la voce apre i regali e prende almeno due stelle', stars >= 2, 'stelle: ' + stars);
      check('Canta con Lu: la zona comoda della voce viene misurata', !!range && range.lo >= 58 && range.hi <= 80 && range.hi - range.lo >= 5, JSON.stringify(range));
      await page.close();
    }],
    [steady, async (browser, check) => {
      // Prova della settimana: una prova intera con la voce 30 cents sotto, il salvataggio, «Non contare questa prova»
      const page = await open(browser, '/prova', singer, { cents: -30, casa: 67 });
      check('Prova della settimana: si apre con l’elenco vuoto e l’invito ad aggiungere un allievo', await page.isVisible('#empty'));
      await page.fill('#addName', 'Giulia <b>R.</b>');
      await page.click('#addForm button');
      check('Prova della settimana: il nome scritto si mostra come testo', (await page.textContent('.stu .who b')) === 'Giulia <b>R.</b>');
      await page.click('.stu');
      await page.click('#goBtn');
      await page.waitForSelector('#sRes:not([hidden])', { timeout: 120000 });
      await page.waitForTimeout(800);
      const score = +(await page.textContent('#rScore')), work = await page.textContent('#rWork');
      const run = await page.evaluate(() => JSON.parse(localStorage.getItem('prova.dati.v1')).students[0].runs[0]);
      check('Prova della settimana: la nota comoda cantata (Sol4) è la casa della prova', run && run.casa === 67, JSON.stringify(run && run.casa));
      check('Prova della settimana: una voce 30 cents sotto prende circa 82 (fra 76 e 88) e il risultato dice «sotto»',
        score >= 76 && score <= 88 && /sotto/.test(work), score + ' · ' + work);
      check('Prova della settimana: la prova è salvata con le sue 24 note', run.items.length === 24 && run.score === score && run.level === 1);
      await page.click('#doneBtn');
      await page.reload();
      await page.waitForTimeout(300);
      check('Prova della settimana: dopo aver ricaricato la pagina la prova c’è ancora', (await page.textContent('.stu .last b')) === String(score));
      await page.click('.stu');
      await page.click('#goBtn');
      await page.waitForFunction(() => document.getElementById('pill').textContent === 'Ascolta', null, { timeout: 15000 });
      await page.click('#pauseBtn');
      await page.click('#quitBtn');
      const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('prova.dati.v1')).students[0].runs.length);
      check('Prova della settimana: una prova interrotta non si salva', kept === 1 && await page.isVisible('#sStart'));
      await page.close();
    }],
  ];
  const results = await Promise.all(groups.map(async ([file, job], i) => {
    const out = [], browser = await launch(file);
    try { await job(browser, (...a) => out.push(a)); }
    catch (e) { out.push([`le prove nel browser del gruppo ${i + 1} arrivano in fondo`, false, String(e.message || e).split('\n')[0]]); }
    finally { await browser.close(); }
    return out;
  }));
  for (const out of results) for (const a of out) check(...a);

  check('nessun errore JavaScript nelle app', errors.length === 0, errors.join(' | '));
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
};
