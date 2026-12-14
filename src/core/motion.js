/** Anggaran efek & gerak berdasarkan preferensi pengguna dan perangkat (spec §9, §10). */
export function getMotionConfig({ reducedMotion, isTouch, width }) {
  const mobile = width < 768;
  return {
    mobile,
    reducedMotion: Boolean(reducedMotion),
    scrub: reducedMotion ? false : 1,
    particles: !reducedMotion,
    maxParticles: reducedMotion ? 0 : mobile ? 250 : 600,
    shadowSize: mobile ? 1024 : 2048,
    bloom: !mobile,
    parallax: !reducedMotion && !isTouch,
    shake: !reducedMotion,
    pixelRatioCap: mobile ? 1.5 : 2,
  };
}

/**
 * Inersia scroll (pengganti `scrub: 1`): progres tampilan mengejar progres scroll dengan
 * konstanta waktu 0.33 s (≈95% dalam 1 s). Tidak pernah melewati target.
 */
export function smoothProgress(current, target, dt, tau = 0.33) {
  const next = current + (target - current) * (1 - Math.exp(-Math.max(0, dt) / tau));
  return Math.abs(target - next) < 1e-4 ? target : next;
}
