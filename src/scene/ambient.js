const TAU = Math.PI * 2;

/** Gerakan ambient berbasis waktu (spec §13.4). Tidak bergantung pada scroll. */
export function createAmbient({ reducedMotion }) {
  return {
    /** Pulau naik-turun ±0.05, periode 6 detik. */
    islandOffset(t) {
      return reducedMotion ? 0 : 0.05 * Math.sin((TAU * t) / 6);
    },
    /** Ayunan idle kamera ±0.08, periode 8 detik. */
    cameraIdle(t) {
      if (reducedMotion) return [0, 0, 0];
      const p = (TAU * t) / 8;
      return [0.08 * Math.sin(p), 0.04 * Math.sin(2 * p), 0.08 * Math.cos(p)];
    },
    /** Kecepatan awan (unit/detik) dari kekuatan angin; 4× lebih lambat saat reduced-motion. */
    cloudSpeed(wind) {
      return (0.2 + 0.8 * wind) / (reducedMotion ? 4 : 1);
    },
  };
}
