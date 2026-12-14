import { chapterRanges } from './chapters.js';
import KEYS from './data/cameraKeys.json';

/**
 * Titik-titik progres untuk "pemanasan" GPU di balik layar muat: tepi & tengah tiap bab plus tiap key
 * kamera. Merender adegan di titik-titik ini sekali menyiapkan setiap varian shader, geometri, dan
 * tekstur yang akan muncul, jadi tidak ada sentakan saat sesuatu tampil pertama kali di tengah scroll.
 */
export function warmupPoints() {
  const pts = new Set(KEYS.map(k => k.at));
  for (const r of chapterRanges()) {
    const len = r.end - r.start;
    for (const f of [0.04, 0.3, 0.5, 0.7, 0.96]) pts.add(Math.round((r.start + len * f) * 1e6) / 1e6);
  }
  return [...pts].filter(p => p >= 0 && p <= 1).sort((a, b) => a - b);
}

/**
 * Resolusi adaptif: bila rata-rata frame lambat (> slowMs) selama ~1 s, rasio piksel turun satu langkah;
 * bila cepat (< fastMs) selama ~4 s, naik lagi. Level yang ternyata terlalu berat segera setelah dicoba
 * menjadi batas atas baru, jadi resolusi tidak naik-turun terus.
 */
export function createResolutionGovernor({ cap, floor, step = 0.25, slowMs = 22, fastMs = 17.5 }) {
  let ratio = cap;
  let ceiling = cap;
  let sum = 0, count = 0, window = 0;
  let fastFor = 0;
  let sinceRaise = Infinity;
  const settle = () => { sum = 0; count = 0; window = 0; };
  return {
    get ratio() { return ratio; },
    /** Masukkan durasi satu frame (ms). Mengembalikan rasio baru bila berubah, selain itu null. */
    sample(ms) {
      if (!(ms > 0) || ms > 250) return null; // tab tersembunyi, jeda debugger, dll.
      sum += ms; count++; window += ms; sinceRaise += ms;
      if (window < 1000) return null;
      const avg = sum / count;
      settle();
      if (avg > slowMs && ratio > floor) {
        if (sinceRaise < 3000) ceiling = ratio - step; // baru saja naik dan langsung berat: jangan coba lagi
        ratio = Math.max(floor, ratio - step);
        fastFor = 0;
        return ratio;
      }
      fastFor = avg < fastMs ? fastFor + 1 : 0;
      if (fastFor >= 4 && ratio < ceiling) {
        ratio = Math.min(ceiling, ratio + step);
        fastFor = 0;
        sinceRaise = 0;
        return ratio;
      }
      return null;
    },
  };
}
