// Grafiche del video di presentazione generale, oltre alle schermate dell'app.
// Le carica palco.html; le pilota il copione con page.evaluate (vedi copione-generale.js).
//   voci.prepara(cfg)          il grafico delle voci (un accordo dopo l'altro), ancora vuoto e "fuso"
//   voci.rivela(i)             mostra l'accordo i come un'unica fascia bianca (il suono come lo sente il principiante)
//   voci.dividi(ms)            la fascia si apre nelle voci, ognuna con il suo colore
//   voci.evidenzia(v)          una voce accesa, le altre spente (null: tutte accese)
//   voci.suonaVoce(v, ms)      un punto percorre la voce v, una nota ogni ms (prima: voci.evidenzia(v))
//   voci.lampo(i)              un lampo su tutte le voci dell'accordo i
//   voci.via()                 nasconde il grafico
//   carte(items) / carte(null) schede con icona disegnata (chitarra, spartito, coro)
//   scala(o) / scala(null)     i livelli: da 2 a 5 voci, poi i tre gradini di timbro; {semplice:true}: solo pallini e numeri
//   logoGrande(url, frase)     il logo grande al centro con una frase sotto; logoGrande(null) lo toglie
//   fonte(testo)               una riga piccola con la fonte di un'affermazione; fonte(null) la toglie
//   app(on)                    mostra o nasconde la finestra con l'app
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // basso → soprano: i colori della legenda dell'app (fondamentale, terza, quinta, estensioni)
  const COL = ['#4A90D9', '#2EC4B6', '#F0B429', '#D946A8'];
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const tween = (ms, fn) => new Promise(res => {
    const t0 = performance.now();
    const step = now => { const t = Math.min(1, (now - t0) / ms); fn(ease(t), t); if (t < 1) requestAnimationFrame(step); else res(); };
    requestAnimationFrame(step);
  });
  const mix = (a, b, t) => {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return '#' + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, '0')).join('');
  };
  const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.appendChild(e); return e; };
  const layer = () => $('gfx');

  // ── Il grafico delle voci ─────────────────────────────────────────────────
  // cfg = { voci: [[midi per accordo] dal basso al soprano], nomi: ['Dm7', ...], box: [x0, y0, x1, y1] }
  let V = null;
  const voci = {
    prepara(cfg) {
      voci.via(true);
      const [x0, y0, x1, y1] = cfg.box || [120, 600, 930, 1230];
      const all = cfg.voci.flat(), lo = Math.min(...all) - 3, hi = Math.max(...all) + 3;
      const n = cfg.voci[0].length, padX = 70, cw = (x1 - x0 - 2 * padX) / n, gap = 34;
      const Y = m => y1 - 90 - (m - lo) / (hi - lo) * (y1 - y0 - 150);
      const svg = el('svg', { id: 'vl', width: 1080, height: 1920, viewBox: '0 0 1080 1920', style: 'position:absolute;left:0;top:0;opacity:0;transition:opacity .35s ease' }, layer());
      const defs = el('defs', {}, svg);
      const f = el('filter', { id: 'bagliore', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
      el('feGaussianBlur', { stdDeviation: 16 }, f);
      const clip = el('clipPath', { id: 'vlclip' }, defs);
      const clipR = el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 40 }, clip);
      el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 40, fill: '#0F1A3A', stroke: '#2B3B6E', 'stroke-width': 4 }, svg);
      const g = el('g', { 'clip-path': 'url(#vlclip)' }, svg);
      const labels = el('g', { opacity: 0, style: 'transition:opacity .4s ease' }, svg);
      const xs = i => x0 + padX + i * cw + gap / 2, xe = i => x0 + padX + (i + 1) * cw - gap / 2;
      cfg.nomi && cfg.nomi.forEach((t, i) => {
        const tx = el('text', { x: (xs(i) + xe(i)) / 2, y: y1 - 34, 'text-anchor': 'middle', fill: '#8496C4', 'font-size': 34, 'font-weight': 800, 'font-family': 'Inter, sans-serif' }, labels);
        tx.textContent = t;
      });
      const avg = cfg.voci[0].map((_, i) => cfg.voci.reduce((s, v) => s + Y(v[i]), 0) / cfg.voci.length);
      V = { cfg, svg, g, clipR, labels, xs, xe, x0, x1, n, Y, avg, vis: 0,
        st: cfg.voci.map((v, k) => ({ y: v.map((_, i) => avg[i]), col: 0, w: 70, op: 1, glow: .85, fl: v.map(() => 0) })),
        voci: cfg.voci.map((v, k) => {
          const gg = el('g', {}, g);
          const glow = el('path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', filter: 'url(#bagliore)' }, gg);
          const line = el('path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, gg);
          const fl = v.map(() => el('line', { 'stroke-linecap': 'round', stroke: '#FFFFFF' }, gg));
          return { gg, glow, line, fl };
        }),
        dot: el('circle', { r: 0, fill: '#FFFFFF' }, svg),
      };
      voci.disegna();
      requestAnimationFrame(() => { svg.style.opacity = 1; });
    },
    disegna() {
      const { st, voci: E, xs, xe, n } = V;
      st.forEach((s, k) => {
        // si disegnano gli accordi già entrati (V.vis), l'ultimo anche a metà: niente bordi tagliati
        let d = '';
        const full = Math.floor(V.vis + 1e-6), frac = V.vis - full;
        for (let i = 0; i < n && (i < full || (i === full && frac > 0.001)); i++) {
          const end = i < full ? xe(i) : xs(i) + (xe(i) - xs(i)) * frac;
          d += (i ? ` L ${xs(i)} ${s.y[i]}` : `M ${xs(i)} ${s.y[i]}`) + ` H ${end}`;
        }
        const c = mix('#F4F7FF', COL[k], s.col);
        for (const p of [E[k].glow, E[k].line]) { p.setAttribute('d', d); p.setAttribute('stroke', c); p.setAttribute('stroke-width', s.w); }
        E[k].line.setAttribute('opacity', s.op);
        E[k].glow.setAttribute('opacity', s.op * s.glow);
        E[k].fl.forEach((l, i) => {
          l.setAttribute('x1', xs(i)); l.setAttribute('x2', xe(i)); l.setAttribute('y1', s.y[i]); l.setAttribute('y2', s.y[i]);
          l.setAttribute('stroke-width', s.w + 16 * s.fl[i]); l.setAttribute('opacity', i < V.vis ? .9 * s.fl[i] * s.op : 0);
        });
      });
    },
    // l'accordo i entra (la "fascia" si allunga fino a lui)
    rivela(i, ms = 260) {
      const from = V.vis;
      return tween(ms, t => { V.vis = from + (i + 1 - from) * t; voci.disegna(); });
    },
    dividi(ms = 1000) {
      V.vis = V.n;
      const real = V.cfg.voci.map(v => v.map(V.Y));
      V.labels.setAttribute('opacity', 1);
      return tween(ms, t => {
        V.st.forEach((s, k) => { s.y = real[k].map((y, i) => V.avg[i] + (y - V.avg[i]) * t); s.col = t; s.w = 70 - 46 * t; s.glow = .85 - .55 * t; });
        voci.disegna();
      });
    },
    evidenzia(v, ms = 350) {
      const from = V.st.map(s => [s.op, s.glow]);
      return tween(ms, t => {
        V.st.forEach((s, k) => {
          const on = v == null || v === k;
          s.op = from[k][0] + ((on ? 1 : .2) - from[k][0]) * t;
          s.glow = from[k][1] + ((v === k ? .9 : .3) - from[k][1]) * t;
        });
        voci.disegna();
      });
    },
    // la voce v si accende e un punto la percorre: una nota ogni ms
    async suonaVoce(v, ms) {
      const n = V.n, s = V.st[v], path = V.voci[v].line, L = path.getTotalLength();
      V.dot.setAttribute('r', 16); V.dot.setAttribute('fill', '#FFFFFF');
      const t0 = performance.now(), tot = n * ms;
      await new Promise(res => {
        const step = now => {
          const e = Math.min(1, (now - t0) / tot), p = path.getPointAtLength(L * e);
          V.dot.setAttribute('cx', p.x); V.dot.setAttribute('cy', p.y);
          s.fl = s.fl.map((_, i) => { const dt = (now - t0) / ms - i; return dt >= 0 && dt < 1.4 ? Math.max(0, 1 - dt / 1.4) : 0; });
          voci.disegna();
          if (e < 1) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
      V.dot.setAttribute('r', 0);
      s.fl = s.fl.map(() => 0); voci.disegna();
    },
    // tutte le voci accese insieme, con un lampo su ogni accordo i
    lampo(i) {
      return tween(700, t => { V.st.forEach(s => { s.fl[i] = 1 - t; }); voci.disegna(); });
    },
    via(subito) {
      const s = $('vl'); if (!s) return;
      if (subito) { s.remove(); V = null; return; }
      s.style.opacity = 0; setTimeout(() => s.remove(), 400); V = null;
    },
  };

  // ── Icone disegnate (niente emoji: cambiano da un telefono all'altro) ────
  const ICONE = {
    chitarra: `<g fill="none" stroke="#55EFC4" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M44 52c-4-4-12-3-15 3-2 4-1 6-5 9-6 4-5 13 1 17s14 3 17-3c2-4 4-5 8-5 6 0 10-6 8-12-2-5-7-6-10-6"/>
      <circle cx="40" cy="60" r="5"/><path d="M47 53 66 34"/><path d="M63 31l6-6 6 6-6 6z"/></g>`,
    spartito: `<g fill="none" stroke="#55EFC4" stroke-width="4.5" stroke-linecap="round">
      <path d="M8 26h64M8 36h64M8 46h64M8 56h64"/></g>
      <g fill="#55EFC4"><ellipse cx="28" cy="51" rx="7" ry="5.5" transform="rotate(-20 28 51)"/><ellipse cx="50" cy="41" rx="7" ry="5.5" transform="rotate(-20 50 41)"/></g>
      <g stroke="#55EFC4" stroke-width="4.5" stroke-linecap="round"><path d="M34 49V18M56 39V12"/></g>
      <g fill="none" stroke="#F4F7FF" stroke-width="4.5" stroke-linejoin="round"><path d="M60 74l14-14 6 6-14 14-8 2z"/></g>`,
    coro: `<g fill="none" stroke="#55EFC4" stroke-width="5" stroke-linecap="round">
      <circle cx="20" cy="30" r="8"/><circle cx="40" cy="24" r="9"/><circle cx="60" cy="30" r="8"/>
      <path d="M6 66c0-12 6-20 14-20s12 5 13 10"/><path d="M26 66c0-14 6-24 14-24s14 10 14 24"/><path d="M47 56c1-5 5-10 13-10s14 8 14 20"/></g>`,
  };

  function carte(items) {
    const old = $('carte');
    if (old) { old.classList.add('via'); setTimeout(() => old.remove(), 420); }
    if (!items) return;
    const box = document.createElement('div'); box.id = 'carte';
    box.innerHTML = items.map(c => `<div class="card gcard"><svg viewBox="0 0 80 80" width="104" height="104">${ICONE[c.i] || ''}</svg>` +
      `<span>${esc(c.t)}<small>${esc(c.s || '')}</small></span></div>`).join('');
    layer().appendChild(box);
    box.querySelectorAll('.card').forEach((c, i) => setTimeout(() => c.classList.add('on'), 80 + i * 420));
  }

  // ── I livelli: da 2 a 5 voci, poi il timbro che smette di aiutare ────────
  function scala(on) {
    const old = $('scala');
    if (old) { old.classList.add('via'); setTimeout(() => old.remove(), 420); }
    if (on === null) return;
    const semplice = !!(on && on.semplice);
    const box = document.createElement('div'); box.id = 'scala';
    const cols = [[2, 'Bicordi'], [3, 'Triadi'], [4, '+ il basso'], [5, 'Settime']];
    const colori = n => n === 2 ? [COL[1], COL[3]] : n === 3 ? [COL[1], COL[2], COL[3]] : n === 4 ? [COL[0], COL[1], COL[2], COL[3]] : [COL[0], COL[1], COL[2], '#E8873D', COL[3]];
    box.innerHTML = `<div class="sc-cols">` + cols.map(([n, t]) =>
      `<div class="sc-col"><div class="sc-dots">${colori(n).map(c => `<i style="background:${c}"></i>`).join('')}</div>` +
      (semplice ? `<b class="sc-n">${n}</b>` : `<b>${n} voci</b><small>${t}</small>`) + `</div>`).join('') + `</div>` +
      (semplice ? '' : `<div class="sc-timbri"><span>Strumenti diversi</span><em>→</em><span>Tutti uguali</span><em>→</em><span>Uno solo</span></div>`);
    layer().appendChild(box);
    box.querySelectorAll('.sc-col').forEach((c, i) => setTimeout(() => c.classList.add('on'), 100 + i * 330));
    const tb = box.querySelector('.sc-timbri'); if (tb) setTimeout(() => tb.classList.add('on'), 100 + 4 * 330 + 150);
  }

  function logoGrande(url, frase) {
    const old = $('logoG');
    if (old) { old.classList.add('via'); setTimeout(() => old.remove(), 450); }
    if (!url) return;
    const box = document.createElement('div'); box.id = 'logoG';
    box.innerHTML = `<div class="lg-logo">${(typeof svgLogo !== 'undefined' && svgLogo[url]) || ''}</div>${frase ? `<p>${esc(frase).replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>')}</p>` : ''}`;
    layer().appendChild(box);
    requestAnimationFrame(() => box.classList.add('on'));
  }

  function fonte(t) {
    let f = $('fonte');
    if (!t) { if (f) f.classList.remove('on'); return; }
    if (!f) { f = document.createElement('div'); f.id = 'fonte'; layer().appendChild(f); }
    f.textContent = t; void f.offsetWidth; f.classList.add('on');
  }

  window.voci = voci; window.carte = carte; window.scala = scala; window.logoGrande = logoGrande; window.fonte = fonte;
  window.app = on => $('win').classList.toggle('away', !on);
})();
