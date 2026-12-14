// Penunjuk tepi layar: bila benda yang bisa diketuk berada di luar layar (mis. naga di belakang kamera),
// tombolnya ditempel di tepi layar ke arah benda itu, lengkap dengan sudut panahnya.

/**
 * `dir`: arah benda dalam ruang kamera ({ x: kanan, y: atas }); w, h: ukuran layar; margin: jarak dari tepi.
 * Hasil: { x, y } titik di tepi (piksel, y ke bawah) dan `angle` arah panah (radian, 0 = kanan, −π/2 = atas).
 */
export function edgePoint(dir, w, h, margin = 56) {
  let dx = dir.x, dy = -dir.y; // layar: y ke bawah
  if (Math.hypot(dx, dy) < 1e-6) { dx = -1; dy = 0; } // tepat di belakang: tunjuk ke kiri
  const hw = w / 2 - margin, hh = h / 2 - margin;
  const t = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  const x = Math.min(w - margin, Math.max(margin, w / 2 + dx * t));
  const y = Math.min(h - margin, Math.max(margin, h / 2 + dy * t));
  return { x, y, angle: Math.atan2(dy, dx) };
}
