import {
  CircleGeometry, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, Vector3,
} from 'three';
import { backOut } from '../core/easing.js';
import { mulberry32 } from '../core/scatter.js';

// Penghuni batang tumbang (bab "A New Home"): bentuk low-poly prosedural agar serasi dengan aset Blender.
// Semua posisi dalam ruang pulau; sisi depan batang (z+) menghadap kamera.
// Setiap hewan menapak pada permukaan sungguhan (atas batang, tanah, atau sisi tunggul) dan
// menjalani "hari"-nya lewat timeline kegiatan acak-terkendali (deterministik terhadap waktu).

// ------------------------------------------------------------------ geometri batang & tunggul
// Dari build_assets.py: batang r 0.3 → 0.276 sepanjang 4.8, pangkal (-0.45, 0.3, 0), arah (-1, -0.06, 0).
const LOG_BASE_X = -0.45;
const LOG_LEN = 4.8;
const logCenterY = x => 0.3 + 0.06 * (x - LOG_BASE_X);
const logR = x => 0.3 - 0.024 * Math.min(1, Math.max(0, (LOG_BASE_X - x) / LOG_LEN));
/** Tinggi permukaan atas batang di (x, z). */
export function logSurfaceY(x, z) {
  const r = logR(x);
  return logCenterY(x) + Math.sqrt(Math.max(0, r * r - z * z));
}
/** Kemiringan permukaan batang di z (radian, untuk menyelaraskan tubuh hewan). */
const logTilt = (x, z) => Math.asin(Math.max(-1, Math.min(1, z / logR(x))));

// lubang pelatuk di muka depan batang (pusat ≈ (-2.044, 0.205, 0.30))
const HOLE = new Vector3(-2.045, 0.14, 0.27); // di dalam lubang pelatuk pada muka depan batang tumbang
const HOLE_OUT = { x: -2.01, z: 0.48 };
const STUMP_R = 0.35;

export const LOG_SEEDLING_POS = new Vector3(-3.95, 0.39, 0);
const SIZE = 1.6; // hewan dibesarkan agar terbaca dari kamera tur

// ------------------------------------------------------------------ material & bentuk
const mat = color => new MeshStandardMaterial({ color, roughness: 0.85, flatShading: true });
export const M = {
  fur: mat('#9A5B34'), furLight: mat('#E3C49A'), furDark: mat('#6B3E24'), nut: mat('#8C6A3F'),
  mouse: mat('#857565'), mouseLight: mat('#C9B8A4'), pink: mat('#E7A3A0'),
  frog: mat('#5E9440'), frogDark: mat('#3F6B2C'), frogBelly: mat('#D3DB8E'), eye: mat('#1C1815'), eyeGold: mat('#C9A23F'),
  stem: mat('#7A9A4A'), leaf: mat('#9BC25A'),
  wpBody: mat('#26262B'), wpWhite: mat('#F2EFE8'), wpRed: mat('#C4432B'), beak: mat('#4A443D'),
};
export function part(geo, material, pos, scale = [1, 1, 1], rot = [0, 0, 0]) {
  const m = new Mesh(geo, material);
  m.position.set(...pos);
  m.scale.set(...scale);
  m.rotation.set(...rot);
  m.castShadow = true;
  return m;
}
export const blob = (r, d = 1) => new IcosahedronGeometry(r, d);
export const group = (pos = [0, 0, 0], ...kids) => {
  const g = new Group();
  g.position.set(...pos);
  kids.forEach(k => g.add(k));
  return g;
};
/** Rantai ruas (ekor): tiap ruas anak ruas sebelumnya, sehingga gelombang merambat ke ujung. */
export function chain(n, len, makeSeg) {
  const segs = [];
  for (let i = 0; i < n; i++) {
    const s = new Group();
    s.add(makeSeg(i));
    if (i > 0) {
      s.position.y = len;
      segs[i - 1].add(s);
    }
    segs.push(s);
  }
  return segs;
}

export function squirrel() {
  const g = new Group();
  const body = group([0, 0, -0.02]);
  body.add(part(blob(0.09), M.fur, [0, 0.1, 0.02], [0.85, 1.15, 0.9], [-0.2, 0, 0]));
  body.add(part(blob(0.06), M.furLight, [0, 0.1, 0.07], [0.75, 1.05, 0.5]));
  for (const s of [-1, 1]) {
    body.add(part(blob(0.055), M.fur, [s * 0.055, 0.05, 0.0], [0.8, 0.9, 1.15]));
    body.add(part(blob(0.03), M.furDark, [s * 0.05, 0.012, 0.06], [0.7, 0.4, 1.6]));
  }
  const paws = group([0, 0.14, 0.08]);
  for (const s of [-1, 1]) {
    paws.add(part(new CylinderGeometry(0.012, 0.012, 0.06, 4), M.fur, [s * 0.025, -0.02, 0], [1, 1, 1], [0.4, 0, 0]));
    paws.add(part(blob(0.017), M.furDark, [s * 0.022, 0.008, 0.012]));
  }
  const nut = part(blob(0.022), M.nut, [0, 0.016, 0.03], [1, 1.2, 1]);
  paws.add(nut);
  body.add(paws);
  const head = group([0, 0.23, 0.05]);
  head.add(part(blob(0.065), M.fur, [0, 0, 0], [0.95, 0.9, 1.05]));
  head.add(part(blob(0.035), M.furLight, [0, -0.015, 0.05], [1, 0.85, 1]));
  head.add(part(blob(0.01), M.eye, [0, -0.005, 0.083]));
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = group([s * 0.038, 0.015, 0.04], part(blob(0.014), M.eye, [0, 0, 0]));
    eyes.push(e);
    head.add(e);
    head.add(part(new ConeGeometry(0.02, 0.05, 4), M.fur, [s * 0.034, 0.06, -0.01], [1, 1, 0.6], [0, 0, -s * 0.2]));
    head.add(part(new ConeGeometry(0.008, 0.03, 4), M.furDark, [s * 0.04, 0.095, -0.01]));
  }
  body.add(head);
  // ekor lebat berbentuk S: melengkung ke belakang lalu naik di atas punggung
  const tail = chain(5, 0.07, i => part(blob(0.05 + i * 0.006), M.fur, [0, 0.035, 0], [0.85, 1.35, 0.85]));
  tail[0].position.set(0, 0.05, -0.08);
  body.add(tail[0]);
  g.add(body);
  g.userData = { body, head, paws, nut, tail, eyes };
  return g;
}

