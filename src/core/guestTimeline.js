// Jadwal tamu pohon sepanjang cerita: kapan datang, menetap, dan pergi (fungsi murni dari bab & progres).
//  robin     : datang terbang di awal musim semi, pergi di akhir musim semi
//  tupai     : muncul dari dalam daun di awal musim panas; awal musim gugur melompat turun ke tanah;
//              akhir musim gugur memanjat batang dan masuk ke drey (tidur sepanjang musim dingin)
//  pelatuk   : datang terbang di awal musim gugur, terbang pergi setelah lubang selesai
//  burung hantu: datang ke lubang di awal musim dingin, pergi sebelum badai di bab tumbang
// phase: 'away' | 'arrive' | 'here' | 'drop' | 'leave';  u: kemajuan fase (0–1)

const span = (l, a, b) => Math.min(1, Math.max(0, (l - a) / (b - a)));

export const GUEST_WINDOWS = {
  robin: { semi: { arrive: [0, 0.16], leave: [0.88, 1] } },
  squirrel: { panas: { arrive: [0, 0.16] }, gugur: { drop: [0, 0.18], leave: [0.82, 1] } },
  woodpecker: { gugur: { arrive: [0, 0.1], leave: [0.66, 0.78] } },
  owl: { dingin: { arrive: [0, 0.16] }, tumbang: { leave: [0.04, 0.24] } },
};

export function guestPhase(id, chapterId, l) {
  const w = GUEST_WINDOWS[id]?.[chapterId];
  if (!w) return { phase: 'away', u: 0 };
  for (const phase of ['arrive', 'drop']) {
    const r = w[phase];
    if (r && l < r[1]) return { phase, u: span(l, r[0], r[1]) };
  }
  if (w.leave) {
    if (l >= w.leave[1]) return { phase: 'away', u: 1 };
    if (l >= w.leave[0]) return { phase: 'leave', u: span(l, w.leave[0], w.leave[1]) };
  }
  return { phase: 'here', u: 0 };
}
