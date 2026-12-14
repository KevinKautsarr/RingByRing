const clamp01 = t => Math.min(1, Math.max(0, t));

/** '#RRGGBB' -> [r, g, b] dalam 0–1 */
export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255);
}

/** [r, g, b] 0–1 -> '#rrggbb' */
export function rgbToHex(rgb) {
  return '#' + rgb.map(v => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');
}

export function lerpHex(a, b, t) {
  const k = clamp01(t);
  const ca = hexToRgb(a), cb = hexToRgb(b);
  return rgbToHex(ca.map((v, i) => v + (cb[i] - v) * k));
}

/** Baur dua nilai bersarang: warna hex → lerpHex, angka → lerp, kunci `azim` → sudut terpendek, array/objek → rekursif. */
export function lerpDeep(a, b, t) {
  if (typeof a === 'number') return a + (b - a) * t;
  if (typeof a === 'string') return a.startsWith('#') ? lerpHex(a, b, t) : (t < 0.5 ? a : b);
  if (Array.isArray(a)) return a.map((v, k) => lerpDeep(v, b[k], t));
  const out = {};
  for (const key of Object.keys(a)) {
    // azimut = sudut kompas: baur lewat jalur terpendek (350° → 10° melewati 0°, bukan 180°)
    out[key] = key === 'azim' ? a[key] + ((((b[key] - a[key]) % 360) + 540) % 360 - 180) * t : lerpDeep(a[key], b[key], t);
  }
  return out;
}

export function lerpPalette(a, b, t) {
  const out = {};
  for (const key of Object.keys(a)) out[key] = lerpHex(a[key], b[key], t);
  return out;
}

/** WCAG relative luminance */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
