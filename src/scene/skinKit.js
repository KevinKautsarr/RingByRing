// Alat bersama untuk membangun hewan low-poly berkulit (skinned): bobot tulang, penumpuk segitiga,
// operasi vektor, dan tabung bersisi sepanjang polyline. Dipakai naga, anak naga, dan wyvern.

export const sm = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

/** Rangkai bobot (≤4 tulang, dinormalkan) dari daftar [indeksTulang, bobot]. */
export function norm4(list) {
  const m = new Map();
  for (const [b, w] of list) if (w > 1e-4) m.set(b, (m.get(b) ?? 0) + w);
  const top = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
  const s = top.reduce((a, x) => a + x[1], 0) || 1;
  while (top.length < 4) top.push([top[0]?.[0] ?? 0, 0]);
  return { i: top.map(x => x[0]), w: top.map(x => x[1] / s) };
}
export const blend = (wa, wb, t) => norm4([...wa.i.map((b, k) => [b, wa.w[k] * (1 - t)]), ...wb.i.map((b, k) => [b, wb.w[k] * t])]);
export const solo = b => norm4([[b, 1]]);

/**
 * Bobot sepanjang rantai: tiap tulang memiliki rentang [a, b] pada satu koordinat (z atau panjang busur),
 * batasnya dibaurkan halus selebar `h` supaya sendi menekuk tanpa melipat.
 */
export function chainWeights(spans, x, h = 0.2) {
  const list = spans.map(({ bone, a, b }) => {
    const lo = a === -Infinity ? 1 : sm((x - a) / h + 0.5);
    const hi = b === Infinity ? 0 : sm((x - b) / h + 0.5);
    return [bone, lo * (1 - hi)];
  });
  return norm4(list);
}

// ---------------------------------------------------------------- penumpuk geometri

export class Mesher {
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

export const V = (p, w) => ({ p, w });
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const nrm = a => mul(a, 1 / (len(a) || 1));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Tabung bersisi sepanjang polyline. `ringAt(i)` → { c, t, rw, rh, shape? }, `weightAt(i, p)`, `colorAt(i, th)`.
 * Bingkai kanan (samping, normal, tangen) → urutan segitiga selalu menghadap keluar.
 */
export function tube(m, n, sides, up, ringAt, weightAt, colorAt, { capStart = true, capEnd = true } = {}) {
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
export function samplePolyline(pts, perSeg) {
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


/** Nama lain sesuai rencana. */
export const MeshBuilder = Mesher;
