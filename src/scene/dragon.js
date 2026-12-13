import {
  Bone, BufferGeometry, Color, DoubleSide, Euler, Float32BufferAttribute, Group, Matrix4, MeshStandardMaterial,
  Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3,
} from 'three';
import { mulberry32 } from '../core/scatter.js';
import { farFog } from './lowlands.js';

// Naga low-poly prosedural yang menjelajah langit Lingkar Waktu. Semua — kerangka, kulit, sayap, warna,
// gerak — dibangun dari satu genome ber-seed:
//   genome → kerangka → kulit bersisi (loft penampang) → bobot kulit → detail → warna → pose terbang.
// Gaya mengikuti dunia ini: bidang datar bersudut, warna per bidang, siluet tegas. Anatomi tetap hewan
// sungguhan: badan & kaki kucing besar/biawak, sayap kelelawar (jari panjang + selaput), kepala buaya.
// Sumbu istirahat: moncong ke +z, punggung ke +y, sayap kiri ke +x (rotasi tulang istirahat = identitas,
// jadi sudut pose langsung dibaca dalam sumbu dunia naga).

const sm = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
const frac = x => x - Math.floor(x);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const PALETTES = [
  // hutan, perunggu, batu tulis, musim gugur — senada dengan dunia, tidak neon
  { back: '#34502F', side: '#5A7C46', belly: '#D2C08C', plate: '#8E4B2E', membrane: '#56402F', horn: '#DCD2B8', eye: '#F2B33D' },
  { back: '#5E3F26', side: '#8C6A3C', belly: '#E2CB9C', plate: '#382619', membrane: '#4A3323', horn: '#E8DDC4', eye: '#7FD3C9' },
  { back: '#33424F', side: '#566A7C', belly: '#CBCDC2', plate: '#8C3430', membrane: '#2E3340', horn: '#E3DCC9', eye: '#F0C64A' },
  { back: '#6E2A20', side: '#9A482B', belly: '#E4C38D', plate: '#2E2420', membrane: '#55281F', horn: '#EEE3CB', eye: '#F5D35A' },
];

// Anak naga: hijau berlapis dengan duri magenta & selaput sayap ungu kemerahan.
const HATCHLING = { back: '#3B5A28', side: '#78A043', belly: '#C9C47A', plate: '#8E2F66', membrane: '#7A4566', horn: '#E4D9BC', eye: '#F2C84A' };

/**
 * Genome anak naga (generasi berikutnya, bab terakhir): kepala besar, leher & ekor pendek, tanduk masih
 * bonggol, duri sedikit, ±30% ukuran induk, dan sayap kecil yang mengepak lebih cepat.
 */
export function hatchlingGenome(seed = 3) {
  const r = mulberry32(seed * 4271 + 29);
  return {
    seed,
    torso: 2.6 + r() * 0.3,
    neck: 1.5 + r() * 0.3,
    tail: 3.2 + r() * 0.5,
    head: 1.55 + r() * 0.15,
    wingspan: 13 + r() * 1.5,
    bulk: 1.0 + r() * 0.1,
    horns: 2,
    hornCurl: 0.35 + r() * 0.1,
    plates: 12 + Math.floor(r() * 3),
    plateSize: 0.55 + r() * 0.15,
    palette: HATCHLING,
    flapHz: 1.15 + r() * 0.2,
    speed: 0, // terbang mengikuti induknya, bukan jalurnya sendiri
    dir: 1,
    phases: [r() * 6.3, r() * 6.3, r() * 6.3, r() * 6.3, r() * 6.3, r() * 6.3],
    scale: 0.24,
    frill: 0.4, // mahkota baru tumbuh: bonggol duri kecil
  };
}

/** Genome: semua proporsi & sifat dari seed (seed sama → naga sama). Satuan: kira-kira meter. */
export function dragonGenome(seed = 7) {
  const r = mulberry32(seed * 7919 + 13);
  return {
    seed,
    torso: 3.0 + r() * 0.5,
    neck: 2.3 + r() * 0.7,
    tail: 4.6 + r() * 0.9,
    head: 1.25 + r() * 0.25,
    wingspan: 16.5 + r() * 3,
    bulk: 0.9 + r() * 0.25,
    horns: r() < 0.5 ? 2 : 4,
    hornCurl: 0.6 + r() * 0.6,
    plates: 18 + Math.floor(r() * 8),
    plateSize: 0.8 + r() * 0.5,
    palette: Math.floor(r() * PALETTES.length),
    flapHz: 0.62 + r() * 0.2, // kepakan berat: di bawah 1 Hz
    speed: 7 + r() * 2,
    dir: r() < 0.5 ? 1 : -1,
    phases: [r() * 6.3, r() * 6.3, r() * 6.3, r() * 6.3, r() * 6.3, r() * 6.3],
    scale: 0.55,
    frill: 1, // mahkota & surai duri penuh
  };
}

/**
 * Siklus kepak (p = fase 0–1): `lift` 1 = sayap di atas, −1 = di bawah. Kepak turun cepat & lebar
 * (42% siklus), naik lebih lambat sambil sayap setengah terlipat (`fold`).
 */
const DOWN = 0.42;
export function wingStroke(p) {
  const q = frac(p);
  if (q < DOWN) return { lift: Math.cos(Math.PI * q / DOWN), fold: 0.05 };
  const u = (q - DOWN) / (1 - DOWN);
  return { lift: -Math.cos(Math.PI * u), fold: 0.05 + 0.95 * Math.sin(Math.PI * u) };
}
const liftAt = p => wingStroke(p).lift;

/**
 * Jalur terbang: lingkaran besar yang terus berubah (tumpukan gelombang lambat) di sekitar pulau,
 * tidak pernah memotong pulau utama; naik di atas pegunungan saat menjauh.
 */
export function flightPath(g, t, out) {
  const [a, b, c, d, e, f] = g.phases;
  const th = g.dir * (t * g.speed / 70) + 0.5 * Math.sin(0.027 * t + a);
  const r = 68 + 26 * Math.sin(0.041 * t + b) + 10 * Math.sin(0.097 * t + c);
  let y = -6 + 8 * Math.sin(0.053 * t + d) + 4 * Math.sin(0.121 * t + e + f);
  y += 10 * sm((r - 80) / 25); // di atas pegunungan, tidak menabraknya
  return out.set(Math.cos(th) * r, y, Math.sin(th) * r);
}

// ---------------------------------------------------------------- induk & anak

// Tempat-tempat anak di sekitar induknya, dalam ruang induk (x = sisi kiri, y = atas, z = depan), dikunjungi
// berurutan: kanan-belakang, bawah-belakang, menyelinap ke depan-bawah, sisi kiri, atas-belakang, kanan-bawah.
const STATIONS = [
  [-4.5, 0.8, -8], [0.5, -4.5, -6.5], [1.5, -5.5, 6.5], [5.5, 0.2, -4], [-1.5, 3.4, -8.5], [-6, -1.2, -3.5],
];
const DWELL = 9; // detik per tempat: ±6 s tinggal, ±3 s pindah
const SAFE = 5.6; // tidak pernah lebih dekat dari ini ke induk (sayapnya)

/**
 * Posisi anak relatif terhadap induk pada waktu T (deterministik & mulus, jadi scroll bolak-balik tetap
 * konsisten). `moving` 0–1: sedang berpindah tempat.
 */
