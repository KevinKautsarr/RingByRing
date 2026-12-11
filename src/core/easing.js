export const clamp01 = v => Math.min(1, Math.max(0, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/** Overshoot kecil lalu kembali ke 1 (GSAP "back.out"). */
export function backOut(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const s = 1.70158;
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}

/** Hash deterministik 0–1 dari bilangan bulat. */
export function hash01(i) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
