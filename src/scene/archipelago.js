import {
  Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
} from 'three';
import { mulberry32 } from '../core/scatter.js';

// Kepulauan di kejauhan (seperti gambar acuan): puluhan pulau melayang berbagai ukuran di segala arah,
// atas berumput, bawah batu meruncing; sebagian berpohon, berpuncak batu, atau berair terjun.
// Makin jauh makin larut dalam kabut langit — hanya bayang-bayang samar.

const GREEN = new Color('#5E9440'), ROCK = new Color('#6E655C'), TREE = new Color('#2F5A2E');
const COUNT = 20;

/** Geser titik-titik keliling secara acak agar tepinya tidak licin seperti silinder. */
function jag(geo, rand, amount, skipBelowY = -Infinity) {
  const p = geo.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < skipBelowY || (x === 0 && z === 0)) continue;
    const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    if (!seen.has(key)) seen.set(key, 1 + (rand() - 0.5) * amount);
    const k = seen.get(key);
    p.setXYZ(i, x * k, y, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function island(rand, size, waterMat) {
  const g = new Group();
  const mats = {
    top: new MeshStandardMaterial({ roughness: 1, flatShading: true, fog: false }),
    rock: new MeshStandardMaterial({ roughness: 1, flatShading: true, fog: false }),
    tree: new MeshStandardMaterial({ roughness: 1, flatShading: true, fog: false }),
  };
  const lip = size * 0.16;
  const top = new Mesh(jag(new CylinderGeometry(size, size * 0.94, lip, 9, 1), rand, 0.22), mats.top);
  top.name = 'Top';
  g.add(top);
  const depth = size * (1.3 + rand() * 1.1);
  const rockGeo = jag(new CylinderGeometry(size * 0.95, size * 0.05, depth, 8, 3), rand, 0.35, -depth / 2 + 0.01)
    .translate((rand() - 0.5) * size * 0.3, -lip / 2 - depth / 2, (rand() - 0.5) * size * 0.3);
  const rock = new Mesh(rockGeo, mats.rock);
  rock.name = 'Rock';
  g.add(rock);
  // pohon-pohon kecil di atas
  const trees = rand() < 0.65 ? 2 + Math.floor(rand() * 6) : 0;
  for (let i = 0; i < trees; i++) {
    const h = size * (0.25 + rand() * 0.25);
    const t = new Mesh(new ConeGeometry(h * 0.35, h, 5).translate(0, h / 2 + lip / 2, 0), mats.tree);
    const a = rand() * Math.PI * 2, r = size * (0.2 + rand() * 0.6);
    t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    t.name = 'Tree';
    g.add(t);
  }
  // puncak batu
  if (rand() < 0.35) {
    const h = size * (0.6 + rand() * 0.8);
    const pk = new Mesh(jag(new ConeGeometry(size * 0.4, h, 6, 2).translate(0, h / 2 + lip / 2, 0), rand, 0.3), mats.rock);
    pk.position.set((rand() - 0.5) * size * 0.6, 0, (rand() - 0.5) * size * 0.6);
    pk.name = 'Peak';
    g.add(pk);
  }
  // air terjun yang jatuh dari tepi lalu memudar
  if (size > 1 && rand() < 0.5) {
    const len = size * (3 + rand() * 3);
    const w = new Mesh(new PlaneGeometry(size * 0.14, len).translate(0, -len / 2, 0), waterMat);
    const a = rand() * Math.PI * 2;
    w.position.set(Math.cos(a) * size * 0.97, lip / 2, Math.sin(a) * size * 0.97);
    w.rotation.y = -a + Math.PI / 2;
    w.name = 'Waterfall';
    g.add(w);
  }
  g.traverse(o => { if (o.isMesh) o.matrixAutoUpdate = true; });
  g.userData = { size, mats };
  return g;
}

export function createArchipelago(parent, { seed = 404 } = {}) {
  const rand = mulberry32(seed);
  const group = new Group();
  group.name = 'Archipelago';
  parent.add(group);
  const waterMat = new MeshBasicMaterial({ color: '#E6F0F6', transparent: true, opacity: 0.45, fog: false, side: DoubleSide, depthWrite: false });
  const islands = [];
  for (let i = 0; i < COUNT; i++) {
    const big = i % 5 === 0;
    const size = big ? 2.2 + rand() * 1.2 : 0.45 + rand() * 1.15;
    const a = (i / COUNT) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const r = big ? 34 + rand() * 18 : 22 + rand() * 34;
    const isl = island(rand, size, waterMat);
    isl.position.set(Math.cos(a) * r, big ? -4.5 + rand() * 3.5 : -6 + rand() * 8, Math.sin(a) * r); // kebanyakan di bawah mata: puncak hijaunya terlihat
    isl.rotation.y = rand() * Math.PI * 2;
    isl.userData.haze = 0.3 + 0.35 * Math.min(1, Math.max(0, (r - 18) / 44));
    isl.name = `SkyIsland_${String(i).padStart(2, '0')}`;
    group.add(isl);
    islands.push(isl);
  }
  const sky = new Color(), c = new Color();
  return {
    group,
    islands,
    /** Warna mengikuti langit tiap musim; yang jauh makin pudar ke warna langit. */
    apply(state) {
      sky.set(state.palette.skyBottom);
      for (const isl of islands) {
        const { mats, haze } = isl.userData;
        const tint = (m, base, k) => {
          m.color.copy(c.copy(base).lerp(sky, haze * k));
          m.emissive.copy(sky).multiplyScalar(haze * k * 0.25);
        };
        // hijau di atas tetap terbaca walau jauh; batu di bawah lebih larut ke langit
        tint(mats.top, GREEN, 0.6);
        tint(mats.tree, TREE, 0.6);
        tint(mats.rock, ROCK, 0.85);
      }
      waterMat.color.copy(c.set('#E6F0F6').lerp(sky, 0.3));
    },
  };
}