export function companionPose(T, ph = 0) {
  const n = STATIONS.length;
  const x = T / DWELL + (ph / 6.283) * n;
  const fl = Math.floor(x);
  const i = ((fl % n) + n) % n;
  const w = sm((x - fl - 0.62) / 0.38);
  const a = STATIONS[i], b = STATIONS[(i + 1) % n];
  const px = a[0] + (b[0] - a[0]) * w + 0.6 * Math.sin(0.53 * T + ph);
  const py = a[1] + (b[1] - a[1]) * w + 0.5 * Math.sin(0.71 * T + 2 * ph);
  const pz = a[2] + (b[2] - a[2]) * w + 0.8 * Math.sin(0.37 * T + ph);
  // jarak aman yang mulus: d → √(d² + SAFE²), jadi saat berpindah ia melebar mengitari induk
  const d = Math.hypot(px, py, pz) || 1;
  const k = Math.sqrt(d * d + SAFE * SAFE) / d;
  return { x: px * k, y: py * k, z: pz * k, moving: 4 * w * (1 - w) };
}

/** Mulut 0–1: sesekali menguap/menggigit, dan panggilan berkala (±11 s) — sama untuk siapa pun yang mendengar. */
function mouthAt(g, T) {
  const bite = Math.pow(Math.max(0, Math.sin(0.21 * T + g.phases[2])), 12);
  return Math.max(bite, callAt(g, T));
}
function callAt(g, T) {
  return Math.exp(-(((frac(T / 11 + g.phases[4] / 6.283) - 0.5) / 0.025) ** 2));
}

// ---------------------------------------------------------------- bobot kulit

/** Rangkai bobot (≤4 tulang, dinormalkan) dari daftar [indeksTulang, bobot]. */
function norm4(list) {
  const m = new Map();
  for (const [b, w] of list) if (w > 1e-4) m.set(b, (m.get(b) ?? 0) + w);
  const top = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
  const s = top.reduce((a, x) => a + x[1], 0) || 1;
  while (top.length < 4) top.push([top[0]?.[0] ?? 0, 0]);
  return { i: top.map(x => x[0]), w: top.map(x => x[1] / s) };
}
const blend = (wa, wb, t) => norm4([...wa.i.map((b, k) => [b, wa.w[k] * (1 - t)]), ...wb.i.map((b, k) => [b, wb.w[k] * t])]);
const solo = b => norm4([[b, 1]]);

/**
 * Bobot sepanjang rantai: tiap tulang memiliki rentang [a, b] pada satu koordinat (z atau panjang busur),
 * batasnya dibaurkan halus selebar `h` supaya sendi menekuk tanpa melipat.
 */
function chainWeights(spans, x, h = 0.2) {
  const list = spans.map(({ bone, a, b }) => {
    const lo = a === -Infinity ? 1 : sm((x - a) / h + 0.5);
    const hi = b === Infinity ? 0 : sm((x - b) / h + 0.5);
    return [bone, lo * (1 - hi)];
  });
  return norm4(list);
}

// ---------------------------------------------------------------- penumpuk geometri

class Mesher {
  constructor() { this.pos = []; this.col = []; this.si = []; this.sw = []; }
  /** Satu segitiga; warna satu per bidang (gaya low-poly), bobot per titik. */
  tri(a, b, c, color) {
    for (const v of [a, b, c]) {
      this.pos.push(v.p[0], v.p[1], v.p[2]);
      this.col.push(color.r, color.g, color.b);
      this.si.push(...v.w.i);
      this.sw.push(...v.w.w);
    }
  }
  get count() { return this.pos.length / 3; }
}

const V = (p, w) => ({ p, w });
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Tabung bersisi sepanjang polyline. `ringAt(i)` → { c, t, rw, rh, shape? }, `weightAt(i, p)`, `colorAt(i, th)`.
 * Bingkai kanan (samping, normal, tangen) → urutan segitiga selalu menghadap keluar.
 */
function tube(m, n, sides, up, ringAt, weightAt, colorAt, { capStart = true, capEnd = true } = {}) {
  const rings = [];
  for (let i = 0; i < n; i++) {
    const { c, t, rw, rh, shape } = ringAt(i);
    let side = cross(up, t);
    if (len(side) < 1e-3) side = cross([1, 0, 0], t);
    side = nrm(side);
    const nn = cross(t, side);
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const th = (j / sides) * Math.PI * 2;
      let x = Math.cos(th) * rw, y = Math.sin(th) * rh;
      if (shape) [x, y] = shape(x, y, th);
      const p = add(c, add(mul(side, x), mul(nn, y)));
      ring.push(V(p, weightAt(i, p)));
    }
    rings.push(ring);
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const j2 = (j + 1) % sides;
      const a = rings[i][j], b = rings[i][j2], c = rings[i + 1][j2], d = rings[i + 1][j];
      const col = colorAt(i + 0.5, ((j + 0.5) / sides) * Math.PI * 2);
      m.tri(a, b, c, col);
      m.tri(a, c, d, colorAt(i + 0.5, ((j + 0.5) / sides) * Math.PI * 2, true));
    }
  }
  const cap = (ring, tip, start) => {
    for (let j = 0; j < sides; j++) {
      const a = ring[j], b = ring[(j + 1) % sides];
      const col = colorAt(start ? 0 : n - 1, ((j + 0.5) / sides) * Math.PI * 2);
      if (start) m.tri(b, a, tip, col); else m.tri(a, b, tip, col);
    }
  };
  if (capStart) {
    const r0 = ringAt(0);
    const p = sub(r0.c, mul(r0.t, Math.min(r0.rw, r0.rh) * 0.6));
    cap(rings[0], V(p, weightAt(0, p)), true);
  }
  if (capEnd) {
    const r1 = ringAt(n - 1);
    const p = add(r1.c, mul(r1.t, Math.min(r1.rw, r1.rh) * 0.6));
    cap(rings[n - 1], V(p, weightAt(n - 1, p)), false);
  }
}

/** Contoh titik merata sepanjang polyline (linear per ruas) dengan panjang busur & tangen. */
function samplePolyline(pts, perSeg) {
  const out = [];
  const arcs = [0];
  for (let k = 1; k < pts.length; k++) arcs.push(arcs[k - 1] + len(sub(pts[k], pts[k - 1])));
  for (let k = 0; k < pts.length - 1; k++) {
    for (let s = 0; s < perSeg; s++) {
      const u = s / perSeg;
      out.push({ c: lerp3(pts[k], pts[k + 1], u), arc: arcs[k] + u * (arcs[k + 1] - arcs[k]), seg: k, u });
    }
  }
  const L = pts.length - 1;
  out.push({ c: pts[L], arc: arcs[L], seg: L - 1, u: 1 });
  out.forEach((o, i) => {
    const a = out[Math.max(0, i - 1)].c, b = out[Math.min(out.length - 1, i + 1)].c;
    o.t = nrm(sub(b, a));
  });
  return { samples: out, arcs, total: arcs[L] };
}

// ---------------------------------------------------------------- pembangun naga

