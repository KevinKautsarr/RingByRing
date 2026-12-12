import {
  BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry,
  InstancedMesh, Mesh, MeshStandardMaterial, Object3D,
} from 'three';
import { D2R, inCut, topY } from '../core/islandShape.js';
import { mulberry32 } from '../core/scatter.js';
import { lerpHex } from '../core/color.js';
import { applyWind } from './wind.js';
import { leafColorFor } from '../core/treePose.js';
import {
  broadleafGeometry, clumpGeometry, palmGeometry, rockGeometry, seedHeadGeometry, sprigGeometry, swordGeometry,
} from './grassClumps.js';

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
// rumpun rumput tinggi: hijau segar di musim semi, berbiji di musim panas, jerami keemasan di musim gugur
const CLUMP = {
  intro: '#5E8A3A', biji: '#5E8A3A', tunas: '#6A9A40', tumbuh: '#6A9A40', semi: '#86C04C',
  panas: '#5E9A3E', gugur: '#C9A04A', dingin: '#A89A72', tumbang: '#56783A', rumah: '#6A9A42',
};
const SEED = { panas: '#B9BC72', gugur: '#DDB86E' };
const ROCK = '#A9A497';
// tanaman tropis: tiap jenis punya hijau sendiri, lalu diwarnai musim (muda di semi, kuning-cokelat di gugur, layu di dingin)
const PLANT_KINDS = ['broadleaf', 'sprig', 'palm', 'sword'];
const PLANT = { broadleaf: '#3E7A3A', sprig: '#78AE4A', palm: '#4C8E40', sword: '#5E9C48' };
const PLANT_GEO = { broadleaf: broadleafGeometry, sprig: sprigGeometry, palm: palmGeometry, sword: swordGeometry };
const TINT = { semi: ['#B8E070', 0.25], gugur: ['#C08A3A', 0.55], dingin: ['#8A7E62', 0.65] };
const plantColor = (kind, id) => (TINT[id] ? lerpHex(PLANT[kind], TINT[id][0], TINT[id][1]) : PLANT[kind]);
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
    const p = { x: Math.cos(a) * r, z: Math.sin(a) * r, s: 0.22 + rand() * 0.24, rot: rand() * 6 };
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
  // batu: tiap bongkah ditemani dua-tiga batu kecil di kakinya
  const rocks = [];
  boulders.forEach((b, k) => {
    rocks.push({ ...b, seed: k % 3, main: true });
    const n = 2 + (k % 2);
    for (let j = 0; j < n; j++) {
      const a = b.rot + j * 2.1 + rand() * 0.6, d = b.s * (1.35 + rand() * 0.4);
      const p = { x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d, s: b.s * (0.3 + rand() * 0.25), rot: rand() * 6, seed: (k + j + 1) % 3 };
      if (clear(p.x, p.z) && Math.hypot(p.x, p.z) < 3.6) rocks.push(p);
    }
  });
  // rumpun rumput tinggi: lebih dari separuh merimbun di kaki batu, sisanya tersebar
  const clumps = [];
  guard = 0;
  while (clumps.length < 34 && guard++ < 6000) {
    const atRock = clumps.length % 5 < 3;
    let x, z;
    if (atRock) {
      const b = boulders[Math.floor(rand() * boulders.length)];
      const a = rand() * Math.PI * 2, d = b.s * 1.05 + 0.08 + rand() * 0.3;
      x = b.x + Math.cos(a) * d; z = b.z + Math.sin(a) * d;
    } else {
      const a = rand() * Math.PI * 2, r = 1.5 + Math.sqrt(rand()) * 2.3;
      x = Math.cos(a) * r; z = Math.sin(a) * r;
    }
    const p = { x, z, s: 0.85 + rand() * 0.55, rot: rand() * 6, seeds: rand() < 0.55 };
    const offRock = boulders.every(b => Math.hypot(x - b.x, z - b.z) > b.s * 1.0);
    if (clear(x, z) && offRock && far(p, trees, 0.35) && far(p, clumps, 0.2)) clumps.push(p);
  }
  // tanaman tropis dalam petak-petak campuran (seperti barisan di referensi), bukan hamparan satu jenis
  const plants = [];
  guard = 0;
  let patches = 0;
  while (patches < 16 && guard++ < 4000) {
    const a = rand() * Math.PI * 2, r = 1.55 + Math.sqrt(rand()) * 2.2;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (!clear(cx, cz) || !far({ x: cx, z: cz }, trees, 0.45)) continue;
    patches++;
    const n = 2 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const kind = PLANT_KINDS[(patches + k) % PLANT_KINDS.length];
      const b = rand() * Math.PI * 2, d = k === 0 ? 0 : 0.18 + rand() * 0.2;
      const p = { kind, x: cx + Math.cos(b) * d, z: cz + Math.sin(b) * d, s: 0.75 + rand() * 0.5, rot: rand() * 6 };
      const offRock = boulders.every(q => Math.hypot(p.x - q.x, p.z - q.z) > q.s * 1.0);
      if (clear(p.x, p.z) && offRock && far(p, plants, 0.16) && far(p, clumps, 0.14)) plants.push(p);
    }
  }
  return { trees, boulders, ferns, rocks, clumps, plants };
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
  const { trees, boulders, ferns, rocks, clumps, plants } = floraLayout();
  const root = new Group();
  root.name = 'IslandFlora';
  const mats = {
    bark: new MeshStandardMaterial({ color: '#5B4231', roughness: 0.9, flatShading: true }),
    crowns: [0, 1, 2, 3].map(() => new MeshStandardMaterial({ color: '#6E9B4A', roughness: 0.85, flatShading: true })),
    fern: new MeshStandardMaterial({ color: FERN.intro, roughness: 0.85, side: DoubleSide, flatShading: true }),
    rock: new MeshStandardMaterial({ color: ROCK, roughness: 0.95, flatShading: true }),
    clump: new MeshStandardMaterial({ color: CLUMP.intro, roughness: 0.85, side: DoubleSide, vertexColors: true }),
    seed: new MeshStandardMaterial({ color: SEED.panas, roughness: 0.9, side: DoubleSide, flatShading: true }),
    plants: Object.fromEntries(PLANT_KINDS.map(k => [k, new MeshStandardMaterial({ color: PLANT[k], roughness: 0.8, side: DoubleSide, vertexColors: true, flatShading: true })])),
    moss: new MeshStandardMaterial({ color: MOSS.intro, roughness: 1, flatShading: true }),
  };
  applyWind(mats.fern, { amplitude: 0.04, kind: 'leaves' });
  applyWind(mats.clump, { amplitude: 0.07, kind: 'grass' });
  applyWind(mats.seed, { amplitude: 0.1, kind: 'grass' });
  PLANT_KINDS.forEach(k => applyWind(mats.plants[k], { amplitude: k === 'broadleaf' ? 0.03 : 0.06, kind: 'grass' }));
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

  // batu bergerigi dalam tiga bentuk; bongkah besar memakai topi lumut
  const rockGeos = [0, 1, 2].map(k => rockGeometry(k + 1));
  const rockMeshes = rockGeos.map((g, k) => new InstancedMesh(g, mats.rock, Math.max(1, rocks.filter(r => r.seed === k).length)));
  const used = [0, 0, 0];
  rocks.forEach(p => {
    const y = topY(p.x, p.z);
    d.position.set(p.x, y + p.s * 0.3, p.z);
    d.rotation.set(p.rot * 0.2, p.rot, p.rot * 0.1);
    d.scale.set(p.s * 1.25, p.s * 0.85, p.s);
    d.updateMatrix();
    const m = rockMeshes[p.seed];
    m.setMatrixAt(used[p.seed], d.matrix);
    m.setColorAt(used[p.seed]++, c.setScalar(0.85 + rand() * 0.25));
  });
  rockMeshes.forEach((m, k) => { m.count = used[k]; m.castShadow = m.receiveShadow = true; });
  const rockMesh = new Group();
  rockMesh.add(...rockMeshes);
  const mossMesh = new InstancedMesh(new IcosahedronGeometry(1, 1), mats.moss, boulders.length);
  boulders.forEach((p, i) => {
    const y = topY(p.x, p.z);
    // lapisan lumut di punggung batu
    d.position.set(p.x, y + p.s * 0.82, p.z);
    d.rotation.set(0, p.rot, 0);
    d.scale.set(p.s * 0.95, p.s * 0.2, p.s * 0.75);
    d.updateMatrix();
    mossMesh.setMatrixAt(i, d.matrix);
    mossMesh.setColorAt(i, c.setScalar(0.9 + rand() * 0.2));
  });

  // rumpun rumput tinggi & malai bijinya
  const clumpMesh = new InstancedMesh(clumpGeometry(1), mats.clump, clumps.length);
  const seeded = clumps.filter(p => p.seeds);
  const seedMesh = new InstancedMesh(seedHeadGeometry(1), mats.seed, Math.max(1, seeded.length));
  const placeClumps = bow => {
    let k = 0;
    clumps.forEach((p, i) => {
      d.position.set(p.x, topY(p.x, p.z) - 0.02, p.z);
      d.rotation.set(0, p.rot, 0);
      d.scale.set(p.s * (1 + (1 - bow) * 0.3), p.s * bow, p.s * (1 + (1 - bow) * 0.3));
      d.updateMatrix();
      clumpMesh.setMatrixAt(i, d.matrix);
      if (p.seeds) seedMesh.setMatrixAt(k++, d.matrix);
    });
    seedMesh.count = k;
    clumpMesh.instanceMatrix.needsUpdate = true;
    seedMesh.instanceMatrix.needsUpdate = true;
  };
  placeClumps(1);
  clumps.forEach((p, i) => clumpMesh.setColorAt(i, c.setScalar(0.85 + rand() * 0.3)));
  clumpMesh.name = 'GrassClumps';
  seedMesh.name = 'SeedHeads';
  clumpMesh.receiveShadow = true;
  root.add(clumpMesh, seedMesh);

  const plantMeshes = Object.fromEntries(PLANT_KINDS.map(kind => {
    const list = plants.filter(p => p.kind === kind);
    const m = new InstancedMesh(PLANT_GEO[kind](1), mats.plants[kind], Math.max(1, list.length));
    m.count = list.length;
    m.userData.list = list;
    list.forEach((p, i) => m.setColorAt(i, c.setScalar(0.85 + rand() * 0.3)));
    m.name = `Plants_${kind}`;
    m.receiveShadow = true;
    root.add(m);
    return [kind, m];
  }));
  const placePlants = wilt => PLANT_KINDS.forEach(kind => {
    const m = plantMeshes[kind];
    const sag = kind === 'sword' ? 1 : wilt;
    m.userData.list.forEach((p, i) => {
      d.position.set(p.x, topY(p.x, p.z) - 0.015, p.z);
      d.rotation.set(0, p.rot, 0);
      d.scale.set(p.s, p.s * sag, p.s);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  placePlants(1);
  rockMesh.name = 'TopBoulders';
  mossMesh.name = 'BoulderMoss';
  mossMesh.receiveShadow = true;
  root.add(fernMesh, rockMesh, mossMesh);
  island.add(root);

  const fernBase = ferns.map(p => p.s);
  let lastShrink = -1;
  let lastBow = -1;
  return {
    root,
    materials: mats,
    crowns: nt.map(t => t.crown),
    crownMaterials: mats.crowns,
    trees: nt.map(t => t.group),
    clumps: clumpMesh,
    seedHeads: seedMesh,
    plants: plantMeshes,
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
      mats.rock.color.set(lerpHex(ROCK, SNOW, snow * 0.3));
      mats.clump.color.set(lerpHex(CLUMP[id] ?? CLUMP.intro, SNOW, snow * 0.45));
      seedMesh.visible = id in SEED;
      if (SEED[id]) mats.seed.color.set(SEED[id]);
      // rumput kering merunduk di bawah salju
      const bow = id === 'dingin' ? 0.6 : 1;
      if (bow !== lastBow) { placeClumps(bow); placePlants(id === 'dingin' ? 0.55 : 1); lastBow = bow; }
      PLANT_KINDS.forEach(k => mats.plants[k].color.set(lerpHex(plantColor(k, id), SNOW, snow * 0.4)));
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
