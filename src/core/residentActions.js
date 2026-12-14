// Aksi penghuni batang tumbang saat disentuh ("Full Circle"). Fungsi murni dari lama waktu sejak
// disentuh dan pose hewan saat ini (start), jadi aksi selalu berangkat dari dan pulang ke pose itu:
//  tikus  : keluar dari lubang, berlari memutar di tanah, berhenti mengendus, lalu pulang
//  katak  : melompat dari batang ke tanah, melompat-lompat, lalu melompat kembali ke batang
//  pelatuk: lepas dari tunggul, terbang berputar lebar, lalu hinggap lagi
//  tupai  : melompat turun dari batang, berlari ke batu di depan-kiri, duduk mengamati, lalu pulang
// Pose: { x, y, z, yaw, pitch, flap, squash } dalam ruang induk hewan (ruang pulau).
// env: { groundAt(x, z), rockTopAt?(x, z) → y | null, variant?: 0…1 }. `variant` (diberikan tiap giliran
// otomatis) membuat rutenya sedikit berbeda; tanpa variant rutenya rute bawaan. Awal & akhir selalu = start.

export const ACTION_DUR = { mouse: 4.8, frog: 3.6, woodpecker: 4.6, squirrel: 5.6 };
/** Batu di depan-kiri batang tumbang (floraLayout) — tempat tupai duduk mengamati. */
export const SQUIRREL_ROCK = { x: -3.01, z: 1.78 };

/** Dua angka 0…1 dari satu variant; tanpa variant keduanya 0.5 (rute bawaan). */
const knobs = v => (v === undefined ? [0.5, 0.5] : [v, (((v * 7.31 + 0.2) % 1) + 1) % 1]);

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

function mousePath(start, env, v, w) {
  const g = (x, z) => env.groundAt(x, z);
  const pts = [
    { x: start.x, y: start.y, z: start.z },
    { x: HOLE.x, y: HOLE.y, z: HOLE.z + 0.06 },
    { x: HOLE_OUT.x, y: g(HOLE_OUT.x, HOLE_OUT.z), z: HOLE_OUT.z },
  ];
  // putaran di tanah depan batang, searah jarum jam, dengan sedikit liukan
  const C = { x: -1.6 + (v - 0.5) * 0.6, z: 0.98 + (w - 0.5) * 0.2 }, R = 0.44 + (w - 0.5) * 0.16;
  const turn = w < 0.5 ? -1 : 1; // searah atau berlawanan jarum jam
  const a0 = Math.atan2(HOLE_OUT.z - C.z, HOLE_OUT.x - C.x);
  for (let k = 1; k <= 12; k++) {
    const a = a0 - turn * (k / 12) * Math.PI * 2;
    const r = R * (1 + 0.12 * Math.sin(k * 1.9));
    const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
    pts.push({ x, y: g(x, z), z });
  }
  pts.push({ x: HOLE_OUT.x, y: g(HOLE_OUT.x, HOLE_OUT.z), z: HOLE_OUT.z });
  pts.push({ x: HOLE.x, y: HOLE.y, z: HOLE.z + 0.06 }, { x: start.x, y: start.y, z: start.z });
  return pts;
}

/** Posisi saja (tanpa arah); arah dihitung dari selisih dua waktu di actionPose. */
const qbez = (a, m, b, u) => {
  const k = 1 - u;
  return { x: k * k * a.x + 2 * k * u * m.x + u * u * b.x, z: k * k * a.z + 2 * k * u * m.z + u * u * b.z };
};

/** Lompatan melengkung dari a ke b (t 0…1), tinggi lengkung h. */
const leap = (a, b, t, h) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) + Math.sin(t * Math.PI) * h, z: lerp(a.z, b.z, t) });

/** Loncat turun: dorongan kecil ke atas lalu jatuh dipercepat (gravitasi) ke titik b. */
const hopDown = (a, b, t, h) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t * t) + Math.sin(t * Math.PI) * h * (1 - t), z: lerp(a.z, b.z, t) });

function squirrelPosition(age, start, env, v) {
  const g = (x, z) => env.groundAt(x, z);
  const L0 = { x: start.x + 0.12, z: 0.55 };
  L0.y = g(L0.x, L0.z);
  const R = SQUIRREL_ROCK;
  const B = { x: R.x - 0.33, z: R.z - 0.12 };
  B.y = g(B.x, B.z);
  const top = env.rockTopAt?.(R.x, R.z) ?? null;
  const seat = top === null ? B : { x: R.x, y: top, z: R.z };
  // lengkung lintasan di rumput: menyimpang ke kiri/kanan tiap giliran
  const dx = B.x - L0.x, dz = B.z - L0.z, len = Math.hypot(dx, dz);
  const bow = (v - 0.5) * 0.5;
  const M = { x: (L0.x + B.x) / 2 - (dz / len) * bow, z: (L0.z + B.z) / 2 + (dx / len) * bow };
  const run = (u, a) => {
    const q = qbez(L0, M, B, smooth(u) * 0.3 + u * 0.7);
    // pantulan lari memudar di kedua ujung → menyambung mulus dengan lompatan sebelum & sesudahnya
    return { x: q.x, z: q.z, y: g(q.x, q.z) + Math.abs(Math.sin(a * 13)) * 0.055 * smooth(u * 8) * smooth((1 - u) * 8) };
  };
  const S = { x: start.x, y: start.y, z: start.z };
  if (age < 0.45) {
    if (age < 0.12) return { ...S, squash: 1 - 0.22 * Math.sin((age / 0.12) * Math.PI) }; // jongkok lalu melenting
    return hopDown(S, L0, (age - 0.12) / 0.33, 0.06);
  }
  if (age < 1.75) return run((age - 0.45) / 1.3, age);
  // tanpa batu: duduk di rumput sepanjang waktu lompat naik + duduk + lompat turun
  const [s0, s1] = top === null ? [1.75, 3.85] : [2.1, 3.5];
  if (age < s0) return leap(B, seat, (age - 1.75) / 0.35, 0.12);
  if (age < s1) {
    // duduk tegak di batu, menoleh ke sana-sini; menoleh & tegak naik-turun pelan di awal/akhir
    const u = (age - s0) / (s1 - s0);
    const w = smooth(Math.min(age - s0, s1 - age) / 0.45);
    return { ...seat, look: 0.25 + (v - 0.5) * 0.8 + 0.75 * Math.sin(u * Math.PI * 2.2), lookW: w, sit: [s0, s1], squash: 1 + 0.06 * w };
  }
  if (age < 3.85) return leap(seat, B, (age - 3.5) / 0.35, 0.08);
  if (age < 5.15) return run(1 - (age - 3.85) / 1.3, age);
  const t = (age - 5.15) / 0.45;
  // lompat pulang ke batang kayu sambil berputar ke arah semula (sudah mendarat menghadap ke sana)
  return { ...leap(L0, S, smooth(t), 0.2), turn: [5.15, ACTION_DUR.squirrel] };
}

