import { Box3 } from 'three';

// Batas dunia yang tidak terlihat untuk mode tunggang naga. Dua lapis:
//  - `push`: dorongan lembut (percepatan) yang makin kuat saat naga mendekati batas — terasa seperti udara
//    yang mendorong balik, bukan dinding;
//  - `resolve`: lantai keras di bawahnya — titik yang tetap masuk dikembalikan ke permukaan + jarak aman,
//    lengkap dengan normal permukaan supaya gerak terbang bisa meluncur menyusurinya.
// Bentuk: lingkaran samping, plafon datar, tanah = bola besar (seperti daratan bawah), gunung = kerucut,
// pulau = bola.

const smooth = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

/**
 * @param {object} d
 * @param {number} [d.side=185] jari-jari batas samping (dari pusat dunia)
 * @param {number} [d.margin=20] jarak mulai dorongan dari batas samping, plafon & tanah
 * @param {number} [d.ceiling=70] tinggi plafon
 * @param {{radius:number, top:number}} [d.ground] bola tanah: puncak di `top` (y), jari-jari `radius`
 * @param {number} [d.clearance=3] jarak aman minimum di atas tanah
 * @param {{x:number,z:number,baseY:number,foot:number,height:number}[]} [d.mountains]
 * @param {{x:number,y:number,z:number,r:number}[]} [d.islands]
 */
export function createWorldBounds({
  side = 185, margin = 20, ceiling = 70, ground = { radius: 600, top: -30 }, clearance = 3,
  mountains = [], islands = [], strength = 40, body = 1.2,
} = {}) {
  const R = ground.radius;
  const groundAt = (x, z) => {
    const r2 = x * x + z * z;
    return ground.top - R + Math.sqrt(Math.max(0, R * R - r2));
  };
  const near = 6; // jangkauan dorongan gunung & pulau
  /** Jari-jari kerucut gunung pada ketinggian y (0 di atas puncak). */
  const coneR = (m, y) => m.foot * Math.max(0, 1 - (y - m.baseY) / m.height);

  function push(p, out) {
    out.x = 0; out.y = 0; out.z = 0;
    // samping
    const r = Math.hypot(p.x, p.z);
    if (r > side - margin && r > 1e-6) {
      const k = strength * smooth((r - (side - margin)) / margin) * 1.5;
      out.x -= (p.x / r) * k; out.z -= (p.z / r) * k;
    }
    // plafon
    if (p.y > ceiling - margin) out.y -= strength * smooth((p.y - (ceiling - margin)) / margin);
    // tanah
    const g = groundAt(p.x, p.z) + clearance;
    if (p.y < g + margin) out.y += strength * smooth((g + margin - p.y) / margin) * 1.5;
    // gunung: dorong keluar dari kerucut (menyamping & ke atas)
    for (const m of mountains) {
      const dx = p.x - m.x, dz = p.z - m.z, h = Math.hypot(dx, dz);
      const cr = coneR(m, p.y);
      if (cr <= 0 && p.y > m.baseY + m.height + near) continue;
      const gap = h - cr;
      if (gap < near) {
        const k = strength * smooth((near - gap) / near);
        if (h > 1e-6) { out.x += (dx / h) * k; out.z += (dz / h) * k; }
        out.y += k * 0.6;
      }
    }
    // pulau
    for (const s of islands) {
      const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z, d = Math.hypot(dx, dy, dz);
      const gap = d - s.r;
      if (gap < near && d > 1e-6) {
        const k = strength * smooth((near - gap) / near);
        out.x += (dx / d) * k; out.y += (dy / d) * k; out.z += (dz / d) * k;
      }
    }
    return out;
  }

  /** Kembalikan `p` ke luar semua batas keras (mengubah p). `p.normal` = normal permukaan terakhir, atau null. */
  function resolve(p) {
    let normal = null;
    const setN = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; normal = { x: x / l, y: y / l, z: z / l }; };
    for (const s of islands) {
      const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z, d = Math.hypot(dx, dy, dz), R = s.r + body;
      if (d < R) {
        const k = d > 1e-6 ? R / d : 0;
        if (k) { p.x = s.x + dx * k; p.y = s.y + dy * k; p.z = s.z + dz * k; setN(dx, dy, dz); } else { p.y = s.y + R; setN(0, 1, 0); }
      }
    }
    for (const m of mountains) {
      const dx = p.x - m.x, dz = p.z - m.z, h = Math.hypot(dx, dz);
      const cr = coneR(m, p.y) + (coneR(m, p.y) > 0 ? body : 0);
      if (h < cr) {
        // keluar menyamping ke permukaan kerucut (lebih alami daripada terangkat ke puncak)
        const ux = h > 1e-6 ? dx / h : 1, uz = h > 1e-6 ? dz / h : 0;
        p.x = m.x + ux * cr; p.z = m.z + uz * cr;
        setN(ux * m.height, m.foot, uz * m.height);
      }
    }
    const r = Math.hypot(p.x, p.z);
    if (r > side) { p.x *= side / r; p.z *= side / r; setN(-p.x, 0, -p.z); }
    if (p.y > ceiling) { p.y = ceiling; setN(0, -1, 0); }
    const g = groundAt(p.x, p.z) + clearance;
    if (p.y < g) { p.y = g; setN(0, 1, 0); }
    p.normal = normal;
    return p;
  }

  return { push, resolve, groundAt, side, ceiling };
}

