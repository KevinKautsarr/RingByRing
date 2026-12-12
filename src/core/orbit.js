// Memutar pandangan ke kiri/kanan di sekitar titik fokus kamera cerita. Gulir vertikal tetap
// menggerakkan cerita; seret horizontal hanya melihat sisi lain lalu kembali saat cerita bergulir.

/** Batas putaran: 90° ke tiap sisi di atas tanah; di dalam potongan tanah hanya sedikit (dindingnya dekat). */
export function orbitLimit(state) {
  const under = state.undergroundDetail ?? 0;
  return Math.PI / 2 * (1 - under) + 0.35 * under;
}

/** Posisi kamera diputar `yaw` radian mengelilingi sumbu tegak yang melewati `target`. */
export function orbitPosition(position, target, yaw) {
  if (!yaw) return position.slice();
  const dx = position[0] - target[0], dz = position[2] - target[2];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [target[0] + dx * c + dz * s, position[1], target[2] - dx * s + dz * c];
}

/**
 * Satu langkah: `drag` = perubahan sudut dari seretan pengguna (radian) pada frame ini.
 * yaw mengejar target dengan redaman; saat cerita bergulir, target kembali ke 0.
 */
export function stepOrbit({ yaw, target }, { drag = 0, limit, scrolling, dt }) {
  let t = Math.max(-limit, Math.min(limit, target + drag));
  if (scrolling && !drag) t *= Math.exp(-dt * 2.2);
  const k = 1 - Math.exp(-dt * 9);
  const y = Math.max(-limit, Math.min(limit, yaw + (t - yaw) * k));
  return { yaw: Math.abs(y) < 1e-5 && Math.abs(t) < 1e-5 ? 0 : y, target: t };
}
