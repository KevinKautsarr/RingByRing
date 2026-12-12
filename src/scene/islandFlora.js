import {
  BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry,
  InstancedMesh, Mesh, MeshStandardMaterial, Object3D,
} from 'three';
import { D2R, inCut, topY } from '../core/islandShape.js';
import { mulberry32 } from '../core/scatter.js';
import { lerpHex } from '../core/color.js';
import { applyWind } from './wind.js';
import { leafColorFor } from '../core/treePose.js';

// Flora di atas pulau, seperti pulau melayang di gambar acuan: rumpun pakis, bongkah batu berlumut,
// dan dua pohon tetangga yang lebih kecil di belakang. Semuanya mengikuti musim.
// Pohon tetangga baru tumbuh di musim semi, setelah pohon utama dewasa (benihnya dari pohon itu);
// daunnya mengikuti warna daun pohon utama (treePose), kecuali emas di musim gugur & gundul di musim dingin.

const SNOW = '#EEF2F6';
const CROWN = { gugur: '#E2A238', tumbang: '#33492E', rumah: '#5E8A3E' };
const SAME_AS_MAIN = ['semi', 'panas'];
const BEFORE = ['intro', 'biji', 'tunas', 'tumbuh'];
const smooth = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
/** Tumbuh selama musim semi (0 → 1); pohon kedua sedikit menyusul. */
export const neighbourGrowth = (state, k) => {
  const { id, local } = state.chapter;
  if (BEFORE.includes(id)) return 0;
  if (id !== 'semi') return 1;
  return smooth((local - 0.05 - k * 0.12) / 0.6);
};
const FERN = {
  intro: '#4F7A34', biji: '#4F7A34', tunas: '#5C8A3A', tumbuh: '#5C8A3A', semi: '#7FB04A',
  panas: '#4E8A38', gugur: '#A8662E', dingin: '#8A7A5E', tumbang: '#3E5A32', rumah: '#5C8E3C',
};
const MOSS = {
  intro: '#4E6B34', biji: '#4E6B34', tunas: '#5A7A38', tumbuh: '#5F8A3A', semi: '#7FA04A', panas: '#4F7F36',
  gugur: '#7D7B3C', dingin: '#5C6A4E', tumbang: '#45583A', rumah: '#53703A',
};

/** Boleh ditanami? Di luar irisan potong, jauh dari batang utama dan dari batang yang nanti tumbang. */
function clear(x, z) {
  const r = Math.hypot(x, z);
  if (r < 1.35 || r > 3.9) return false;
  const deg = ((Math.atan2(z, x) / D2R) + 360) % 360;
  if (inCut(deg) || inCut(deg - 8) || inCut(deg + 8)) return false;
  if (x < 0 && Math.abs(z) < 0.9) return false;
  return true;
}

export function floraLayout() {
  const rand = mulberry32(4242);
  // dua pohon tetangga, di kiri-belakang dan kanan-belakang
  const trees = [{ x: -2.55, z: -1.75, h: 1.55, s: 1 }, { x: 2.35, z: -2.1, h: 1.25, s: 0.85 }];
  const boulders = [];
  const ferns = [];
  const far = (p, list, d) => list.every(q => Math.hypot(p.x - q.x, p.z - q.z) > d);
  let guard = 0;
  while (boulders.length < 9 && guard++ < 2000) {
    const a = rand() * Math.PI * 2, r = 2.4 + rand() * 1.35;
    const p = { x: Math.cos(a) * r, z: Math.sin(a) * r, s: 0.16 + rand() * 0.22, rot: rand() * 6 };
    if (clear(p.x, p.z) && far(p, boulders, 0.9) && far(p, trees, 0.6)) boulders.push(p);
  }
  guard = 0;
  while (ferns.length < 46 && guard++ < 4000) {
    // pakis bergerombol: separuhnya di kaki batu dan pohon tetangga
    const near = rand() < 0.5 ? [...boulders, ...trees][Math.floor(rand() * (boulders.length + trees.length))] : null;
    let x, z;
    if (near) { const a = rand() * Math.PI * 2, d = 0.25 + rand() * 0.35; x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; }
    else { const a = rand() * Math.PI * 2, r = 1.6 + Math.sqrt(rand()) * 2.25; x = Math.cos(a) * r; z = Math.sin(a) * r; }
    const p = { x, z, s: 0.7 + rand() * 0.6, rot: rand() * 6 };
    if (clear(x, z) && far(p, boulders, 0.22) && far(p, ferns, 0.2)) ferns.push(p);
  }
  return { trees, boulders, ferns };
}

