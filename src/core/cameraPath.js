import { CatmullRomCurve3, Vector3 } from 'three';
import KEYS from './data/cameraKeys.json';

const N = KEYS.length;
const DRIFT = 0.015; // setengah drift di zona tahan (total 3% segmen, spec §7)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = t => t * t * (3 - 2 * t);
const round = v => Math.round(v * 1e6) / 1e6 + 0; // + 0: -0 menjadi 0

const toCurve = field => new CatmullRomCurve3(KEYS.map(k => new Vector3(...k[field])), false, 'centripetal');
const POSITION = toCurve('position');
const TARGET = toCurve('target');
const ZONES = KEYS.map(k => ({ start: k.at - k.hold / 2, end: k.at + k.hold / 2 }));

/** Progres global -> parameter kurva 0…N−1, dengan zona tahan di setiap key. */
export function warpProgress(progress) {
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  for (let i = 0; i < N; i++) {
    const z = ZONES[i];
    if (p >= z.start && p <= z.end) {
      const u = (p - z.start) / (z.end - z.start);
      return clamp(i - DRIFT + 2 * DRIFT * u, 0, N - 1);
    }
    const next = ZONES[i + 1];
    if (next && p > z.end && p < next.start) {
      const u = smoothstep((p - z.end) / (next.start - z.end));
      return clamp(i + DRIFT + (1 - 2 * DRIFT) * u, 0, N - 1);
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
