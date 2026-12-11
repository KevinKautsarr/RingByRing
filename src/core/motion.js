/** Anggaran efek & gerak berdasarkan preferensi pengguna dan perangkat (spec §9, §10). */
export function getMotionConfig({ reducedMotion, isTouch, width }) {
  const mobile = width < 768;
  return {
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
