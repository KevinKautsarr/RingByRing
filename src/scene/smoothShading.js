// Bayangan halus untuk geometri "sup segitiga" (tanpa indeks, warna per bidang) dengan sudut lipat:
// titik-titik di posisi yang sama berbagi normal rata-rata dari bidang-bidang yang sudutnya landai
// (badan, leher, ekor tampak membulat), tetapi tetap tajam di lipatan curam (ujung duri, tepi sirip,
// cakar). Warna (& atribut lain) bisa ikut dirata-rata di kelompok yang sama → gradasi lembut, bukan
// tambalan per bidang.

/**
 * @param geo BufferGeometry tanpa indeks.
 * @param opts.crease sudut lipat (derajat): bidang yang lebih curam dari ini tidak saling menghaluskan.
 * @param opts.blend nama atribut yang ikut dirata-rata (mis. ['color']).
 * @param opts.ranges [[awal, jumlah], …] bagian yang dihaluskan terpisah (mis. kulit & selaput).
 */
export function smoothShading(geo, { crease = 55, blend = [], ranges = null } = {}) {
  const pos = geo.attributes.position.array;
  const n = pos.length / 3;
  const parts = ranges ?? [[0, n]];
  const faceN = new Float32Array(n); // normal bidang (berbobot luas) per segitiga, 3 komponen
  const unit = new Float32Array(n);
  for (let f = 0; f < n / 3; f++) {
    const a = f * 9;
    const ux = pos[a + 3] - pos[a], uy = pos[a + 4] - pos[a + 1], uz = pos[a + 5] - pos[a + 2];
    const vx = pos[a + 6] - pos[a], vy = pos[a + 7] - pos[a + 1], vz = pos[a + 8] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z) || 1;
    faceN[f * 3] = x; faceN[f * 3 + 1] = y; faceN[f * 3 + 2] = z;
    unit[f * 3] = x / l; unit[f * 3 + 1] = y / l; unit[f * 3 + 2] = z / l;
  }
  const cosC = Math.cos((crease * Math.PI) / 180);
  const normal = new Float32Array(n * 3);
  const attrs = blend.map(name => geo.attributes[name]).filter(Boolean);
  const out = attrs.map(a => new Float32Array(a.array.length));
  const q = v => Math.round(v * 1e4);
  for (const [start, count] of parts) {
    const groups = new Map();
    for (let i = start; i < start + count; i++) {
      const k = `${q(pos[i * 3])},${q(pos[i * 3 + 1])},${q(pos[i * 3 + 2])}`;
      const g = groups.get(k);
      if (g) g.push(i); else groups.set(k, [i]);
    }
    for (const g of groups.values()) {
      for (const i of g) {
        const f = (i / 3) | 0;
        let nx = 0, ny = 0, nz = 0, m = 0;
        const sums = attrs.map(a => new Float64Array(a.itemSize));
        for (const j of g) {
          const h = (j / 3) | 0;
          if (unit[f * 3] * unit[h * 3] + unit[f * 3 + 1] * unit[h * 3 + 1] + unit[f * 3 + 2] * unit[h * 3 + 2] < cosC) continue;
          nx += faceN[h * 3]; ny += faceN[h * 3 + 1]; nz += faceN[h * 3 + 2];
          attrs.forEach((a, k) => { for (let c = 0; c < a.itemSize; c++) sums[k][c] += a.array[j * a.itemSize + c]; });
          m++;
        }
        const l = Math.hypot(nx, ny, nz) || 1;
        normal[i * 3] = nx / l; normal[i * 3 + 1] = ny / l; normal[i * 3 + 2] = nz / l;
        attrs.forEach((a, k) => { for (let c = 0; c < a.itemSize; c++) out[k][i * a.itemSize + c] = sums[k][c] / m; });
      }
    }
  }
  return { normal, blended: Object.fromEntries(attrs.map((a, k) => [blend.filter(b => geo.attributes[b])[k], out[k]])) };
}
