// Stile «Carta»: un teatrino di carta ritagliata. Nessuna immagine: ogni cosa è disegnata dal codice,
// a strati, e ogni strato fa ombra su quello dietro. Gli strati lontani scorrono più piano di quelli vicini.
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  function rng(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  window.Stili.carta = function (host, W0) {
    var cv = document.createElement('canvas'), g = cv.getContext('2d');
    host.appendChild(cv);
    var w = 1, h = 1, dpr = 1, layers = [], clouds = [], grain = null, sun = null, starSpr = null, R = 24;
    var bits = [], pops = [], trail = [], trailT = 0, time = 0;
    var CONF = ['#ff8fa8', '#ffd23f', '#7ccaf5', '#93d47e', '#ffffff', '#ff9f6b'];

    function yOf(y) { return h * (0.74 - y * 0.52); }
    function luX() { return w * 0.3; }
    function off(cw, ch) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(cw * dpr)); c.height = Math.max(1, Math.ceil(ch * dpr));
      var x = c.getContext('2d'); x.scale(dpr, dpr);
      return { c: c, x: x, w: cw, h: ch };
    }
    // L'ombra della carta: il canvas la misura in punti veri dello schermo, quindi va moltiplicata.
    function sh(x, blur, oy, a) { x.shadowColor = 'rgba(30,45,80,' + a + ')'; x.shadowBlur = blur * dpr; x.shadowOffsetY = oy * dpr; x.shadowOffsetX = 0; }
    function noSh(x) { x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0; }
    function circ(x, cx, cy, r) { x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); }

    // Una linea di colline che dopo T punti torna uguale, così lo strato si ripete senza giunte.
    function ridge(T, base, amps, seed) {
      var r = rng(seed), K = [1, 2, 3, 5, 8], ws = amps.map(function (a, i) { return { a: a, k: K[i], p: r() * TAU }; });
      return function (x) { var y = base; for (var i = 0; i < ws.length; i++) y += ws[i].a * Math.sin(x / T * TAU * ws[i].k + ws[i].p); return y; };
    }
    function tileW(span) { return Math.round(w * span * dpr) / dpr; }
    function hillPath(x, T, f, bottom) {
      x.beginPath(); x.moveTo(-30, bottom);
      for (var i = -30; i <= T + 30; i += 6) x.lineTo(i, f(i));
      x.lineTo(T + 30, bottom); x.closePath();
    }
    // Disegna una cosa anche oltre il bordo, se lo tocca: così non si vede il taglio dove lo strato si ripete.
    function rep(T, x0, m, fn) { fn(x0); if (x0 < m) fn(x0 + T); if (x0 > T - m) fn(x0 - T); }

    function paperHill(o) {
      var T = tileW(o.span), top = Math.floor((o.base - o.amp * 2.2 - (o.tall || 0)) * h) - 30, bh = h - top + 2;
      var s = off(T, bh), x = s.x, f = ridge(T, o.base * h - top, [o.amp * h, o.amp * h * 0.55, o.amp * h * 0.3], o.seed);
      var gr = x.createLinearGradient(0, (o.base - o.amp * 2) * h - top, 0, bh);
      gr.addColorStop(0, o.col); gr.addColorStop(1, o.col2 || o.col);
      sh(x, 14, -5, 0.3); x.fillStyle = gr; hillPath(x, T, f, bh + 40); x.fill(); noSh(x);
      // il bordo chiaro del taglio
      x.save(); hillPath(x, T, f, bh + 40); x.clip();
      x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 3; x.beginPath();
      for (var i = -30; i <= T + 30; i += 6) x.lineTo(i, f(i) + 1.5);
      x.stroke(); x.restore();
      if (o.deco) o.deco(x, T, f, rng(o.seed + 99));
      return { c: s.c, T: T, top: top, bh: bh, par: o.par };
    }

    // ---- Pezzi di carta ----
    function tree(x, cx, gy, s, kind, col) {
      sh(x, 5, 3, 0.28);
      x.fillStyle = '#8a5a3c'; x.fillRect(cx - s * 0.07, gy - s * 0.5, s * 0.14, s * 0.56);
      x.fillStyle = col;
      if (kind === 0) { circ(x, cx, gy - s * 0.78, s * 0.42); x.fillStyle = 'rgba(255,255,255,.18)'; noSh(x); circ(x, cx - s * 0.12, gy - s * 0.88, s * 0.2); }
      else for (var i = 0; i < 3; i++) { var yy = gy - s * (0.42 + i * 0.3), ww = s * (0.44 - i * 0.09); x.beginPath(); x.moveTo(cx - ww, yy); x.lineTo(cx, yy - s * 0.5); x.lineTo(cx + ww, yy); x.closePath(); x.fill(); }
      noSh(x);
    }
    function house(x, cx, gy, s) {
      sh(x, 6, 3, 0.3);
      x.fillStyle = '#fff3dc'; x.fillRect(cx - s * 0.4, gy - s * 0.5, s * 0.8, s * 0.56);
      x.fillStyle = '#e8604c'; x.beginPath(); x.moveTo(cx - s * 0.54, gy - s * 0.46); x.lineTo(cx, gy - s * 0.98); x.lineTo(cx + s * 0.54, gy - s * 0.46); x.closePath(); x.fill();
      noSh(x);
      x.fillStyle = '#b0573f'; x.fillRect(cx - s * 0.1, gy - s * 0.26, s * 0.2, s * 0.32);
      x.fillStyle = '#9fd3f0'; x.fillRect(cx + s * 0.16, gy - s * 0.34, s * 0.15, s * 0.15);
    }
    function flower(x, cx, gy, s, col) {
      x.strokeStyle = '#2f7f55'; x.lineWidth = Math.max(1.5, s * 0.09); x.beginPath(); x.moveTo(cx, gy + 3); x.quadraticCurveTo(cx + s * 0.15, gy - s * 0.4, cx, gy - s * 0.8); x.stroke();
      sh(x, 3, 2, 0.3); x.fillStyle = col;
      for (var i = 0; i < 5; i++) circ(x, cx + Math.cos(i / 5 * TAU) * s * 0.2, gy - s * 0.8 + Math.sin(i / 5 * TAU) * s * 0.2, s * 0.15);
      noSh(x); x.fillStyle = '#ffd23f'; circ(x, cx, gy - s * 0.8, s * 0.12);
    }
    function grass(x, cx, gy, s, col) {
      x.fillStyle = col; x.beginPath();
      for (var i = -2; i <= 2; i++) { x.moveTo(cx + i * s * 0.12 - s * 0.07, gy + 4); x.quadraticCurveTo(cx + i * s * 0.16, gy - s * 0.3, cx + i * s * 0.3, gy - s * (0.7 - Math.abs(i) * 0.14)); x.quadraticCurveTo(cx + i * s * 0.2, gy - s * 0.2, cx + i * s * 0.12 + s * 0.07, gy + 4); }
      x.fill();
    }

    function build() {
      var GREENS = ['#58b368', '#3f9a5c', '#7cc576', '#2f8552'], WARM = ['#ff9f6b', '#f6c945', '#ff8fa8'];
      layers = [];
      // due fasce di cielo, come fogli sovrapposti
      layers.push(paperHill({ span: 1.3, par: 0.03, base: 0.2, amp: 0.022, seed: 5, col: '#a5d8f3', col2: '#bfe4f6' }));
      layers.push(paperHill({ span: 1.5, par: 0.06, base: 0.38, amp: 0.02, seed: 9, col: '#c6e8f7', col2: '#e6f3f1' }));
      // montagne: triangoli di carta, ognuno con la sua ombra e la sua neve
      (function () {
        var T = tileW(1.6), top = Math.floor(0.36 * h), bh = h - top, s = off(T, bh), x = s.x, r = rng(31), n = 5, base = 0.66 * h - top;
        for (var i = 0; i < n; i++) (function (i) {
          var px = (i + 0.5 + (r() - 0.5) * 0.5) * T / n, ph = (0.11 + r() * 0.1) * h, half = (0.2 + r() * 0.1) * w, col = i % 2 ? '#93a4d8' : '#a9b8e6';
          rep(T, px, half + 20, function (cx) {
            sh(x, 10, -3, 0.25); x.fillStyle = col;
            x.beginPath(); x.moveTo(cx - half, base + 40); x.lineTo(cx, base - ph); x.lineTo(cx + half, base + 40); x.closePath(); x.fill(); noSh(x);
            x.save(); x.clip(); x.fillStyle = '#fdfbf5'; sh(x, 4, 2, 0.2);
            var sy = base - ph + ph * 0.3, k = half / (ph + 40) * ph * 0.3;
            x.beginPath(); x.moveTo(cx - k - 8, base - ph - 10); x.lineTo(cx - k - 2, sy); x.lineTo(cx - k * 0.45, sy - ph * 0.08); x.lineTo(cx - k * 0.05, sy + ph * 0.04); x.lineTo(cx + k * 0.4, sy - ph * 0.07); x.lineTo(cx + k + 2, sy + ph * 0.02); x.lineTo(cx + k + 8, base - ph - 10); x.closePath(); x.fill();
            x.restore(); noSh(x);
          });
        })(i);
        layers.push({ c: s.c, T: T, top: top, bh: bh, par: 0.12 });
      })();
      layers.push(paperHill({ span: 1.4, par: 0.24, base: 0.665, amp: 0.02, seed: 17, col: '#9ad6b8', col2: '#86c9a8', tall: 0.04,
        deco: function (x, T, f, r) { for (var i = 0; i < 9; i++) (function () { var px = r() * T, s = w * (0.05 + r() * 0.03), k = r() < 0.5 ? 0 : 1; rep(T, px, s, function (cx) { tree(x, cx, f(px) + 2, s, k, '#6fbf9a'); }); })(); } }));
      layers.push(paperHill({ span: 2.2, par: 0.5, base: 0.745, amp: 0.026, seed: 23, col: '#74c47f', col2: '#5fb574', tall: 0.14,
        deco: function (x, T, f, r) {
          rep(T, T * 0.62, w * 0.2, function (cx) { house(x, cx, f(T * 0.62) + 3, w * 0.17); });
          for (var i = 0; i < 11; i++) (function () {
            var px = r() * T, s = w * (0.13 + r() * 0.09), k = r() < 0.45 ? 0 : 1, col = r() < 0.22 ? WARM[Math.floor(r() * 3)] : GREENS[Math.floor(r() * 4)];
            if (Math.abs(px - T * 0.62) < w * 0.16) return;
            rep(T, px, s, function (cx) { tree(x, cx, f(px) + 3, s, k, col); });
          })();
        } }));
      layers.push(paperHill({ span: 2, par: 1, base: 0.85, amp: 0.016, seed: 41, col: '#4daa69', col2: '#3d9159', tall: 0.07,
        deco: function (x, T, f, r) {
          var FL = ['#ff8fa8', '#ffffff', '#ffd23f', '#b79cf2', '#ff9f6b'];
          for (var i = 0; i < 16; i++) (function () { var px = r() * T, s = w * (0.045 + r() * 0.03); rep(T, px, s, function (cx) { grass(x, cx, f(px), s, '#3d9159'); }); })();
          for (var j = 0; j < 9; j++) (function () { var px = r() * T, s = w * (0.07 + r() * 0.045), col = FL[Math.floor(r() * 5)]; rep(T, px, s, function (cx) { flower(x, cx, f(px) + 2, s, col); }); })();
        } }));
      layers.push(paperHill({ span: 1.7, par: 1.55, base: 0.955, amp: 0.012, seed: 57, col: '#2f7f55', col2: '#276b48', tall: 0.05,
        deco: function (x, T, f, r) { for (var i = 0; i < 10; i++) (function () { var px = r() * T, s = w * (0.09 + r() * 0.05); rep(T, px, s, function (cx) { grass(x, cx, f(px), s, '#276b48'); }); })(); } }));

      // nuvole appese a un filo
      var cr = rng(77); clouds = [];
      for (var i = 0; i < 6; i++) {
        var cw = w * (0.24 + cr() * 0.16), ch = cw * 0.5, t = off(cw + 30, ch + 30), x = t.x, m = 15;
        var tmp = off(cw + 30, ch + 30), y = tmp.x;
        y.fillStyle = '#fffdf7';
        circ(y, m + cw * 0.28, m + ch * 0.62, ch * 0.36); circ(y, m + cw * 0.5, m + ch * 0.42, ch * 0.42); circ(y, m + cw * 0.72, m + ch * 0.6, ch * 0.34);
        y.fillRect(m + cw * 0.2, m + ch * 0.6, cw * 0.62, ch * 0.36);
        circ(y, m + cw * 0.18, m + ch * 0.78, ch * 0.18); circ(y, m + cw * 0.84, m + ch * 0.78, ch * 0.18);
        sh(x, 8, 4, 0.22); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(tmp.c, 0, 0);
        clouds.push({ c: t.c, cw: cw + 30, ch: ch + 30, x: i / 6 * 3 + cr() * 0.3, y: h * (0.07 + cr() * 0.24), par: i % 2 ? 0.16 : 0.3, ph: cr() * TAU });
      }

      // sole di carta: i raggi su un foglio, il disco su un altro
      var sr = clamp(w * 0.1, 30, 52), ss = off(sr * 4, sr * 4); x = ss.x;
      x.translate(sr * 2, sr * 2); sh(x, 8, 3, 0.2); x.fillStyle = '#ffe9a6'; x.beginPath();
      for (var k = 0; k < 24; k++) { var a = k / 24 * TAU, rr = k % 2 ? sr * 1.2 : sr * 1.75; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      x.closePath(); x.fill();
      var sd = off(sr * 2.6, sr * 2.6); sd.x.translate(sr * 1.3, sr * 1.3); sh(sd.x, 8, 3, 0.25); sd.x.fillStyle = '#ffd257'; circ(sd.x, 0, 0, sr);
      sun = { rays: ss.c, disc: sd.c, r: sr };

      // stella di carta piegata: dieci spicchi, uno chiaro e uno scuro
      R = clamp(w * 0.068, 22, 30);
      var st = off(R * 3, R * 3), sx = st.x, tm = off(R * 3, R * 3), ty = tm.x, i2;
      ty.translate(R * 1.5, R * 1.5);
      for (i2 = 0; i2 < 10; i2++) {
        var a1 = -Math.PI / 2 + i2 * Math.PI / 5, a2 = a1 + Math.PI / 5, r1 = i2 % 2 ? R * 0.48 : R, r2 = i2 % 2 ? R : R * 0.48;
        ty.fillStyle = i2 % 2 ? '#f7b92a' : '#ffdc55';
        ty.beginPath(); ty.moveTo(0, 0); ty.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1); ty.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2); ty.closePath(); ty.fill(); ty.strokeStyle = ty.fillStyle; ty.lineWidth = 0.6; ty.stroke();
      }
      sh(sx, 6, 3, 0.3); sx.setTransform(1, 0, 0, 1, 0, 0); sx.drawImage(tm.c, 0, 0);
      starSpr = { c: st.c, s: R * 3 };

      // la grana della carta
      var gt = document.createElement('canvas'); gt.width = gt.height = 128;
      var gx = gt.getContext('2d'), im = gx.createImageData(128, 128), gr2 = rng(3);
      for (var p = 0; p < im.data.length; p += 4) { var v = 226 + Math.floor(gr2() * 29); im.data[p] = v; im.data[p + 1] = v; im.data[p + 2] = v - 3; im.data[p + 3] = 255; }
      gx.putImageData(im, 0, 0);
      grain = g.createPattern(gt, 'repeat');
    }

    function drawLayer(L, wx) {
      var ox = -((wx * w * L.par) % L.T);
      for (var xx = ox; xx < w; xx += L.T) g.drawImage(L.c, Math.round(xx * dpr) / dpr, L.top, L.T, L.bh);
    }

    function wing(r, ang, col, a) {
      g.save(); g.rotate(ang); sh(g, 4, 2, a); g.fillStyle = col;
      g.beginPath(); g.moveTo(r * 0.12, 0); g.quadraticCurveTo(-r * 0.3, -r * 0.5, -r * 1.05, -r * 0.2); g.quadraticCurveTo(-r * 0.75, r * 0.38, r * 0.12, r * 0.14); g.closePath(); g.fill(); noSh(g);
      g.strokeStyle = 'rgba(34,64,90,.14)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-r * 0.05, r * 0.02); g.lineTo(-r * 0.8, -r * 0.1); g.stroke();
      g.restore();
    }
    function drawLu() {
      var L = W0.lu, x = luX(), y = yOf(L.y), r = clamp(w * 0.085, 25, 38);
      var st = clamp(Math.abs(L.vy) * 0.07, 0, 0.2), flap = W0.calm ? 0.2 : Math.sin(time * 15), pop = L.happy > 0 ? Math.sin(clamp((1 - L.happy) * 2.4, 0, 1) * Math.PI) * 0.2 : 0;
      g.save(); g.translate(x, y); g.rotate(-clamp(L.vy * 0.3, -0.45, 0.45)); g.scale(1 - st * 0.5 + pop, 1 + st + pop);
      // coda
      g.fillStyle = '#ee7592'; sh(g, 3, 2, 0.25);
      [-0.35, 0, 0.35].forEach(function (a) { g.save(); g.translate(-r * 0.85, r * 0.1); g.rotate(a); g.beginPath(); g.ellipse(-r * 0.3, 0, r * 0.36, r * 0.13, 0, 0, TAU); g.fill(); g.restore(); });
      noSh(g);
      // ala dietro
      g.save(); g.translate(-r * 0.1, -r * 0.3); wing(r * 0.85, 0.5 + flap * 0.55, '#ffd9e2', 0.2); g.restore();
      // ciuffo
      g.fillStyle = '#ee7592'; [-0.5, 0.1].forEach(function (a) { g.save(); g.translate(r * 0.05, -r * 0.92); g.rotate(a); g.beginPath(); g.ellipse(0, -r * 0.16, r * 0.09, r * 0.24, 0, 0, TAU); g.fill(); g.restore(); });
      // corpo
      sh(g, 8, 4, 0.3); g.fillStyle = '#ff8fa8'; circ(g, 0, 0, r); noSh(g);
      g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
      g.fillStyle = '#ffc6d2'; circ(g, r * 0.22, r * 0.5, r * 0.72);
      g.restore();
      // becco
      sh(g, 3, 2, 0.25); g.fillStyle = '#ffb020'; g.beginPath(); g.moveTo(r * 0.84, -r * 0.14); g.lineTo(r * 1.36, r * 0.06); g.lineTo(r * 0.8, r * 0.26); g.closePath(); g.fill(); noSh(g);
      // guancia e occhio
      g.fillStyle = 'rgba(255,95,135,.75)'; circ(g, r * 0.4, r * 0.24, r * 0.17);
      if (L.happy > 0.25) { g.strokeStyle = '#22405a'; g.lineWidth = r * 0.1; g.lineCap = 'round'; g.beginPath(); g.arc(r * 0.42, -r * 0.12, r * 0.16, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
      else {
        sh(g, 2, 1, 0.2); g.fillStyle = '#fff'; circ(g, r * 0.4, -r * 0.2, r * 0.25); noSh(g);
        g.fillStyle = '#22405a'; circ(g, r * 0.47, -r * 0.18, r * 0.13);
        g.fillStyle = '#fff'; circ(g, r * 0.51, -r * 0.23, r * 0.045);
      }
      // ala davanti
      g.save(); g.translate(-r * 0.05, r * 0.05); wing(r, -0.1 + flap * 0.7, '#fffdf7', 0.3); g.restore();
      g.restore();
    }

    function draw(W, dt) {
      time += dt;
      var i, s, x, y;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      var sky = g.createLinearGradient(0, 0, 0, h * 0.75);
      sky.addColorStop(0, '#86c9ee'); sky.addColorStop(0.55, '#cfeaf5'); sky.addColorStop(1, '#fbf0d8');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);

      drawLayer(layers[0], W.x);
      // sole
      g.save(); g.translate(w * 0.78, h * 0.17); g.save(); g.rotate(W.calm ? 0 : time * 0.12); g.drawImage(sun.rays, -sun.r * 2, -sun.r * 2, sun.r * 4, sun.r * 4); g.restore();
      g.drawImage(sun.disc, -sun.r * 1.3, -sun.r * 1.3, sun.r * 2.6, sun.r * 2.6); g.restore();
      drawLayer(layers[1], W.x);
      // nuvole col filo
      for (i = 0; i < clouds.length; i++) {
        var c = clouds[i], cx = ((c.x - W.x * c.par) % 3 + 3) % 3 * w - w * 0.6, sw = W.calm ? 0 : Math.sin(time * 0.8 + c.ph) * 0.03;
        if (cx > w + c.cw) continue;
        g.save(); g.translate(cx + c.cw / 2, -10); g.rotate(sw);
        g.strokeStyle = 'rgba(34,64,90,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, c.y + 22); g.stroke();
        g.drawImage(c.c, -c.cw / 2, c.y + 4, c.cw, c.ch); g.restore();
      }
      for (i = 2; i < 5; i++) drawLayer(layers[i], W.x);

      // stelle appese
      for (i = 0; i < W.stars.length; i++) {
        s = W.stars[i]; x = luX() + (s.x - W.x) * w; y = yOf(s.y);
        if (x < -60 || x > w + 60) continue;
        var age = s.taken ? W.t - s.takenT : 0;
        if (age > 0.4) continue;
        var swx = W.calm ? 0 : Math.sin(time * 1.6 + s.id) * 4, sc = 1 + age * 2.2, len = s.taken ? Math.max(0, (y - R) * (1 - age * 4)) : y - R * 0.9;
        g.strokeStyle = 'rgba(34,64,90,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, -5); g.lineTo(x + swx * (s.taken ? 0 : 1), len); g.stroke();
        g.save(); g.globalAlpha = 1 - age / 0.4; g.translate(x + swx, y); g.rotate(swx * 0.02 + age * 3); g.scale(sc, sc);
        g.drawImage(starSpr.c, -starSpr.s / 2, -starSpr.s / 2, starSpr.s, starSpr.s); g.restore();
      }
      // cerchio di carta che si allarga dove la stella è stata presa
      for (i = pops.length - 1; i >= 0; i--) {
        var p = pops[i]; p.t += dt; if (p.t > 0.45) { pops.splice(i, 1); continue; }
        g.strokeStyle = 'rgba(255,255,255,' + (1 - p.t / 0.45) + ')'; g.lineWidth = 5 * (1 - p.t / 0.45) + 1;
        g.beginPath(); g.arc(luX() + (p.x - W.x) * w, p.y, R * (0.8 + p.t * 5), 0, TAU); g.stroke();
      }
      // la scia: pallini di carta che restano indietro
      trailT += dt;
      if (trailT > 0.07 && !W.calm) { trailT = 0; trail.push({ x: W.x - 0.06, y: yOf(W.lu.y) + (Math.random() - 0.5) * 10, t: 0, c: CONF[trail.length % 3] }); }
      for (i = trail.length - 1; i >= 0; i--) {
        var q = trail[i]; q.t += dt; if (q.t > 0.7) { trail.splice(i, 1); continue; }
        g.globalAlpha = 0.7 * (1 - q.t / 0.7); g.fillStyle = q.c; circ(g, luX() + (q.x - W.x) * w, q.y + q.t * 14, 5 * (1 - q.t / 0.7) + 1);
      }
      g.globalAlpha = 1;
      drawLu();
      // coriandoli
      for (i = bits.length - 1; i >= 0; i--) {
        var b = bits[i]; b.t += dt; if (b.t > 1.1) { bits.splice(i, 1); continue; }
        b.vy += 900 * dt; b.px += b.vx * dt; b.py += b.vy * dt; b.vx *= 0.985;
        g.save(); g.globalAlpha = clamp((1.1 - b.t) * 3, 0, 1); g.translate(luX() + (b.x - W.x) * w + b.px, b.y + b.py); g.rotate(b.r + b.t * b.sp); g.scale(1, Math.cos(b.t * b.fl));
        sh(g, 2, 1, 0.2); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * 0.66); g.restore();
      }
      noSh(g); g.globalAlpha = 1;
      drawLayer(layers[5], W.x);
      drawLayer(layers[6], W.x);

      // grana e bordi appena più scuri, come una scatola
      g.globalCompositeOperation = 'multiply'; g.fillStyle = grain; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
      var vg = g.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.45, w / 2, h * 0.45, Math.max(w, h) * 0.8);
      vg.addColorStop(0, 'rgba(60,40,20,0)'); vg.addColorStop(1, 'rgba(60,40,20,.22)');
      g.fillStyle = vg; g.fillRect(0, 0, w, h);
    }

    return {
      resize: function (nw, nh, nd) { w = nw; h = nh; dpr = nd; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); build(); },
      draw: draw,
      onCatch: function (s) {
        pops.push({ x: s.x, y: yOf(s.y), t: 0 });
        var n = W0.calm ? 0 : 16;
        for (var i = 0; i < n; i++) { var a = Math.random() * TAU, v = 120 + Math.random() * 240; bits.push({ x: s.x, y: yOf(s.y), px: 0, py: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 180, t: 0, r: a, sp: (Math.random() - 0.5) * 12, fl: 8 + Math.random() * 10, s: 6 + Math.random() * 6, c: CONF[i % CONF.length] }); }
      },
      dispose: function () { layers = []; clouds = []; if (cv.parentNode) cv.parentNode.removeChild(cv); }
    };
  };
})();
