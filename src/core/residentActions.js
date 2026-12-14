// Aksi penghuni batang tumbang saat disentuh ("Full Circle"). Fungsi murni dari lama waktu sejak
// disentuh dan pose hewan saat ini (start), jadi aksi selalu berangkat dari dan pulang ke pose itu:
//  tikus  : keluar dari lubang, berlari memutar di tanah, berhenti mengendus, lalu pulang
//  katak  : melompat dari batang ke tanah, melompat-lompat, lalu melompat kembali ke batang
//  pelatuk: lepas dari tunggul, terbang berputar lebar, lalu hinggap lagi
// Pose: { x, y, z, yaw, pitch, flap, squash } dalam ruang induk hewan (ruang pulau).

export const ACTION_DUR = { mouse: 4.8, frog: 3.6, woodpecker: 4.6 };

const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = x => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const lerp = (a, b, t) => a + (b - a) * t;
const angLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// lubang tikus di batang & mulut lubang di tanah (residents.js HOLE / HOLE_OUT)
const HOLE = { x: -2.045, y: 0.14, z: 0.27 };
const HOLE_OUT = { x: -2.01, z: 0.5 };

/** Titik di sepanjang polyline berdasar panjang lintasan, u ∈ [0, 1]. */
function along(pts, u) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    seg.push(d);
    total += d;
  }
  let s = clamp01(u) * total;
  for (let i = 0; i < seg.length; i++) {
    if (s <= seg[i] || i === seg.length - 1) {
      const t = seg[i] ? clamp01(s / seg[i]) : 0;
      const a = pts[i], b = pts[i + 1];
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
    }
    s -= seg[i];
  }
  return { ...pts[pts.length - 1] };
}

function mousePath(start, env) {
  const g = (x, z) => env.groundAt(x, z);
  const pts = [
    { x: start.x, y: start.y, z: start.z },
    { x: HOLE.x, y: HOLE.y, z: HOLE.z + 0.06 },
    { x: HOLE_OUT.x, y: g(HOLE_OUT.x, HOLE_OUT.z), z: HOLE_OUT.z },
  ];
  // putaran di tanah depan batang, searah jarum jam, dengan sedikit liukan
  const C = { x: -1.6, z: 0.98 }, R = 0.44;
  const a0 = Math.atan2(HOLE_OUT.z - C.z, HOLE_OUT.x - C.x);
  for (let k = 1; k <= 12; k++) {
    const a = a0 - (k / 12) * Math.PI * 2;
    const r = R * (1 + 0.12 * Math.sin(k * 1.9));
    const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
    pts.push({ x, y: g(x, z), z });
  }
  pts.push({ x: HOLE_OUT.x, y: g(HOLE_OUT.x, HOLE_OUT.z), z: HOLE_OUT.z });
  pts.push({ x: HOLE.x, y: HOLE.y, z: HOLE.z + 0.06 }, { x: start.x, y: start.y, z: start.z });
  return pts;
}

