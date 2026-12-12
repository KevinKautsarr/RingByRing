import { Color, Group, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';

// Cacing tanah prosedural yang merayap di dinding potongan tanah (sisi kanan irisan).
// Gerak peristaltik: gelombang kontraksi berjalan dari kepala ke ekor. Ruas yang meregang menjadi
// panjang & ramping, ruas yang memendek menjadi gemuk (volume tetap); kepala maju bersentak-sentak
// mengikuti gelombang dan meraba ke kiri-kanan. Pose adalah fungsi murni dari waktu.

export const WORM_SEGMENTS = 26;
const REST = 0.0105; // panjang ruas saat istirahat
const R0 = 0.0125; // jari-jari ruas terlebar
const WAVE = 8; // ruas per gelombang
const PERIOD = 1.5; // detik per gelombang
const STRAIN = 0.32;
const SPEED = 0.016; // laju maju rata-rata (unit/detik)

// Lintasan tertutup yang berkelok di dinding (u = jarak dari sumbu pulau sepanjang dinding, v = tinggi).
const CU = 0.68, CV = -0.85;
const pathAt = th => ({
  u: CU + 0.3 * Math.cos(th) + 0.06 * Math.cos(3 * th + 1.1),
  v: CV + 0.13 * Math.sin(th) + 0.05 * Math.sin(2 * th + 0.4),
});
// tabel panjang busur agar laju di sepanjang lintasan rata
const TABLE = (() => {
  const n = 720, out = [{ s: 0, th: 0 }];
  let s = 0, prev = pathAt(0);
  for (let i = 1; i <= n; i++) {
    const th = (i / n) * Math.PI * 2;
    const p = pathAt(th);
    s += Math.hypot(p.u - prev.u, p.v - prev.v);
    out.push({ s, th });
    prev = p;
  }
  return out;
})();
const LOOP = TABLE[TABLE.length - 1].s;
function pointAtS(s) {
  s = ((s % LOOP) + LOOP) % LOOP;
  let lo = 0, hi = TABLE.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (TABLE[m].s < s) lo = m; else hi = m; }
  const a = TABLE[lo], b = TABLE[hi];
  const f = (s - a.s) / Math.max(1e-9, b.s - a.s);
  return pathAt(a.th + (b.th - a.th) * f);
}

/** Profil ketebalan: kepala meruncing, klitelum menebal di sepertiga depan, ekor tumpul agak pipih. */
function profile(i) {
  const f = i / (WORM_SEGMENTS - 1);
  const head = Math.min(1, 0.5 + f * 6);
  const tail = f > 0.75 ? 1 - (f - 0.75) * 1.4 : 1;
  const clit = Math.exp(-(((f - 0.27) / 0.05) ** 2)) * 0.14;
  return head * tail + clit;
}

/**
 * Pose cacing pada waktu t: [{u, v, r}] dari kepala (0) ke ekor. u/v di bidang dinding.
 */
export function wormPose(t) {
  const w = (2 * Math.PI) / PERIOD;
  const strain = i => STRAIN * Math.sin((2 * Math.PI * i) / WAVE - w * t);
  // kepala maju saat ruas depan meregang (dorongan), hampir diam saat memendek (berjangkar)
  const headS = SPEED * t + (SPEED * PERIOD / (2 * Math.PI)) * 0.9 * -Math.cos(w * t) + 0.3;
  const probe = Math.sin(t * 1.9) * 0.6 + Math.sin(t * 3.1 + 1) * 0.4;
  const out = [];
  let s = headS;
  for (let i = 0; i < WORM_SEGMENTS; i++) {
    const e = strain(i);
    if (i > 0) s -= REST * (1 + e);
    const p = pointAtS(s);
    // kepala meraba: geser tegak lurus lintasan, meluruh ke belakang
    const q = pointAtS(s + 0.004);
    const tu = q.u - p.u, tv = q.v - p.v, tl = Math.hypot(tu, tv) || 1;
    const sway = 0.012 * probe * Math.max(0, 1 - i / 5);
    out.push({ u: p.u - (tv / tl) * sway, v: p.v + (tu / tl) * sway, r: R0 * profile(i) * (1 - 0.5 * e), len: REST * (1 + e) });
  }
  // ikuti-pemimpin: tiap ruas berjarak tepat sepanjang ruasnya dari ruas di depannya
  for (let i = 1; i < WORM_SEGMENTS; i++) {
    const a = out[i - 1], b = out[i];
    const du = b.u - a.u, dv = b.v - a.v, d = Math.hypot(du, dv) || 1;
    b.u = a.u + (du / d) * b.len;
    b.v = a.v + (dv / d) * b.len;
  }
  return out;
}

// Dinding kanan irisan (Blender -45°): arah radial three (√½, 0, √½), normal ke arah kamera (-√½, 0, √½).
const RADIAL = new Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);
const NORMAL = new Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2);
const X = new Vector3(1, 0, 0);

export function createWorm(parent, motion = {}) {
  const root = new Group();
  root.name = 'WormRig';
  const body = new MeshStandardMaterial({ color: '#C4877A', roughness: 0.45, flatShading: false });
  const band = new MeshStandardMaterial({ color: '#B57668', roughness: 0.45 });
  const clitellum = new MeshStandardMaterial({ color: '#D9A493', roughness: 0.5 });
  const geo = new SphereGeometry(1, 10, 8);
  const segs = Array.from({ length: WORM_SEGMENTS }, (_, i) => {
    const f = i / (WORM_SEGMENTS - 1);
    const m = new Mesh(geo, Math.abs(f - 0.27) < 0.06 ? clitellum : i % 2 ? band : body);
    m.castShadow = true;
    root.add(m);
    return m;
  });
  parent.add(root);

  const a = new Vector3(), b = new Vector3(), dir = new Vector3(), q = new Quaternion();
  const toWorld = (p, out, lift) => out.copy(RADIAL).multiplyScalar(p.u).add(NORMAL.clone().multiplyScalar(lift)).setY(p.v);
  let t0 = 0;
  function pose(t) {
    const p = wormPose(t);
    for (let i = 0; i < WORM_SEGMENTS; i++) {
      const prev = p[Math.max(0, i - 1)], next = p[Math.min(WORM_SEGMENTS - 1, i + 1)];
      toWorld(prev, a, 0);
      toWorld(next, b, 0);
      dir.subVectors(a, b);
      const len = dir.length() / (i === 0 || i === WORM_SEGMENTS - 1 ? 1 : 2);
      dir.normalize();
      const m = segs[i];
      toWorld(p[i], m.position, p[i].r * 0.85 + 0.003);
      m.quaternion.copy(q.setFromUnitVectors(X, dir));
      // ellipsoid: panjang mengikuti jarak ruas, sedikit pipih ke arah dinding
      m.scale.set(Math.max(len * 0.75, p[i].r * 0.9), p[i].r, p[i].r * 0.92);
    }
  }
  pose(0);

  return {
    root,
    pose,
    update(t) {
      if (motion.reducedMotion || !root.visible) return;
      t0 = t;
      pose(t);
    },
    get time() { return t0; },
  };
}
