import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/scatter.js';

// Detail tanah pulau: rumpun rumput tinggi (helai panjang meruncing yang melengkung keluar, gelap di pangkal
// dan terang di ujung), malai biji rumput, dan batu bergerigi. Gaya low-poly, warna per-titik untuk gradasi.

// netral: rona musim datang dari warna material; ini hanya gradasi gelap-pangkal → terang-ujung
const BASE = new Color('#4E5A48');
const TIP = new Color('#FFFFF2');

/** Satu helai: pita meruncing dari pangkal ke ujung runcing, melengkung keluar ke arah `yaw`. */
function blade(pos, col, { yaw, len, width, lean, bend, x0, z0 }) {
  const SEG = 5;
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  const sx = -dz, sz = dx; // arah lebar helai
  const c = new Color();
  const pt = u => {
    const out = lean * u + bend * u * u; // makin ke ujung makin rebah
    return [x0 + dx * out * len, len * u * (1 - 0.35 * bend * u * u), z0 + dz * out * len];
  };
  for (let k = 0; k < SEG; k++) {
    const u0 = k / SEG, u1 = (k + 1) / SEG;
    const a = pt(u0), b = pt(u1);
    const w0 = width * (1 - u0) ** 0.8, w1 = width * (1 - u1) ** 0.8;
    const quad = [
      [a[0] - sx * w0, a[1], a[2] - sz * w0, u0], [a[0] + sx * w0, a[1], a[2] + sz * w0, u0], [b[0] + sx * w1, b[1], b[2] + sz * w1, u1],
      [a[0] - sx * w0, a[1], a[2] - sz * w0, u0], [b[0] + sx * w1, b[1], b[2] + sz * w1, u1], [b[0] - sx * w1, b[1], b[2] - sz * w1, u1],
    ];
    for (const [x, y, z, u] of quad) {
      pos.push(x, y, z);
      c.copy(BASE).lerp(TIP, u ** 0.9);
      col.push(c.r, c.g, c.b);
    }
  }
}