function mouse() {
  const g = new Group();
  // pivot di kaki belakang agar bisa berdiri tegak saat mengendus
  const body = group([0, 0, -0.04]);
  body.add(part(blob(0.055), M.mouse, [0, 0.045, 0.04], [0.9, 0.8, 1.35]));
  body.add(part(blob(0.04), M.mouseLight, [0, 0.03, 0.06], [0.8, 0.55, 1.1]));
  const head = group([0, 0.055, 0.115]);
  head.add(part(blob(0.035), M.mouse, [0, 0, 0], [0.9, 0.9, 1.2]));
  const snout = part(blob(0.02), M.mouse, [0, -0.006, 0.04], [0.8, 0.8, 1.25]);
  head.add(snout, part(blob(0.008), M.pink, [0, -0.004, 0.064]));
  const eyes = [];
  for (const s of [-1, 1]) {
    head.add(part(blob(0.025), M.mouse, [s * 0.03, 0.035, -0.008], [1, 1, 0.3]));
    head.add(part(blob(0.016), M.pink, [s * 0.03, 0.035, -0.002], [1, 1, 0.2]));
    const e = group([s * 0.022, 0.012, 0.028], part(blob(0.009), M.eye, [0, 0, 0]));
    eyes.push(e);
    head.add(e);
  }
  body.add(head);
  for (const [x, z] of [[-0.03, 0.09], [0.03, 0.09], [-0.035, 0.0], [0.035, 0.0]]) {
    body.add(part(blob(0.012), M.pink, [x, 0.006, z], [1, 0.5, 1.4]));
  }
  const tail = chain(6, 0.04, () => part(new CylinderGeometry(0.004, 0.006, 0.042, 4), M.pink, [0, 0.021, 0]));
  tail[0].position.set(0, 0.03, -0.03);
  tail[0].rotation.x = -Math.PI / 2 - 0.25;
  body.add(tail[0]);
  g.add(body);
  g.userData = { body, head, snout, tail, eyes };
  return g;
}

function frog() {
  const g = new Group();
  const body = new Group();
  body.add(part(blob(0.075), M.frog, [0, 0.045, -0.005], [1.05, 0.62, 1.2], [-0.25, 0, 0]));
  body.add(part(blob(0.055), M.frog, [0, 0.07, 0.06], [1.25, 0.6, 1]));
  for (const [x, z] of [[-0.03, -0.03], [0.035, 0.0], [0.0, -0.06]]) body.add(part(blob(0.015, 0), M.frogDark, [x, 0.088, z], [1, 0.4, 1]));
  const throat = part(blob(0.04), M.frogBelly, [0, 0.035, 0.08], [1, 0.6, 0.8]);
  body.add(throat);
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = group([s * 0.044, 0.098, 0.066],
      part(blob(0.026), M.frog, [0, 0, 0]),
      part(blob(0.017), M.eyeGold, [s * 0.006, 0.006, 0.012]),
      part(blob(0.01), M.eye, [s * 0.008, 0.008, 0.024]));
    eyes.push(e);
    body.add(e);
    body.add(part(new CylinderGeometry(0.012, 0.01, 0.06, 4), M.frog, [s * 0.05, 0.025, 0.07], [1, 1, 1], [0, 0, s * 0.3]));
    body.add(part(blob(0.016), M.frog, [s * 0.062, 0.004, 0.086], [1, 0.4, 1.2]));
  }
  const legs = [-1, 1].map(s => {
    const leg = group([s * 0.065, 0.035, -0.05]);
    leg.add(part(blob(0.035), M.frog, [0, 0, 0.01], [0.7, 0.55, 1.4]));
    leg.add(part(blob(0.025), M.frog, [s * 0.02, -0.02, 0.045], [0.6, 0.45, 1.4]));
    leg.add(part(blob(0.022), M.frogDark, [s * 0.03, -0.031, 0.085], [1.2, 0.3, 1.5]));
    body.add(leg);
    return leg;
  });
  g.add(body);
  g.userData = { body, throat, eyes, legs };
  return g;
}