function buildDragon(g) {
  const rand = mulberry32(g.seed * 31 + 5);
  const src = typeof g.palette === 'object' ? g.palette : PALETTES[g.palette];
  const pal = Object.fromEntries(Object.entries(src).map(([k, v]) => [k, new Color(v)]));
  const tmp = new Color();
  const jitter = (base, amt = 0.07) => tmp.copy(base).multiplyScalar(1 + (rand() - 0.5) * 2 * amt).clone();

  // ---- kerangka
  const bones = [];
  const world = new Map(); // posisi istirahat dunia per tulang
  const bone = (name, parent, p) => {
    const b = new Bone();
    b.name = name;
    const pp = parent ? world.get(parent) : [0, 0, 0];
    b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
    if (parent) parent.add(b);
    world.set(b, p);
    bones.push(b);
    return b;
  };
  const idx = b => bones.indexOf(b);

  const T = g.torso, zHip = -T / 2, zChest = T / 2 + 0.4, zHead = zChest + g.neck, zNose = zHead + g.head;
  const zTail = zHip - g.tail;
  const root = bone('root', null, [0, 0, 0]);
  const spine1 = bone('spine1', root, [0, 0, T / 4]);
  const spine2 = bone('spine2', spine1, [0, 0, T / 2]);
  const NECK = 9, TAIL = 16;
  const neck = [];
  let parent = spine2;
  for (let k = 0; k < NECK; k++) {
    parent = bone(`neck${k}`, parent, [0, 0, zChest + (k / NECK) * g.neck]);
    neck.push(parent);
  }
  const head = bone('head', parent, [0, 0, zHead]);
  const jaw = bone('jaw', head, [0, -0.04, zHead + 0.12]);
  const lumbar = bone('lumbar', root, [0, 0, -T / 4]);
  const pelvis = bone('pelvis', lumbar, [0, 0, zHip]);
  const tail = [];
  parent = pelvis;
  for (let k = 0; k < TAIL; k++) {
    // ruas ekor makin pendek ke ujung, seperti biawak
    const f = 1 - Math.pow(1 - k / TAIL, 1.35);
    parent = bone(`tail${k}`, parent, [0, 0, zHip - 0.25 - f * (g.tail - 0.25)]);
    tail.push(parent);
  }

  // rentang kepemilikan sumbu badan (z) → bobot kulit badan
  const axial = [];
  axial.push({ bone: idx(root), a: -T / 4, b: T / 4 });
  axial.push({ bone: idx(spine1), a: T / 4, b: T / 2 });
  axial.push({ bone: idx(spine2), a: T / 2, b: zChest });
  neck.forEach((nb, k) => axial.push({ bone: idx(nb), a: zChest + (k / NECK) * g.neck, b: zChest + ((k + 1) / NECK) * g.neck }));
  axial.push({ bone: idx(head), a: zHead, b: Infinity });
  axial.push({ bone: idx(lumbar), a: zHip, b: -T / 4 });
  const tz = tail.map(b => world.get(b)[2]);
  axial.push({ bone: idx(pelvis), a: tz[0], b: zHip });
  tail.forEach((tb, k) => axial.push({ bone: idx(tb), a: k + 1 < TAIL ? tz[k + 1] : -Infinity, b: tz[k] }));
  const axialW = z => chainWeights(axial, z, 0.22);

  // ---- profil penampang badan: [z, setengah lebar, setengah tinggi, pusat y]
  const B = g.bulk;
  const keys = [
    [zTail, 0.02, 0.02, 0.02],
    [zHip - g.tail * 0.85, 0.08, 0.09, 0.02],
    [zHip - g.tail * 0.6, 0.17, 0.2, 0.02],
    [zHip - g.tail * 0.3, 0.3, 0.33, 0.02],
    [zHip - 0.25, 0.5, 0.55, 0.02],
    [zHip + 0.15, 0.62 * B, 0.64 * B, 0.03], // paha belakang
    [-0.3, 0.6 * B, 0.66 * B, -0.05], // pinggang & perut
    [T / 2 - 0.3, 0.75 * B, 0.8 * B, -0.07], // rongga dada
    [T / 2 + 0.12, 0.62 * B, 0.64 * B, 0.02], // bahu
    [zChest + 0.05, 0.42, 0.47, 0.06],
    [zChest + g.neck * 0.5, 0.27, 0.31, 0.05],
    [zHead - 0.08, 0.25, 0.27, 0.06],
    [zHead + 0.22, 0.37, 0.33, 0.08], // tengkorak & otot rahang
    [zHead + 0.5, 0.31, 0.27, 0.09], // alis
    [zHead + g.head * 0.72, 0.23, 0.17, 0.05], // moncong
    [zNose, 0.1, 0.07, 0.02],
  ];
  const profile = z => {
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1][0] < z) k++;
    const [z0, w0, h0, y0] = keys[k], [z1, w1, h1, y1] = keys[k + 1];
    const u = sm((z - z0) / (z1 - z0));
    return [w0 + (w1 - w0) * u, h0 + (h1 - h0) * u, y0 + (y1 - y0) * u];
  };

  const hide = new Mesher();
  const membrane = new Mesher();

  // warna kulit: gelap di punggung, pucat di perut (countershading), sisik perut melintang
  const skin = (z, th, stripe = true) => {
    const up = Math.sin(th);
    const c = new Color();
    if (up > 0) c.copy(pal.side).lerp(pal.back, sm(up * 1.3));
    else c.copy(pal.side).lerp(pal.belly, sm(-up * 1.6));
    if (stripe && up < -0.55 && z < zHead && z > zHip - g.tail * 0.8) {
      if (Math.floor(z / 0.24) % 2) c.multiplyScalar(1.08);
    }
    if (up > 0.9) c.multiplyScalar(0.88); // garis punggung
    // sisik: bidang-bidang berselang terang/gelap, rapat seperti sisik reptil
    if (up > -0.55) c.multiplyScalar((Math.floor(z / 0.16) + Math.floor((th + 7) / 0.42)) & 1 ? 0.93 : 1.05);
    return jitter(c, 0.06);
  };

  // ---- badan: satu kulit dari ujung ekor sampai moncong
  const SIDES = 14;
  const zs = [];
  for (let z = zTail; z < zNose; z += 0.115) zs.push(z);
  zs.push(zNose);
  tube(hide, zs.length, SIDES, [0, 1, 0],
    i => {
      const z = zs[i];
      const [w, h, yc] = profile(z);
      return {
        c: [0, yc, z], t: [0, 0, 1], rw: w, rh: h,
        shape: (x, y, th) => {
          const up = Math.sin(th);
          // punggung sedikit berlunas, perut lebih rata
          if (up > 0) y += h * 0.14 * Math.pow(up, 8);
          else y *= 0.9;
          // tulang belikat & pinggul menonjol sebagai bidang
          const shoulder = Math.exp(-(((z - (T / 2 - 0.05)) / 0.35) ** 2)), haunch = Math.exp(-(((z - (zHip + 0.1)) / 0.4) ** 2));
          if (up > 0.2 && up < 0.95) x *= 1 + 0.1 * (shoulder + haunch);
          // rahang atas: pipi lebih lebar di bawah mata
          return [x, y];
        },
      };
    },
    (i, p) => axialW(p[2]),
    (i, th) => skin(zs[Math.min(zs.length - 1, Math.floor(i))], th),
  );

  // ---- rahang bawah
  const jw = [0, -0.06, zHead + 0.12], chin = [0, -0.2, zNose - 0.06];
  {
    const N = 9;
    tube(hide, N, 8, [0, 1, 0],
      i => {
        const u = i / (N - 1);
        return { c: lerp3(jw, chin, u), t: nrm(sub(chin, jw)), rw: 0.27 * (1 - u) + 0.07 * u, rh: 0.11 * (1 - u) + 0.04 * u };
      },
      i => (i < 1 ? blend(solo(idx(head)), solo(idx(jaw)), 0.6) : solo(idx(jaw))),
      (i, th) => skin(zHead, th - 0.3, false),
    );
  }

  // ---- kaki: tulang paha/lengan, lutut/siku, pergelangan, telapak, jari
  const legs = [];
  const legDefs = [
    // depan: menempel di dada; belakang: paha tebal di pinggul
    { key: 'F', host: spine2, z: T / 2 - 0.05, joints: (s) => [[s * 0.3, 0.05, T / 2 - 0.1], [s * 0.6, -0.36, T / 2 - 0.05], [s * 0.68, -1.0, T / 2 - 0.36], [s * 0.66, -1.48, T / 2 - 0.02], [s * 0.66, -1.6, T / 2 + 0.2]], radii: [[0.34, 0.4], [0.23, 0.27], [0.13, 0.14], [0.09, 0.1], [0.12, 0.06]] },
    { key: 'H', host: pelvis, z: zHip, joints: (s) => [[s * 0.3, 0.05, zHip + 0.05], [s * 0.64, -0.3, zHip], [s * 0.74, -0.86, zHip + 0.45], [s * 0.72, -1.4, zHip - 0.06], [s * 0.72, -1.6, zHip + 0.22]], radii: [[0.4, 0.46], [0.3, 0.34], [0.15, 0.16], [0.1, 0.11], [0.13, 0.06]] },
  ];
  for (const def of legDefs) {
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const J = def.joints(s);
      const name = `leg${def.key}${side}`;
      const hip = bone(`${name}_hip`, def.host, J[0]);
      const upper = bone(`${name}_upper`, hip, J[1]);
      const lower = bone(`${name}_lower`, upper, J[2]);
      const foot = bone(`${name}_foot`, lower, J[3]);
      const toe = bone(`${name}_toe`, foot, J[4]);
      legs.push({ key: def.key, side: s, hip, upper, lower, foot, toe });
      const { samples, arcs } = samplePolyline(J, 4);
      const spans = [
        { bone: idx(def.host), a: -Infinity, b: arcs[0] + 0.12 },
        { bone: idx(hip), a: arcs[0] + 0.12, b: arcs[1] },
        { bone: idx(upper), a: arcs[1], b: arcs[2] },
        { bone: idx(lower), a: arcs[2], b: arcs[3] },
        { bone: idx(foot), a: arcs[3], b: arcs[4] },
        { bone: idx(toe), a: arcs[4], b: Infinity },
      ];
      tube(hide, samples.length, 8, [0, 0, 1],
        i => {
          const { c, t, seg, u } = samples[i];
          const r0 = def.radii[seg], r1 = def.radii[Math.min(def.radii.length - 1, seg + 1)];
          return { c, t, rw: (r0[0] + (r1[0] - r0[0]) * u) * B, rh: (r0[1] + (r1[1] - r0[1]) * u) * B };
        },
        i => chainWeights(spans, samples[i].arc, 0.14),
        (i, th) => skin(def.z, s * (Math.PI / 2 - th), false), // sisi luar gelap, sisi dalam pucat
        { capStart: false },
      );
      // jari kaki dengan cakar
      const base = J[4];
      const toes = def.key === 'H' ? [[-0.12, 0.3], [0, 0.36], [0.12, 0.3], [0, -0.22]] : [[-0.1, 0.28], [0, 0.32], [0.1, 0.28]];
      for (const [dx, l] of toes) {
        const a = [base[0] + dx * s, base[1] - 0.02, base[2] + (l > 0 ? 0.02 : -0.04)];
        const b = add(a, [dx * s * 0.6, -0.04, l]);
        const w = solo(idx(toe));
        tube(hide, 3, 4, [0, 1, 0],
          i => ({ c: lerp3(a, b, i / 2), t: nrm(sub(b, a)), rw: 0.05 * (1 - i / 3), rh: 0.04 * (1 - i / 3) }),
          () => w, (i, th) => skin(def.z, th, false), { capStart: false, capEnd: false });
        const tip = add(b, [0, -0.09, Math.sign(l) * 0.1]);
        claw(hide, b, tip, 0.04, w, pal.horn);
      }
    }
  }

  // ---- sayap kelelawar: humerus, lengan bawah, pergelangan, ibu jari bercakar, 4 jari panjang
  const S = g.wingspan / 18;
  const wings = [];
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const sh = [s * 0.4, 0.42, T / 2 - 0.05];
    const el = [s * (0.4 + 1.6 * S), 0.6, T / 2 - 0.75];
    const wr = [s * (0.4 + 3.8 * S), 0.72, T / 2 - 0.1];
    const humerus = bone(`wing${side}_humerus`, spine2, sh);
    const forearm = bone(`wing${side}_forearm`, humerus, el);
    const wrist = bone(`wing${side}_wrist`, forearm, wr);
    const thumb = bone(`wing${side}_thumb`, wrist, wr);
    const tips = [[4.6, 0.1, -1.0], [3.6, -0.1, -2.9], [2.2, -0.25, -4.1], [0.5, -0.35, -3.9]];
    const fingers = tips.map((tp, f) => {
      const tip = add(wr, [s * tp[0] * S, tp[1], tp[2] * S]);
      const back = nrm(cross([0, 1, 0], sub(tip, wr))); // ke belakang tegak lurus jari
      const pt = u => add(lerp3(wr, tip, u), mul(back, -s * 0.22 * S * Math.sin(Math.PI * u)));
      const fr = [0, 0.4, 0.72, 1];
      const joints = fr.map(pt);
      const fb = [0, 1, 2].map(k => bone(`wing${side}_finger${f + 1}_${k}`, k ? null : wrist, joints[k]));
      // tulang jari berantai (parent diatur setelah posisi dunia diketahui)
      fb[1].removeFromParent(); fb[0].add(fb[1]);
      fb[1].position.set(...sub(joints[1], joints[0]));
      fb[2].removeFromParent(); fb[1].add(fb[2]);
      fb[2].position.set(...sub(joints[2], joints[1]));
      const spans = [
        { bone: idx(fb[0]), a: -Infinity, b: 0.4 },
        { bone: idx(fb[1]), a: 0.4, b: 0.72 },
        { bone: idx(fb[2]), a: 0.72, b: Infinity },
      ];
      return { pt, bones: fb, w: u => chainWeights(spans, u, 0.12), tip };
    });
    wings.push({ s, humerus, forearm, wrist, thumb, fingers });

    // tepi depan yang tebal: bahu → siku → pergelangan
    const arm = samplePolyline([sh, el, wr], 6);
    const armSpans = [
      { bone: idx(spine2), a: -Infinity, b: 0.15 },
      { bone: idx(humerus), a: 0.15, b: arm.arcs[1] },
      { bone: idx(forearm), a: arm.arcs[1], b: arm.arcs[2] },
      { bone: idx(wrist), a: arm.arcs[2], b: Infinity },
    ];
    const armW = x => chainWeights(armSpans, x, 0.2);
    tube(hide, arm.samples.length, 7, [0, 0, 1],
      i => {
        const { c, t, arc } = arm.samples[i];
        const u = arc / arm.total;
        return { c, t, rw: 0.2 - 0.1 * u, rh: 0.17 - 0.08 * u };
      },
      i => armW(arm.samples[i].arc),
      (i, th) => skin(T / 2, th, false),
      { capStart: false },
    );
    // jari-jari: tulang tipis
    fingers.forEach((fg, f) => {
      const N = 10;
      tube(hide, N, 5, [0, 1, 0],
        i => {
          const u = i / (N - 1);
          const c = fg.pt(u), t = nrm(sub(fg.pt(Math.min(1, u + 0.05)), fg.pt(Math.max(0, u - 0.05))));
          const r = (f === 0 ? 0.09 : 0.065) * (1 - u) + 0.02 * u;
          return { c, t, rw: r, rh: r };
        },
        i => fg.w(i / (N - 1)),
        (i, th) => jitter(tmp.copy(pal.side).lerp(pal.back, 0.5 + 0.3 * Math.sin(th)), 0.05),
        { capStart: false },
      );
    });
    // ibu jari bercakar
    claw(hide, wr, add(wr, [s * 0.18, 0.06, 0.38]), 0.06, solo(idx(thumb)), pal.horn);

    // ---- selaput: antarjari, lalu dari jari terakhir ke sisi badan, plus selaput depan lengan
    const memColor = (u, v, edge) => {
      const c = tmp.copy(pal.membrane);
      // urat lebih terang memancar dari pergelangan
      if (Math.abs(frac(v * 3 + 0.5) - 0.5) < 0.05) c.lerp(pal.side, 0.35);
      if (edge) c.multiplyScalar(0.85);
      return jitter(c, 0.05);
    };
    const panel = (A, B, wA, wB, U, VN, scallop, sag, edgeV = 1) => {
      const grid = [];
      for (let i = 0; i <= U; i++) {
        const row = [];
        for (let j = 0; j <= VN; j++) {
          const v = j / VN;
          const u = Math.max(0.03, i / U) * (1 - scallop * Math.sin(Math.PI * v) * (i / U) ** 3);
          const pa = A(u), pb = B(u);
          // selaput melengkung ke bawah (beban udara) di tengah panel
          const p = add(lerp3(pa, pb, v), [0, -sag * Math.sin(Math.PI * v) * Math.sin(Math.PI * Math.min(1, u)), 0]);
          row.push(V(p, blend(wA(u, p), wB(u, p), v)));
        }
        grid.push(row);
      }
      for (let i = 0; i < U; i++) {
        for (let j = 0; j < VN; j++) {
          const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
          const col = memColor(i / U, (j + 0.5) / VN, j === 0 || j === VN - 1 || i === U - 1);
          // urutan: sisi atas menghadap ke atas (s = +1); sisi kanan dicerminkan
          if (s > 0) { membrane.tri(a, c, b, col); membrane.tri(a, d, c, col); } else { membrane.tri(a, b, c, col); membrane.tri(a, c, d, col); }
        }
      }
      void edgeV;
    };
    for (let f = 0; f < 3; f++) {
      const A = fingers[f], Bf = fingers[f + 1];
      panel(A.pt, Bf.pt, u => A.w(u), u => Bf.w(u), 10, 6, 0.16, 0.12 * S);
    }
    // plagiopatagium: lengan (pergelangan → bahu) ke tepi belakang (ujung jari 4 → pinggul)
    const hipA = [s * 0.55, 0.12, zHip - 0.1];
    const f4 = fingers[3];
    const armPt = u => {
      const x = u * arm.total;
      const k = x < arm.arcs[1] ? 0 : 1;
      const pts = [sh, el, wr];
      const lu = (x - arm.arcs[k]) / (arm.arcs[k + 1] - arm.arcs[k]);
      return lerp3(pts[k], pts[k + 1], lu);
    };
    const armFromWrist = u => armPt(1 - u);
    const trail = u => {
      const p = lerp3(f4.tip, hipA, u);
      return lerp3(p, armFromWrist(u), 0.22 * Math.sin(Math.PI * u)); // tepi belakang bergelombang ke dalam
    };
    panel(armFromWrist, trail,
      u => armW((1 - u) * arm.total),
      u => blend(f4.w(1), axialW(hipA[2]), sm(u * 1.3)),
      12, 7, 0, 0.18 * S);
    // propatagium: selaput kecil di depan lengan (bahu → pergelangan)
    const chord = u => add(lerp3(sh, wr, u), [0, 0, 0.12]);
    panel(u => armPt(u), chord, u => armW(u * arm.total), u => armW(u * arm.total), 8, 2, 0, 0.02);
  }

  // ---- kepala: mata (berkedip lewat tulang mata), tanduk, duri alis, gigi
  const eyes = [];
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const ez = zHead + 0.42;
    const [w, , yc] = profile(ez);
    const c = [s * (w - 0.04), yc + 0.12, ez];
    const eb = bone(`eye${side}`, head, c);
    eyes.push(eb);
    const we = solo(idx(eb));
    ball(hide, c, 0.085, we, pal.eye);
    // pupil celah gelap & satu kilau
    const out = [c[0] + s * 0.08, c[1], c[2] + 0.02];
    sliver(hide, out, [0, 0.07, 0], [0, 0, 0.018], [s * 0.012, 0, 0], we, new Color('#18120E'));
    sliver(hide, add(out, [s * 0.003, 0.035, 0.03]), [0, 0.012, 0], [0, 0, 0.012], [s * 0.01, 0, 0], we, new Color('#FFF8E6'));
  }
  const wh = solo(idx(head));
  for (let k = 0; k < g.horns / 2; k++) {
    for (const s of [1, -1]) {
      const big = k === 0;
      const z0 = zHead + (big ? 0.28 : 0.12);
      const [w, h, yc] = profile(z0);
      const base = [s * w * (big ? 0.55 : 0.95), yc + h * (big ? 0.85 : 0.35), z0];
      const L = (big ? 1.0 : 0.55) * g.hornCurl;
      const pts = [base, add(base, [s * 0.08, 0.22 * L, -0.3 * L]), add(base, [s * 0.16 * L, 0.26 * L, -0.85 * L]), add(base, [s * 0.18 * L, 0.12 * L, -1.15 * L])];
      const { samples, total } = samplePolyline(pts, 3);
      tube(hide, samples.length, 5, [0, 1, 0],
        i => {
          const u = samples[i].arc / total;
          const r = (big ? 0.09 : 0.06) * (1 - u) + 0.006;
          return { c: samples[i].c, t: samples[i].t, rw: r, rh: r };
        },
        () => wh,
        (i, th) => jitter(tmp.copy(pal.horn).multiplyScalar(0.75 + 0.3 * (i / samples.length)) , 0.05), // gelap di pangkal
        { capStart: false },
      );
    }
  }
  for (const s of [1, -1]) {
    const z0 = zHead + 0.5;
    const [w, h, yc] = profile(z0);
    claw(hide, [s * w * 0.7, yc + h * 0.85, z0], [s * w * 0.95, yc + h * 1.15, z0 - 0.22], 0.04, wh, pal.horn);
    // gigi atas & bawah: tampak saat mulut terbuka
    for (let k = 0; k < 6; k++) {
      const z = zHead + 0.45 + k * (g.head - 0.6) / 6;
      const [ww, hh, yy] = profile(z);
      const p = [s * ww * 0.8, yy - hh * 0.75, z];
      claw(hide, p, add(p, [0, -0.08, 0.01]), 0.022, wh, new Color('#F1EADB'));
      if (k < 5) {
        const u = (z - jw[2]) / (chin[2] - jw[2]);
        const q = add(lerp3(jw, chin, u), [s * (0.2 * (1 - u) + 0.05), 0.05, 0]);
        claw(hide, q, add(q, [0, 0.07, 0.01]), 0.02, solo(idx(jaw)), new Color('#F1EADB'));
      }
    }
  }

  // ---- mahkota, pipi, alis & surai: duri-duri yang membingkai kepala dan leher
  const feats = { crown: 0, cheek: 0, brow: 0, mane: 0, crownSize: 0 };
  const Fr = g.frill ?? 1;
  // sewarna kulit punggung, bersemu warna duri: terbaca sebagai sisik yang memanjang, bukan tulang
  const quillCol = k => jitter(tmp.copy(pal.back).lerp(pal.plate, 0.3 + 0.2 * (k % 2)).multiplyScalar(0.95), 0.08);
  // mahkota: dua lapis duri dari tepi belakang tengkorak, menyebar ke belakang & keluar seperti kipas
  for (const [row, zc, n, len0] of [[0, zHead + 0.08, 5, 0.85], [1, zHead + 0.22, 4, 0.55]]) {
    const [w, h, yc] = profile(zc);
    for (const s of [1, -1]) {
      for (let k = 0; k < n; k++) {
        const phi = -0.35 + (k + (row ? 0.5 : 0)) / n * (Math.PI / 2 + 0.25); // dari sisi bawah sampai puncak
        const base = [s * w * Math.cos(phi) * 0.92, yc + h * Math.sin(phi) * 0.92, zc];
        const L = Fr * len0 * (0.55 + 0.45 * Math.sin(phi + 0.6)) * (0.9 + 0.2 * rand());
        const dir = nrm([s * Math.cos(phi) * 1.1, Math.sin(phi) * 0.7 + 0.2, -1]);
        claw(hide, base, add(base, mul(dir, L)), 0.09 * Math.max(0.6, Fr), wh, quillCol(k + row));
        feats.crown++;
        feats.crownSize = Math.max(feats.crownSize, L);
      }
    }
  }
  const [cw, ch, cy] = profile(zHead + 0.08);
  claw(hide, [0, cy + ch * 0.95, zHead + 0.12], [0, cy + ch + 0.45 * Fr, zHead - 0.55 * Fr], 0.09, wh, quillCol(0));
  feats.crown++;
  void cw;
  for (const s of [1, -1]) {
    // pipi & rahang: deret duri pendek menyapu ke belakang-luar; yang di depan ikut rahang
    for (let k = 0; k < 6; k++) {
      const z = zHead + 0.62 - k * 0.13;
      const [w, h, yc] = profile(z);
      const base = [s * w * 0.92, yc - h * 0.45, z];
      const L = (0.16 + 0.05 * k) * Math.max(0.5, Fr);
      const tip = add(base, mul(nrm([s * 0.7, -0.2, -1]), L));
      claw(hide, base, tip, 0.05, z > zHead + 0.2 ? solo(idx(jaw)) : wh, quillCol(k));
      feats.cheek++;
    }
    // alis: tiga duri kecil di atas mata
    for (let k = 0; k < 3; k++) {
      const z = zHead + 0.5 - k * 0.1;
      const [w, h, yc] = profile(z);
      const base = [s * (w - 0.08), yc + h * 0.88, z];
      claw(hide, base, add(base, mul(nrm([s * 0.35, 0.55, -0.8]), (0.12 + 0.04 * k) * Math.max(0.6, Fr))), 0.04, wh, quillCol(k + 1));
      feats.brow++;
    }
  }
  // surai: deret duri rapat di atas leher (besar dekat kepala), plus dua deret kecil di sisi leher
  const zm0 = zHead - 0.12, zm1 = zChest + g.neck * 0.5;
  const MANE = 12;
  for (let k = 0; k < MANE; k++) {
    const f = k / (MANE - 1);
    const z = zm0 + (zm1 - zm0) * f;
    const [w, h, yc] = profile(z);
    const wz = axialW(z);
    const H = Fr * (0.5 - 0.25 * f) * (0.9 + 0.2 * rand());
    const top = [0, yc + h * 0.98, z];
    claw(hide, top, add(top, [0, H, -H * 0.85]), 0.08, wz, quillCol(k));
    feats.mane++;
    if (k % 2 === 0) {
      for (const s of [1, -1]) {
        const a = 0.85;
        const b = [s * w * Math.sin(a), yc + h * Math.cos(a), z];
        claw(hide, b, add(b, mul(nrm([s * 0.6, 0.35, -0.9]), H * 0.5)), 0.05, wz, quillCol(k + 1));
        feats.mane++;
      }
    }
  }

  // ---- lempeng & duri punggung: dari tengah leher sampai dua pertiga ekor, membesar di bahu & pinggul
  const z0 = zChest + g.neck * 0.55, z1 = zHip - g.tail * 0.7;
  for (let k = 0; k < g.plates; k++) {
    const f = k / (g.plates - 1);
    const z = z0 + (z1 - z0) * f;
    const [, h, yc] = profile(z);
    const big = 0.45 + 0.55 * Math.max(Math.exp(-(((z - T / 2) / 1.1) ** 2)), Math.exp(-(((z - zHip) / 1.3) ** 2)), 0.35);
    const H = 0.34 * big * g.plateSize, L = 0.3 * big * g.plateSize + 0.08, t = 0.04 + 0.03 * big;
    const y = yc + h * 1.1 - 0.03;
    const w = axialW(z);
    const F = V([0, y, z + L / 2], w), Bk = V([0, y, z - L / 2], w), A = V([0, y + H, z - L * 0.35], w);
    const Lm = V([t, y, z], w), Rm = V([-t, y, z], w);
    const col = jitter(pal.plate, 0.08);
    hide.tri(F, Lm, A, col); hide.tri(Lm, Bk, A, col.clone().multiplyScalar(0.9));
    hide.tri(Bk, Rm, A, col); hide.tri(Rm, F, A, col.clone().multiplyScalar(0.9));
  }

  return { bones, hide, membrane, root, spine1, spine2, neck, head, jaw, eyes, lumbar, pelvis, tail, legs, wings, feats };
}

