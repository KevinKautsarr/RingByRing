// Tahap perkecambahan biji (tipe epigeal, seperti kacang) sebagai fungsi murni dari bab & progres lokal.
// Urutan mengikuti biologi: biji menyerap air & membengkak → kulit biji retak → akar lembaga (radikula)
// keluar lebih dulu dan tumbuh ke bawah → hipokotil tumbuh ke atas membentuk kait yang melindungi
// kotiledon saat menembus tanah → kait meluruskan diri di permukaan → kotiledon membuka & menghijau →
// daun sejati pertama muncul di antara kotiledon.
import { clamp01 } from './easing.js';

const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
const easeInOut = t => { t = clamp01(t); return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; };

/** Panjang hipokotil penuh, dan panjang bagian bawah tanah (dari lembaga sampai permukaan). */
export const SHOOT_LEN = 0.85;
export const SHOOT_SURFACE = 0.5;

const BEFORE = { swell: 1, crack: 0, radicle: 0, rootHairs: 0, laterals: 0, shoot: 0, hook: Math.PI, cotOpen: 0, cotGreen: 0, leaves: 0, crumbs: 0 };
const DONE = { swell: 1.2, crack: 1, radicle: 1, rootHairs: 1, laterals: 1, shoot: 1, hook: 0, cotOpen: 1, cotGreen: 1, leaves: 1, crumbs: 1 };

/**
 * @returns semua nilai 0–1 kecuali `swell` (skala biji) dan `hook` (sudut kait, radian; π = menunduk penuh)
 *   shoot = panjang hipokotil relatif terhadap SHOOT_LEN.
 */
export function germinationPose(chapter) {
  const { id, local: l } = chapter;
  if (id === 'intro') return { ...BEFORE };
  if (id === 'biji') return { ...BEFORE, swell: 1 + 0.2 * smooth((l - 0.3) / 0.7) };
  if (id !== 'tunas') return { ...DONE };

  const shoot = easeInOut((l - 0.22) / 0.53);
  const len = shoot * SHOOT_LEN;
  // kait tetap menunduk selama ujungnya masih di dalam tanah, lalu lurus setelah menembus permukaan
  const out = (len - SHOOT_SURFACE) / 0.2;
  return {
    swell: 1.2,
    crack: smooth(l / 0.12),
    radicle: smooth((l - 0.06) / 0.5) * 0.86 + smooth((l - 0.56) / 0.44) * 0.14,
    rootHairs: smooth((l - 0.3) / 0.3),
    laterals: smooth((l - 0.45) / 0.45),
    shoot,
    hook: Math.PI * (1 - smooth(out)),
    cotOpen: smooth((l - 0.72) / 0.16),
    cotGreen: smooth((l - 0.6) / 0.22),
    leaves: smooth((l - 0.84) / 0.16),
    crumbs: clamp01((len - SHOOT_SURFACE + 0.03) / 0.14),
  };
}
