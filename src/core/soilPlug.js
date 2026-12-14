// Seberapa terbuka irisan tanah di depan pulau (0 = pulau utuh, 1 = potongan tanah terlihat penuh).
// Pulau utuh selama burung membawa biji; tanah terbelah tepat saat kamera menukik ke biji; menutup
// kembali ketika tunas berubah menjadi pohon muda, dan tetap tertutup sampai akhir cerita.
import { chapterRanges } from './chapters.js';

const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

const RANGES = chapterRanges();
const BY_ID = Object.fromEntries(RANGES.map(r => [r.id, r]));
const at = (id, l) => BY_ID[id].start + l * (BY_ID[id].end - BY_ID[id].start);

export const OPEN = [at('intro', 0.86), at('biji', 0.25)];
export const CLOSE = [at('tumbuh', 0.1), at('tumbuh', 0.42)];

/** @param chapter {id, index, local} dari getSceneState */
export function soilOpen(chapter) {
  const r = RANGES[chapter.index];
  const p = r.start + chapter.local * (r.end - r.start);
  const opening = smooth((p - OPEN[0]) / (OPEN[1] - OPEN[0]));
  const closing = smooth((p - CLOSE[0]) / (CLOSE[1] - CLOSE[0]));
  return Math.min(opening, 1 - closing);
}
