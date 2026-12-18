// Stile «Mondo 3D»: un mondo vero in tre dimensioni, fatto con Three.js. Un fiume, colline a poligoni, alberi,
// montagne nella foschia, luce del sole con le ombre. Lu vola di fianco, così l'altezza della voce si legge bene.
import * as THREE from './three.module.min.js';
import { LU } from './lu-modello.js';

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
  let y = 0.12 + smooth(d / 5) * 0.8 + d * 0.045 + (n * 0.5 + 0.5) * (0.25 + d * 0.085);
  const m = clamp((d - 32) / 22, 0, 1);
  if (m > 0) y += m * m * (3 + 9 * (0.5 + 0.5 * Math.sin(u * 3 + 0.7) * Math.cos(u * 4 + 2)) + n * 2);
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

window.Stili.mondo = function (host, W0) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), junk = [];
  const keep = (o) => { junk.push(o); return o; };

  // cielo sfumato e foschia dello stesso colore dell'orizzonte
  const HAZE = 0xd6eafb;
  (function () {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#2f7fd6'); g.addColorStop(0.36, '#7cc2f2'); g.addColorStop(0.62, '#d6eafb'); g.addColorStop(1, '#d6eafb');
    x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
  })();
  scene.fog = new THREE.Fog(HAZE, 42, 150);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 400);
  const CAM = new THREE.Vector3(-3.6, 2.7, 15.5), LOOK = new THREE.Vector3(1.7, 4.3, 0);

  scene.add(new THREE.HemisphereLight(0xdcefff, 0xb9cf9c, 1.35));
  const sunL = new THREE.DirectionalLight(0xfff0d2, 2.6);
  sunL.castShadow = true; sunL.shadow.mapSize.set(1024, 1024);
  const sc = sunL.shadow.camera; sc.left = -36; sc.right = 64; sc.top = 40; sc.bottom = -44; sc.near = 1; sc.far = 140;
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

  // dove stanno alberi, sassi, fiori e ninfee in un pezzo di terreno
  const SPOTS = (function () {
    const r = rng(42), out = { pine: [], round: [], rock: [], flower: [], pad: [] };
    const tint = (lo, hi) => { const v = lo + r() * (hi - lo); return new THREE.Color(v, v * (0.94 + r() * 0.1), v * (0.9 + r() * 0.1)); };
    for (let i = 0; i < 150; i++) {
      const x = r() * TL, z = -10 - Math.pow(r(), 0.8) * 40, y = ground(x, z);
      if (y < 0.5 || y > 6.8 || z > river(x) - 8) continue;
      const s = 0.55 + r() * 0.6 + (z < -24 ? 0.45 : 0);
      (r() < 0.55 ? out.pine : out.round).push({ x, y: y - 0.08, z, s, ry: r() * TAU, c: tint(0.82, 1.05) });
    }
    for (let i = 0; i < 7; i++) { const x = r() * TL, z = 8.5 + r() * 2.5; out.round.push({ x, y: ground(x, z) - 0.05, z, s: 0.3 + r() * 0.16, ry: r() * TAU, c: tint(0.85, 1.05) }); }
    for (let i = 0; i < 26; i++) { const x = r() * TL, side = r() < 0.5 ? 1 : -1, z = river(x) + side * (4.3 + r() * 2.2); out.rock.push({ x, y: ground(x, z), z, s: 0.4 + r() * 0.8, ry: r() * TAU, c: tint(0.85, 1.05) }); }
    const FC = [0xff8fa8, 0xffffff, 0xffd23f, 0xb79cf2, 0xff9f6b].map((h) => new THREE.Color(h));
    for (let i = 0; i < 70; i++) { const x = r() * TL, near = r() < 0.45, z = near ? 6 + r() * 3 : -6 - r() * 9, y = ground(x, z); if (y < 0.3) continue; out.flower.push({ x, y, z, s: 0.8 + r() * 0.7, ry: 0, c: FC[Math.floor(r() * 5)] }); }
    for (let i = 0; i < 12; i++) { const x = r() * TL, side = r() < 0.5 ? 1 : -1, z = river(x) + side * (2.6 + r() * 1.3); out.pad.push({ x, y: 0.03, z, s: 0.6 + r() * 0.7, ry: r() * TAU, c: tint(0.9, 1.05) }); }
    return out;
  })();
  function inst(geo, list, shadow) {
    const m = new THREE.InstancedMesh(geo, decoMat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((o, i) => { e.set(0, o.ry, 0); q.setFromEuler(e); M.compose(new THREE.Vector3(o.x, o.y, o.z), q, new THREE.Vector3(o.s, o.s, o.s)); m.setMatrixAt(i, M); m.setColorAt(i, o.c); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = !!shadow; m.receiveShadow = false; m.frustumCulled = false;
    return m;
  }
  const tiles = [0, 1, 2].map(() => {
    const t = new THREE.Group(), terr = new THREE.Mesh(terrGeo, terrMat);
    terr.receiveShadow = true; terr.frustumCulled = false;
    t.add(terr, inst(pineGeo, SPOTS.pine, true), inst(roundGeo, SPOTS.round, true), inst(rockGeo, SPOTS.rock, true), inst(flowerGeo, SPOTS.flower, false), inst(padGeo, SPOTS.pad, false));
    scene.add(t); return t;
  });

  // acqua
  const waterMat = keep(new THREE.MeshStandardMaterial({ color: 0x3fb7e0, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.86 }));
  const water = new THREE.Mesh(keep(new THREE.PlaneGeometry(500, 26)), waterMat);
  water.rotation.x = -Math.PI / 2; water.receiveShadow = true; scene.add(water);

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

  // ---- Lu ----
  const lu = new THREE.Group(), luIn = new THREE.Group(); lu.add(luIn); scene.add(lu);
  // Il modello arriva da Blender (lu-modello.js): forme, colori e ombre morbide sono già nei suoi punti.
  // Qui si aggiunge solo un po' di luce propria, perché Lu resti brillante anche in ombra.
  const luMat = (rough) => {
    const m = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 }));
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * 0.34;'); };
    return m;
  };
  const luGeo = (p) => {
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
    g.setIndex(p.idx); g.computeVertexNormals(); return g;
  };
  const SOFT = luMat(0.5);
  luIn.add(new THREE.Mesh(luGeo(LU.corpo), SOFT), new THREE.Mesh(luGeo(LU.occhi), luMat(0.12)));
  const wings = [['ala_lontana', 1], ['ala_vicina', -1]].map((d) => {
    const piv = new THREE.Group(), p = LU[d[0]]; piv.position.set(p.piv[0], p.piv[1], p.piv[2]); piv.add(new THREE.Mesh(luGeo(p), SOFT));
    piv.userData.s = d[1]; luIn.add(piv); return piv;
  });
  luIn.rotation.y = -0.5;      // gira un poco il muso verso chi guarda
  luIn.traverse((o) => { if (o.isMesh) o.castShadow = false; });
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

  // ---- Scintille quando si prende una stella, e scia dietro a Lu ----
  const sparkGeo = keep(new THREE.OctahedronGeometry(0.13, 0));
  const SPC = [0xffd23f, 0xffffff, 0xff8fa8, 0x7ccaf5].map((h) => keep(new THREE.MeshBasicMaterial({ color: h })));
  const sparks = []; for (let i = 0; i < 22; i++) { const m = new THREE.Mesh(sparkGeo, SPC[i % 4]); m.visible = false; scene.add(m); sparks.push({ m, t: 9, v: new THREE.Vector3() }); }
  const flash = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }))); scene.add(flash);
  let flashT = 9;
  const trail = []; for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: softTex, color: 0xfff1c9, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }))); scene.add(s); trail.push({ s, t: 9 }); }
  let trailI = 0, trailT = 0, time = 0, yLo = 1.3, yHi = 8, w = 1, h = 1, ratio = 1, light = false, lastT = 0, slow = 0, frames = 0;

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

  function draw(W, dt) {
    time += dt; pace();
    const L = W.lu, lx = W.x * U, ly = Y(L.y);
    camera.position.set(lx + CAM.x, CAM.y, CAM.z); camera.lookAt(lx + LOOK.x, LOOK.y, LOOK.z);
    const snap = Math.round(lx / 0.5) * 0.5;
    sunL.target.position.set(snap, 0, -8); sunL.position.set(snap + 22, 34, 22); sunL.target.updateMatrixWorld();
    const base = Math.floor((lx - 26) / TL) * TL;
    tiles.forEach((t, i) => { t.position.x = base + i * TL; });
    water.position.x = lx;
    sunS.position.set(lx + 44, 40, -80);
    clouds.forEach((c) => { const d = c.userData, rel = (((d.x - lx * 0.25) % 190) + 190) % 190 - 45; c.position.set(lx + rel, d.y + (W.calm ? 0 : Math.sin(time * 0.3 + d.bob) * 0.25), d.z); });

    // Lu
    const flap = W.calm ? 0.2 : Math.sin(time * 16), st = clamp(Math.abs(L.vy) * 0.07, 0, 0.2);
    const pop = L.happy > 0 ? Math.sin(clamp((1 - L.happy) * 2.4, 0, 1) * Math.PI) * 0.2 : 0;
    lu.position.set(lx, ly + (W.calm ? 0 : Math.sin(time * 5) * 0.03), 0);
    lu.rotation.z = clamp(L.vy * 0.3, -0.45, 0.45);
    lu.scale.set(1 - st * 0.5 + pop, 1 + st + pop, 1 - st * 0.5 + pop);
    luIn.rotation.y = -0.5 - (L.happy > 0 && !W.calm ? (1 - Math.pow(L.happy, 2)) * TAU : 0);   // una giravolta quando prende la stella
    wings.forEach((p) => { p.rotation.x = p.userData.s * (-0.1 + flap * 0.65); });
    const k = 1 - clamp(L.y, 0, 1) * 0.5;
    blob.position.set(lx, 0.05, 0); blob.scale.setScalar(1.5 * k); blob.material.opacity = 0.55 * k;

    // stelle
    const seen = {};
    W.stars.forEach((s) => {
      const age = s.taken ? W.t - s.takenT : 0;
      if (age > 0.3 || s.x < W.x - 1.2) return;
      seen[s.id] = 1;
      const o = live[s.id] || (live[s.id] = starObj()), d = o.userData, sy = Y(s.y), bob = W.calm ? 0 : Math.sin(time * 2.4 + s.id) * 0.1;
      o.visible = true; o.position.set(s.x * U, 0, 0);
      d.m.position.y = sy + (s.taken ? 0 : bob); d.m.rotation.y = W.calm ? 0.3 : Math.sin(time * 1.8 + s.id) * 0.7 + age * 12; d.m.rotation.z = Math.sin(time * 1.3 + s.id) * 0.12;
      d.m.scale.setScalar(1 + age * 4);
      d.halo.position.y = d.m.position.y; d.halo.material.opacity = (0.55 + (W.calm ? 0 : Math.sin(time * 4 + s.id) * 0.15)) * (1 - age / 0.3); d.halo.scale.setScalar(2.8 + age * 9);
      d.ring.position.y = 0.06; d.ring.visible = d.pil.visible = !s.taken;
      d.pil.position.y = sy / 2; d.pil.scale.y = Math.max(0.1, sy - 0.5);
    });
    Object.keys(live).forEach((id) => { if (!seen[id]) { live[id].visible = false; pool.push(live[id]); delete live[id]; } });

    // scintille, lampo, scia
    sparks.forEach((p) => {
      if (p.t > 0.8) { p.m.visible = false; return; }
      p.t += dt; p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 9; p.m.rotation.y += dt * 7; p.m.scale.setScalar(Math.max(0.01, 1 - p.t / 0.8));
    });
    flashT += dt; flash.material.opacity = Math.max(0, 0.9 * (1 - flashT / 0.35)); flash.scale.setScalar(3 + flashT * 16);
    trailT += dt;
    if (trailT > 0.05 && !W.calm) { trailT = 0; const tr = trail[trailI++ % trail.length]; tr.t = 0; tr.s.position.set(lx - 0.55, ly + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3); }
    trail.forEach((tr) => { tr.t += dt; const a = Math.max(0, 1 - tr.t / 0.7); tr.s.material.opacity = a * 0.8; tr.s.scale.setScalar(0.12 + a * 0.3); });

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
    onCatch(s) {
      const x = s.x * U, y = Y(s.y);
      flash.position.set(x, y, 0.2); flashT = 0;
      if (W0.calm) return;
      sparks.forEach((p) => { const a = Math.random() * TAU, b = (Math.random() - 0.5) * 2, v = 2.5 + Math.random() * 4; p.t = 0; p.m.visible = true; p.m.position.set(x, y, 0); p.v.set(Math.cos(a) * v, Math.sin(a) * v + 2.5, b * 2.5); });
    },
    dispose() {
      junk.forEach((o) => { if (o && o.dispose) o.dispose(); });
      tiles.forEach((t) => t.children.forEach((c) => { if (c.isInstancedMesh) c.dispose(); }));
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch (e) {}
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  };
};