export function woodpecker() {
  // berpegangan tegak di kulit tunggul: perut menghadap kulit kayu (+z lokal), punggung ke luar
  const g = new Group();
  const body = new Group();
  body.add(part(blob(0.06), M.wpBody, [0, 0.09, 0], [0.8, 1.45, 0.8]));
  body.add(part(blob(0.042), M.wpWhite, [0, 0.085, 0.032], [0.75, 1.2, 0.5]));
  const wings = [-1, 1].map(s => {
    const w = group([s * 0.042, 0.11, -0.008]);
    w.add(part(blob(0.045), M.wpBody, [0, -0.02, 0], [0.45, 1.3, 1]));
    for (const y of [-0.045, -0.015, 0.015]) w.add(part(blob(0.008, 0), M.wpWhite, [s * 0.016, y, -0.01]));
    body.add(w);
    return w;
  });
  // ekor kaku menopang ke kulit kayu
  body.add(part(new ConeGeometry(0.028, 0.1, 4), M.wpBody, [0, -0.01, 0.018], [1, 1, 0.45], [Math.PI - 0.35, 0, 0]));
  for (const s of [-1, 1]) body.add(part(blob(0.012), M.beak, [s * 0.02, 0.035, 0.045], [1, 0.6, 1]));
  const head = group([0, 0.18, 0.01]);
  head.add(part(blob(0.043), M.wpBody, [0, 0, 0]));
  head.add(part(blob(0.03), M.wpRed, [0, 0.026, -0.014]));
  const eyes = [];
  for (const s of [-1, 1]) {
    head.add(part(blob(0.02), M.wpWhite, [s * 0.03, -0.008, 0.012], [0.5, 0.5, 1.2]));
    const e = group([s * 0.033, 0.006, 0.02], part(blob(0.008), M.eye, [0, 0, 0]));
    eyes.push(e);
    head.add(e);
  }
  head.add(part(new ConeGeometry(0.011, 0.07, 4), M.beak, [0, -0.004, 0.065], [1, 1, 1], [Math.PI / 2, 0, 0]));
  body.add(head);
  g.add(body);
  g.userData = { body, head, wings, eyes };
  return g;
}

/** Bibit pohon baru yang berakar di batang lapuk (nurse log). */
function seedlingMesh() {
  const g = new Group();
  g.add(part(new CylinderGeometry(0.012, 0.018, 0.3, 5), M.stem, [0, 0.15, 0]));
  for (const [s, y] of [[-1, 0.22], [1, 0.27], [-1, 0.31]]) {
    g.add(part(blob(0.05), M.leaf, [s * 0.05, y, 0], [1.3, 0.35, 0.8], [0, 0, s * 0.5]));
  }
  return g;
}

/** Titik label sedikit di atas penghuni. */
function anchorAt(object, y) {
  const a = new Object3D();
  a.position.set(0, y, 0);
  object.add(a);
  return a;
}

// ------------------------------------------------------------------ bayangan kontak
let shadowTex = null;
function contactShadow(radius) {
  if (!shadowTex) {
    const n = 32;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
        data[(y * n + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - d * d) ** 1.6);
      }
    }
    shadowTex = new DataTexture(data, n, n);
    shadowTex.needsUpdate = true;
  }
  const geo = new CircleGeometry(1, 20);
  geo.rotateX(-Math.PI / 2);
  const m = new Mesh(geo, new MeshBasicMaterial({
    color: '#1A120C', map: shadowTex, transparent: true, opacity: 0.4, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  }));
  m.userData.radius = radius;
  m.scale.setScalar(radius);
  m.renderOrder = 1;
  return m;
}

// ------------------------------------------------------------------ waktu & keacakan
const clamp01 = v => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - (1 - clamp01(t)) ** 3;
const clampAbs = (v, m) => Math.max(-m, Math.min(m, v));
const hash = (k, seed) => { const s = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); };
const window01 = (s, a, b) => clamp01((s - a) / (b - a));
/** Berbelok lewat sudut terdekat. */
const turn = (from, to, t) => {
  const d = ((to - from + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return from + d * smooth(t);
};

/**
 * Timeline kegiatan: daftar kegiatan dibangkitkan berurutan dari PRNG ber-seed, sehingga
 * pose pada waktu t selalu sama (tidak bergantung riwayat frame) tetapi tidak berulang persis.
 * next(rand, state, index) → { dur, kind, ..., end: stateBaru }
 */
function timeline(seed, initial, next) {
  const rand = mulberry32(seed);
  const acts = [];
  let end = 0;
  let state = initial;
  return {
    acts,
    at(t) {
      t = Math.max(0, t);
      while (end <= t) {
        const a = next(rand, state, acts.length);
        a.from = state;
        a.t0 = end;
        end += a.dur;
        a.t1 = end;
        state = a.end;
        acts.push(a);
      }
      let lo = 0, hi = acts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (acts[mid].t1 <= t) lo = mid + 1; else hi = mid;
      }
      const a = acts[lo];
      return { a, s: t - a.t0, p: (t - a.t0) / a.dur, i: lo };
    },
  };
}
const pick = (rand, weights) => {
  let r = rand() * weights.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of weights) if ((r -= w) <= 0) return k;
  return weights[0][0];
};

/** Kedipan: sesekali (kadang dua kali beruntun); 0 = terbuka, 1 = tertutup. */
export function blink(t, seed) {
  const P = 3.3;
  const k = Math.floor(t / P + seed);
  const s = t - (k - seed) * P;
  const at = 0.3 + hash(k, seed) * 2.6;
  const one = u => (u > 0 && u < 0.14 ? Math.sin((u / 0.14) * Math.PI) : 0);
  return Math.max(one(s - at), hash(k, seed + 9) > 0.7 ? one(s - at - 0.24) : 0);
}
const setEyes = (eyes, closed) => eyes.forEach(e => { e.scale.y = Math.max(0.08, 1 - closed); });

// ------------------------------------------------------------------ penghuni
/**
 * @param root grup habitat (ruang pulau)
 * @param log batang (Mushroom_* untuk penghuni jamur)
 * @param beetle objek kumbang yang sudah ada (berjalan di atas batang)
 * @param groundAt (x, z) → tinggi tanah pulau
 */
