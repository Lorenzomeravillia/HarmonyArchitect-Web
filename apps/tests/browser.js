// Prove nel browser: le tre app aperte con le stesse regole di indirizzo di Vercel e un microfono finto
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
  // un Sol3 tenuto a lungo, e una bambina che parte dal Sol4, sale e scende
  const steady = path.join(dir, 'sol3.wav'), child = path.join(dir, 'bambina.wav');
  fs.writeFileSync(steady, wav(phrase({ notes: [[55, 28]], vib: 25, seed: 3 }).x));
  fs.writeFileSync(child, wav(phrase({ notes: [[67, 1.6], [69, 0.9], [71, 0.9], [74, 0.9], [67, 0.8], [65, 0.9], [63, 0.9], [67, 0.8], [69, 0.8], [77, 1.1], [61, 1.1], [67, 2.5]],
    vowel: 'u', fk: 1.25, vib: 30, seed: 9 }).x, { silence: 3.8 }));
  const launch = (file) => chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + file] });
  const errors = [];
  const open = async (browser, url, init) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on('pageerror', (e) => errors.push(url + ': ' + e.message));
    if (init) await page.addInitScript(init);
    await page.goto(base + url);
    await page.waitForTimeout(500);
    return page;
  };
  const hide = (page, hidden) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

  let browser = await launch(steady);
  try {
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

    // Sirena: prima apertura, calibrazione, un esercizio, Esplora, lo Studio di un brano
    page = await open(browser, '/sirena');
    check('Sirena: alla prima apertura chiede il livello', await page.isVisible('#levelPanel'));
    await page.click('.pick[data-level="medio"]');
    const order = await page.$$eval('.ex b', (bs) => bs.map((b) => b.textContent).join(', '));
    check('Sirena: menu nell’ordine Esplora, Gradini, Onde, Sirena, Tempesta', order === 'Esplora, Gradini, Onde, Sirena, Tempesta', order);
    await page.click('button[data-ex="gradini"][data-mode="allena"]');
    await page.waitForSelector('#hud:not([hidden])', { timeout: 15000 });
    check('Sirena: la calibrazione riconosce la nota tenuta e parte l’esercizio', (await page.textContent('#scoreLabel')) === 'allenamento');
    await page.click('#pauseBtn');
    await page.click('#quit');
    await page.click('button[data-ex="esplora"]');
    await page.waitForTimeout(600);
    if (await page.isVisible('#skipCalib')) await page.click('#skipCalib');
    await page.waitForSelector('#exploreBar:not([hidden])', { timeout: 15000 });
    check('Sirena: Esplora parte con i sei intervalli da scoprire', (await page.$$eval('#exploreBar span', (s) => s.length)) === 6);
    await page.click('#exploreEnd');
    await page.click('#toMenu');
    await page.click('#openBook');
    await page.click('[data-song="bella-ciao"]');
    await page.click('#songStudio');
    await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
    check('Sirena: lo Studio di Bella ciao parte', (await page.textContent('#scoreLabel')) === 'studio');
    await page.close();
  } finally { await browser.close(); }

  browser = await launch(child);
  try {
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
  } finally { await browser.close(); }

  check('nessun errore JavaScript nelle tre app', errors.length === 0, errors.join(' | '));
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
};
