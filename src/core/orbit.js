// Memutar pandangan di sekitar titik fokus kamera cerita. Gulir tetap menggerakkan cerita; seret
// memutar (bebas 360° di atas tanah) dan memiringkan pandangan, lalu kembali saat cerita bergulir.

const TAU = Math.PI * 2;

/** Batas putaran: bebas mengelilingi (360°) di atas tanah; di dalam potongan tanah hanya sedikit (dindingnya dekat). */
export function orbitLimit(state) {
  const under = state.undergroundDetail ?? 0;
  if (under < 0.02) return Infinity;
  return Math.PI / 2 * (1 - under) + 0.35 * under;
}

/** Batas kemiringan [bawah, atas] (radian): melihat dari lebih tinggi atau lebih rendah; di dalam tanah tidak. */
export function pitchLimits(state) {
  const under = state.undergroundDetail ?? 0;
  if (under > 0.02) return [0, 0];
  return [-0.15, 0.8]; // sedikit lebih rendah saja: kamera dekat tidak menembus tanah
}

/**
 * Posisi kamera diputar `yaw` radian mengelilingi sumbu tegak yang melewati `target`, lalu dimiringkan
 * `pitch` radian (positif = naik, melihat ke bawah dari atas). Jarak ke target tetap.
 */
export function orbitPosition(position, target, yaw, pitch = 0) {
  if (!yaw && !pitch) return position.slice();
  let dx = position[0] - target[0], dz = position[2] - target[2];
  const dy = position[1] - target[1];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  [dx, dz] = [dx * c + dz * s, -dx * s + dz * c];
  if (!pitch) return [target[0] + dx, position[1], target[2] + dz];
  const hd = Math.hypot(dx, dz), len = Math.hypot(hd, dy);
  const elev = Math.max(-0.25, Math.min(1.35, Math.atan2(dy, hd) + pitch));
  const k = (len * Math.cos(elev)) / (hd || 1);
  return [target[0] + dx * k, target[1] + len * Math.sin(elev), target[2] + dz * k];
}

/**
 * Satu langkah: `drag`/`dragPitch` = perubahan sudut dari seretan pengguna (radian) pada frame ini.
 * Sudut mengejar target dengan redaman; saat cerita bergulir, target kembali ke 0 lewat jalan terpendek.
 */
export function stepOrbit(o, { drag = 0, dragPitch = 0, limit, pitch: pl = [0, 0], scrolling, dt }) {
  let { yaw, target } = o;
  let pitch = o.pitch ?? 0, pt = o.pitchTarget ?? 0;
  let t = Math.max(-limit, Math.min(limit, target + drag));
  if (!Number.isFinite(limit)) {
    // putaran penuh: geser keduanya sekelipatan 360° agar kembali ke bingkai cerita lewat jalan terpendek
    const n = Math.round(t / TAU);
    t -= n * TAU;
    yaw -= n * TAU;
  }
  pt = Math.max(pl[0], Math.min(pl[1], pt + dragPitch));
  if (scrolling && !drag) t *= Math.exp(-dt * 2.2);
  if (scrolling && !dragPitch) pt *= Math.exp(-dt * 2.2);
  const k = 1 - Math.exp(-dt * 9);
  const y = Math.max(-limit, Math.min(limit, yaw + (t - yaw) * k));
  pitch = Math.max(pl[0], Math.min(pl[1], pitch + (pt - pitch) * k));
  const zero = v => (Math.abs(v) < 1e-5 ? 0 : v);
  return {
    yaw: Math.abs(y) < 1e-5 && Math.abs(t) < 1e-5 ? 0 : y,
    target: t,
    pitch: zero(pitch) || (Math.abs(pt) < 1e-5 ? 0 : pitch),
    pitchTarget: zero(pt),
  };
}