/** Satu rumpun pakis: tujuh daun menjuntai, tiap daun berupa pita berlekuk dengan anak daun. */
function fernGeometry() {
  const pos = [];
  const FR = 7, SEG = 7;
  for (let f = 0; f < FR; f++) {
    const yaw = (f / FR) * Math.PI * 2 + (f % 2) * 0.3;
    const len = 0.32 + (f % 3) * 0.05;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const pt = u => {
      // naik lalu melengkung turun ke luar
      const d = u * len, h = Math.sin(u * Math.PI * 0.85) * len * 0.75;
      return [cy * d, h, sy * d];
    };
    for (let k = 0; k < SEG; k++) {
      const u0 = k / SEG, u1 = (k + 1) / SEG;
      const a = pt(u0), b = pt(u1);
      const w = 0.075 * Math.sin(Math.PI * Math.min(1, u0 * 1.1 + 0.08)); // anak daun: lebar di tengah
      const px = -sy * w, pz = cy * w;
      // dua anak daun runcing di kiri & kanan tulang daun
      for (const s of [-1, 1]) {
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], (a[0] + b[0]) / 2 + s * px, (a[1] + b[1]) / 2 - w * 0.2, (a[2] + b[2]) / 2 + s * pz);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function neighbourTree(t, mats) {
  const g = new Group();
  g.position.set(t.x, topY(t.x, t.z) - 0.02, t.z);
  g.scale.setScalar(t.s);
  const trunk = new Mesh(new CylinderGeometry(0.045, 0.08, t.h, 6), mats.bark);
  trunk.position.y = t.h / 2;
  trunk.rotation.z = 0.06;
  const fork = new Mesh(new CylinderGeometry(0.025, 0.04, 0.55, 5), mats.bark);
  fork.position.set(0.12, t.h * 0.72, 0);
  fork.rotation.z = -0.65;
  const fork2 = new Mesh(new CylinderGeometry(0.02, 0.035, 0.45, 5), mats.bark);
  fork2.position.set(-0.1, t.h * 0.8, 0.04);
  fork2.rotation.set(0.2, 0, 0.6);
  g.add(trunk, fork, fork2);
  const crown = new Group();
  const blobs = [];
  for (const [k, [x, y, z, r]] of [[0, t.h + 0.12, 0, 0.42], [0.3, t.h - 0.05, 0.05, 0.3], [-0.28, t.h, -0.05, 0.32], [0.05, t.h + 0.38, 0.02, 0.27]].entries()) {
    const m = new Mesh(new IcosahedronGeometry(r, 0), mats.crowns[k]);
    m.position.set(x, y, z);
    m.rotation.set(x * 3, y, z * 5);
    m.castShadow = true;
    crown.add(m);
    blobs.push(m);
  }
  g.add(crown);
  trunk.castShadow = true;
  return { group: g, crown, blobs, base: t.s };
}

export function createIslandFlora(island) {
  const { trees, boulders, ferns } = floraLayout();
  const root = new Group();
  root.name = 'IslandFlora';
  const mats = {
    bark: new MeshStandardMaterial({ color: '#5B4231', roughness: 0.9, flatShading: true }),
    crowns: [0, 1, 2, 3].map(() => new MeshStandardMaterial({ color: '#6E9B4A', roughness: 0.85, flatShading: true })),
    fern: new MeshStandardMaterial({ color: FERN.intro, roughness: 0.85, side: DoubleSide, flatShading: true }),
    rock: new MeshStandardMaterial({ color: '#A39672', roughness: 0.95, flatShading: true }),
    moss: new MeshStandardMaterial({ color: MOSS.intro, roughness: 1, flatShading: true }),
  };
  applyWind(mats.fern, { amplitude: 0.04, kind: 'leaves' });
  mats.crowns.forEach(m => applyWind(m, { amplitude: 0.025, kind: 'leaves' }));

  const nt = trees.map(t => neighbourTree(t, mats));
  nt.forEach(t => root.add(t.group));

  const d = new Object3D();
  const c = new Color();
  const rand = mulberry32(77);
  const fernMesh = new InstancedMesh(fernGeometry(), mats.fern, ferns.length);
  ferns.forEach((p, i) => {
    d.position.set(p.x, topY(p.x, p.z) - 0.01, p.z);
    d.rotation.set(0, p.rot, 0);
    d.scale.setScalar(p.s);
    d.updateMatrix();
    fernMesh.setMatrixAt(i, d.matrix);
    fernMesh.setColorAt(i, c.setScalar(0.85 + rand() * 0.3));
  });
  fernMesh.name = 'Ferns';
  fernMesh.receiveShadow = true;

  const rockGeo = new IcosahedronGeometry(1, 0);
  const rockMesh = new InstancedMesh(rockGeo, mats.rock, boulders.length);
  const mossMesh = new InstancedMesh(new IcosahedronGeometry(1, 1), mats.moss, boulders.length);
  boulders.forEach((p, i) => {
    const y = topY(p.x, p.z);
    d.position.set(p.x, y + p.s * 0.35, p.z);
    d.rotation.set(p.rot * 0.3, p.rot, p.rot * 0.2);
    d.scale.set(p.s * 1.3, p.s * 0.85, p.s);
    d.updateMatrix();
    rockMesh.setMatrixAt(i, d.matrix);
    rockMesh.setColorAt(i, c.setScalar(0.85 + rand() * 0.25));
    // topi lumut di puncak batu
    d.position.set(p.x, y + p.s * 0.95, p.z);
    d.rotation.set(0, p.rot, 0);
    d.scale.set(p.s * 1.05, p.s * 0.22, p.s * 0.85);
    d.updateMatrix();
    mossMesh.setMatrixAt(i, d.matrix);
    mossMesh.setColorAt(i, c.setScalar(0.9 + rand() * 0.2));
  });
  rockMesh.name = 'TopBoulders';
  mossMesh.name = 'BoulderMoss';
  rockMesh.castShadow = rockMesh.receiveShadow = true;
  mossMesh.receiveShadow = true;
  root.add(fernMesh, rockMesh, mossMesh);
  island.add(root);

  const fernBase = ferns.map(p => p.s);
  let lastShrink = -1;
  return {
    root,
    materials: mats,
    crowns: nt.map(t => t.crown),
    crownMaterials: mats.crowns,
    trees: nt.map(t => t.group),
    apply(state) {
      const id = state.chapter.id;
      const snow = state.snowCover ?? 0;
      mats.crowns.forEach((m, i) => m.color.set(SAME_AS_MAIN.includes(id) ? leafColorFor(i, state) : CROWN[id] ?? '#6E9B4A'));
      nt.forEach((t, k) => {
        // tumbuh dari tanah: batang memanjang dulu, gumpalan daun mekar satu per satu
        const g = neighbourGrowth(state, k);
        t.group.visible = g > 0.001;
        t.group.scale.set(t.base * (0.3 + 0.7 * g), t.base * g, t.base * (0.3 + 0.7 * g));
        t.blobs.forEach((b, j) => b.scale.setScalar(Math.max(0.001, smooth((g - 0.35 - j * 0.1) / 0.35))));
        t.crown.visible = id !== 'dingin';
      });
      mats.bark.color.set(lerpHex('#5B4231', SNOW, snow * 0.25));
      mats.fern.color.set(lerpHex(FERN[id] ?? FERN.intro, SNOW, snow * 0.55));
      mats.moss.color.set(lerpHex(MOSS[id] ?? MOSS.intro, SNOW, snow * 0.85));
      mats.rock.color.set(lerpHex('#A39672', SNOW, snow * 0.3));
      // pakis layu & merunduk di musim dingin
      const shrink = id === 'dingin' ? 0.55 : 1;
      if (shrink !== lastShrink) {
        ferns.forEach((p, i) => {
          d.position.set(p.x, topY(p.x, p.z) - 0.01, p.z);
          d.rotation.set(0, p.rot, 0);
          d.scale.set(fernBase[i], fernBase[i] * shrink, fernBase[i]);
          d.updateMatrix();
          fernMesh.setMatrixAt(i, d.matrix);
        });
        fernMesh.instanceMatrix.needsUpdate = true;
        lastShrink = shrink;
      }
    },
  };
}
