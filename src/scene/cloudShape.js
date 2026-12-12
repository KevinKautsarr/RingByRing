import { Color, Float32BufferAttribute, IcosahedronGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/scatter.js';

// Awan cumulus: tumpukan gumpalan bulat (lebih besar di tengah, puncak menjulang), dasar yang ikut
// bergelombang tak beraturan (tidak terpotong rata), dan warna per-titik — puncak putih, perut kebiruan teduh.
const TOP = new Color('#FFFFFF');
const BELLY = new Color('#B9C3D3');

export function cloudGeometry(seed) {
  const rand = mulberry32(seed * 97 + 13);
  const puffs = [];
  const n = 9 + Math.floor(rand() * 5);
  const span = 1.5 + rand() * 0.6;
  for (let k = 0; k < n; k++) {
    const x = (k / (n - 1) - 0.5) * 2 * span + (rand() - 0.5) * 0.3;
    const centre = 1 - Math.abs(x) / (span + 0.4);
    const r = 0.38 + centre * (0.45 + rand() * 0.25);
    const z = (rand() - 0.5) * 0.7 * centre;
    puffs.push(new IcosahedronGeometry(r, 2).translate(x, r * 0.45 + rand() * 0.12, z));
  }
  // dua-tiga gumpalan atas yang menjulang di tengah
  for (let k = 0; k < 2 + Math.floor(rand() * 2); k++) {
    const r = 0.45 + rand() * 0.25;
    puffs.push(new IcosahedronGeometry(r, 2).translate((rand() - 0.5) * span * 0.8, 0.75 + rand() * 0.3, (rand() - 0.5) * 0.3));
  }
  // gumpalan kecil yang menggantung di bawah: perut awan bergelombang
  for (let k = 0; k < 2 + Math.floor(rand() * 3); k++) {
    const r = 0.3 + rand() * 0.25;
    puffs.push(new IcosahedronGeometry(r, 2).translate((rand() - 0.5) * span * 1.4, -0.05 - rand() * 0.25, (rand() - 0.5) * 0.4));
  }
  const g = mergeGeometries(puffs.map(p => { p.deleteAttribute('uv'); return p; }));
  const pos = g.attributes.position;
  let maxY = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < 0) pos.setY(i, y * 0.7); // perut sedikit dipipihkan, tetap membulat
    maxY = Math.max(maxY, pos.getY(i));
  }
  const col = [];
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getY(i) / maxY)) ** 0.7;
    c.copy(BELLY).lerp(TOP, t);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
