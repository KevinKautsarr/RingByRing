// Asal-usul biji: seekor burung membawa biji melintasi pulau di bab intro, menjatuhkannya,
// biji jatuh ke tanah, lalu hujan di bab biji mendorongnya masuk ke dalam tanah.
// Fungsi murni dari bab & progres lokal (koordinat ruang pulau, y = atas).
import { clamp01 } from './easing.js';

export const SEED_REST = [0, -0.5, 0];
export const LAND = [0, 0.02, 0.15];

const FLY_START = 0.08; // l intro saat burung mulai terlihat
const FLY_END = 0.95;
export const RELEASE_U = 0.5; // posisi lintasan (0–1) saat biji dilepas
const FALL = 0.14; // durasi jatuh dalam l intro
// ujung paruh model Bird (build_assets.py: (0.18, 0.13)) × skala burung pembawa 2.4, sedikit di bawahnya
export const BEAK = [0.39, 0.3];
const SEED_SCALE = 1.8; // biji dibesarkan selama intro agar terlihat di paruh dari kamera jauh

const smooth = t => t * t * (3 - 2 * t);
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Lintasan terbang: masuk dari kanan, menukik rendah di atas pusat pulau, naik lagi ke kiri. */
export function birdPoint(u) {
  const d = 2 * u - 1;
  return [7.5 - 15 * u, 1.7 + 1.7 * d * d, LAND[2] - 1.8 * (u - RELEASE_U)];
}

function birdHeading(u) {
  const a = birdPoint(Math.max(0, u - 0.01)), b = birdPoint(Math.min(1, u + 0.01));
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  return [dx / len, dy / len, dz / len];
}

/**
 * @returns {{ bird: { visible, u, pos, dir, carrying }, seed: { pos, glint }, ripple }}
 *   glint 0–1: cahaya kecil di sekitar biji agar terlihat dari kamera jauh; ripple 0–1: riak debu saat mendarat.
 */
export function seedJourney(chapter) {
  const { id, local: l } = chapter;
  const releaseL = FLY_START + RELEASE_U * (FLY_END - FLY_START);

  if (id === 'intro') {
    const u = clamp01((l - FLY_START) / (FLY_END - FLY_START));
    const pos = birdPoint(u);
    const dir = birdHeading(u);
    const carrying = u < RELEASE_U;
    const bird = { visible: l > FLY_START && u < 1, u, pos, dir, carrying };
    let seed;
    if (carrying) {
      const h = Math.hypot(dir[0], dir[2]) || 1;
      seed = { pos: [pos[0] + (dir[0] / h) * BEAK[0], pos[1] + BEAK[1], pos[2] + (dir[2] / h) * BEAK[0]], glint: 0.05, scale: SEED_SCALE };
    } else {
      const k = clamp01((l - releaseL) / FALL);
      const b = birdPoint(RELEASE_U), d = birdHeading(RELEASE_U), h = Math.hypot(d[0], d[2]) || 1;
      const from = [b[0] + (d[0] / h) * BEAK[0], b[1] + BEAK[1], b[2] + (d[2] / h) * BEAK[0]];
      const y = from[1] - (from[1] - LAND[1]) * k * k;
      const xz = lerp3(from, LAND, smooth(k));
      // sinar menguat saat jatuh (perhatian berpindah dari burung ke biji), lalu meredup di tanah
      const glint = k < 1 ? 0.05 + 0.95 * smooth(clamp01(k / 0.4)) : 1 - 0.6 * clamp01((l - releaseL - FALL) / 0.2);
      seed = { pos: k >= 1 ? [...LAND] : [xz[0], y, xz[2]], glint, scale: SEED_SCALE };
    }
    const ripple = clamp01((l - releaseL - FALL) / 0.16);
    return { bird, seed, ripple: ripple > 0 && ripple < 1 ? ripple : 0 };
  }

  const hidden = { visible: false, u: 1, pos: birdPoint(1), dir: birdHeading(1), carrying: false };
  if (id === 'biji') {
    const k = smooth(clamp01(l / 0.3));
    const scale = SEED_SCALE + (1 - SEED_SCALE) * smooth(clamp01(l / 0.2));
    return { bird: hidden, seed: { pos: k >= 1 ? [...SEED_REST] : lerp3(LAND, SEED_REST, k), glint: 0.4 * (1 - k), scale }, ripple: 0 };
  }
  return { bird: hidden, seed: { pos: [...SEED_REST], glint: 0, scale: 1 }, ripple: 0 };
}