/**
 * Deskriptor batas dari dunia yang sudah ada: gunung daratan bawah (posisi, kaki, tinggi dari bounding box),
 * pulau-pulau kepulauan (posisi, ukuran × 1,2) dan pulau utama.
 */
/** Pulau utama sebagai tiga bola: tanah & batu di bawahnya, ujung batu yang meruncing, tajuk pohon. */
export const MAIN_ISLAND = [{ x: 0, y: -3, z: 0, r: 5.5 }, { x: 0, y: -9, z: 0, r: 3 }, { x: 0, y: 5, z: 0, r: 4.5 }];

export function boundsFromWorld({ lowlands, archipelago }, { extra = MAIN_ISLAND } = {}) {
  const mountains = (lowlands?.mountains ?? []).map(m => {
    m.updateMatrixWorld(true);
    const box = new Box3().setFromObject(m); // gunung bisa berupa grup (lereng, batu, salju)
    return { x: m.position.x, z: m.position.z, baseY: m.position.y, foot: m.userData.foot, height: box.max.y - m.position.y };
  });
  // bukit rumput = kerucut landai; menara karst = tumpukan bola (dindingnya tegak, bukan kerucut)
  const towers = [];
  for (const h of lowlands?.hills ?? []) {
    if (h.kind === 'karst') {
      const n = Math.max(1, Math.ceil(h.height / (h.foot * 0.9)));
      for (let j = 0; j <= n; j++) towers.push({ x: h.x, y: h.baseY + (h.height - h.foot * 0.4) * (j / n), z: h.z, r: h.foot * 0.85 });
    } else mountains.push({ x: h.x, z: h.z, baseY: h.baseY, foot: h.foot, height: h.height });
  }
  // tiap pulau: tumpukan bola dari puncak (lebar) sampai ujung batu yang menggantung (sempit), dari kotak aslinya
  const islands = [];
  const box = new Box3();
  for (const isl of [...(archipelago?.islands ?? []), ...(archipelago?.distant ?? [])]) {
    isl.updateMatrixWorld(true);
    box.setFromObject(isl);
    if (box.isEmpty()) continue;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
    const half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    const h = box.max.y - box.min.y;
    const n = Math.max(1, Math.ceil(h / Math.max(0.8, half * 0.8)));
    for (let j = 0; j <= n; j++) {
      const f = j / n;
      const r = Math.max(0.6, half * (1 - 0.65 * f));
      const y = (box.max.y - r * 0.7) * (1 - f) + (box.min.y + r * 0.7) * f;
      islands.push({ x: cx, y, z: cz, r });
    }
  }
  islands.push(...extra, ...towers);
  return { mountains, islands };
}