/** Cakar/gigi/taji: kerucut 4 sisi dari `a` ke ujung `b`. */
function claw(m, a, b, r, w, color) {
  const t = nrm(sub(b, a));
  let side = cross([0, 1, 0], t);
  if (len(side) < 1e-3) side = [1, 0, 0];
  side = nrm(side);
  const n = cross(t, side);
  const ring = [0, 1, 2, 3].map(j => {
    const th = (j / 4) * Math.PI * 2 + Math.PI / 4;
    return V(add(a, add(mul(side, Math.cos(th) * r), mul(n, Math.sin(th) * r))), w);
  });
  const tip = V(b, w);
  for (let j = 0; j < 4; j++) m.tri(ring[j], ring[(j + 1) % 4], tip, color.clone().multiplyScalar(0.9 + 0.1 * (j % 2)));
}

/** Bola bersisi (oktahedron terbagi sekali) untuk mata. */
function ball(m, c, r, w, color) {
  const P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const F = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
  for (const [a, b, d] of F) {
    const pa = P[a], pb = P[b], pd = P[d];
    const ab = nrm(add(pa, pb)), bd = nrm(add(pb, pd)), da = nrm(add(pd, pa));
    const at = q => V(add(c, mul(q, r)), w);
    for (const [x, y, z] of [[pa, ab, da], [ab, pb, bd], [da, bd, pd], [ab, bd, da]]) {
      m.tri(at(x), at(y), at(z), color.clone().multiplyScalar(0.92 + 0.16 * Math.max(0, y[1])));
    }
  }
}

