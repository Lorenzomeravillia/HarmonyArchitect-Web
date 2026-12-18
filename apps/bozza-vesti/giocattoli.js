// Stile «Giocattoli»: figure 3D già pronte (Microsoft Fluent Emoji, licenza MIT), uguali su ogni telefono,
// montate a strati con luce, foschia e ombre a terra. Lu non è nella raccolta: è modellata e fotografata con Blender.
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var NAMES = ['lu-blender', 'balloon', 'blossom', 'butterfly', 'cloud', 'deciduous_tree', 'evergreen_tree', 'four_leaf_clover', 'glowing_star', 'house', 'lady_beetle',
    'mushroom', 'musical_note', 'rainbow', 'snow-capped_mountain', 'sparkles', 'sun', 'sunflower', 'tulip'];
  function rng(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  window.Stili.giochi = function (host, W0) {
    var cv = document.createElement('canvas'), g = cv.getContext('2d');
    host.appendChild(cv);
    var w = 1, h = 1, dpr = 1, layers = [], clouds = [], IM = {}, left = NAMES.length, ready = false, dead = false, time = 0;
    var fx = [], trail = [], trailT = 0, bow = null;

    NAMES.forEach(function (n) {
      var im = new Image();
      im.onload = im.onerror = function () { if (--left === 0 && !dead) { ready = true; build(); } };
      im.src = 'img/' + n + '.png'; IM[n] = im;
    });
    function ok(n) { return IM[n].complete && IM[n].naturalWidth > 0; }

    function yOf(y) { return h * (0.74 - y * 0.52); }
    function luX() { return w * 0.3; }
    function off(cw, ch) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(cw * dpr)); c.height = Math.max(1, Math.ceil(ch * dpr));
      var x = c.getContext('2d'); x.scale(dpr, dpr);
      return { c: c, x: x };
    }
    function tileW(span) { return Math.round(w * span * dpr) / dpr; }
    function ridge(T, base, amps, seed) {
      var r = rng(seed), K = [1, 2, 3, 5], ws = amps.map(function (a, i) { return { a: a, k: K[i], p: r() * TAU }; });
      return function (x) { var y = base; for (var i = 0; i < ws.length; i++) y += ws[i].a * Math.sin(x / T * TAU * ws[i].k + ws[i].p); return y; };
    }
    function rep(T, x0, m, fn) { fn(x0); if (x0 < m) fn(x0 + T); if (x0 > T - m) fn(x0 - T); }
    // Una figura appoggiata a terra, con la sua ombra morbida sotto.
    function put(x, name, cx, gy, s, shadow) {
      if (!ok(name)) return;
      if (shadow !== false) {
        var sg = x.createRadialGradient(cx, gy, 0, cx, gy, s * 0.5);
        sg.addColorStop(0, 'rgba(10,50,30,.4)'); sg.addColorStop(1, 'rgba(10,50,30,0)');
        x.save(); x.translate(cx, gy); x.scale(1, 0.26); x.translate(-cx, -gy); x.fillStyle = sg; x.beginPath(); x.arc(cx, gy, s * 0.5, 0, TAU); x.fill(); x.restore();
      }
      x.drawImage(IM[name], cx - s / 2, gy - s * 0.93, s, s);
    }
    // Una collina lucida, come di plastilina: colore sfumato e una striscia di luce sul bordo alto.
    function hill(o) {
      var T = tileW(o.span), top = Math.floor((o.base - o.amp * 2.2 - (o.tall || 0)) * h) - 10, bh = h - top + 2;
      var s = off(T, bh), x = s.x, f = ridge(T, o.base * h - top, [o.amp * h, o.amp * h * 0.5, o.amp * h * 0.25], o.seed), i;
      function path(dy) { x.beginPath(); x.moveTo(-20, bh + 30); for (i = -20; i <= T + 20; i += 6) x.lineTo(i, f(i) + dy); x.lineTo(T + 20, bh + 30); x.closePath(); }
      var gr = x.createLinearGradient(0, (o.base - o.amp * 2) * h - top, 0, (o.base - o.amp * 2) * h - top + h * 0.16);
      gr.addColorStop(0, o.c1); gr.addColorStop(1, o.c2);
      path(0); x.fillStyle = gr; x.fill();
      x.save(); path(0); x.clip(); x.lineJoin = 'round';
      x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 22; x.beginPath(); for (i = -20; i <= T + 20; i += 6) x.lineTo(i, f(i) + 9); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 7; x.beginPath(); for (i = -20; i <= T + 20; i += 6) x.lineTo(i, f(i) + 5); x.stroke();
      x.restore();
      if (o.deco) o.deco(x, T, f, rng(o.seed + 5));
      return { c: s.c, T: T, top: top, bh: bh, par: o.par };
    }

    function build() {
      if (!ready || w < 2) return;
      layers = [];
      // montagne lontane, schiarite dalla foschia. La figura ha i fianchi dritti in basso: quella parte resta nascosta dietro le colline.
      (function () {
        var T = tileW(1.7), s = w * 0.8, bot = Math.floor(0.71 * h), top = Math.floor(bot - s * 0.75), bh = bot - top, o = off(T, bh), x = o.x, r = rng(13);
        [0.14, 0.5, 0.83].forEach(function (p) { var k = s * (0.72 + r() * 0.38); rep(T, p * T, k, function (cx) { if (ok('snow-capped_mountain')) x.drawImage(IM['snow-capped_mountain'], cx - k / 2, bh - k * 0.64, k, k); }); });
        x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(190,225,250,.42)'; x.fillRect(0, 0, T, bh);
        layers.push({ c: o.c, T: T, top: top, bh: bh, par: 0.08 });
      })();
      layers.push(hill({ span: 1.5, par: 0.2, base: 0.665, amp: 0.022, seed: 19, c1: '#b9ecae', c2: '#8fd99a', tall: 0.09,
        deco: function (x, T, f, r) {
          for (var i = 0; i < 7; i++) (function () { var px = r() * T, s = w * (0.085 + r() * 0.04), n = r() < 0.5 ? 'evergreen_tree' : 'deciduous_tree'; rep(T, px, s, function (cx) { put(x, n, cx, f(px) + 3, s); }); })();
          x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(200,235,250,.3)'; x.fillRect(0, 0, T, h); x.globalCompositeOperation = 'source-over';
        } }));
      layers.push(hill({ span: 2.3, par: 0.5, base: 0.75, amp: 0.026, seed: 29, c1: '#8fe07c', c2: '#55c46c', tall: 0.3,
        deco: function (x, T, f, r) {
          var items = [], i;
          items.push({ n: 'house', p: 0.6, s: 0.3 });
          for (i = 0; i < 8; i++) items.push({ n: r() < 0.5 ? 'deciduous_tree' : 'evergreen_tree', p: (i + r() * 0.7) / 8, s: 0.22 + r() * 0.12 });
          items.forEach(function (it) { if (it.n !== 'house' && Math.abs(it.p - 0.6) < 0.07) return; var px = it.p * T, s = w * it.s; rep(T, px, s, function (cx) { put(x, it.n, cx, f(px) + s * 0.05, s); }); });
        } }));
      layers.push(hill({ span: 2.1, par: 1, base: 0.855, amp: 0.014, seed: 43, c1: '#6fd36a', c2: '#35a85a', tall: 0.14,
        deco: function (x, T, f, r) {
          var N = ['sunflower', 'tulip', 'mushroom', 'blossom', 'four_leaf_clover', 'tulip', 'lady_beetle', 'sunflower', 'mushroom', 'blossom', 'tulip'];
          N.forEach(function (n, i) {
            var px = (i + 0.2 + r() * 0.6) / N.length * T, s = w * (n === 'sunflower' ? 0.19 : n === 'lady_beetle' || n === 'four_leaf_clover' ? 0.085 : 0.12 + r() * 0.03), dy = n === 'blossom' ? s * 0.2 : s * 0.06;
            rep(T, px, s, function (cx) { put(x, n, cx, f(px) + dy + h * 0.012, s); });
          });
        } }));
      // arcobaleno intero: la figura è un quarto, l'altra metà è la stessa allo specchio. Si taglia prima della punta arrotondata, così combaciano.
      if (ok('rainbow')) {
        var rs = w * 0.6, CUT = 224, rw = Math.round(rs * CUT / 256), bo = off(rw * 2, rs), bx = bo.x;
        bx.drawImage(IM.rainbow, 0, 0, CUT, 256, 0, 0, rw + 0.5, rs); bx.translate(rw * 2, 0); bx.scale(-1, 1); bx.drawImage(IM.rainbow, 0, 0, CUT, 256, 0, 0, rw + 0.5, rs);
        bow = { c: bo.c, w: rw * 2, h: rs };
      }
      var cr = rng(71); clouds = [];
      for (var i = 0; i < 7; i++) clouds.push({ x: i / 7 * 3 + cr() * 0.25, y: h * (0.05 + cr() * 0.3), s: w * (i % 2 ? 0.2 + cr() * 0.08 : 0.34 + cr() * 0.12), par: i % 2 ? 0.1 : 0.26, ph: cr() * TAU });
    }

    function drawLayer(L, wx) {
      var ox = -((wx * w * L.par) % L.T);
      for (var xx = ox; xx < w; xx += L.T) g.drawImage(L.c, Math.round(xx * dpr) / dpr, L.top, L.T, L.bh);
    }
    function glow(x, y, r, col, a) {
      var gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(' + col + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    function spr(n, x, y, s, rot, a) {
      if (!ok(n)) return;
      g.save(); g.globalAlpha = a === undefined ? 1 : a; g.translate(x, y); if (rot) g.rotate(rot); g.drawImage(IM[n], -s / 2, -s / 2, s, s); g.restore();
    }

    // Lu è modellata e fotografata con Blender: quattro pose d'ala e una contenta, in fila in un'unica immagine.
    // LU_BODY dice quanta parte del riquadro occupa il raggio del corpo: serve a darle la stessa misura degli altri stili.
    var LU_BODY = 0.3466, FLAP = [0, 1, 2, 3, 2, 1];
    function drawLu() {
      var L = W0.lu, x = luX(), y = yOf(L.y), r = clamp(w * 0.088, 26, 40), gy = h * 0.875;
      var st = clamp(Math.abs(L.vy) * 0.07, 0, 0.2), pop = L.happy > 0 ? Math.sin(clamp((1 - L.happy) * 2.4, 0, 1) * Math.PI) * 0.2 : 0;
      // ombra a terra: più Lu è in alto, più è piccola e chiara
      var k = 1 - clamp(L.y, 0, 1) * 0.55;
      g.save(); g.translate(x, gy); g.scale(1, 0.24); glow(0, 0, r * 1.25 * k, '10,50,30', 0.5 * k); g.restore();
      if (!ok('lu-blender')) return;
      var im = IM['lu-blender'], side = im.naturalHeight, size = r / LU_BODY;
      var fr = L.happy > 0.25 ? 4 : W0.calm ? 2 : FLAP[Math.floor(time * 15) % FLAP.length];
      g.save(); g.translate(x, y); g.rotate(-clamp(L.vy * 0.3, -0.45, 0.45)); g.scale(1 - st * 0.5 + pop, 1 + st + pop);
      g.drawImage(im, fr * side, 0, side, side, -size / 2, -size / 2, size, size);
      g.restore();
    }

    function draw(W, dt) {
      time += dt;
      var i, s, x, y;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      var sky = g.createLinearGradient(0, 0, 0, h * 0.72);
      sky.addColorStop(0, '#2f86e0'); sky.addColorStop(0.5, '#7cc4f5'); sky.addColorStop(0.85, '#cfeeff'); sky.addColorStop(1, '#fff2d2');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      if (!ready) return;

      // sole con il suo alone, arcobaleno lontano
      var sx = w * 0.8, sy = h * 0.15, ss = clamp(w * 0.3, 90, 170);
      glow(sx, sy, ss * 1.9, '255,244,190', 0.75);
      spr('sun', sx, sy, ss * (1 + (W.calm ? 0 : Math.sin(time * 1.2) * 0.02)), W.calm ? 0 : time * 0.08);
      var rx = ((0.9 - W.x * 0.04) % 2.4 + 2.4) % 2.4 - 0.7;
      if (bow) { g.globalAlpha = 0.5; g.drawImage(bow.c, rx * w - bow.w / 2, h * 0.7 - bow.h * 0.94, bow.w, bow.h); g.globalAlpha = 1; }
      for (i = 0; i < clouds.length; i++) if (clouds[i].par < 0.2) cloud(clouds[i], W);
      drawLayer(layers[0], W.x);
      // foschia all'orizzonte
      var hz = g.createLinearGradient(0, h * 0.5, 0, h * 0.7); hz.addColorStop(0, 'rgba(255,250,235,0)'); hz.addColorStop(1, 'rgba(255,250,235,.6)');
      g.fillStyle = hz; g.fillRect(0, h * 0.5, w, h * 0.2);
      // un palloncino lontano
      var bx = ((1.6 - W.x * 0.14) % 3 + 3) % 3 - 0.5;
      spr('balloon', bx * w, h * (0.3 + (W.calm ? 0 : Math.sin(time * 0.7) * 0.012)), w * 0.13, Math.sin(time * 0.5) * 0.05, 0.95);
      drawLayer(layers[1], W.x);
      for (i = 0; i < clouds.length; i++) if (clouds[i].par >= 0.2) cloud(clouds[i], W);
      drawLayer(layers[2], W.x);
      var fl = ((2.6 - W.x * 0.7 - time * 0.03) % 3.2 + 3.2) % 3.2 - 0.4;
      spr('butterfly', fl * w, h * (0.6 + Math.sin(time * 2.1) * 0.03), w * 0.1 * (0.9 + Math.abs(Math.sin(time * 9)) * 0.1), Math.sin(time * 2.1) * 0.2);
      drawLayer(layers[3], W.x);

      // stelle che brillano
      g.globalCompositeOperation = 'lighter';
      for (i = 0; i < W.stars.length; i++) {
        s = W.stars[i]; if (s.taken) continue;
        x = luX() + (s.x - W.x) * w; if (x < -80 || x > w + 80) continue;
        glow(x, yOf(s.y), w * 0.15 * (1 + (W.calm ? 0 : Math.sin(time * 4 + s.id) * 0.12)), '255,214,80', 0.5);
      }
      g.globalCompositeOperation = 'source-over';
      var S = clamp(w * 0.17, 52, 76);
      for (i = 0; i < W.stars.length; i++) {
        s = W.stars[i]; x = luX() + (s.x - W.x) * w; y = yOf(s.y);
        if (x < -80 || x > w + 80) continue;
        var age = s.taken ? W.t - s.takenT : 0; if (age > 0.3) continue;
        var bob = W.calm ? 0 : Math.sin(time * 2.6 + s.id) * 4;
        spr('glowing_star', x, y + bob * (s.taken ? 0 : 1), S * (1 + age * 3), Math.sin(time * 1.7 + s.id) * 0.12, 1 - age / 0.3);
      }
      // scia di lucine
      trailT += dt;
      if (trailT > 0.06 && !W.calm) { trailT = 0; trail.push({ x: W.x - 0.07, y: yOf(W.lu.y) + (Math.random() - 0.5) * 14, t: 0 }); }
      g.globalCompositeOperation = 'lighter';
      for (i = trail.length - 1; i >= 0; i--) {
        var q = trail[i]; q.t += dt; if (q.t > 0.6) { trail.splice(i, 1); continue; }
        glow(luX() + (q.x - W.x) * w, q.y, 9 * (1 - q.t / 0.6) + 2, '255,235,200', 0.8 * (1 - q.t / 0.6));
      }
      g.globalCompositeOperation = 'source-over';
      drawLu();
      // effetti della presa: lampo, scintille, una nota che sale
      for (i = fx.length - 1; i >= 0; i--) {
        var f = fx[i]; f.t += dt; if (f.t > f.life) { fx.splice(i, 1); continue; }
        var px = luX() + (f.x - W.x) * w, k = f.t / f.life;
        if (f.kind === 0) { g.globalCompositeOperation = 'lighter'; glow(px, f.y, w * 0.12 + w * 0.3 * k, '255,236,160', 0.9 * (1 - k)); g.globalCompositeOperation = 'source-over'; }
        else if (f.kind === 1) spr('sparkles', px + f.vx * f.t, f.y + f.vy * f.t + 260 * f.t * f.t, f.s * (1 - k * 0.5), f.t * f.sp, 1 - k * k);
        else spr('musical_note', px + Math.sin(f.t * 6) * 8, f.y - 30 - f.t * 90, f.s, Math.sin(f.t * 5) * 0.2, 1 - k * k);
      }
      // luce del sole su tutta la scena
      g.globalCompositeOperation = 'lighter'; glow(sx, sy, Math.max(w, h) * 0.95, '255,230,170', 0.16); g.globalCompositeOperation = 'source-over';
    }
    function cloud(c, W) {
      var cx = ((c.x - W.x * c.par) % 3 + 3) % 3 * w - w * 0.6;
      if (cx > w + c.s) return;
      spr('cloud', cx, c.y + (W.calm ? 0 : Math.sin(time * 0.6 + c.ph) * 4), c.s, 0, c.par < 0.2 ? 0.85 : 1);
    }

    return {
      resize: function (nw, nh, nd) { w = nw; h = nh; dpr = nd; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); build(); },
      draw: draw,
      onCatch: function (s) {
        var y = yOf(s.y), S = clamp(w * 0.1, 30, 46);
        fx.push({ kind: 0, x: s.x, y: y, t: 0, life: 0.35 });
        if (W0.calm) return;
        for (var i = 0; i < 6; i++) { var a = i / 6 * TAU + Math.random(), v = 110 + Math.random() * 150; fx.push({ kind: 1, x: s.x, y: y, t: 0, life: 0.75, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, s: S * (0.45 + Math.random() * 0.5), sp: (Math.random() - 0.5) * 8 }); }
        fx.push({ kind: 2, x: s.x, y: y, t: 0, life: 0.9, s: S });
      },
      dispose: function () { dead = true; layers = []; if (cv.parentNode) cv.parentNode.removeChild(cv); }
    };
  };
})();
