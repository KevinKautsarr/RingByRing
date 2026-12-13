import { CatmullRomCurve3, Vector3 } from 'three';
import KEYS from './data/cameraKeys.json';

const N = KEYS.length;
const DRIFT = 0.015; // setengah drift di zona tahan (total 3% segmen, spec §7)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = v => Math.round(v * 1e6) / 1e6 + 0; // + 0: -0 menjadi 0

const toCurve = field => new CatmullRomCurve3(KEYS.map(k => new Vector3(...k[field])), false, 'centripetal');
const POSITION = toCurve('position');
const TARGET = toCurve('target');
// Perpindahan antar-key selalu mendapat ≥ 60% jarak scroll di antara keduanya: bila zona tahan
// dua key terlalu lebar untuk celahnya, keduanya dipersempit sebanding (tanpa ini, satu perpindahan
// panjang bisa terjadi dalam 0.8% scroll dan terasa "patah").
const MOVE_SHARE = 0.6;
// Di zona tahan kamera tetap melayang pelan: parameter kurva = i + rate·(p − at).
const RATE = KEYS.map(k => (2 * DRIFT) / k.hold);
const HALF = KEYS.map(k => ({ left: k.hold / 2, right: k.hold / 2 }));
for (let i = 0; i < N - 1; i++) {
  const gap = KEYS[i + 1].at - KEYS[i].at;
  const held = HALF[i].right + HALF[i + 1].left;
  const room = (1 - MOVE_SHARE) * gap;
  if (held > room) {
    HALF[i].right *= room / held;
    HALF[i + 1].left *= room / held;
  }
}

/** Hermite kubik dari a ke b pada u∈[0,1] dengan kemiringan awal/akhir m0, m1 (satuan per u). */
function hermite(a, b, m0, m1, u) {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b + (u3 - u2) * m1;
}

/**
 * Progres global -> parameter kurva 0…N−1. Di sekitar tiap key kamera melayang pelan (zona tahan);
 * di antaranya kamera berakselerasi lalu melambat dengan kecepatan yang menyambung di tepi zona,
 * jadi tidak ada berhenti-lalu-menyentak.
 */
export function warpProgress(progress) {
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  for (let i = 0; i < N; i++) {
    const k = KEYS[i];
    if (p >= k.at - HALF[i].left && p <= k.at + HALF[i].right) return clamp(i + RATE[i] * (p - k.at), 0, N - 1);
    if (i < N - 1) {
      const a = k.at + HALF[i].right, b = KEYS[i + 1].at - HALF[i + 1].left;
      if (p > a && p < b) {
        const len = b - a;
        const w0 = i + RATE[i] * HALF[i].right, w1 = i + 1 - RATE[i + 1] * HALF[i + 1].left;
        return clamp(hermite(w0, w1, RATE[i] * len, RATE[i + 1] * len, (p - a) / len), 0, N - 1);
      }
    }
  }
  return p <= 0 ? 0 : N - 1;
}

/** Posisi, target, dan FOV kamera untuk progres scroll. */
export function sampleCamera(progress) {
  const w = warpProgress(progress);
  const t = w / (N - 1);
  const pos = POSITION.getPoint(t);
  const tgt = TARGET.getPoint(t);
  const i = Math.min(Math.floor(w), N - 2);
  const f = w - i;
  const fov = KEYS[i].fov + (KEYS[i + 1].fov - KEYS[i].fov) * f;
  return {
    position: [pos.x, pos.y, pos.z].map(round),
    target: [tgt.x, tgt.y, tgt.z].map(round),
    fov: round(fov),
  };
}

/** Untuk layar potret, perlebar FOV vertikal agar lebar pandang sama seperti aspect 1 (maks 70°). */
export function fitFov(baseFov, aspect) {
  if (aspect >= 1) return baseFov;
  const half = (baseFov * Math.PI) / 360;
  const v = (2 * Math.atan(Math.tan(half) / aspect) * 180) / Math.PI;
  return Math.min(70, v);
}
