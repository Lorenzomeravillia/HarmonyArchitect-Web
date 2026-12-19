// Il mondo 3D di Canta con Lu (bozza 3), fatto con Three.js. Un fiume, colline a poligoni, alberi mossi dal vento,
// casette. In fondo, tre cieli dipinti (giorno, tramonto, notte: le immagini in img/). Tre scie (la pagina usa solo
// le scintille). Lu vola di fianco, così l'altezza della voce si legge bene; si può passare dalla Lu vivace a quella di prima.
import * as THREE from './three.module.min.js';
import { LU as LU_B } from './lu-b.js';

const TAU = Math.PI * 2;
const U = 7.5;            // quanto è lungo, nel mondo 3D, uno "schermo" del gioco
const TL = 64;            // lunghezza di un pezzo di terreno: dopo TL il paesaggio si ripete
const NEAR_Z = 16, DEPTH = 92;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// L'altezza del terreno in ogni punto. Torna uguale dopo TL, così i pezzi combaciano.
function river(x) { const u = x / TL * TAU; return Math.sin(u) * 1.1 + Math.sin(u * 3 + 1) * 0.45; }
function ground(x, z) {
  const u = x / TL * TAU;
  const n = Math.sin(u * 2 + z * 0.23 + 1.3) * 0.5 + Math.sin(u * 5 - z * 0.17 + 4.1) * 0.3 + Math.sin(u * 11 + z * 0.41 + 2.2) * 0.2;
  const zc = river(x), d = Math.abs(z - zc) - 4.4;
  if (d < 0) return -0.9 * smooth(-d / 2.2);
  if (z > zc) return 0.12 + smooth(d / 3) * 0.3 + (n * 0.5 + 0.5) * 0.22;
  let y = 0.12 + smooth(d / 5) * 0.8 + d * 0.045 + (n * 0.5 + 0.5) * (0.25 + d * 0.06);
  const m = clamp((d - 32) / 22, 0, 1);   // in fondo solo colline: le montagne vere sono quelle del cielo dipinto
  if (m > 0) y += m * m * (0.6 + 3.2 * (0.5 + 0.5 * Math.sin(u * 3 + 0.7) * Math.cos(u * 4 + 2)) + n);
  return y;
}

// Unisce più forme in una sola, ognuna con il suo colore.
function merge(parts) {
  const pos = [], nor = [], col = [];
  parts.forEach((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    if (p.m) g.applyMatrix4(p.m);
    g.computeVertexNormals();
    const c = new THREE.Color(p.color), P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) { pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]); col.push(c.r, c.g, c.b); }
    g.dispose(); if (g !== p.geo) p.geo.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const at = (x, y, z, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx === undefined ? 1 : sx, sy === undefined ? (sx === undefined ? 1 : sx) : sy, sz === undefined ? (sx === undefined ? 1 : sx) : sz));

function radial(stops, size) {
  const c = document.createElement('canvas'); c.width = c.height = size || 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(c.width / 2, c.width / 2, 0, c.width / 2, c.width / 2, c.width / 2);
  stops.forEach((s) => g.addColorStop(s[0], s[1]));
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.width);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function draw2d(size, fn) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); x.translate(size / 2, size / 2); fn(x, size / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// una scintilla a quattro punte
const sparkleTex = () => draw2d(64, (x, r) => {
  const g = x.createRadialGradient(0, 0, 0, 0, 0, r * 0.5);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, r * 0.5, 0, TAU); x.fill();
  x.fillStyle = '#fff'; x.beginPath();
  [[0, -1], [0.1, -0.1], [1, 0], [0.1, 0.1], [0, 1], [-0.1, 0.1], [-1, 0], [-0.1, -0.1]].forEach((p, i) => { if (i) x.lineTo(p[0] * r * 0.94, p[1] * r * 0.94); else x.moveTo(p[0] * r * 0.94, p[1] * r * 0.94); });
  x.closePath(); x.fill();
});
// un anello che si allarga quando si prende una stella
const ringTex = () => draw2d(128, (x, r) => {
  const g = x.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.95)'); g.addColorStop(0.72, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill();
});
const moonTex = () => draw2d(128, (x, r) => {
  x.fillStyle = '#f7f3de'; x.beginPath(); x.arc(0, 0, r * 0.9, 0, TAU); x.fill();
  x.fillStyle = 'rgba(176,180,170,.45)';
  [[-0.3, -0.25, 0.2], [0.25, 0.1, 0.26], [-0.15, 0.4, 0.13], [0.4, -0.42, 0.1], [-0.5, 0.1, 0.09]].forEach((c) => { x.beginPath(); x.arc(c[0] * r, c[1] * r, c[2] * r, 0, TAU); x.fill(); });
});
// lampi di luce sull'acqua: trattini chiari che si ripetono
function glintTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d'), r = rng(77);
  for (let i = 0; i < 46; i++) {
    const px = r() * 256, py = 4 + r() * 56, len = 6 + r() * 22, a = 0.25 + r() * 0.75;
    x.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
    const th = 2.2 + r() * 2;
    [0, -256, 256].forEach((o) => { x.beginPath(); x.ellipse(px + o, py, len / 2, th, 0, 0, TAU); x.fill(); });
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const PT = 2.4;           // un punto luminoso grande "1" appare largo 1 nel mondo (correzione per l'angolo della telecamera)

// ---- I tre cieli: colori, luci e foschia di ogni ora del giorno ----
// I colori in alto, a metà e in basso sono presi dai tre cieli dipinti: così la foschia del mondo 3D sfuma nell'immagine,
// e se un'immagine non arriva resta un cielo sfumato dello stesso tono. "sp" dice quanto resta il sole disegnato dal
// gioco quando c'è l'immagine (al tramonto il sole è già dipinto); "u0" è il punto dell'immagine da cui si parte.
const C = (h) => new THREE.Color(h);
const SKY = {
  giorno: { top: C(0x4aaadf), mid: C(0x99cfe6), low: C(0xd2e6e6), haze: C(0xd2e6e6), hs: C(0xdcefff), hg: C(0xb9cf9c), sun: C(0xfff0d2), disc: C(0xffffff), water: C(0x3fb7e0), glint: C(0xffffff), cloud: C(0xdbe8f6), win: C(0x3d566e),
    n: { fogN: 40, fogF: 122, hi: 1.35, si: 2.6, sx: 0.48, sy: 0.74, sz: 0.48, dx: 44, dy: 40, ds: 46, ga: 0.95, ce: 0.5, night: 0, glow: 0.34, halo: 0.55, se: 0.45, we: 0.1, sp: 0.85, au: 0.2 }, u0: 0.25 },
  tramonto: { top: C(0xb5a3bf), mid: C(0xe7aa9c), low: C(0xe6c6c4), haze: C(0xe4c3c2), hs: C(0xffc4b0), hg: C(0x8c7699), sun: C(0xffa869), disc: C(0xffd9a8), water: C(0xe296a6), glint: C(0xffe6b8), cloud: C(0xff9f9a), win: C(0xffd27a),
    n: { fogN: 36, fogF: 116, hi: 1.1, si: 2.5, sx: 0.84, sy: 0.4, sz: 0.36, dx: 34, dy: 10, ds: 74, ga: 0.95, ce: 0.62, night: 0, glow: 0.4, halo: 0.7, se: 0.6, we: 0.45, sp: 0, au: 0.5 }, u0: 0.3 },
  notte: { top: C(0x23295a), mid: C(0x4e5993), low: C(0xa9b7e4), haze: C(0x8f9dd2), hs: C(0x8e9ff0), hg: C(0x222e56), sun: C(0xc2d0ff), disc: C(0xbfd0ff), water: C(0x2c4a9c), glint: C(0xd0dcff), cloud: C(0x2b3a72), win: C(0xffcf70),
    n: { fogN: 34, fogF: 118, hi: 0.9, si: 1.4, sx: -0.3, sy: 0.8, sz: 0.52, dx: 30, dy: 36, ds: 40, ga: 0.85, ce: 0.5, night: 1, glow: 0.62, halo: 0.9, se: 0.95, we: 0.3, sp: 0, au: 0.28 }, u0: 0.52 }
};
const CK = ['top', 'mid', 'low', 'haze', 'hs', 'hg', 'sun', 'disc', 'water', 'glint', 'cloud', 'win'];
function skyCopy(a) { const o = { n: Object.assign({}, a.n) }; CK.forEach((k) => { o[k] = a[k].clone(); }); return o; }

// ---- Le due Lu: la vivace ridisegnata (lu-b.js, scelta da Lorenzo) e quella di prima (lu-modello.js), per confronto. Arrivano da Blender ----
// I file nuovi sono scritti in modo compatto (numeri interi in base64): qui tornano punti, colori e triangoli.
const b64 = (t, T) => { const bin = atob(t), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); };
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function luParts(m) {
  if (!m.parts) return { lean: 0, jaw: 0, yaw: -0.5, lid: 0, lids: [], parts: m };
  const out = { lean: m.lean, jaw: m.jaw * Math.PI / 180, yaw: -0.8, lid: (m.lid || 0) * Math.PI / 180, lids: [], parts: {} };     // le Lu nuove girano di più il muso verso chi guarda: così si vedono occhi e becco
  const open = (p) => {
    const P = b64(p.pos, Int16Array), K = b64(p.col, Uint8Array), pos = new Float32Array(P.length), col = new Float32Array(K.length);
    for (let i = 0; i < P.length; i++) pos[i] = P[i] / m.q;
    for (let i = 0; i < K.length; i++) col[i] = LIN[K[i]];
    return { pos, col, idx: Array.from(b64(p.idx, Uint16Array)), piv: p.piv, m: p.m };
  };
  Object.keys(m.parts).forEach((k) => { out.parts[k] = open(m.parts[k]); });
  (m.lids || []).forEach((p) => { out.lids.push(open(p)); });     // le palpebre: ognuna con la sua posizione sull'occhio
  return out;
}
const NEAR_T = 2.9;      // quanto resta vicina la Lu appena scelta, in secondi
const LU_SRC = { b: () => Promise.resolve({ LU: LU_B }), prima: () => import('./lu-modello.js') };

