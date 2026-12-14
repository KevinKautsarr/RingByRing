// Autopilot pulang: arahkan naga ke atas tempat hinggapnya. Jauh: berbelok seperti biasa (batas dunia tetap
// berlaku). Dekat (< 16): moncong langsung dibidikkan ke titik itu dan badan ditarik lembut — tanpa ini
// radius belok minimum bisa membuatnya berputar-putar di sekitar titik tanpa pernah sampai.

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp1 = v => Math.max(-1, Math.min(1, v));

/** Satu langkah pulang. Mengembalikan true bila sudah sampai (< 3 satuan). */
export function flyHome(flight, land, dt, bounds) {
  const s = flight.state, p = s.position;
  let dx = land.x - p.x, dy = land.y - p.y, dz = land.z - p.z;
  const dist = Math.hypot(dx, dy, dz);
  const turn = clamp1(wrap(Math.atan2(dx, dz) - s.heading) * 2);
  flight.step({ throttle: dist > 40 ? 0.6 : -0.6, turn, climb: clamp1(dy * 0.25) }, dt, bounds);
  if (dist < 16) {
    dx = land.x - p.x; dz = land.z - p.z;
    s.heading += wrap(Math.atan2(dx, dz) - s.heading) * (1 - Math.exp(-4 * dt));
    const k = 1 - Math.exp(-2.5 * dt);
    p.x += (land.x - p.x) * k; p.y += (land.y - p.y) * k; p.z += (land.z - p.z) * k;
  }
  return Math.hypot(land.x - p.x, land.y - p.y, land.z - p.z) < 3;
}