/** Keping pipih (pupil, kilau): kotak tipis berpusat di `c`. */
function sliver(m, c, ay, az, ax, w, color) {
  const corners = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    corners.push(V(add(c, add(mul(ax, sx), add(mul(ay, sy), mul(az, sz)))), w));
  }
  const q = (a, b, d, e) => { m.tri(corners[a], corners[b], corners[d], color); m.tri(corners[a], corners[d], corners[e], color); };
  q(0, 1, 3, 2); q(4, 6, 7, 5); q(0, 4, 5, 1); q(2, 3, 7, 6); q(0, 2, 6, 4); q(1, 5, 7, 3);
}

// ---------------------------------------------------------------- naga di adegan

const SHOWN = new Set(['tumbuh', 'semi', 'panas', 'gugur', 'rumah']);

/**
 * `genome`: ganti genome ber-seed (mis. hatchlingGenome). `shownIn`: bab tempat naga ini terbang.
 * `follow`: naga lain yang dibuntuti, sedikit di belakang & ke samping, alih-alih jalurnya sendiri.
 */
export function createDragon(parent, { seed = 7, reducedMotion = false, genome: given, shownIn, follow } = {}) {
  const genome = given ?? dragonGenome(seed);
  const shown = shownIn ? new Set(shownIn) : SHOWN;
  const d = buildDragon(genome);

  // satu geometri, dua kelompok material: kulit (bersisi, buram) & selaput sayap (dua sisi, tembus cahaya)
  const nHide = d.hide.count;
  const pos = [...d.hide.pos, ...d.membrane.pos];
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute([...d.hide.col, ...d.membrane.col], 3));
  geo.setAttribute('skinIndex', new Uint16BufferAttribute([...d.hide.si, ...d.membrane.si], 4));
  geo.setAttribute('skinWeight', new Float32BufferAttribute([...d.hide.sw, ...d.membrane.sw], 4));
  geo.addGroup(0, nHide, 0);
  geo.addGroup(nHide, d.membrane.count, 1);
  geo.computeVertexNormals();

  // kabut jauh seperti pulau-pulau lain: makin jauh makin menjadi siluet
  const hideMat = farFog(new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0, fog: true }), 0.26, 0.72, 0.12);
  const memMat = farFog(new MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0, fog: true, side: DoubleSide,
    transparent: true, opacity: 0.94, emissive: new Color('#3A1A10'), emissiveIntensity: 0.35,
  }), 0.26, 0.72, 0.12);

  const mesh = new SkinnedMesh(geo, [hideMat, memMat]);
  mesh.name = 'Dragon';
  mesh.add(d.root);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(d.bones));
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius *= 1.3; // ruang untuk kepakan

  const group = new Group();
  group.name = 'DragonFlight';
  group.add(mesh);
  group.scale.setScalar(genome.scale);
  group.visible = false;
  parent.add(group);

  // ---- keadaan simulasi (tanpa alokasi per frame)
  const P = new Vector3(), P0 = new Vector3(), P1 = new Vector3(), vel = new Vector3(), acc = new Vector3();
  const fwd = new Vector3(), upv = new Vector3(), right = new Vector3(), basis = new Matrix4(), qT = new Quaternion();
  const eul = new Euler(0, 0, 0, 'YZX');
  let show = 0, vis = 0, flap = 0.7, phase = 0, started = false;
  const tailState = d.tail.map(() => ({ yaw: 0, vy: 0, pitch: 0, vp: 0 }));
  const [ph0, ph1, , ph3] = genome.phases;
  const H = 0.25;

  const setRot = (b, x, y, z) => { eul.set(x, y, z); b.quaternion.setFromEuler(eul); };

  // Jalur: milik sendiri, atau berkeliling di sekitar induk (companionPose) dalam ruang terbang induk.
  const ahead = new Vector3(), side = new Vector3(), behindP = new Vector3(), Y = new Vector3(0, 1, 0);
  const pathAt = follow
    ? (T, out) => {
      const g = follow.genome;
      flightPath(g, T + 0.2, ahead);
      flightPath(g, T - 0.2, behindP);
      flightPath(g, T, out);
      ahead.sub(behindP).normalize();
      side.crossVectors(Y, ahead).normalize(); // sumbu +x induk (sisi kiri)
      const c = companionPose(T, ph0);
      return out.addScaledVector(side, c.x).addScaledVector(Y, c.y).addScaledVector(ahead, c.z);
    }
    : (T, out) => flightPath(genome, T, out);

  // Interaksi: induk sesekali menoleh memeriksa anaknya; anak selalu mengawasi induknya.
  let watched = null;
  const motion = { look: 0, watch: 0, flap: 0.7, jaw: 0, moving: 0 };
  const rel = new Vector3(), inv = new Quaternion();
  /** Sudut toleh (rad, dalam ruang naga ini) ke arah naga lain, dibatasi seberapa jauh leher bisa menoleh. */
  const yawTo = (other, max) => {
    rel.subVectors(other.group.position, group.position).applyQuaternion(inv.copy(group.quaternion).invert());
    return clamp(Math.atan2(rel.x, rel.z), -max, max);
  };

  /** Pose sayap: kepak di bahu, lipat di siku & pergelangan, ujung jari tertinggal (lengkung selaput). */
  const poseWing = (w, A, p, T) => {
    const s = w.s;
    const st = wingStroke(p + s * 0.008);
    const glide = 1 - A;
    const flapAng = A * (0.12 + 0.78 * st.lift) + glide * (0.13 + 0.03 * Math.sin(0.9 * T + s));
    const fold = A * st.fold;
    setRot(w.humerus, -0.05 + A * 0.12 * st.lift, s * (0.06 + fold * 0.38), s * flapAng);
    const lag1 = A * 0.35 * (liftAt(p - 0.05) - st.lift);
    setRot(w.forearm, 0, s * (0.08 + fold * 0.85), s * lag1);
    const lag2 = A * 0.3 * (liftAt(p - 0.1) - liftAt(p - 0.05));
    setRot(w.wrist, 0, s * (0.04 + fold * 0.55), s * lag2);
    const tipLag = A * 0.28 * (liftAt(p - 0.15) - liftAt(p - 0.1));
    w.fingers.forEach((f, k) => {
      setRot(f.bones[0], 0, s * fold * 0.22 * k, glide * 0.02 * Math.sin(1.3 * T + k + s));
      setRot(f.bones[1], 0, 0, s * (tipLag + glide * 0.03 * Math.sin(1.1 * T + k)));
      setRot(f.bones[2], 0, 0, s * tipLag * 1.3);
    });
  };

  const springStep = (st, key, vkey, target, w, dt) => {
    st[vkey] += (w * w * (target - st[key]) - 2 * w * st[vkey]) * dt;
    st[key] += st[vkey] * dt;
  };

  return {
    group, mesh, genome, skeleton: mesh.skeleton, motion, features: d.feats,
    /** Induk: awasi naga ini (biasanya anaknya). */
    watch(other) { watched = other; },
    apply(state) {
      show = shown.has(state.chapter.id) ? 1 : 0;
    },
    update(dtIn, t) {
      const dt = Math.min(0.05, Math.max(0, dtIn));
      vis += (show - vis) * (1 - Math.exp(-dt * 1.5));
      if (show && vis > 0.999) vis = 1;
      if (!show && vis < 0.01) vis = 0;
      group.visible = vis > 0.01;
      hideMat.opacity = vis;
      hideMat.transparent = vis < 0.999;
      memMat.opacity = 0.94 * vis;
      if (!group.visible) return;

      const T = reducedMotion ? t * 0.5 : t;
      pathAt(T, P);
      pathAt(T + H, P1);
      pathAt(T - H, P0);
      vel.subVectors(P1, P0).divideScalar(2 * H);
      acc.copy(P1).add(P0).addScaledVector(P, -2).divideScalar(H * H);
      fwd.copy(vel).normalize();
      // laju belok (rad/s) dari kecepatan & percepatan mendatar: dψ/dt untuk ψ = atan2(vx, vz)
      const turn = (vel.z * acc.x - vel.x * acc.z) / Math.max(1e-3, vel.x * vel.x + vel.z * vel.z);
      // miring masuk ke tikungan: "atas" condong ke pusat belokan
      acc.addScaledVector(fwd, -fwd.dot(acc));
      upv.set(0, 4, 0).add(acc).normalize();
      right.crossVectors(upv, fwd).normalize();
      upv.crossVectors(fwd, right);
      basis.makeBasis(right, upv, fwd);
      qT.setFromRotationMatrix(basis);
      if (!started) { group.quaternion.copy(qT); started = true; } else group.quaternion.slerp(qT, 1 - Math.exp(-dt * 3));
      group.position.copy(P);


      // kepak saat naik, meluncur saat turun — berganti pelan, tak pernah meloncat
      let want;
      if (reducedMotion) want = 0;
      else if (follow) {
        // anak: mengepak keras saat mengejar ke depan, meluncur saat membiarkan diri tertinggal
        const dz = (companionPose(T + 0.1, ph0).z - companionPose(T - 0.1, ph0).z) / 0.2;
        want = clamp(0.45 + 0.4 * dz + 0.15 * vel.y + 0.15 * Math.sin(0.4 * T + ph1), 0.05, 1);
        motion.moving = companionPose(T, ph0).moving;
      } else want = clamp(0.45 + vel.y * 0.3 + 0.4 * Math.sin(0.05 * T + ph0), 0, 1);
      flap += (want - flap) * (1 - Math.exp(-dt * (follow ? 2.5 : 1.2)));
      motion.flap = flap;
      phase += dt * genome.flapHz * (0.75 + 0.25 * flap) * (reducedMotion ? 0.5 : 1);
      const A = flap;
      const lift = liftAt(phase);

      for (const w of d.wings) poseWing(w, A, phase, T);

      // badan terangkat saat kepak turun (berlawanan dengan sayap), sedikit mengangguk
      mesh.position.y = -lift * 0.22 * A;
      setRot(d.root, A * 0.04 * lift, 0, 0);
      setRot(d.spine1, 0, 0.02 * Math.sin(0.7 * T + ph1), 0);
      setRot(d.lumbar, 0, -0.02 * Math.sin(0.7 * T + ph1), 0);

      // leher terangkat sedikit, kepala tetap datar & menoleh ke arah belokan
      let look = clamp(turn * 0.9, -0.6, 0.6);
      if (watched?.group.visible) {
        // induk menoleh ke anaknya saat si anak berpindah tempat dan saat memanggilnya
        const wantWatch = Math.max(watched.motion.moving, callAt(genome, T + 0.3));
        motion.watch += (wantWatch - motion.watch) * (1 - Math.exp(-dt * 2.5));
        look += (yawTo(watched, 1.1) - look) * motion.watch;
      } else if (follow) {
        look += (yawTo(follow, 0.9) - look) * 0.5; // anak selalu melirik induknya
      }
      motion.look = look;
      d.neck.forEach((n, k) => setRot(n, k < 4 ? -0.07 : 0.06 + 0.02 * A * lift, look / d.neck.length + 0.01 * Math.sin(0.4 * T + k * 0.3), 0));
      setRot(d.head, 0.06 - 0.03 * A * lift - 0.12 * motion.jaw, look * 0.15, 0); // dagu terangkat saat bersuara
      // induk memanggil; anak menjawab ±0.8 s kemudian (cicitan bermulut lebar)
      const mouth = follow ? mouthAt(follow.genome, T - 0.8) : mouthAt(genome, T);
      motion.jaw = mouth;
      setRot(d.jaw, 0.05 + (follow ? 0.45 : 0.38) * mouth, 0, 0);
      const blink = Math.exp(-(((frac(T / 4.7 + ph3) - 0.5) / 0.012) ** 2));
      for (const e of d.eyes) e.scale.set(1, 1 - 0.9 * blink, 1);

      // ekor: pegas teredam berantai — mengayun berlawanan belokan, tertinggal dari badan
      const sub = 2, sdt = dt / sub;
      for (let n = 0; n < sub; n++) {
        tailState.forEach((st, k) => {
          const w = 5.2 - 0.17 * k;
          springStep(st, 'yaw', 'vy', -turn * 0.18 + 0.05 * Math.sin(0.9 * T - 0.4 * k), w, sdt);
          springStep(st, 'pitch', 'vp', 0.05 * A * liftAt(phase - 0.03 * k) + 0.015, w, sdt);
        });
      }
      d.tail.forEach((b, k) => setRot(b, tailState[k].pitch, tailState[k].yaw, 0));

      // kaki terlipat rapat saat terbang
      for (const L of d.legs) {
        const sway = 0.05 * A * lift;
        if (L.key === 'F') {
          // siku ke belakang, lengan bawah rapat mendatar di bawah dada, cakar menggenggam
          setRot(L.upper, 1.25 + sway, 0, 0);
          setRot(L.lower, -2.3, 0, 0);
          setRot(L.foot, 1.1, 0, 0);
          setRot(L.toe, 0.6, 0, 0);
        } else {
          setRot(L.upper, 1.0 + sway, 0, 0);
          setRot(L.lower, 0.6, 0, 0);
          setRot(L.foot, 0.4, 0, 0);
          setRot(L.toe, 0.3, 0, 0);
        }
      }
    },
  };
}
