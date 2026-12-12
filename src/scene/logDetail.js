import {
  BufferGeometry, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3,
} from 'three';
import { mulberry32 } from '../core/scatter.js';
import { clumpGeometry, sprigGeometry } from './grassClumps.js';

// Detail batang tumbang (bab Full Circle): kedua ujung patah bergerigi dengan serpihan kayu lapuk,
// lumut yang menempel seperti di tepi pulau (bergerombol di punggung, menjuntai di sisi, di pojok ujung),
// dan rumput & tunas kecil yang tumbuh di atas batang. Lumut & rumput menyebar seiring habitat tumbuh.

const DIR = new Vector3(-1, -0.06, 0).normalize();
export const LOG_AXIS = {
  base: new Vector3(-0.45, 0.3, 0),
  dir: DIR,
  length: 4.8,
  radius: s => 0.3 - 0.024 * Math.min(1, Math.max(0, s / 4.8)),
};
const UP = new Vector3(0, 1, 0);
const TOP = UP.clone().addScaledVector(DIR, -UP.dot(DIR)).normalize(); // "atas" tegak lurus sumbu
const FRONT = new Vector3().crossVectors(DIR, TOP).normalize();

/** Titik & normal permukaan batang pada jarak s dari pangkal, sudut θ (0 = punggung, ±π/2 = sisi). */
function surface(s, th, lift = 0) {
  const n = TOP.clone().multiplyScalar(Math.cos(th)).addScaledVector(FRONT, Math.sin(th));
  const p = LOG_AXIS.base.clone().addScaledVector(DIR, s).addScaledVector(n, LOG_AXIS.radius(s) + lift);
  return { p, n };
}

const WOOD = new Color('#7E674D'), CORE = new Color('#977D5E'), BARK = new Color('#4A3426'); // kayu lapuk, bukan patahan segar

/** Muka patahan: cincin-cincin yang makin ke tengah makin mencuat tak beraturan, ditambah serpihan runcing. */
function brokenEnd(R, seed) {
  const rand = mulberry32(seed);
  const N = 12;
  const rings = [[1.04, 0, BARK], [0.82, 0.03, WOOD], [0.55, 0.09, WOOD], [0.28, 0.14, CORE]];
  const pts = rings.map(([f, h, col], k) => Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2 + (k ? (rand() - 0.5) * 0.25 : 0);
    const spike = k === 0 ? -0.01 : h * (0.3 + rand() * 1.6) + (rand() < 0.25 ? 0.08 * k : 0);
    return { v: [Math.cos(a) * R * f, Math.sin(a) * R * f, spike], col };
  }));
  const centre = { v: [0, 0, 0.12 + rand() * 0.06], col: CORE };
  const pos = [], cols = [];
  const put = (...vs) => vs.forEach(({ v, col }) => { pos.push(...v); cols.push(col.r, col.g, col.b); });
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < N; i++) {
      const a = pts[k][i], b = pts[k][(i + 1) % N], c = pts[k + 1][(i + 1) % N], d = pts[k + 1][i];
      put(a, b, c, a, c, d);
    }
  }
  for (let i = 0; i < N; i++) put(pts[3][i], pts[3][(i + 1) % N], centre);
  // sisi luar tepi patahan (kulit kayu yang sobek) supaya tidak ada celah ke tutup datar lama
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const group = new Group();
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: DoubleSide });
  group.add(new Mesh(g, mat));
  // serpihan kayu panjang yang mencuat dari muka patahan
  const splMat = new MeshStandardMaterial({ color: '#8C7459', roughness: 0.95, flatShading: true });
  const barkMat = new MeshStandardMaterial({ color: '#56402F', roughness: 0.95, flatShading: true });
  for (let k = 0; k < 7; k++) {
    const a = rand() * Math.PI * 2, r = R * (0.25 + rand() * 0.6);
    const h = 0.1 + rand() * 0.22;
    const sp = new Mesh(new ConeGeometry(0.025 + rand() * 0.03, h, 3).rotateX(Math.PI / 2).translate(0, 0, h / 2), k % 3 === 0 ? barkMat : splMat);
    sp.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.02);
    sp.rotation.set((rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5, rand() * 3);
    group.add(sp);
  }
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.userData.materials = [mat, splMat, barkMat];
  return group;
}

