/** PRNG mulberry32: deterministik untuk seed yang sama. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Titik tersebar merata di cincin minRadius…radius (bidang XZ).
 * `avoid`: lingkaran terlarang [{x, z, r}]; `excludeAngle`: [dari, sampai] derajat atan2(z, x) yang dilarang.
 */
export function scatterOnDisc({ count, radius, minRadius = 0, seed, avoid = [], excludeAngle = null }) {
  const rand = mulberry32(seed);
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 200) {
    const r = Math.sqrt(rand() * (radius * radius - minRadius * minRadius) + minRadius * minRadius);
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const rotY = rand() * Math.PI * 2;
    const scale = 0.8 + rand() * 0.5;
    if (avoid.some(c => Math.hypot(x - c.x, z - c.z) < c.r)) continue;
    if (excludeAngle) {
      const deg = (Math.atan2(z, x) * 180) / Math.PI;
      if (deg > excludeAngle[0] && deg < excludeAngle[1]) continue;
    }
    out.push({ x, z, rotY, scale });
  }
  return out;
}
