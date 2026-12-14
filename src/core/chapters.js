import CHAPTER_DATA from './data/chapters.json';

export const CHAPTERS = CHAPTER_DATA;

const TOTAL = CHAPTERS.reduce((s, c) => s + c.weight, 0);

const RANGES = (() => {
  let acc = 0;
  return CHAPTERS.map(c => {
    const start = acc / TOTAL;
    acc += c.weight;
    return { id: c.id, start, end: acc / TOTAL };
  });
})();

export const clamp01 = v => Math.min(1, Math.max(0, v));
const round = v => Math.round(v * 1e9) / 1e9;

/** Rentang progres global (0–1) setiap bab, berurutan tanpa celah. */
export function chapterRanges() {
  return RANGES.map(r => ({ ...r }));
}

/** Bab aktif untuk progres global; progres di luar 0–1 di-clamp. */
export function getChapterState(progress) {
  const p = clamp01(Number.isFinite(progress) ? progress : 0);
  let index = RANGES.findIndex(r => p < r.end);
  if (index === -1) index = RANGES.length - 1;
  const r = RANGES[index];
  return { index, id: r.id, local: round(clamp01((p - r.start) / (r.end - r.start))) };
}