/** Rumpun rumput: helai tengah tegak & tinggi, helai luar lebih pendek dan merunduk keluar. */
export function clumpGeometry(seed) {
  const rand = mulberry32(seed * 131 + 7);
  const pos = [], col = [];
  const n = 22 + Math.floor(rand() * 8);
  for (let i = 0; i < n; i++) {
    const outer = rand();
    const yaw = rand() * Math.PI * 2;
    const r0 = outer * 0.06;
    blade(pos, col, {
      yaw,
      len: 0.62 - outer * 0.3 + rand() * 0.12,
      width: 0.016 + rand() * 0.01,
      lean: 0.08 + outer * 0.35,
      bend: 0.1 + outer * 0.55 + rand() * 0.15,
      x0: Math.cos(yaw) * r0,
      z0: Math.sin(yaw) * r0,
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Beberapa tangkai ramping, masing-masing dengan malai berbutir (spikelet) di ujungnya. */
export function seedHeadGeometry(seed) {
  const rand = mulberry32(seed * 53 + 1);
  const pos = [];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  const stalks = 3 + Math.floor(rand() * 3);
  for (let s = 0; s < stalks; s++) {
    const yaw = rand() * Math.PI * 2;
    const h = 0.62 + rand() * 0.22;
    const lean = 0.05 + rand() * 0.12;
    const at = u => [Math.cos(yaw) * lean * u * u, h * u, Math.sin(yaw) * lean * u * u];
    // tangkai: pita tipis
    const w = 0.004;
    for (let k = 0; k < 4; k++) {
      const a = at(k / 4), b = at((k + 1) / 4);
      tri([a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], [b[0] + w, b[1], b[2]]);
      tri([a[0] - w, a[1], a[2]], [b[0] + w, b[1], b[2]], [b[0] - w, b[1], b[2]]);
    }
    // butir: daun-daun kecil runcing bergantian di sepanjang 25% teratas
    for (let k = 0; k < 9; k++) {
      const u = 0.74 + (k / 9) * 0.26;
      const p = at(u);
      const side = k % 2 ? 1 : -1;
      const a = yaw + side * 1.2;
      const len = 0.045 * (1 - (k / 9) * 0.5);
      const tip = [p[0] + Math.cos(a) * len * 0.5, p[1] + len, p[2] + Math.sin(a) * len * 0.5];
      const wx = -Math.sin(a) * 0.012, wz = Math.cos(a) * 0.012;
      tri([p[0] - wx, p[1], p[2] - wz], [p[0] + wx, p[1], p[2] + wz], tip);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Batu bergerigi: ikosahedron terbagi yang permukaannya diacak, dasar sedikit rata. */
export function rockGeometry(seed) {
  const rand = mulberry32(seed * 17 + 3);
  const g = mergeVertices(new IcosahedronGeometry(1, 1).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position;
  const bumps = Array.from({ length: 4 }, () => [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1, 0.12 + rand() * 0.2]);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let r = 0.88 + rand() * 0.2;
    for (const [bx, by, bz, a] of bumps) r += a * Math.max(0, x * bx + y * by + z * bz) ** 2;
    x *= r; y *= r; z *= r;
    if (y < -0.45) y = -0.45 + (y + 0.45) * 0.2;
    p.setXYZ(i, x, y, z);
  }
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** Semak: gundukan beberapa gumpalan daun bersegi (low-poly), lebih lebar daripada tinggi, dasar rata. */
export function bushGeometry(seed) {
  const rand = mulberry32(seed * 71 + 5);
  const parts = [];
  const n = 7 + Math.floor(rand() * 3);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rand() * 0.5;
    const d = k === 0 ? 0 : 0.35 + rand() * 0.25;
    const r = k === 0 ? 0.55 : 0.3 + rand() * 0.18;
    parts.push(new IcosahedronGeometry(r, 1).translate(Math.cos(a) * d, r * 0.75 + (k === 0 ? 0.12 : 0), Math.sin(a) * d));
  }
  const g = mergeGeometries(parts.map(p => p.deleteAttribute('uv')));
  const p = g.attributes.position;
  let top = 0;
  for (let i = 0; i < p.count; i++) { if (p.getY(i) < 0) p.setY(i, 0); top = Math.max(top, p.getY(i)); }
  const flat = g.toNonIndexed();
  // gradasi: bagian bawah teduh, puncak terkena cahaya
  const fp = flat.attributes.position, col = [];
  for (let i = 0; i < fp.count; i++) { const v = 0.55 + 0.45 * (fp.getY(i) / top); col.push(v, v, v); }
  flat.setAttribute('color', new Float32BufferAttribute(col, 3));
  flat.computeVertexNormals();
  return flat;
}

// ---- tanaman tropis (lihat referensi): daun lebar, tangkai berdaun, daun palem, daun pedang.
// Semua memakai warna per-titik netral (pangkal teduh → ujung terang); rona datang dari material.

const shade = (col, v) => col.push(v, v, v);

/**
 * Satu daun bertulang tengah: helai lonjong (atau pita) di sepanjang tulang yang naik lalu merunduk,
 * sedikit terlipat di tulang tengahnya supaya tertangkap cahaya dari dua sisi.
 */
function leaf(pos, col, o, { yaw, len, width, rise, droop, fold = 0.25, shape = 'oval', seg = 6 }) {
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  const sx = -dz, sz = dx;
  const spine = u => [o[0] + dx * len * u, o[1] + len * (rise * u - droop * u * u), o[2] + dz * len * u];
  const half = u => width * (shape === 'oval' ? Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05)) ** 0.8 : (1 - u) ** 0.7);
  for (let k = 0; k < seg; k++) {
    const u0 = k / seg, u1 = (k + 1) / seg;
    const a = spine(u0), b = spine(u1);
    const w0 = half(u0), w1 = half(u1);
    for (const s of [-1, 1]) {
      const ea = [a[0] + s * sx * w0, a[1] - fold * w0, a[2] + s * sz * w0];
      const eb = [b[0] + s * sx * w1, b[1] - fold * w1, b[2] + s * sz * w1];
      pos.push(...a, ...ea, ...eb, ...a, ...eb, ...b);
      const v0 = 0.55 + 0.45 * u0, v1 = 0.55 + 0.45 * u1;
      shade(col, v0); shade(col, v0 * 0.92); shade(col, v1 * 0.92); shade(col, v0); shade(col, v1 * 0.92); shade(col, v1);
    }
  }
  return spine;
}

/** Tangkai tipis sebagai pita bersilang (terlihat dari segala arah). */
function stem(pos, col, from, to, w = 0.008) {
  for (const [sx, sz] of [[w, 0], [0, w]]) {
    const a = [from[0] - sx, from[1], from[2] - sz], b = [from[0] + sx, from[1], from[2] + sz];
    const c = [to[0] + sx, to[1], to[2] + sz], d = [to[0] - sx, to[1], to[2] - sz];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) shade(col, 0.6);
  }
}

function build(pos, col) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Daun lebar (seperti talas/calathea): daun lonjong besar di tangkai pendek, merunduk keluar. */
export function broadleafGeometry(seed) {
  const rand = mulberry32(seed * 19 + 2);
  const pos = [], col = [];
  const n = 5 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const yaw = (i / n) * Math.PI * 2 + rand() * 0.6;
    const r = 0.04 + rand() * 0.04, h = 0.1 + rand() * 0.12;
    const tip = [Math.cos(yaw) * r, h, Math.sin(yaw) * r];
    stem(pos, col, [0, 0, 0], tip, 0.01);
    leaf(pos, col, tip, { yaw, len: 0.3 + rand() * 0.1, width: 0.1 + rand() * 0.04, rise: 0.5, droop: 0.75, fold: 0.35 });
  }
  return build(pos, col);
}

/** Tangkai tegak dengan daun-daun kecil berselang-seling, dan sepasang daun muda di pucuk. */
export function sprigGeometry(seed) {
  const rand = mulberry32(seed * 23 + 4);
  const pos = [], col = [];
  const stems = 1 + Math.floor(rand() * 2);
  for (let s = 0; s < stems; s++) {
    const h = 0.5 + rand() * 0.2;
    const lean = (rand() - 0.5) * 0.1, lz = (rand() - 0.5) * 0.1;
    const at = u => [lean * u + s * 0.05, h * u, lz * u];
    stem(pos, col, at(0), at(1));
    const nodes = 6;
    for (let k = 1; k <= nodes; k++) {
      const u = 0.25 + (k / nodes) * 0.72;
      const yaw = k * 2.4 + s;
      const len = 0.1 * (1 - u * 0.35);
      leaf(pos, col, at(u), { yaw, len, width: len * 0.38, rise: 0.6, droop: 0.5, seg: 4 });
      leaf(pos, col, at(u), { yaw: yaw + Math.PI, len, width: len * 0.38, rise: 0.6, droop: 0.5, seg: 4 });
    }
    leaf(pos, col, at(1), { yaw: 0, len: 0.07, width: 0.025, rise: 1.6, droop: 0.2, seg: 3 });
  }
  return build(pos, col);
}

/** Daun palem: beberapa pelepah melengkung, masing-masing dengan anak daun panjang ramping di kedua sisi. */
export function palmGeometry(seed) {
  const rand = mulberry32(seed * 29 + 6);
  const pos = [], col = [];
  const fronds = 3 + Math.floor(rand() * 2);
  for (let f = 0; f < fronds; f++) {
    const yaw = (f / fronds) * Math.PI * 2 + rand() * 0.8;
    const len = 0.55 + rand() * 0.15;
    const dx = Math.cos(yaw), dz = Math.sin(yaw);
    const at = u => [dx * len * 0.45 * u * u, len * (u - 0.25 * u * u), dz * len * 0.45 * u * u];
    for (let k = 0; k < 6; k++) stem(pos, col, at(k / 6), at((k + 1) / 6), 0.006);
    for (let k = 0; k < 9; k++) {
      const u = 0.35 + (k / 9) * 0.62;
      const ll = 0.17 * (1 - (k / 9) * 0.55);
      for (const s of [-1, 1]) {
        leaf(pos, col, at(u), { yaw: yaw + s * 1.15, len: ll, width: 0.014, rise: 0.35, droop: 0.55, fold: 0.1, shape: 'strap', seg: 3 });
      }
    }
  }
  return build(pos, col);
}

/** Daun pedang: pita lebar panjang yang hampir tegak, ujungnya sedikit merunduk (seperti lili/dracaena). */
export function swordGeometry(seed) {
  const rand = mulberry32(seed * 31 + 8);
  const pos = [], col = [];
  const n = 6 + Math.floor(rand() * 4);
  for (let i = 0; i < n; i++) {
    const yaw = rand() * Math.PI * 2;
    leaf(pos, col, [0, 0, 0], { yaw, len: 0.5 + rand() * 0.18, width: 0.03 + rand() * 0.012, rise: 2.6 - rand() * 1.1, droop: 0.9 + rand() * 0.6, fold: 0.3, shape: 'strap', seg: 6 });
  }
  return build(pos, col);
}