function position(id, age, start, env) {
  const D = ACTION_DUR[id];
  const [v, w] = knobs(env.variant);
  if (id === 'squirrel') return squirrelPosition(age, start, env, v);
  if (id === 'mouse') {
    // berlari (0–0.42), berhenti mengendus (0.42–0.55), berlari pulang (0.55–1)
    const u = age / D;
    const runU = u < 0.42 ? (u / 0.42) * 0.55 : u < 0.55 ? 0.55 : 0.55 + ((u - 0.55) / 0.45) * 0.45;
    const p = along(mousePath(start, env, v, w), runU);
    const running = u < 0.42 || u > 0.55;
    p.y += running ? Math.abs(Math.sin(age * 36)) * 0.012 * smooth(u * 12) * smooth((1 - u) * 12) : 0;
    p.sniff = running ? 0 : Math.sin(((u - 0.42) / 0.13) * Math.PI);
    return p;
  }
  if (id === 'frog') {
    const g = (x, z) => env.groundAt(x, z);
    const A = { x: start.x + 0.28 + (v - 0.5) * 0.3, z: 0.66 + (w - 0.5) * 0.2 };
    const B = { x: start.x - 0.22 + (w - 0.5) * 0.3, z: 0.9 + (v - 0.5) * 0.3 };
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
    const R = 1.35 + (v - 0.5) * 0.4, H = 1.05 + (w - 0.5) * 0.3;
    const spin = w < 0.5 ? -1 : 1;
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
      const a = dir + spin * smooth(t) * Math.PI * 2;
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
  /** Arah gerak pada umur `a` (null bila diam di tempat). */
  const heading = a => {
    const p0 = position(id, Math.max(1e-4, a), start, env), p1 = position(id, Math.min(D - 1e-4, a + 0.04), start, env);
    return Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1e-4 ? Math.atan2(p1.x - p0.x, p1.z - p0.z) : null;
  };
  /** Tupai: arah dihaluskan (rerata melingkar ±0,18 dtk) — belokan di sambungan lompat ↔ lari tak patah. */
  const smoothHeading = a => {
    const h0 = heading(a);
    if (id !== 'squirrel' || h0 === null) return h0;
    let sx = 0, cz = 0;
    for (const da of [-0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18]) {
      const h = heading(Math.min(D - 0.05, Math.max(0.01, a + da)));
      if (h !== null) { sx += Math.sin(h); cz += Math.cos(h); }
    }
    return Math.atan2(sx, cz);
  };
  const travel = smoothHeading(age);
  // menghadap arah gerak; di awal & akhir kembali ke arah semula
  const settle = smooth(Math.min(age, D - age) / (id === 'squirrel' ? 0.6 : 0.25)); // tupai berbalik jauh di akhir: lebih pelan
  let yaw = travel ?? start.yaw;
  if (p.sit) {
    // duduk: berputar pelan dari arah datang ke arah pergi, menoleh di antaranya — tak pernah berbalik mendadak
    const from = smoothHeading(p.sit[0] - 0.01) ?? start.yaw, to = smoothHeading(p.sit[1] + 0.01) ?? start.yaw;
    const base = angLerp(from, to, smooth((age - p.sit[0]) / (p.sit[1] - p.sit[0])));
    yaw = angLerp(base, p.look, p.lookW);
  } else if (p.turn) {
    // berputar dengan satu arah tetap (bukan "jalan terpendek" tiap bingkai yang bisa berbalik di ±π)
    const from = smoothHeading(p.turn[0] - 0.01) ?? start.yaw;
    yaw = angLerp(from, start.yaw, smooth((age - p.turn[0]) / (p.turn[1] - p.turn[0])));
  } else if (p.look !== undefined) yaw = p.look;
  if (id === 'frog' && travel === null) yaw = start.yaw;
  yaw = angLerp(start.yaw, yaw, settle);
  return {
    x: p.x, y: p.y, z: p.z, yaw,
    pitch: id === 'woodpecker' ? (p.fly ?? 0) * (Math.PI / 2 - 0.25) : id === 'mouse' ? -(p.sniff ?? 0) * 0.45 : 0,
    flap: id === 'woodpecker' ? (p.fly ?? 0) : 0,
    squash: p.squash ?? 1,
  };
}