export function createLogDetail(parent) {
  const group = new Group();
  group.name = 'LogDetail';
  parent.add(group);

  // ---- kedua ujung patah
  const ends = [0, LOG_AXIS.length].map((s, k) => {
    const out = k === 0 ? DIR.clone().negate() : DIR.clone();
    const end = brokenEnd(LOG_AXIS.radius(s), 11 + k * 7);
    const x = TOP.clone(), y = new Vector3().crossVectors(out, x);
    end.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, out));
    end.position.copy(LOG_AXIS.base).addScaledVector(DIR, s);
    end.name = k === 0 ? 'LogBreak_Base' : 'LogBreak_Top';
    group.add(end);
    return end;
  });

  // ---- tunggul: patahan bergerigi menghadap ke atas (pasangan pangkal batang yang tumbang)
  const stumpTop = brokenEnd(0.345, 29);
  stumpTop.rotation.x = -Math.PI / 2;
  stumpTop.position.set(0, 0.36, 0);
  stumpTop.name = 'StumpBreak';
  group.add(stumpTop);

  // ---- lumut: gerombolan gumpal pipih di punggung, menjuntai di sisi, menumpuk di pojok ujung
  const rand = mulberry32(808);
  const placements = [];
  const patch = (s0, th0, n, spread) => {
    for (let i = 0; i < n; i++) {
      const s = Math.min(LOG_AXIS.length - 0.03, Math.max(0.03, s0 + (rand() - 0.5) * spread));
      const th = th0 + (rand() - 0.5) * spread * 1.6;
      placements.push({ s, th, size: 0.03 + rand() * 0.055, hang: Math.abs(th) > 0.95 });
    }
  };
  for (let k = 0; k < 13; k++) patch(0.3 + rand() * 4.2, (rand() - 0.5) * 1.1, 6 + Math.floor(rand() * 6), 0.35);
  for (let k = 0; k < 6; k++) patch(0.4 + rand() * 4, (rand() < 0.5 ? -1 : 1) * (1.1 + rand() * 0.4), 4 + Math.floor(rand() * 4), 0.3);
  for (const s of [0.12, LOG_AXIS.length - 0.12]) patch(s, (rand() - 0.5) * 0.6, 7, 0.25); // pojok ujung
  const mossMat = new MeshStandardMaterial({ color: '#5E8236', roughness: 1, flatShading: true });
  const moss = new InstancedMesh(new IcosahedronGeometry(1, 1), mossMat, placements.length);
  const d = new Object3D(), c = new Color(), q = new Quaternion();
  const mossMatrices = placements.map(m => {
    const { p, n } = surface(m.s, m.th, -m.size * 0.25);
    d.position.copy(p);
    d.quaternion.setFromUnitVectors(UP, n).multiply(q.setFromAxisAngle(UP, rand() * Math.PI));
    // di punggung: pipih & lebar; di sisi: memanjang menjuntai ke bawah
    d.scale.set(m.size * (1.3 + rand() * 0.8), m.size * (0.35 + rand() * 0.25), m.size * (m.hang ? 2.2 + rand() : 1 + rand() * 0.6));
    d.updateMatrix();
    return d.matrix.clone();
  });
  // urut dari pangkal ke ujung: lumut menjalar menyusuri batang seiring waktu
  const order = mossMatrices.map((_, i) => i).sort((a, b) => placements[a].s - placements[b].s);
  order.forEach((idx, i) => {
    moss.setMatrixAt(i, mossMatrices[idx]);
    moss.setColorAt(i, c.setScalar(0.75 + rand() * 0.4));
  });
  moss.name = 'LogMoss';
  moss.castShadow = moss.receiveShadow = true;
  group.add(moss);

  // ---- rumput & tunas kecil yang berakar di lumut punggung batang
  const tuftMat = new MeshStandardMaterial({ color: '#6E9A44', roughness: 0.85, side: DoubleSide, vertexColors: true });
  const sprigMat = new MeshStandardMaterial({ color: '#7DB04C', roughness: 0.85, side: DoubleSide, vertexColors: true, flatShading: true });
  const roots = placements.filter(m => Math.abs(m.th) < 0.6);
  const pick = n => Array.from({ length: n }, () => roots[Math.floor(rand() * roots.length)]);
  const plant = (mesh, list, s0, s1) => {
    list.forEach((m, i) => {
      const { p } = surface(m.s, m.th, -0.01);
      d.position.copy(p);
      d.quaternion.setFromAxisAngle(UP, rand() * 6);
      d.scale.setScalar(s0 + rand() * (s1 - s0));
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      mesh.setColorAt(i, c.setScalar(0.85 + rand() * 0.3));
    });
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  const tuftList = pick(18), sprigList = pick(6);
  const tufts = plant(new InstancedMesh(clumpGeometry(5), tuftMat, tuftList.length), tuftList, 0.2, 0.36);
  const sprigs = plant(new InstancedMesh(sprigGeometry(3), sprigMat, sprigList.length), sprigList, 0.22, 0.34);
  tufts.name = 'LogTufts';
  sprigs.name = 'LogSprigs';
  const totals = { moss: placements.length, tufts: tuftList.length, sprigs: sprigList.length };

  const materials = [...[...ends, stumpTop].flatMap(e => e.userData.materials), mossMat, tuftMat, sprigMat];
  return {
    group,
    ends,
    stumpTop,
    moss,
    tufts,
    sprigs,
    materials,
    /** growth 0 → 1: lumut menjalar dulu, rumput & tunas menyusul. */
    apply(growth) {
      const g = Math.min(1, Math.max(0, growth));
      moss.count = Math.round(totals.moss * Math.min(1, g * 1.4));
      const late = Math.min(1, Math.max(0, (g - 0.35) / 0.6));
      tufts.count = Math.round(totals.tufts * late);
      sprigs.count = Math.round(totals.sprigs * late);
    },
  };
}