window.Stili.mondo = function (host, W0) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), junk = [];
  const keep = (o) => { junk.push(o); return o; };

  // cielo sfumato, ridipinto quando cambia l'ora del giorno; la foschia ha il colore dell'orizzonte
  const skyC = document.createElement('canvas'); skyC.width = 4; skyC.height = 256;
  const skyX = skyC.getContext('2d'), skyT = keep(new THREE.CanvasTexture(skyC));
  skyT.colorSpace = THREE.SRGBColorSpace; scene.background = skyT;
  scene.fog = new THREE.Fog(0xd6eafb, 42, 150);
  const timeU = { value: 0 }, glowU = { value: 0.34 };

  const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 400);
  const CAM = new THREE.Vector3(-3.6, 2.7, 15.5), LOOK = new THREE.Vector3(1.7, 4.3, 0);
  scene.add(camera);
  let dead = false;

  // ---- I cieli dipinti: un'immagine larga per ogni ora, stesa in fondo davanti a chi guarda, dietro a tutto il resto ----
  // L'immagine è messa in modo che la base delle sue montagne stia appena sopra l'orizzonte del mondo 3D; scorre piano
  // mentre Lu avanza, e quando finisce riparte specchiata, così non si vede il taglio.
  const SKY_D = 300, SKY_H = 205, SKY_BASE = 0.72;      // distanza, altezza dell'immagine, riga (dall'alto) dove finiscono le montagne
  const pitch = Math.atan2(LOOK.y - CAM.y, Math.hypot(LOOK.x - CAM.x, LOOK.z - CAM.z));
  const skyBottom = -SKY_D * Math.tan(pitch - 0.026) - (1 - SKY_BASE) * SKY_H;
  const skyGeo = keep(new THREE.PlaneGeometry(SKY_H * 21 / 9 * 2, SKY_H * 1.25));
  const paints = {};
  Object.keys(SKY).forEach((name) => {
    const mat = keep(new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, depthWrite: false, transparent: true, opacity: 0 }));
    const mesh = new THREE.Mesh(skyGeo, mat); mesh.position.set(0, skyBottom + SKY_H * 0.625, -SKY_D); mesh.visible = false; mesh.frustumCulled = false; camera.add(mesh);
    paints[name] = { mesh, mat, tex: null, a: 0, asked: false, u0: SKY[name].u0 };
  });
  const texLoader = new THREE.TextureLoader();
  function askPaint(name) {
    const q = paints[name]; if (!q || q.asked) return; q.asked = true;
    texLoader.load(new URL('img/cielo-' + name + '.jpg', import.meta.url).href, (t) => {
      if (dead) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(2, 1.25);
      q.tex = keep(t); q.mat.map = t; q.mat.needsUpdate = true;
      try { renderer.initTexture(t); } catch (e) {}
    }, undefined, () => {});      // se l'immagine non arriva resta il cielo sfumato
  }

  const hemi = new THREE.HemisphereLight(0xdcefff, 0xb9cf9c, 1.35); scene.add(hemi);
  const sunL = new THREE.DirectionalLight(0xfff0d2, 2.6);
  sunL.castShadow = true; sunL.shadow.mapSize.set(1024, 1024);
  const sc = sunL.shadow.camera; sc.left = -50; sc.right = 60; sc.top = 50; sc.bottom = -50; sc.near = 1; sc.far = 190;
  sunL.shadow.bias = -0.0006; sunL.shadow.normalBias = 0.06;
  scene.add(sunL, sunL.target);

  // ---- Terreno: tre pezzi uguali, messi in fila e spostati in avanti man mano ----
  const terrGeo = (function () {
    const SX = 64, SZ = 50, r = rng(5), g0 = new THREE.PlaneGeometry(TL, DEPTH, SX, SZ);
    g0.rotateX(-Math.PI / 2);
    const P = g0.attributes.position;
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i) + TL / 2, z = P.getZ(i) + NEAR_Z - DEPTH / 2;
      const edge = Math.abs(x) < 0.01 || Math.abs(x - TL) < 0.01;
      const jx = (r() - 0.5) * 0.55, jz = (r() - 0.5) * 0.9, zc = river(x), d = Math.abs(z - zc) - 4.4;
      // vicino al fiume i punti non si spostano a caso, e la fila più vicina alla riva ci si posa sopra: così il bordo dell'acqua è pulito
      if (Math.abs(d) < 0.93) { z = zc + (z > zc ? 4.4 : -4.4); P.setXYZ(i, x, 0.12, z); continue; }
      if (!edge && Math.abs(d) > 3) { x += jx; z += jz; }
      P.setXYZ(i, x, ground(x, z), z);
    }
    const g = g0.toNonIndexed(); g0.dispose(); g.computeVertexNormals();
    const Q = g.attributes.position, N = g.attributes.normal, col = new Float32Array(Q.count * 3);
    const SAND = new THREE.Color(0xf0dca2), G1 = new THREE.Color(0x9bdb68), G2 = new THREE.Color(0x5cba5a), G3 = new THREE.Color(0x3f9a58), ROCK = new THREE.Color(0x7d8fd0), SNOW = new THREE.Color(0xffffff), BED = new THREE.Color(0x3f9fc0), c = new THREE.Color();
    for (let i = 0; i < Q.count; i += 3) {
      const y = (Q.getY(i) + Q.getY(i + 1) + Q.getY(i + 2)) / 3, slope = 1 - N.getY(i), j = 0.94 + r() * 0.12;
      if (y < -0.05) c.copy(BED);
      else if (y < 0.27) c.copy(SAND);
      else if (y < 2.2) c.copy(G1).lerp(G2, clamp((y - 0.3) / 1.9, 0, 1));
      else if (y < 7) c.copy(G2).lerp(G3, clamp((y - 2.2) / 3.5, 0, 1));
      else if (y < 13) c.copy(G3).lerp(ROCK, clamp((y - 7) / 1.6, 0, 1));
      else c.copy(ROCK).lerp(SNOW, clamp((y - 13) / 1.2, 0, 1));
      if (y > 3.5 && y < 13 && slope > 0.42) c.lerp(ROCK, 0.6);
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r * j; col[(i + k) * 3 + 1] = c.g * j; col[(i + k) * 3 + 2] = c.b * j; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return keep(g);
  })();
  const terrMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }));
  const decoMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 }));
  // alberi, fiori ed erba ondeggiano: più in alto è il punto, più si sposta
  const swayMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 }));
  swayMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeU;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n\tfloat swP = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.7;\n\tfloat swA = transformed.y * (0.035 + transformed.y * 0.014);\n\ttransformed.x += sin(uTime * 1.7 + swP) * swA;\n\ttransformed.z += cos(uTime * 1.3 + swP * 1.3) * swA * 0.6;\n#endif');
  };
  const winMat = keep(new THREE.MeshBasicMaterial({ color: 0x3d566e }));

  const pineGeo = keep(merge([
    { geo: new THREE.CylinderGeometry(0.13, 0.17, 0.8, 6), m: at(0, 0.4, 0), color: 0x8a5a3c },
    { geo: new THREE.ConeGeometry(0.8, 1.3, 7), m: at(0, 1.25, 0), color: 0x3f9a58 },
    { geo: new THREE.ConeGeometry(0.62, 1.1, 7), m: at(0, 1.95, 0), color: 0x4aa862 },
    { geo: new THREE.ConeGeometry(0.42, 0.9, 7), m: at(0, 2.6, 0), color: 0x58b86c }
  ]));
  const roundGeo = keep(merge([
    { geo: new THREE.CylinderGeometry(0.12, 0.17, 1, 6), m: at(0, 0.5, 0), color: 0x8a5a3c },
    { geo: new THREE.IcosahedronGeometry(0.9, 0), m: at(0, 1.6, 0, 1, 0.95, 1), color: 0x6cc45c },
    { geo: new THREE.IcosahedronGeometry(0.6, 0), m: at(0.45, 2.1, 0.2), color: 0x82d268 },
    { geo: new THREE.IcosahedronGeometry(0.5, 0), m: at(-0.5, 1.3, -0.2), color: 0x58b455 }
  ]));
  const rockGeo = keep(merge([{ geo: new THREE.IcosahedronGeometry(0.5, 0), m: at(0, 0.2, 0, 1, 0.7, 1), color: 0xa5abc0 }]));
  const flowerGeo = keep(merge([
    { geo: new THREE.CylinderGeometry(0.02, 0.02, 0.4, 4), m: at(0, 0.2, 0), color: 0x4aa862 },
    { geo: new THREE.IcosahedronGeometry(0.13, 0), m: at(0, 0.45, 0), color: 0xffffff }
  ]));
  const padGeo = keep(merge([{ geo: new THREE.CylinderGeometry(0.45, 0.45, 0.04, 7), color: 0x4fb26a }]));
  const tilt = (x, z, rz, rx) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0.24, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1));
  const grassGeo = keep(merge([
    { geo: new THREE.ConeGeometry(0.07, 0.56, 4), m: tilt(0, 0, 0, 0), color: 0x6cc45c },
    { geo: new THREE.ConeGeometry(0.06, 0.46, 4), m: tilt(0.1, 0.03, -0.35, 0.1), color: 0x58b455 },
    { geo: new THREE.ConeGeometry(0.06, 0.42, 4), m: tilt(-0.1, -0.02, 0.4, -0.15), color: 0x82d268 }
  ]));
  const roofM = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.48, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), new THREE.Vector3(1, 1, 0.86));
  const houseGeo = keep(merge([
    { geo: new THREE.BoxGeometry(1.7, 1.1, 1.3), m: at(0, 0.55, 0), color: 0xf6e7c8 },
    { geo: new THREE.ConeGeometry(1.42, 0.86, 4), m: roofM, color: 0xd9694f },
    { geo: new THREE.BoxGeometry(0.22, 0.6, 0.22), m: at(0.48, 1.62, -0.12), color: 0xb9553f },
    { geo: new THREE.BoxGeometry(0.34, 0.6, 0.05), m: at(0, 0.3, 0.66), color: 0x8a5a3c }
  ]));
  const winGeo = keep(merge([
    { geo: new THREE.PlaneGeometry(0.3, 0.34), m: at(-0.52, 0.66, 0.66), color: 0xffffff },
    { geo: new THREE.PlaneGeometry(0.3, 0.34), m: at(0.52, 0.66, 0.66), color: 0xffffff }
  ]));

  // dove stanno alberi, sassi, fiori e ninfee in un pezzo di terreno
  const SPOTS = (function () {
    const r = rng(42), out = { pine: [], round: [], rock: [], flower: [], pad: [], grass: [], house: [] };
    const tint = (lo, hi) => { const v = lo + r() * (hi - lo); return new THREE.Color(v, v * (0.94 + r() * 0.1), v * (0.9 + r() * 0.1)); };
    const hr = rng(19);
    for (let i = 0; i < 3; i++) { const x = (i + 0.25 + hr() * 0.5) / 3 * TL, z = river(x) - 10.5 - hr() * 5; out.house.push({ x, y: ground(x, z) - 0.16, z, s: 1.25 + hr() * 0.35, ry: (hr() - 0.5) * 0.6, c: new THREE.Color(1, 1, 1) }); }
    const nearHouse = (x, z) => out.house.some((hh) => Math.abs(x - hh.x) < 2.6 && Math.abs(z - hh.z) < 2.8);
    for (let i = 0; i < 150; i++) {
      const x = r() * TL, z = -10 - Math.pow(r(), 0.8) * 40, y = ground(x, z);
      if (y < 0.5 || y > 6.8 || z > river(x) - 8 || nearHouse(x, z)) continue;
      const s = 0.55 + r() * 0.6 + (z < -24 ? 0.45 : 0);
      (r() < 0.55 ? out.pine : out.round).push({ x, y: y - 0.08, z, s, ry: r() * TAU, c: tint(0.82, 1.05) });
    }
    for (let i = 0; i < 7; i++) { const x = r() * TL, z = 8.5 + r() * 2.5; out.round.push({ x, y: ground(x, z) - 0.05, z, s: 0.3 + r() * 0.16, ry: r() * TAU, c: tint(0.85, 1.05) }); }
    for (let i = 0; i < 26; i++) { const x = r() * TL, side = r() < 0.5 ? 1 : -1, z = river(x) + side * (4.3 + r() * 2.2); out.rock.push({ x, y: ground(x, z), z, s: 0.4 + r() * 0.8, ry: r() * TAU, c: tint(0.85, 1.05) }); }
    const FC = [0xff8fa8, 0xffffff, 0xffd23f, 0xb79cf2, 0xff9f6b].map((h) => new THREE.Color(h));
    for (let i = 0; i < 70; i++) { const x = r() * TL, near = r() < 0.45, z = near ? 6 + r() * 3 : -6 - r() * 9, y = ground(x, z); if (y < 0.3) continue; out.flower.push({ x, y, z, s: 0.8 + r() * 0.7, ry: 0, c: FC[Math.floor(r() * 5)] }); }
    for (let i = 0; i < 12; i++) { const x = r() * TL, side = r() < 0.5 ? 1 : -1, z = river(x) + side * (2.6 + r() * 1.3); out.pad.push({ x, y: 0.03, z, s: 0.6 + r() * 0.7, ry: r() * TAU, c: tint(0.9, 1.05) }); }
    const gr = rng(61);
    for (let i = 0; i < 130; i++) { const x = gr() * TL, near = gr() < 0.4, z = near ? river(x) + 5.2 + gr() * 4.5 : river(x) - 5 - gr() * 9, y = ground(x, z); if (y < 0.3 || nearHouse(x, z)) continue; out.grass.push({ x, y: y - 0.04, z, s: 0.8 + gr() * 0.9, ry: gr() * TAU, c: tint(0.85, 1.08) }); }
    return out;
  })();
  function inst(geo, list, shadow, mat) {
    const m = new THREE.InstancedMesh(geo, mat || decoMat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((o, i) => { e.set(0, o.ry, 0); q.setFromEuler(e); M.compose(new THREE.Vector3(o.x, o.y, o.z), q, new THREE.Vector3(o.s, o.s, o.s)); m.setMatrixAt(i, M); m.setColorAt(i, o.c); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = !!shadow; m.receiveShadow = false; m.frustumCulled = false;
    return m;
  }
  const tiles = [0, 1, 2].map(() => {
    const t = new THREE.Group(), terr = new THREE.Mesh(terrGeo, terrMat);
    terr.receiveShadow = true; terr.frustumCulled = false;
    t.add(terr, inst(pineGeo, SPOTS.pine, true, swayMat), inst(roundGeo, SPOTS.round, true, swayMat), inst(rockGeo, SPOTS.rock, true), inst(flowerGeo, SPOTS.flower, false, swayMat), inst(padGeo, SPOTS.pad, false),
      inst(grassGeo, SPOTS.grass, false, swayMat), inst(houseGeo, SPOTS.house, true), inst(winGeo, SPOTS.house, false, winMat));
    scene.add(t); return t;
  });

  // acqua
  const waterMat = keep(new THREE.MeshStandardMaterial({ color: 0x3fb7e0, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.86 }));
  const water = new THREE.Mesh(keep(new THREE.PlaneGeometry(500, 26)), waterMat);
  water.rotation.x = -Math.PI / 2; water.receiveShadow = true; scene.add(water);
  const glints = [[15, 10, 0.035], [23, 14, -0.02]].map((d, i) => {
    const tex = keep(glintTex()); tex.repeat.set(500 / d[0], 26 / d[1]);
    const m = new THREE.Mesh(water.geometry, keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 })));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.03 + i * 0.01; m.userData = { w: d[0], v: d[2], tex }; scene.add(m); return m;
  });

  // nuvole a poligoni
  const cloudMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1, emissive: 0xdbe8f6, emissiveIntensity: 0.5 }));
  const cloudGeo = keep(new THREE.IcosahedronGeometry(1, 1));
  const clouds = (function () {
    const r = rng(8), out = [];
    for (let i = 0; i < 9; i++) {
      const gr = new THREE.Group(), n = 3 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) { const b = new THREE.Mesh(cloudGeo, cloudMat), s = 1.3 + r() * 1.6; b.position.set((k - n / 2) * 1.9 + r(), r() * 0.8, r() * 1.5); b.scale.set(s * 1.25, s * 0.72, s); b.castShadow = true; gr.add(b); }
      gr.userData = { x: i / 9 * 190 + r() * 12, y: 12 + r() * 11, z: -16 - r() * 42, bob: r() * TAU };
      gr.scale.setScalar(0.8 + r() * 0.7); scene.add(gr); out.push(gr);
    }
    return out;
  })();

  // sole: un disco e un alone, lontani
  const glowTex = keep(radial([[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,240,180,.6)'], [0.55, 'rgba(255,220,120,.14)'], [1, 'rgba(255,220,120,0)']]));
  const softTex = keep(radial([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']], 64));
  const sunS = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  sunS.scale.setScalar(46); scene.add(sunS);
  const moon = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(moonTex()), fog: false, depthWrite: false, transparent: true, opacity: 0 })));
  moon.scale.setScalar(11); scene.add(moon);
  const moonGlow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: 0x9fb6ff, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })));
  moonGlow.scale.setScalar(52); scene.add(moonGlow);
  // le stelle del cielo: lontane, ferme rispetto a chi guarda
  const skyStars = [[230, 2.1, 3], [46, 3.6, 4]].map((d) => {
    const r = rng(d[2]), pos = new Float32Array(d[0] * 3);
    for (let i = 0; i < d[0]; i++) { pos[i * 3] = (r() - 0.5) * 520; pos[i * 3 + 1] = 6 + Math.pow(r(), 0.8) * 150; pos[i * 3 + 2] = -175; }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, keep(new THREE.PointsMaterial({ map: softTex, size: d[1], sizeAttenuation: false, color: 0xffffff, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })));
    p.frustumCulled = false; p.visible = false; scene.add(p); return p;
  });
  // lucciole sulle rive, di notte
  const FLY = 48, flyPos = new Float32Array(FLY * 3), flyCol = new Float32Array(FLY * 3), flies = [];
  (function () { const r = rng(23); for (let i = 0; i < FLY; i++) flies.push({ x: r() * 46, z: r() < 0.45 ? 4.5 + r() * 5 : -4.5 - r() * 10, y: 0.6 + r() * 1.9, ph: r() * TAU, sp: 0.8 + r() * 1.4 }); })();
  const flyGeo = keep(new THREE.BufferGeometry());
  flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3)); flyGeo.setAttribute('color', new THREE.BufferAttribute(flyCol, 3));
  const flyPts = new THREE.Points(flyGeo, keep(new THREE.PointsMaterial({ map: softTex, size: 0.5 * PT, sizeAttenuation: true, vertexColors: true, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  flyPts.frustumCulled = false; flyPts.visible = false; scene.add(flyPts);

  // ---- Lu ----
  const lu = new THREE.Group(), luIn = new THREE.Group(); lu.add(luIn); scene.add(lu);
  // Il modello arriva da Blender (lu-modello.js): forme, colori e ombre morbide sono già nei suoi punti.
  // Qui si aggiunge solo un po' di luce propria, perché Lu resti brillante anche in ombra.
  const luMat = (rough) => {
    const m = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 }));
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * uGlow;'); sh.fragmentShader = 'uniform float uGlow;\n' + sh.fragmentShader; sh.uniforms.uGlow = glowU; };
    return m;
  };
  const SOFT = luMat(0.5), GLOSSY = luMat(0.12);
  let luGeos = [], wings = [], jaw = null, jawRest = 0, luLean = 0, luYaw = -0.5, luKind = null, luAsk = null, luPop = 9;
  let lids = [], lidRest = 0, blinkAt = 2.2, blinkT = 9, near = 9;     // palpebre, battito di ciglia, e il momento in cui Lu viene vicino
  const luCache = {};
  // Monta una Lu: corpo, occhi, le due ali sul loro perno e, nelle Lu nuove, la parte sotto del becco, che si apre.
  function setLu(kind, model) {
    luGeos.forEach((g) => g.dispose()); luGeos = [];
    while (luIn.children.length) luIn.remove(luIn.children[0]);
    const M = luParts(model);
    const part = (k, mat) => {
      const q = typeof k === 'string' ? M.parts[k] : k, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(q.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.col, 3));
      g.setIndex(q.idx); g.computeVertexNormals(); luGeos.push(g);
      return new THREE.Mesh(g, mat);
    };
    const onPivot = (k) => { const piv = new THREE.Group(), q = M.parts[k]; piv.position.set(q.piv[0], q.piv[1], q.piv[2]); piv.add(part(k, SOFT)); luIn.add(piv); return piv; };
    luIn.add(part('corpo', SOFT), part('occhi', GLOSSY));
    wings = [['ala_lontana', 1], ['ala_vicina', -1]].map((d) => { const piv = onPivot(d[0]); piv.userData.s = d[1]; return piv; });
    jaw = M.parts.becco ? onPivot('becco') : null;
    // le palpebre stanno ognuna sulla sfera del suo occhio e ci ruotano sopra: da ferme lasciano vedere l'occhio, per battere le ciglia scendono
    lids = M.lids.map((q) => { const box = new THREE.Group(), lid = part(q, SOFT); box.matrixAutoUpdate = false; box.matrix.fromArray(q.m); lid.rotation.y = -M.lid; box.add(lid); luIn.add(box); return lid; });
    lidRest = M.lid; blinkT = 9;
    jawRest = M.jaw; luLean = M.lean; luYaw = M.yaw;
    if (luKind) { luPop = 0; near = near > 0.4 && near < NEAR_T - 0.45 ? 0.4 : 0; }        // al cambio, un saltello, qualche scintilla, e Lu viene un momento vicino a farsi guardare (se una Lu è già vicina, la nuova resta lì)
    luKind = kind; W0.luShown = kind;     // la pagina può sapere quale Lu è in scena
  }
  function wantLu(kind) {
    if (!LU_SRC[kind] || kind === luAsk) return;
    luAsk = kind;
    if (luCache[kind]) { setLu(kind, luCache[kind]); return; }
    LU_SRC[kind]().then((m) => { luCache[kind] = m.LU; if (!dead && luAsk === kind) setLu(kind, m.LU); },
      () => { if (luAsk === kind) { luAsk = luKind; W0.luKind = luKind; if (W0.luChanged) W0.luChanged(); } });   // se il file non arriva resta la Lu che c'era
  }
  luCache.b = LU_B;
  setLu(LU_SRC[W0.luKind] && luCache[W0.luKind] ? W0.luKind : 'b', luCache[W0.luKind] || LU_B); luAsk = luKind;
  // un alone chiaro dietro a Lu: la stacca dal cielo, soprattutto al tramonto, dove è rosa su rosa
  const aura = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: softTex, color: 0xffffff, fog: false, depthWrite: false, transparent: true, opacity: 0.3 })));
  aura.scale.setScalar(3.4); scene.add(aura);
  // l'ombra di Lu sull'acqua: fa capire quanto è alta
  const blob = new THREE.Mesh(keep(new THREE.CircleGeometry(0.7, 24)), keep(new THREE.MeshBasicMaterial({ map: softTex, color: 0x0b2a3a, transparent: true, opacity: 0.5, depthWrite: false })));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.05; scene.add(blob);

  // ---- Stelle ----
  const starGeo = (function () {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.25 : 0.56; if (i) sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.08, bevelSegments: 2, curveSegments: 1 });
    g.center(); return keep(g);
  })();
  const starMat = keep(new THREE.MeshStandardMaterial({ color: 0xffcf33, emissive: 0xff9d00, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.15, flatShading: true }));
  const haloMat = () => keep(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd866, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
  const ringGeo = keep(new THREE.RingGeometry(0.42, 0.6, 28)), pillarGeo = keep(new THREE.CylinderGeometry(0.035, 0.035, 1, 6, 1, true));
  const lineMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }));
  const pool = [], live = {};
  function starObj() {
    if (pool.length) return pool.pop();
    const o = new THREE.Group(), m = new THREE.Mesh(starGeo, starMat), halo = new THREE.Sprite(haloMat()), ring = new THREE.Mesh(ringGeo, lineMat), pil = new THREE.Mesh(pillarGeo, lineMat);
    halo.scale.setScalar(2.8); ring.rotation.x = -Math.PI / 2;
    o.add(halo, m, ring, pil); o.userData = { m, halo, ring, pil }; scene.add(o); return o;
  }

  // ---- Scintille: due nuvole di punti luminosi (grandi a quattro punte, e polvere fine) ----
  // Servono per la scia, per lo scoppio della stella presa e per la festa.
  function glitter(n, size, tex) {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), P = [];
    for (let i = 0; i < n; i++) { P.push({ t: 1, life: 0, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, drag: 0, grav: 0, ph: i * 1.7 }); pos[i * 3 + 1] = -99; }
    const geo = keep(new THREE.BufferGeometry()), pa = new THREE.BufferAttribute(pos, 3), ca = new THREE.BufferAttribute(col, 4);
    pa.setUsage(THREE.DynamicDrawUsage); ca.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pa); geo.setAttribute('color', ca);
    const pts = new THREE.Points(geo, keep(new THREE.PointsMaterial({ map: tex, size: size * PT, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, fog: false })));
    pts.frustumCulled = false; scene.add(pts);
    let next = 0;
    return {
      emit(x, y, z, vx, vy, vz, life, c, drag, grav) {
        const q = P[next]; next = (next + 1) % n;
        q.t = 0; q.life = life; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.r = c.r; q.g = c.g; q.b = c.b; q.drag = drag; q.grav = grav;
      },
      step(dt) {
        for (let i = 0; i < n; i++) {
          const q = P[i];
          if (q.t >= q.life) { col[i * 4 + 3] = 0; continue; }
          q.t += dt;
          const k = Math.exp(-q.drag * dt); q.vx *= k; q.vz *= k; q.vy = q.vy * k - q.grav * dt;
          q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
          const a = Math.max(0, 1 - q.t / q.life);
          pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z;
          col[i * 4] = q.r; col[i * 4 + 1] = q.g; col[i * 4 + 2] = q.b;
          col[i * 4 + 3] = Math.min(1, a * 1.8) * (0.6 + 0.4 * Math.sin(time * 26 + q.ph));   // brilla tremolando, poi si spegne
        }
        pa.needsUpdate = true; ca.needsUpdate = true;
      }
    };
  }
  const big = glitter(110, 0.52, keep(sparkleTex())), dust = glitter(150, 0.2, softTex);
  const GOLD = [0xffd23f, 0xffffff, 0xffb300, 0xfff1a8].map(C), PARTY = [0xffd23f, 0xff8fa8, 0x7ccaf5, 0xffffff, 0xb79cf2, 0x8fe39a].map(C);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rr = (a, b) => a + Math.random() * (b - a);

  // anelli che si allargano dove è stata presa una stella, e un lampo breve
  const ringT = keep(ringTex());
  const pulses = [0, 1, 2].map(() => { const sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: ringT, color: 0xfff3b8, fog: false, depthWrite: false, transparent: true, opacity: 0 }))); sp.visible = false; scene.add(sp); return { sp, t: 9, size: 3.4 }; });
  let pulseI = 0;
  const flash = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }))); scene.add(flash);
  let flashT = 9;

  // ---- La scia a nastro: una striscia di luce che ripete il volo di Lu ----
  const RN = 44, ribPos = new Float32Array(RN * 6), glowPos = new Float32Array(RN * 9), ribCol = new Float32Array(RN * 8), glowCol = new Float32Array(RN * 12), hist = [];
  const ribGeo = keep(new THREE.BufferGeometry()), ribPA = new THREE.BufferAttribute(ribPos, 3), ribCA = new THREE.BufferAttribute(ribCol, 4);
  ribPA.setUsage(THREE.DynamicDrawUsage); ribCA.setUsage(THREE.DynamicDrawUsage);
  ribGeo.setAttribute('position', ribPA); ribGeo.setAttribute('color', ribCA);
  (function () { const ix = []; for (let i = 0; i < RN - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); ribGeo.setIndex(ix); })();
  const glowGeo = keep(new THREE.BufferGeometry()), glowPA = new THREE.BufferAttribute(glowPos, 3), glowCA = new THREE.BufferAttribute(glowCol, 4);
  glowPA.setUsage(THREE.DynamicDrawUsage); glowCA.setUsage(THREE.DynamicDrawUsage); glowGeo.setAttribute('position', glowPA); glowGeo.setAttribute('color', glowCA);
  (function () { const ix = []; for (let i = 0; i < RN - 1; i++) { const a = i * 3, b = a + 3; ix.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1); } glowGeo.setIndex(ix); })();
  const ribbon = new THREE.Mesh(ribGeo, keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })));
  const ribGlow = new THREE.Mesh(glowGeo, keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending, opacity: 0.55 })));
  ribbon.frustumCulled = false; ribGlow.frustumCulled = false; ribGlow.position.z = -0.05;
  ribbon.visible = ribGlow.visible = false; scene.add(ribbon, ribGlow);
  const RIB = [[0, C(0xfff6c4)], [0.18, C(0xffd23f)], [0.5, C(0xff8fa8)], [1, C(0x8fc8ff)]], ribC = new THREE.Color();
  function ribColor(a) { for (let i = 1; i < RIB.length; i++) if (a <= RIB[i][0]) return ribC.copy(RIB[i - 1][1]).lerp(RIB[i][1], (a - RIB[i - 1][0]) / (RIB[i][0] - RIB[i - 1][0])); return ribC.copy(RIB[RIB.length - 1][1]); }
  const RIB_LIFE = 0.95;
  function stepRibbon(on) {
    while (hist.length && time - hist[0].t > RIB_LIFE) hist.shift();
    const n = Math.min(hist.length, RN);
    ribbon.visible = ribGlow.visible = on && n > 2;
    if (!ribbon.visible) return;
    const o = hist.length - n;
    for (let i = 0; i < n; i++) {
      const hp = hist[o + i], a0 = hist[o + Math.max(0, i - 1)], b0 = hist[o + Math.min(n - 1, i + 1)];
      let dx = b0.x - a0.x, dy = b0.y - a0.y; const dl = Math.sqrt(dx * dx + dy * dy) || 1; dx /= dl; dy /= dl;
      const age = (time - hp.t) / RIB_LIFE, wd = 0.24 * Math.pow(1 - age, 0.6) * (1 + 0.14 * Math.sin(time * 9 - i * 0.55)) * Math.min(1, (n - 1 - i) / 3 + 0.35), wg = wd * 3.6;
      ribPos[i * 6] = hp.x - dy * wd; ribPos[i * 6 + 1] = hp.y + dx * wd; ribPos[i * 6 + 2] = 0;
      ribPos[i * 6 + 3] = hp.x + dy * wd; ribPos[i * 6 + 4] = hp.y - dx * wd; ribPos[i * 6 + 5] = 0;
      glowPos[i * 9] = hp.x - dy * wg; glowPos[i * 9 + 1] = hp.y + dx * wg; glowPos[i * 9 + 2] = 0;
      glowPos[i * 9 + 3] = hp.x; glowPos[i * 9 + 4] = hp.y; glowPos[i * 9 + 5] = 0;
      glowPos[i * 9 + 6] = hp.x + dy * wg; glowPos[i * 9 + 7] = hp.y - dx * wg; glowPos[i * 9 + 8] = 0;
      const c = ribColor(age), al = age < 0.4 ? 1 : Math.pow(1 - (age - 0.4) / 0.6, 1.4);
      for (let k = 0; k < 3; k++) { glowCol[i * 12 + k * 4] = c.r; glowCol[i * 12 + k * 4 + 1] = c.g; glowCol[i * 12 + k * 4 + 2] = c.b; glowCol[i * 12 + k * 4 + 3] = k === 1 ? al : 0; }
      for (let k = 0; k < 2; k++) { ribCol[i * 8 + k * 4] = c.r; ribCol[i * 8 + k * 4 + 1] = c.g; ribCol[i * 8 + k * 4 + 2] = c.b; ribCol[i * 8 + k * 4 + 3] = al; }
    }
    ribPA.needsUpdate = true; glowPA.needsUpdate = true; ribCA.needsUpdate = true; glowCA.needsUpdate = true; ribGeo.setDrawRange(0, (n - 1) * 6); glowGeo.setDrawRange(0, (n - 1) * 12);
  }

  let trailT = 0, dustT = 0, time = 0, yLo = 1.3, yHi = 8, w = 1, h = 1, ratio = 1, light = false, lastT = 0, slow = 0, frames = 0, partySeen = null, paintK = 0, askedAll = false;

  // ---- L'ora del giorno: si passa da un cielo all'altro in poco meno di un secondo ----
  let skyName = SKY[W0.sky] ? W0.sky : 'giorno', cur = skyCopy(SKY[skyName]), from = cur, to = SKY[skyName], mix = 1;
  const css = (c) => '#' + c.getHexString();
  function applySky() {
    const n = cur.n, g = skyX.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, css(cur.top)); g.addColorStop(0.36, css(cur.mid)); g.addColorStop(0.62, css(cur.low)); g.addColorStop(1, css(cur.low));
    skyX.fillStyle = g; skyX.fillRect(0, 0, 4, 256); skyT.needsUpdate = true;
    scene.fog.color.copy(cur.haze); scene.fog.near = n.fogN; scene.fog.far = n.fogF;
    hemi.color.copy(cur.hs); hemi.groundColor.copy(cur.hg); hemi.intensity = n.hi;
    sunL.color.copy(cur.sun); sunL.intensity = n.si;
    sunS.material.color.copy(cur.disc); sunS.scale.setScalar(n.ds);
    waterMat.color.copy(cur.water); waterMat.emissive.copy(cur.water); waterMat.emissiveIntensity = n.we;
    glints.forEach((m) => { m.material.color.copy(cur.glint); });
    cloudMat.emissive.copy(cur.cloud); cloudMat.emissiveIntensity = n.ce;
    winMat.color.copy(cur.win);
    flyPts.visible = n.night > 0.01;
    glowU.value = n.glow; starMat.emissiveIntensity = n.se;
  }
  function setSky(name) {
    skyName = name; from = skyCopy(cur); to = SKY[name] || SKY.giorno; mix = W0.calm ? 1 : 0;
    if (mix === 1) { cur = skyCopy(to); applySky(); }
  }
  applySky(); askPaint(skyName);

  const Y = (v) => yLo + (yHi - yLo) * v;
  // Trova a che altezza del mondo corrispondono il punto più basso e il più alto dove arriva il dito.
  function fit() {
    camera.position.copy(CAM); camera.lookAt(LOOK); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const v = new THREE.Vector3(), solve = (ndc) => { let a = -6, b = 26; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; v.set(0, m, 0).project(camera); if (v.y < ndc) a = m; else b = m; } return (a + b) / 2; };
    yLo = solve(1 - 2 * 0.74); yHi = solve(1 - 2 * 0.22);
  }

  // Se il telefono fatica (meno di 30 fotogrammi al secondo per un paio di secondi), il mondo si alleggerisce da solo:
  // prima toglie le ombre degli alberi, poi disegna con meno punti.
  function pace() {
    const now = performance.now(), ms = now - lastT; lastT = now;
    if (++frames < 40 || ms > 500) return;
    slow = ms > 34 ? slow + 1 : Math.max(0, slow - 1);
    if (slow < 60) return;
    slow = 0; frames = 0;
    if (!light) { light = true; sunL.castShadow = false; }
    else if (ratio > 1) { ratio = Math.max(1, ratio - 0.5); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }
  }

  function burst(x, y, n, speed, colors, life) {
    for (let i = 0; i < n; i++) {
      const a = (i + Math.random() * 0.6) / n * TAU, v = speed * rr(0.75, 1.15);
      big.emit(x, y, 1, Math.cos(a) * v, Math.sin(a) * v, rr(-0.6, 0.6), life * rr(0.8, 1.2), pick(colors), 4.2, 2.2);
      dust.emit(x, y, 1, Math.cos(a + 0.3) * v * 0.6, Math.sin(a + 0.3) * v * 0.6, rr(-0.5, 0.5), life * rr(0.7, 1.3), pick(colors), 3.2, 1.2);
    }
  }
  function pulse(x, y, size) { const q = pulses[pulseI++ % pulses.length]; q.t = 0; q.size = size; q.sp.position.set(x, y, 1); q.sp.visible = true; }

  const vProj = new THREE.Vector3();
  function draw(W, dt) {
    time += dt; pace();
    if (!W.calm) timeU.value = time;
    if (W.sky !== skyName && SKY[W.sky]) setSky(W.sky);
    if (mix < 1) {
      mix = Math.min(1, mix + dt / 0.9); const k = smooth(mix);
      CK.forEach((key) => { cur[key].copy(from[key]).lerp(to[key], k); });
      Object.keys(to.n).forEach((key) => { cur.n[key] = from.n[key] + (to.n[key] - from.n[key]) * k; });
      applySky();
    }
    const n = cur.n, L = W.lu, lx = W.x * U;
    camera.position.set(lx + CAM.x, CAM.y, CAM.z); camera.lookAt(lx + LOOK.x, LOOK.y, LOOK.z);
    // i cieli dipinti: quello dell'ora scelta sale sopra agli altri, poi gli altri si tolgono
    askPaint(skyName);
    if (!askedAll && time > 2.5) { askedAll = true; Object.keys(paints).forEach(askPaint); }
    const cp = paints[skyName]; paintK = 0;
    Object.keys(paints).forEach((name) => {
      const q = paints[name], on = q === cp && !!q.tex;
      if (on) q.a = W.calm ? 1 : Math.min(1, q.a + dt / 0.9);
      else if (!cp.tex) q.a = W.calm ? 0 : Math.max(0, q.a - dt / 0.9);
      else if (cp.a >= 1) q.a = 0;
      q.mesh.visible = q.a > 0.003; q.mat.opacity = q.a; q.mesh.renderOrder = on ? -1 : -2;
      if (q.tex) q.tex.offset.x = 1 + (q.u0 + lx * 0.0016) % 2;
      paintK = Math.max(paintK, q.a);
    });
    if (W.luKind && W.luKind !== luAsk) wantLu(W.luKind);
    const snap = Math.round(lx / 0.5) * 0.5, sl = 72 / Math.sqrt(n.sx * n.sx + n.sy * n.sy + n.sz * n.sz);
    sunL.target.position.set(snap, 0, -8); sunL.position.set(snap + n.sx * sl, n.sy * sl, -8 + n.sz * sl); sunL.target.updateMatrixWorld();
    const base = Math.floor((lx - 26) / TL) * TL;
    tiles.forEach((t, i) => { t.position.x = base + i * TL; });
    water.position.x = lx;
    glints.forEach((m, i) => {
      const d = m.userData; m.position.x = lx;
      d.tex.offset.x = ((lx / d.w + (W.calm ? 0 : time * d.v)) % 1 + 1) % 1;
      m.material.opacity = n.ga * (W.calm ? 0.8 : 0.72 + 0.28 * Math.sin(time * (1.7 + i * 0.9) + i * 2));
    });
    // sole, luna e stelle disegnati dal gioco: servono solo finché non c'è il cielo dipinto (il sole di giorno resta, come bagliore)
    const plain = 1 - paintK, nightPlain = n.night * plain;
    sunS.position.set(lx + n.dx, n.dy, -80); sunS.material.opacity = (1 - n.night) * (1 - paintK * (1 - n.sp));
    moon.position.set(lx + 60, 47, -120); moonGlow.position.copy(moon.position); moonGlow.position.z -= 1;
    moon.material.opacity = nightPlain; moonGlow.material.opacity = nightPlain * 0.55; moon.visible = moonGlow.visible = nightPlain > 0.01;
    skyStars.forEach((p, i) => { p.visible = nightPlain > 0.01; p.position.x = lx; p.material.opacity = nightPlain * (i ? (W.calm ? 0.8 : 0.6 + 0.4 * Math.sin(time * 2.3)) : 0.8); });
    if (flyPts.visible) {
      flies.forEach((f, i) => {
        const fx = lx - 14 + ((((f.x - lx) % 46) + 46) % 46), b = W.calm ? 0.7 : Math.pow(Math.max(0, Math.sin(time * f.sp + f.ph)), 2);
        flyPos[i * 3] = fx + (W.calm ? 0 : Math.sin(time * 0.7 + f.ph) * 0.5); flyPos[i * 3 + 1] = f.y + (W.calm ? 0 : Math.sin(time * 1.1 + f.ph * 2) * 0.35); flyPos[i * 3 + 2] = f.z;
        flyCol[i * 3] = 0.85 * b * n.night; flyCol[i * 3 + 1] = b * n.night; flyCol[i * 3 + 2] = 0.42 * b * n.night;
      });
      flyGeo.attributes.position.needsUpdate = true; flyGeo.attributes.color.needsUpdate = true;
    }
    clouds.forEach((c) => { const d = c.userData, rel = (((d.x - lx * 0.25) % 190) + 190) % 190 - 45; c.visible = paintK < 0.5; c.position.set(lx + rel, d.y + (W.calm ? 0 : Math.sin(time * 0.3 + d.bob) * 0.25), d.z); });

    // Lu. A ogni stella fa solo un piccolo balzo; ogni cinque stelle c'è la festa, con una mossa diversa ogni volta.
    const P = W.party, pp = P && !W.calm ? (W.t - P.t0) / 0.95 : 2;
    let spin = 0, roll = 0, lift = 0;
    if (pp < 1) {
      const e = smooth(pp);
      if (P.kind === 0) spin = e * TAU;                                                         // giravolta
      else if (P.kind === 1) { roll = e * TAU; lift = Math.sin(pp * Math.PI) * 0.6; }           // capriola
      else { roll = Math.sin(pp * TAU * 3) * (1 - pp) * 0.55; lift = Math.abs(Math.sin(pp * Math.PI * 3)) * (1 - pp) * 0.4; }   // balletto
    }
    if (P && P !== partySeen) {
      partySeen = P;
      if (!W.calm) { const py = Y(L.y); burst(lx, py, 30, 8.5, PARTY, 1.15); pulse(lx, py, 7); pulse(lx, py, 4); }
    }
    const ly = Y(L.y) + lift;
    const flap = W.calm ? 0.2 : Math.sin(time * (L.happy > 0.45 || pp < 1 ? 27 : 16)), st = clamp(Math.abs(L.vy) * 0.07, 0, 0.2);
    luPop += dt;
    if (luPop < dt * 1.5 && !W.calm) burst(lx, ly, 12, 5, PARTY, 0.5);
    const pop = (L.happy > 0 ? Math.sin(clamp((1 - L.happy) * 2.6, 0, 1) * Math.PI) * 0.15 : 0) + (luPop < 0.35 && !W.calm ? Math.sin(luPop / 0.35 * Math.PI) * 0.22 : 0);
    // quando si cambia Lu, quella nuova viene un momento vicino e si gira verso chi guarda: così se ne vedono bene occhi e becco
    near += dt;
    const nk = W.calm || near > NEAR_T ? 0 : smooth(clamp(near / 0.4, 0, 1)) * smooth(clamp((NEAR_T - near) / 0.45, 0, 1)), ns = 1 + nk * 1.15;
    W0.luNear = nk > 0.02;
    lu.position.set(lx + nk * 0.25, ly + (W.calm ? 0 : Math.sin(time * 5) * 0.03) + nk * (4.55 - ly), nk * 5);
    lu.rotation.z = (clamp(L.vy * 0.3, -0.45, 0.45) + roll) * (1 - nk * 0.8);
    lu.scale.set((1 - st * 0.5 + pop) * ns, (1 + st + pop) * ns, (1 - st * 0.5 + pop) * ns);
    luIn.rotation.y = luYaw - spin + nk * (-1.5 - luYaw); luIn.rotation.z = -luLean * (1 - nk * 0.6);
    // battito di ciglia: ogni tanto, e una volta anche mentre è vicina
    blinkT += dt;
    if (!W.calm && lids.length && (time > blinkAt || (near > 1.1 && near - dt <= 1.1))) { blinkT = 0; blinkAt = time + 2.4 + Math.random() * 2.8; W0.blinks = (W0.blinks || 0) + 1; }
    const bk = blinkT < 0.2 ? Math.sin(blinkT / 0.2 * Math.PI) : 0;
    lids.forEach((m) => { m.rotation.y = -lidRest + bk * (lidRest + 1.2); });
    aura.position.set(lu.position.x, lu.position.y, lu.position.z - 0.9); aura.scale.setScalar(3.4 * ns); aura.material.opacity = n.au;
    wings.forEach((p) => { p.rotation.x = p.userData.s * (-0.1 + flap * 0.65); });
    // il becco si apre un attimo quando Lu prende una stella: è il momento in cui "canta" la nota
    if (jaw) jaw.rotation.z = -(jawRest + (L.happy > 0 ? Math.sin(clamp((1 - L.happy) * 1.6, 0, 1) * Math.PI) * 0.34 : 0));
    const k = 1 - clamp(L.y, 0, 1) * 0.5;
    blob.position.set(lx, 0.05, 0); blob.scale.setScalar(1.5 * k); blob.material.opacity = 0.55 * k;

    // stelle: quella presa si gonfia un attimo e poi si chiude su se stessa, senza restare a mezz'aria
    const seen = {};
    W.stars.forEach((s) => {
      const age = s.taken ? W.t - s.takenT : 0;
      if (age > 0.24 || s.x < W.x - 1.2) return;
      seen[s.id] = 1;
      const o = live[s.id] || (live[s.id] = starObj()), d = o.userData, sy = Y(s.y), bob = W.calm ? 0 : Math.sin(time * 2.4 + s.id) * 0.1;
      const shrink = age < 0.06 ? 1 + age / 0.06 * 0.3 : 1.3 * Math.pow(Math.max(0, 1 - (age - 0.06) / 0.18), 2);
      o.visible = true; o.position.set(s.x * U, 0, s.taken ? 0.9 : 0.4);
      d.m.position.y = sy + (s.taken ? 0 : bob); d.m.rotation.y = W.calm ? -0.25 : -0.3 + Math.sin(time * 1.8 + s.id) * 0.42 * Math.max(0, 1 - age * 8); d.m.rotation.z = Math.sin(time * 1.3 + s.id) * 0.12;
      d.m.scale.setScalar(s.taken ? Math.max(0.001, shrink) : 1);
      d.halo.position.y = d.m.position.y; d.halo.material.opacity = (n.halo + (W.calm ? 0 : Math.sin(time * 4 + s.id) * 0.15)) * (s.taken ? Math.max(0, 1 - age / 0.2) : 1); d.halo.scale.setScalar(2.8 + n.night * 0.8);
      d.ring.position.y = 0.06; d.ring.visible = d.pil.visible = !s.taken;
      d.pil.position.y = sy / 2; d.pil.scale.y = Math.max(0.1, sy - 0.5);
    });
    Object.keys(live).forEach((id) => { if (!seen[id]) { live[id].visible = false; pool.push(live[id]); delete live[id]; } });

    // anelli e lampo
    pulses.forEach((q) => {
      if (q.t > 0.5) { q.sp.visible = false; return; }
      q.t += dt; const e = 1 - Math.pow(1 - Math.min(1, q.t / 0.5), 3);
      q.sp.scale.setScalar(0.7 + e * q.size); q.sp.material.opacity = 0.95 * (1 - e);
    });
    flashT += dt; flash.material.opacity = Math.max(0, 0.75 * (1 - flashT / 0.26)); flash.scale.setScalar(2.4 + flashT * 11);

    // scia: scintille, nastro, oppure niente
    const tx = lx - 0.5, ty = lu.position.y;
    hist.push({ x: tx + 0.12, y: ty, t: time });
    if (hist.length > RN * 2) hist.shift();
    stepRibbon(W.trail === 'nastro' && !W.calm);
    if (W.trail === 'scintille' && !W.calm) {
      trailT += dt; dustT += dt;
      if (trailT > 0.045) { trailT = 0; big.emit(tx + rr(-0.1, 0.1), ty + rr(-0.28, 0.28), rr(-0.25, 0.25), rr(-1.1, -0.3), rr(-0.4, 0.5), 0, rr(0.55, 0.95), pick(GOLD), 1.4, 0.9); }
      if (dustT > 0.022) { dustT = 0; dust.emit(tx + rr(-0.1, 0.1), ty + rr(-0.34, 0.34), rr(-0.3, 0.3), rr(-0.8, -0.1), rr(-0.3, 0.3), 0, rr(0.5, 1.1), pick(GOLD), 1.2, 0.5); }
    }
    big.step(dt); dust.step(dt);

    renderer.render(scene, camera);
  }

  return {
    resize(nw, nh, nd) {
      w = nw; h = nh;
      ratio = light ? Math.min(ratio, nd) : nd; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.fov = w / h > 1.2 ? 40 : 46;
      fit();
    },
    draw,
    // Dice alla pagina in che punto dello schermo era la stella, così una stellina può volare fino al contatore.
    onCatch(s) {
      const x = s.x * U, y = Y(s.y);
      flash.position.set(x, y, 1); flashT = 0;
      if (!W0.calm) { burst(x, y, 9, 6.5, GOLD, 0.55); pulse(x, y, 3.4); }
      vProj.set(x, y, 0).project(camera);
      return { x: (vProj.x + 1) / 2 * w, y: (1 - vProj.y) / 2 * h };
    },
    dispose() {
      dead = true;
      luGeos.forEach((g) => g.dispose());
      junk.forEach((o) => { if (o && o.dispose) o.dispose(); });
      tiles.forEach((t) => t.children.forEach((c) => { if (c.isInstancedMesh) c.dispose(); }));
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch (e) {}
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  };
};
