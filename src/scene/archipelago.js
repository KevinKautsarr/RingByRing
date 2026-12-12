import {
  Color, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial,
} from 'three';
import { mulberry32 } from '../core/scatter.js';

// Kepulauan di kejauhan (seperti gambar acuan): puluhan pulau melayang berbagai ukuran di segala arah,
// atas berumput, bawah batu meruncing; sebagian berhutan, berpuncak batu, atau berupa tiang batu.
// Makin jauh makin larut dalam kabut langit — hanya bayang-bayang samar.

const GREEN = new Color('#5E9440'), ROCK = new Color('#6E655C'), TREE = new Color('#2F5A2E');
// sedikit tapi beragam: hutan lebat, rumpun pohon, tiang batu tinggi, berpuncak, padang
const KINDS = ['forest', 'grove', 'pillar', 'forest', 'peak', 'grove', 'pillar', 'meadow', 'forest', 'grove', 'peak', 'pillar'];
const BIG = new Set([0, 1, 4, 8]);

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

function island(rand, size, kind) {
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
  // tiang: batu tinggi yang hampir tegak (seperti acuan); lainnya meruncing ke bawah
  const pillar = kind === 'pillar';
  const depth = size * (pillar ? 3.2 + rand() * 1.4 : 1.3 + rand() * 1.1);
  const rockGeo = jag(new CylinderGeometry(size * 0.95, size * (pillar ? 0.35 : 0.05), depth, 8, pillar ? 5 : 3), rand, 0.35, -depth / 2 + 0.01)
    .translate((rand() - 0.5) * size * 0.3, -lip / 2 - depth / 2, (rand() - 0.5) * size * 0.3);
  const rock = new Mesh(rockGeo, mats.rock);
  rock.name = 'Rock';
  g.add(rock);
  const trees = { forest: 9 + Math.floor(rand() * 8), grove: 3 + Math.floor(rand() * 4), pillar: 2 + Math.floor(rand() * 3), peak: 1 + Math.floor(rand() * 3), meadow: Math.floor(rand() * 2) }[kind];
  for (let i = 0; i < trees; i++) {
    const h = size * (0.22 + rand() * 0.28);
    const t = new Mesh(new ConeGeometry(h * 0.35, h, 5).translate(0, h / 2 + lip / 2, 0), mats.tree);
    const a = rand() * Math.PI * 2, r = size * Math.sqrt(rand()) * 0.8;
    t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    t.name = 'Tree';
    g.add(t);
  }
  if (kind === 'peak') {
    const h = size * (0.8 + rand() * 0.8);
    const pk = new Mesh(jag(new ConeGeometry(size * 0.45, h, 6, 2).translate(0, h / 2 + lip / 2, 0), rand, 0.3), mats.rock);
    pk.position.set((rand() - 0.5) * size * 0.5, 0, (rand() - 0.5) * size * 0.5);
    pk.name = 'Peak';
    g.add(pk);
  }
  g.userData = { size, mats, kind };
  return g;
}

export function createArchipelago(parent, { seed = 404 } = {}) {
  const rand = mulberry32(seed);
  const group = new Group();
  group.name = 'Archipelago';
  parent.add(group);
  const islands = [];
  KINDS.forEach((kind, i) => {
    const big = BIG.has(i);
    const size = big ? 2.2 + rand() * 1.3 : kind === 'pillar' ? 0.7 + rand() * 0.6 : 0.5 + rand() * 1.0;
    const a = (i / KINDS.length) * Math.PI * 2 + (rand() - 0.5) * 0.3;
    const r = big ? 34 + rand() * 18 : 22 + rand() * 32;
    const isl = island(rand, size, kind);
    isl.position.set(Math.cos(a) * r, big ? -4.5 + rand() * 3.5 : -6 + rand() * 8, Math.sin(a) * r); // kebanyakan di bawah mata: puncak hijaunya terlihat
    isl.rotation.y = rand() * Math.PI * 2;
    isl.userData.haze = 0.3 + 0.35 * Math.min(1, Math.max(0, (r - 18) / 44));
    isl.name = `SkyIsland_${String(i).padStart(2, '0')}`;
    group.add(isl);
    islands.push(isl);
  });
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
    },
  };
}
