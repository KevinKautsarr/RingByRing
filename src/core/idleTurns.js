// Giliran hewan di bab "Rumah Baru" saat pengunjung tidak berinteraksi: satu hewan menjalankan aksi
// besarnya (berlari, melompat ke rumput, terbang memutar), lalu jeda alami, lalu hewan lain —
// tidak pernah dua sekaligus, tidak pernah hewan yang sama dua kali berturut-turut.
// Sentuhan pengguna selalu didahulukan; setelahnya giliran otomatis menunggu sebentar.
// Deterministik dari seed: tidak ada Math.random tersembunyi.

import { mulberry32 } from './scatter.js';

const FIRST_DELAY = 2.5;   // setelah rumah terlihat, tunggu sebentar sebelum hewan pertama
const GAP = [3, 7];        // jeda antar giliran (detik)
const AFTER_TOUCH = 8;     // setelah pengunjung menyentuh hewan

/**
 * @param {{ ids: string[], durOf: (id: string) => number, seed?: number }} opts
 * @returns {{ update(t: number, ready: boolean): ({ id: string, variant: number } | null), userPoked(t: number, id: string): void }}
 */
export function createIdleTurns({ ids, durOf, seed = 1 }) {
  const rand = mulberry32(seed);
  let nextAt = null;   // waktu giliran berikutnya boleh dimulai (null = belum dijadwalkan)
  let last = null;     // hewan giliran terakhir
  let wasReady = false;

  const pick = () => {
    const pool = ids.filter(id => id !== last);
    return pool[Math.floor(rand() * pool.length) % pool.length];
  };
  const later = t => { if (nextAt === null || t > nextAt) nextAt = t; };

  return {
    update(t, ready) {
      // tak siap: tunda saja, jangan hapus jadwal — aksi yang sedang berjalan & jeda setelah sentuhan tetap dihormati
      if (!ready) { wasReady = false; return null; }
      if (!wasReady) { wasReady = true; later(t + FIRST_DELAY); }
      if (t < nextAt) return null;
      const id = pick();
      last = id;
      nextAt = t + durOf(id) + GAP[0] + rand() * (GAP[1] - GAP[0]);
      return { id, variant: rand() };
    },
    userPoked(t, id) {
      // aksi yang sedang berjalan dibiarkan selesai; tidak ada giliran baru sampai semuanya tenang
      later(t + (durOf(id) || 0) + AFTER_TOUCH);
    },
  };
}
