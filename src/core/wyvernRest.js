// Wyvern di pulau tetangga: tidur sepanjang cerita, bangun di awal bab terakhir. Fungsi murni → mudah diuji.

const smooth = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

/**
 * Dari cerita saja wyvern selalu tidur (0), bab terakhir pun; ia bangun hanya saat ada yang datang
 * menungganginya (lihat `wakeUp()` pada wyvern). Dipertahankan sebagai fungsi supaya mudah diubah.
 */
export function wakeOf(state) {
  void state;
  return 0;
}

const TAIL_LAG = 0.025; // detik per ruas: gelombang ekor menjalar dari pangkal ke ujung

/**
 * Pose istirahat pada tingkat bangun `awake` (0–1) dan waktu `t`.
 * lie: 1 = berbaring meringkuk; neckLift: 0 = kepala di tanah, 1 = tegak; headYaw: menoleh;
 * breathe: naik-turun dada; wingFold: 1 = terlipat; tailWave(k): goyang ruas ekor ke-k (radian).
 */
export function restPose(awake, t) {
  const a = smooth(awake);
  const period = 4 - a; // napas tidur lebih lambat
  const breathe = Math.sin((2 * Math.PI * t) / period) * (0.04 - 0.015 * a);
  // menoleh pelan ke sekeliling saat bangun: dua gelombang lambat bertumpuk
  const look = Math.sin(t * 0.37) * 0.55 + Math.sin(t * 0.13 + 1.7) * 0.3;
  const amp = 0.012 + 0.03 * a;
  return {
    lie: 1 - a,
    neckLift: a,
    headYaw: look * a,
    breathe,
    wingFold: 1,
    tailWave: k => amp * Math.sin(1.3 * (t - k * TAIL_LAG) * Math.PI * 2 / 2.6), // besar ayunan per ruas diatur pemakai
  };
}
