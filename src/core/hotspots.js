// Titik yang bisa disentuh di tiap bab: membuka kartu penjelasan dan (bila ada) membuat sesuatu
// terjadi di adegan. `anchor` dinamai; adegan yang menentukan posisinya di dunia 3D.
import HOTSPOTS_DATA from './data/hotspots.json';

export const HOTSPOTS = HOTSPOTS_DATA;

const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/**
 * Hotspot yang tampil sekarang, dengan opasitas (muncul/hilang lembut di tepi jendela waktunya).
 * `canRide`: perangkat laptop; hotspot `desktopOnly` (tunggang naga) hanya muncul bila benar.
 */
export function activeHotspots(state, { canRide = false } = {}) {
  const { id, local } = state.chapter;
  const out = [];
  for (const h of HOTSPOTS) {
    if (h.chapter !== id) continue;
    if (h.desktopOnly && !canRide) continue;
    const [a, b] = h.window ?? [0.2, 0.85];
    const o = Math.min(smooth((local - a) / 0.06), 1 - smooth((local - (b - 0.06)) / 0.06));
    if (o > 0.001) out.push({ ...h, opacity: o });
  }
  return out;
}