export function createResidents(root, { log, beetle, motion = {}, groundAt = () => 0 }) {
  const seedling = seedlingMesh();
  seedling.name = 'Seedling';
  seedling.position.copy(LOG_SEEDLING_POS);
  root.add(seedling);

  const mushrooms = [];
  log.traverse(o => { if (o.name.startsWith('Mushroom_')) mushrooms.push(o); });
  const fungiHost = mushrooms.sort((a, b) => a.position.x - b.position.x)[0] ?? log;
  const fungi = new Group();
  fungiHost.add(fungi);

  const sq = squirrel();
  sq.name = 'Squirrel';
  const ms = mouse();
  ms.name = 'Mouse';
  const fr = frog();
  fr.name = 'Frog';
  const wp = woodpecker();
  wp.name = 'Woodpecker';
  root.add(sq, ms, fr, wp);

  const shadows = { squirrel: contactShadow(0.13), mouse: contactShadow(0.085), frog: contactShadow(0.11) };
  Object.values(shadows).forEach(s => root.add(s));

  // serangga kecil di dekat katak, dan lidah katak untuk menangkapnya
  const fly = new Group();
  fly.add(part(blob(0.014, 0), M.eye, [0, 0, 0]));
  const flyWings = [-1, 1].map(s => {
    const w = new Mesh(new CircleGeometry(0.016, 5), new MeshBasicMaterial({ color: '#E8EEF2', transparent: true, opacity: 0.6, side: DoubleSide }));
    w.position.set(s * 0.012, 0.006, 0);
    fly.add(w);
    return w;
  });
  fly.name = 'Fly';
  const tongue = part(new CylinderGeometry(0.006, 0.008, 1, 5), M.pink, [0, 0, 0]);
  tongue.geometry.translate(0, 0.5, 0);
  tongue.geometry.rotateX(Math.PI / 2); // sepanjang +z, pangkal di titik asal
  tongue.name = 'Tongue';
  root.add(fly, tongue);

  const beetleHost = beetle ?? new Group();
  if (!beetle) root.add(beetleHost);

  const list = [
    { id: 'fungi', object: fungi, anchor: anchorAt(fungi, 0.05), pop: false },
    { id: 'beetle', object: beetleHost, anchor: anchorAt(beetleHost, 0.12), pop: false },
    { id: 'mouse', object: ms, anchor: anchorAt(ms, 0.06), pop: true },
    { id: 'frog', object: fr, anchor: anchorAt(fr, 0.06), pop: true },
    { id: 'woodpecker', object: wp, anchor: anchorAt(wp, 0.26), pop: true },
    { id: 'squirrel', object: sq, anchor: anchorAt(sq, 0.32), pop: true },
    { id: 'seedling', object: seedling, anchor: anchorAt(seedling, 0.35), pop: false },
  ];

  // ---------------- tupai: di atas batang, ujung kiri (jauh dari bibit)
  const SQ = { min: -4.9, max: -4.25, z: 0.06 };
  const sqTl = timeline(11, { x: -4.85, yaw: 0.35 }, (rand, st, i) => {
    const kind = i === 0 ? 'nibble' : i === 2 ? 'hop' : pick(rand, [['nibble', 3], ['look', 3], ['hop', 2.2], ['groom', 1.5], ['alert', 1]]);
    if (kind === 'hop') {
      const mid = (SQ.min + SQ.max) / 2;
      const to = st.x < mid ? lerp(mid + 0.15, SQ.max, rand()) : lerp(SQ.min, mid - 0.15, rand());
      const n = Math.max(2, Math.round(Math.abs(to - st.x) / 0.14));
      const yaw = to > st.x ? Math.PI / 2 : -Math.PI / 2;
      return { kind, dur: 0.22 + n * 0.21 + 0.2, n, to, yaw, end: { x: to, yaw } };
    }
    const view = lerp(-0.5, 0.8, rand());
    const dur = { nibble: 2 + rand() * 2.5, look: 0.9 + rand() * 1.2, groom: 1.4 + rand(), alert: 1.2 + rand() }[kind];
    return { kind, dur, view, look: lerp(-0.9, 0.9, rand()), look2: lerp(-0.9, 0.9, rand()), atMouse: rand() < 0.45, end: { x: st.x, yaw: view } };
  });

  // ---------------- tikus: lubang batang ⇄ menyusuri tepi batang di tanah
  const scurryTo = (st, to, extra) => ({
    kind: 'scurry', dur: Math.hypot(to.x - st.x, to.z - st.z) / 0.75 + 0.25, to,
    yaw: Math.atan2(to.x - st.x, to.z - st.z), end: { ...st, ...to, yaw: Math.atan2(to.x - st.x, to.z - st.z), ...extra },
  });
  const msTl = timeline(23, { where: 'hole', x: HOLE.x, z: HOLE.z, yaw: 0, trips: 0 }, (rand, st, i) => {
    if (st.where === 'hole') {
      if (st.hidden) return { kind: 'emerge', dur: 0.6, end: { ...st, hidden: false } };
      if (!st.peeked) return { kind: 'peek', dur: i === 0 ? 1.4 : 1.2 + rand() * 1.4, end: { ...st, peeked: true } };
      return { kind: 'exit', dur: 0.45, end: { where: 'ground', ...HOLE_OUT, yaw: 0, trips: 2 + Math.floor(rand() * 3) } };
    }
    if (st.trips <= 0) {
      if (Math.hypot(st.x - HOLE_OUT.x, st.z - HOLE_OUT.z) > 0.02) return scurryTo(st, HOLE_OUT);
      return { kind: 'enter', dur: 0.55, end: { where: 'hole', hidden: true, peeked: false, x: HOLE.x, z: HOLE.z, yaw: 0, trips: 0 } };
    }
    if (st.moved) {
      const kind = rand() < 0.55 ? 'sniff' : 'eat';
      return { kind, dur: kind === 'sniff' ? 0.7 + rand() * 0.9 : 1.1 + rand() * 1.2, rear: rand() < 0.5, end: { ...st, moved: false, trips: st.trips - 1 } };
    }
    // menyusuri tepi batang (tikus suka bergerak di sepanjang tepi benda, bukan di tempat terbuka)
    return scurryTo(st, { x: lerp(-2.75, -1.45, rand()), z: lerp(0.5, 0.72, rand()) }, { moved: true });
  });

  // ---------------- katak: duduk di atas batang yang lembap, menangkap serangga, sesekali melompat
  const FR = { min: -1.1, max: -0.72, z: 0.13 };
  const frTl = timeline(37, { x: -0.95, yaw: 0.3 }, (rand, st, i) => {
    const kind = i === 0 ? 'sit' : i === 1 ? 'catch' : pick(rand, [['sit', 4], ['catch', 2], ['hop', 1.6], ['shuffle', 1.2]]);
    if (kind === 'hop') {
      let to = lerp(FR.min, FR.max, rand());
      if (Math.abs(to - st.x) < 0.14) to = st.x < (FR.min + FR.max) / 2 ? FR.max - 0.02 : FR.min + 0.02;
      const yaw = to > st.x ? Math.PI / 2 : -Math.PI / 2;
      return { kind, dur: 0.6, to, yaw, end: { x: to, yaw } };
    }
    if (kind === 'catch') return { kind, dur: 1.3, end: { ...st } };
    const view = lerp(-0.45, 0.65, rand());
    if (kind === 'shuffle') return { kind, dur: 0.7, view, end: { x: st.x, yaw: view } };
    return { kind, dur: i === 0 ? 2.2 : 2 + rand() * 3, view, end: { x: st.x, yaw: turn(st.yaw, view, 0.5) } };
  });

  // ---------------- pelatuk: sisi kanan tunggul, terlihat dari samping
  const WP_ANGLE = 1.25; // radian dari +z ke +x
  const WP = { min: 0.02, max: 0.11 };
  const wpTl = timeline(53, { y: 0.04 }, (rand, st, i) => {
    let kind = i === 0 ? 'drum' : pick(rand, [['drum', 3], ['pause', 2.5], ['hitch', 2], ['preen', 0.8]]);
    if (kind === 'hitch' && st.y > WP.max - 0.02) kind = 'down';
    if (kind === 'hitch') { const to = Math.min(WP.max, st.y + 0.07); return { kind, dur: 0.75, to, end: { y: to } }; }
    if (kind === 'down') return { kind, dur: 0.9, to: WP.min + 0.01, end: { y: WP.min + 0.01 } };
    const dur = { drum: 0.6 + rand() * 0.8, pause: 0.6 + rand() * 1.2, preen: 1.1 }[kind];
    return { kind, dur, tilt: lerp(-0.35, 0.35, rand()), end: st };
  });

  const placeShadow = (s, x, y, z, tilt, lift, v) => {
    s.position.set(x, y + 0.004, z);
    s.rotation.set(tilt, 0, 0);
    const k = 1 + Math.min(1, lift / 0.15) * 0.4;
    s.scale.setScalar(s.userData.radius * k * Math.max(0.001, v));
    s.material.opacity = 0.42 * (1 - Math.min(1, lift / 0.18)) * v;
    s.visible = v > 0.001;
  };

  const pop = { squirrel: 0, mouse: 0, frog: 0, woodpecker: 0 };
  const still = () => motion.reducedMotion;

  function poseSquirrel(x, lift, yaw) {
    const y = logSurfaceY(x, SQ.z);
    const tilt = logTilt(x, SQ.z) * 0.6;
    sq.position.set(x, y + lift, SQ.z);
    sq.rotation.set(tilt, yaw, 0);
    placeShadow(shadows.squirrel, x, y, SQ.z, tilt, lift, pop.squirrel);
  }
  function poseMouse(x, y, z, yaw) {
    ms.position.set(x, y, z);
    ms.rotation.set(0, yaw, 0);
    const outside = z > 0.42;
    const g = outside ? groundAt(x, z) : y;
    placeShadow(shadows.mouse, x, g, z, 0, y - g, pop.mouse * clamp01((z - 0.3) / 0.1));
  }
  function poseFrog(x, lift, yaw) {
    const y = logSurfaceY(x, FR.z);
    const tilt = logTilt(x, FR.z) * 0.8;
    fr.position.set(x, y + lift, FR.z);
    fr.rotation.set(tilt, yaw, 0);
    placeShadow(shadows.frog, x, y, FR.z, tilt, lift, pop.frog);
  }
  function poseWoodpecker(y, out = 0) {
    const r = STUMP_R + 0.045 * SIZE + out;
    wp.position.set(Math.sin(WP_ANGLE) * r, y, Math.cos(WP_ANGLE) * r);
    wp.rotation.set(0, WP_ANGLE + Math.PI, 0); // menghadap pusat tunggul
  }
  const tailRest = [-0.75, 0.45, 0.45, 0.5, 0.45];
  function restPose() {
    const { body, head, paws, nut, tail, eyes } = sq.userData;
    body.rotation.set(0, 0, 0);
    body.scale.set(1, 1, 1);
    head.rotation.set(0, 0, 0);
    paws.rotation.set(0, 0, 0);
    nut.visible = true;
    tail.forEach((s, i) => s.rotation.set(tailRest[i], 0, 0));
    setEyes(eyes, 0);
    poseSquirrel(-4.85, 0, 0.35);

    const m = ms.userData;
    m.body.rotation.set(0, 0, 0);
    m.head.rotation.set(0, 0, 0);
    m.snout.scale.set(0.8, 0.8, 1.25);
    m.tail.forEach((s, i) => { if (i) s.rotation.set(0.12, 0, 0); });
    setEyes(m.eyes, 0);
    poseMouse(HOLE.x, HOLE.y, HOLE.z, 0);

    const f = fr.userData;
    f.body.rotation.set(0, 0, 0);
    f.body.scale.set(1, 1, 1);
    f.throat.scale.set(1, 0.6, 0.8);
    f.legs.forEach(l => l.rotation.set(0, 0, 0));
    f.eyes.forEach(e => { e.position.y = 0.098; });
    setEyes(f.eyes, 0);
    poseFrog(-0.95, 0, 0.3);

    const w = wp.userData;
    w.body.rotation.set(0, 0, 0);
    w.head.rotation.set(0, 0, 0);
    w.wings.forEach(x => x.rotation.set(0, 0, 0));
    setEyes(w.eyes, 0);
    poseWoodpecker(0.04);

    tongue.visible = false;
    fly.position.set(-0.8, logSurfaceY(-0.95, FR.z) + 0.25, 0.3);
  }

  // ---------------- gerak per hewan
  function updateMouse(t) {
    const { a, s, p } = msTl.at(t);
    const { body, head, snout, tail, eyes } = ms.userData;
    const twitch = Math.sin(t * 31) * 0.5 + Math.sin(t * 17) * 0.5;
    snout.scale.set(0.8 + twitch * 0.06, 0.8, 1.25 + twitch * 0.08);
    tail.forEach((seg, i) => { if (i) seg.rotation.set(0.12, Math.sin(t * 2.2 - i * 0.7) * 0.18, 0); });
    setEyes(eyes, blink(t, 2));
    body.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    switch (a.kind) {
      case 'peek': {
        const z = HOLE.z + 0.05 * smooth(window01(s, 0, 0.3)) - 0.05 * smooth(window01(s, a.dur - 0.3, a.dur));
        head.rotation.y = Math.sin(s * 2.4) * 0.5;
        head.rotation.x = -0.15 + Math.sin(s * 5) * 0.05;
        poseMouse(HOLE.x, HOLE.y, z, 0);
        break;
      }
      case 'emerge': poseMouse(HOLE.x, HOLE.y, lerp(0.18, HOLE.z, easeOut(p)), 0); break;
      case 'exit': {
        // turun dari lubang ke tanah dengan lompatan kecil
        const k = smooth(p);
        const x = lerp(HOLE.x, HOLE_OUT.x, k), z = lerp(HOLE.z, HOLE_OUT.z, k);
        // sudah mendarat di tanah sebelum keluar dari bawah batang
        const drop = smooth(Math.min(1, k / 0.7));
        let y = lerp(HOLE.y, groundAt(HOLE_OUT.x, HOLE_OUT.z), drop) + Math.sin(drop * Math.PI) * 0.03;
        if (z > 0.42) y = Math.max(y, groundAt(x, z));
        body.rotation.x = Math.sin(k * Math.PI) * 0.35;
        poseMouse(x, y, z, 0);
        break;
      }
      case 'enter': {
        const k = smooth(window01(p, 0.25, 1));
        const yaw = turn(a.from.yaw, Math.PI, window01(p, 0, 0.25));
        const x = lerp(a.from.x, HOLE.x, k), z = lerp(a.from.z, 0.18, k);
        let y = lerp(groundAt(a.from.x, a.from.z), HOLE.y, k) + Math.sin(k * Math.PI) * 0.03;
        if (z > 0.42) y = Math.max(y, groundAt(x, z));
        body.rotation.x = -Math.sin(k * Math.PI) * 0.3;
        poseMouse(x, y, z, yaw);
        break;
      }
      case 'scurry': {
        // lari, berhenti sejenak, lari lagi: tikus jarang berlari mulus di tempat terbuka
        const run = s < 0.12 ? 0 : (s - 0.12) / (a.dur - 0.25);
        const k = run < 0.42 ? easeOut(run / 0.42) * 0.55 : run < 0.58 ? 0.55 : 0.55 + easeOut((run - 0.58) / 0.42) * 0.45;
        const x = lerp(a.from.x, a.to.x, clamp01(k)), z = lerp(a.from.z, a.to.z, clamp01(k));
        const moving = run > 0 && run < 1 && !(run > 0.42 && run < 0.58);
        const yaw = turn(a.from.yaw, a.yaw, window01(s, 0, 0.12));
        const y = groundAt(x, z) + (moving ? Math.abs(Math.sin(t * 38)) * 0.007 : 0);
        body.rotation.x = moving ? 0.06 : 0;
        head.rotation.set(moving ? 0.1 : -0.1, moving ? 0 : Math.sin(s * 6) * 0.4, 0);
        poseMouse(x, y, z, yaw);
        break;
      }
      case 'sniff':
      case 'eat': {
        const up = a.kind === 'sniff' && a.rear ? smooth(window01(s, 0.1, 0.35)) * (1 - smooth(window01(s, a.dur - 0.3, a.dur - 0.05))) : 0;
        body.rotation.x = -0.75 * up + (a.kind === 'eat' ? 0.12 : 0);
        head.rotation.x = a.kind === 'eat' ? 0.35 + Math.max(0, Math.sin(t * 14)) * 0.12 : -0.2 + Math.sin(t * 9) * 0.05;
        head.rotation.y = a.kind === 'sniff' ? Math.sin(s * 3.1) * 0.45 : 0;
        poseMouse(a.from.x, groundAt(a.from.x, a.from.z), a.from.z, a.from.yaw);
        break;
      }
    }
  }

  function updateSquirrel(t) {
    const { a, s } = sqTl.at(t);
    const { body, head, paws, nut, tail, eyes } = sq.userData;
    const breathe = 1 + Math.sin(t * 4.2) * 0.015;
    body.scale.set(1, breathe, 1);
    setEyes(eyes, blink(t, 5));
    head.rotation.set(0, 0, 0);
    paws.rotation.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    nut.visible = a.kind === 'nibble';
    let tailSwing = 0.06;
    let tailLift = 0;
    let lift = 0;
    let x = a.from.x;
    let yaw = a.from.yaw;
    switch (a.kind) {
      case 'nibble':
        yaw = turn(a.from.yaw, a.view, window01(s, 0, 0.3));
        paws.rotation.x = -0.9 * smooth(window01(s, 0.1, 0.4));
        head.rotation.x = 0.18 + Math.sin(t * 11) * 0.06 * smooth(window01(s, 0.4, 0.6));
        break;
      case 'look': {
        yaw = turn(a.from.yaw, a.view, window01(s, 0, 0.2));
        let target = a.look;
        if (a.atMouse) target = clampAbs(Math.atan2(ms.position.x - x, ms.position.z - SQ.z) - yaw, 1.1);
        // pandangan berpindah cepat lalu diam (saccade), kadang dua kali
        head.rotation.y = s < a.dur / 2 ? target * easeOut(s / 0.12) : lerp(target, a.look2, easeOut((s - a.dur / 2) / 0.12));
        head.rotation.x = -0.1;
        tailLift = Math.max(0, Math.sin(s * 9)) * 0.25 * (s < 0.6 ? 1 : 0);
        break;
      }
      case 'alert': {
        yaw = turn(a.from.yaw, a.view, window01(s, 0, 0.2));
        const up = smooth(window01(s, 0, 0.25)) * (1 - smooth(window01(s, a.dur - 0.25, a.dur)));
        body.rotation.x = -0.25 * up;
        body.scale.y = breathe + 0.08 * up;
        head.rotation.y = Math.sin(s * 3) * 0.6;
        tailLift = Math.pow(Math.max(0, Math.sin(s * 7)), 4) * 0.5; // ekor dikibaskan: tanda waspada
        break;
      }
      case 'groom':
        yaw = turn(a.from.yaw, a.view, window01(s, 0, 0.3));
        paws.rotation.x = -1.2 + Math.sin(t * 13) * 0.25;
        head.rotation.x = 0.45 + Math.sin(t * 13) * 0.08;
        head.rotation.z = Math.sin(t * 6.5) * 0.15;
        break;
      case 'hop': {
        const tTurn = 0.22;
        yaw = turn(a.from.yaw, a.yaw, window01(s, 0, tTurn));
        const hs = (s - tTurn) / 0.21;
        if (hs > 0 && hs < a.n) {
          const k = Math.floor(hs), u = hs - k;
          x = lerp(a.from.x, a.to, (k + smooth(u)) / a.n);
          lift = Math.sin(u * Math.PI) * 0.075;
          body.rotation.x = Math.sin(u * Math.PI * 2) * 0.3 + 0.15;
          tailSwing = 0;
          tailLift = -Math.sin(u * Math.PI * 2 - 0.8) * 0.3; // ekor menyusul (follow-through)
        } else if (hs >= a.n) {
          x = a.to;
          const settle = window01(s - (tTurn + a.n * 0.21), 0, 0.2);
          body.rotation.x = Math.sin(settle * Math.PI) * -0.12;
        }
        break;
      }
    }
    tail.forEach((seg, i) => {
      seg.rotation.x = tailRest[i] + Math.sin(t * 1.6 - i * 0.7) * tailSwing + (i === 0 ? -tailLift : tailLift * 0.4);
      seg.rotation.z = Math.sin(t * 1.1 - i * 0.5) * 0.05;
    });
    poseSquirrel(x, lift, yaw);
  }

  /** Serangga hilang sejak lidah mengenainya, dan baru datang lagi ±2,8 dtk kemudian. */
  function flyEaten(t, i) {
    for (let j = i; j >= Math.max(0, i - 6); j--) {
      const a = frTl.acts[j];
      if (a.kind === 'catch' && t >= a.t0 + 0.38) return t < a.t0 + 0.38 + 2.8;
    }
    return false;
  }

  const mouth = new Vector3();
  function updateFrog(t) {
    const { a, s, i } = frTl.at(t);
    const { body, throat, eyes, legs } = fr.userData;
    const hx = (FR.min + FR.max) / 2;
    const hy = logSurfaceY(hx, FR.z) + 0.24;
    // serangga melayang tak menentu di sekitar katak
    fly.position.set(
      hx + Math.cos(t * 1.3) * 0.3 + Math.sin(t * 3.7) * 0.07,
      hy + Math.sin(t * 2.3) * 0.07 + Math.sin(t * 5.3) * 0.035,
      0.3 + Math.sin(t * 1.1) * 0.17 + Math.cos(t * 2.9) * 0.05,
    );
    flyWings.forEach((w, k) => { w.rotation.set(Math.PI / 2, 0, (k ? 1 : -1) * Math.sin(t * 90) * 0.6); });
    fly.visible = pop.frog > 0.5 && !flyEaten(t, i);

    body.rotation.set(0, 0, 0);
    body.scale.set(1, 1, 1);
    legs.forEach(l => l.rotation.set(0, 0, 0));
    eyes.forEach(e => { e.position.y = 0.098; });
    // napas: tenggorokan berdenyut tidak teratur
    const th = 0.6 + 0.3 * Math.max(0, Math.sin(t * 6.3)) * (0.6 + 0.4 * Math.sin(t * 0.7));
    throat.scale.set(1 + (th - 0.6) * 0.8, th, 0.8 + (th - 0.6) * 0.6);
    let closed = blink(t, 8);
    tongue.visible = false;
    let x = a.from.x, yaw = a.from.yaw, lift = 0;
    switch (a.kind) {
      case 'sit':
        yaw = turn(a.from.yaw, a.view, window01(s, 0, 0.6) * 0.5);
        break;
      case 'shuffle':
        yaw = turn(a.from.yaw, a.view, window01(s, 0, 0.5));
        legs.forEach((l, k) => { l.rotation.y = Math.sin(s * 18 + k * Math.PI) * 0.25 * (s < 0.5 ? 1 : 0); });
        break;
      case 'catch': {
        const aim = clampAbs(Math.atan2(fly.position.x - x, fly.position.z - FR.z), 1.4);
        yaw = turn(a.from.yaw, aim, window01(s, 0, 0.2));
        if (s > 0.2 && s < 0.42) {
          tongue.visible = true;
          fr.rotation.set(logTilt(x, FR.z) * 0.8, yaw, 0);
          mouth.set(0, 0.06, 0.1).multiplyScalar(SIZE).applyEuler(fr.rotation);
          mouth.x += x;
          mouth.y += logSurfaceY(x, FR.z);
          mouth.z += FR.z;
          tongue.position.copy(mouth);
          tongue.lookAt(fly.position);
          tongue.scale.set(1, 1, Math.max(0.001, mouth.distanceTo(fly.position) * Math.sin(((s - 0.2) / 0.22) * Math.PI)));
        }
        // menelan: katak menekan bola matanya ke bawah untuk mendorong makanan
        const gulp = smooth(window01(s, 0.45, 0.6)) * (1 - smooth(window01(s, 0.85, 1.05)));
        eyes.forEach(e => { e.position.y = 0.098 - 0.022 * gulp; });
        closed = Math.max(closed, gulp * 0.45);
        throat.scale.y += gulp * 0.25;
        break;
      }
      case 'hop': {
        yaw = turn(a.from.yaw, a.yaw, window01(s, 0, 0.12));
        const crouch = smooth(window01(s, 0.08, 0.18)) * (1 - window01(s, 0.18, 0.22));
        const air = window01(s, 0.2, 0.48);
        const land = window01(s, 0.48, 0.6);
        x = lerp(a.from.x, a.to, smooth(air));
        lift = Math.sin(air * Math.PI) * 0.11;
        body.scale.set(
          1 + crouch * 0.08 + Math.sin(land * Math.PI) * 0.1,
          1 - crouch * 0.15 + Math.sin(air * Math.PI) * 0.12 - Math.sin(land * Math.PI) * 0.12,
          1,
        );
        body.rotation.x = -Math.sin(air * Math.PI) * 0.35;
        const extend = air > 0 && air < 1 ? Math.sin(air * Math.PI) : 0;
        legs.forEach(l => { l.rotation.x = -1.1 * extend; });
        break;
      }
    }
    setEyes(eyes, closed);
    poseFrog(x, lift, yaw);
  }

  function updateWoodpecker(t) {
    const { a, s, p } = wpTl.at(t);
    const { body, head, wings, eyes } = wp.userData;
    body.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    wings.forEach(w => w.rotation.set(0, 0, 0));
    setEyes(eyes, blink(t, 13));
    let y = a.from.y, out = 0;
    switch (a.kind) {
      case 'drum': {
        // patukan cepat beruntun (±13 kali/dtk), kepala mengayun dari pangkal leher
        const peck = Math.max(0, Math.sin(s * 82)) ** 0.6;
        head.rotation.x = peck * 0.5;
        body.rotation.x = peck * 0.12;
        break;
      }
      case 'pause':
        head.rotation.z = a.tilt * smooth(window01(s, 0.05, 0.2));
        head.rotation.y = Math.sin(s * 1.7) * 0.4;
        break;
      case 'preen':
        head.rotation.set(-0.3, Math.sin(s * 5) * 0.9, 0.3);
        wings[0].rotation.z = Math.sin(s * 12) * 0.1;
        break;
      case 'hitch':
      case 'down': {
        // naik/turun dengan lompatan kecil, ekor sebagai penopang
        const n = 2;
        const hs = clamp01(p * 1.15) * n;
        const k = Math.min(n - 1, Math.floor(hs)), u = hs - k;
        y = lerp(a.from.y, a.to, (k + smooth(u)) / n);
        out = Math.sin(u * Math.PI) * 0.015;
        wings.forEach((w, j) => { w.rotation.z = (j ? -1 : 1) * Math.sin(u * Math.PI) * 0.35; });
        body.rotation.x = -Math.sin(u * Math.PI) * 0.15;
        break;
      }
    }
    poseWoodpecker(y, out);
  }

  restPose();
  return {
    list,
    shadows,
    parts: { tongue, fly, eyes: { squirrel: sq.userData.eyes, mouse: ms.userData.eyes, frog: fr.userData.eyes, woodpecker: wp.userData.eyes } },
    apply(state) {
      const r = state.residents ?? [];
      list.forEach((res, k) => {
        const v = state.habitatVisible ? (r[k] ?? 0) : 0;
        res.object.visible = v > 0.001;
        if (res.pop) res.object.scale.setScalar(Math.max(1e-4, backOut(v)) * SIZE);
        if (res.id in pop) pop[res.id] = v;
      });
      seedling.scale.setScalar(Math.max(1e-4, backOut(r[6] ?? 0) * 0.55));
      restPose(); // hasil apply tidak bergantung riwayat; update menambahkan gerak hidup
      fly.visible = pop.frog > 0.5;
    },
    /** Kegiatan sehari-hari berbasis waktu; diam saat reduced motion. */
    update(t) {
      if (still()) return;
      updateMouse(t);
      updateSquirrel(t);
      updateFrog(t);
      updateWoodpecker(t);
    },
  };
}