/** Posisi saja (tanpa arah); arah dihitung dari selisih dua waktu di actionPose. */
function position(id, age, start, env) {
  const D = ACTION_DUR[id];
  if (id === 'mouse') {
    // berlari (0–0.42), berhenti mengendus (0.42–0.55), berlari pulang (0.55–1)
    const u = age / D;
    const runU = u < 0.42 ? (u / 0.42) * 0.55 : u < 0.55 ? 0.55 : 0.55 + ((u - 0.55) / 0.45) * 0.45;
    const p = along(mousePath(start, env), runU);
    const running = u < 0.42 || u > 0.55;
    p.y += running ? Math.abs(Math.sin(age * 36)) * 0.012 * smooth(u * 12) * smooth((1 - u) * 12) : 0;
    p.sniff = running ? 0 : Math.sin(((u - 0.42) / 0.13) * Math.PI);
    return p;
  }
  if (id === 'frog') {
    const g = (x, z) => env.groundAt(x, z);
    const A = { x: start.x + 0.28, z: 0.66 }, B = { x: start.x - 0.22, z: 0.9 };
    const stops = [
      { x: start.x, y: start.y, z: start.z },
      { x: A.x, y: g(A.x, A.z), z: A.z },
      { x: B.x, y: g(B.x, B.z), z: B.z },
      { x: start.x, y: start.y, z: start.z },
    ];
    // tiga lompatan (0.55 s) diselingi jeda di tanah; tinggi lengkung per lompatan
    const hops = [[0.1, 0.65, 0.3], [1.15, 1.6, 0.16], [2.35, 2.95, 0.42]];
    for (let i = 0; i < hops.length; i++) {
      const [t0, t1, h] = hops[i];
      if (age < t0) {
        // jongkok sebelum melompat
        const p = { ...stops[i] };
        p.squash = 1 - 0.25 * smooth((age - (t0 - 0.12)) / 0.12);
        return p;
      }
      if (age <= t1) {
        const t = (age - t0) / (t1 - t0);
        const a = stops[i], b = stops[i + 1];
        return {
          x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t),
          y: lerp(a.y, b.y, t) + Math.sin(t * Math.PI) * h, squash: 1.12 - 0.12 * Math.abs(t - 0.5) * 2,
        };
      }
    }
    const p = { ...stops[3] };
    p.squash = 1 - 0.2 * Math.sin(clamp01((age - 2.95) / 0.25) * Math.PI);
    return p;
  }
  if (id === 'woodpecker') {
    const R = 1.35, H = 1.05;
    const dir = Math.atan2(start.z, start.x);
    const P0 = { x: Math.cos(dir) * R, y: start.y + H, z: Math.sin(dir) * R };
    const T_OFF = 0.7, T_BACK = D - 0.9;
    if (age < T_OFF) {
      // lepas dari kulit kayu: mundur ke luar lalu naik melengkung
      const t = smooth(age / T_OFF);
      const lift = Math.sin(t * Math.PI / 2);
      return { x: lerp(start.x, P0.x, t), y: lerp(start.y, P0.y, lift), z: lerp(start.z, P0.z, t), fly: t };
    }
    if (age < T_BACK) {
      const t = (age - T_OFF) / (T_BACK - T_OFF);
      const a = dir + smooth(t) * Math.PI * 2;
      const r = R * (1 + 0.15 * Math.sin(t * Math.PI));
      return { x: Math.cos(a) * r, y: P0.y + 0.35 * Math.sin(t * Math.PI) + 0.06 * Math.sin(age * 9), z: Math.sin(a) * r, fly: 1 };
    }
    const t = smooth((age - T_BACK) / (D - T_BACK));
    const drop = 1 - Math.cos(t * Math.PI / 2);
    return { x: lerp(P0.x, start.x, t), y: lerp(P0.y, start.y, drop), z: lerp(P0.z, start.z, t), fly: 1 - smooth((t - 0.6) / 0.4) };
  }
  return null;
}

/** @returns pose aksi atau null bila hewan ini tidak punya aksi / aksi sudah selesai. */
export function actionPose(id, age, start, env) {
  const D = ACTION_DUR[id];
  if (!D || age <= 0 || age >= D) return null;
  const p = position(id, age, start, env);
  const q = position(id, Math.min(D - 1e-4, age + 0.04), start, env);
  const dx = q.x - p.x, dz = q.z - p.z;
  const moving = Math.hypot(dx, dz) > 1e-4;
  const travel = moving ? Math.atan2(dx, dz) : null;
  // menghadap arah gerak; di awal & akhir kembali ke arah semula
  const settle = smooth(Math.min(age, D - age) / 0.25);
  let yaw = travel ?? start.yaw;
  if (id === 'frog' && travel === null) yaw = start.yaw;
  yaw = angLerp(start.yaw, yaw, settle);
  return {
    x: p.x, y: p.y, z: p.z, yaw,
    pitch: id === 'woodpecker' ? (p.fly ?? 0) * (Math.PI / 2 - 0.25) : id === 'mouse' ? -(p.sniff ?? 0) * 0.45 : 0,
    flap: id === 'woodpecker' ? (p.fly ?? 0) : 0,
    squash: p.squash ?? 1,
  };
}
