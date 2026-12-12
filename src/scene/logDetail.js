import {
  BufferGeometry, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

const BARK = new Color('#4A3426'), BARK_IN = new Color('#5E4632');
const WOOD = new Color('#86705A'), WOOD_LT = new Color('#9C8466'), ROT = new Color('#3B2C21');

/**
 * Muka patahan yang sobek tak beraturan (ruang lokal: z = keluar dari batang).
 * Satu sisi mencuat panjang seperti lidah kayu yang tercabik, sisi seberangnya pendek; permukaannya
 * berserat & bergerigi, ada samar cincin tahun, dan inti yang sudah lapuk menghitam sedikit cekung.
 * Kulit kayu di tepi ikut terangkat mengikuti lidah sobekan.
 */
function breakFace(R, rand) {
  const N = 22;
  const a0 = rand() * Math.PI * 2, a1 = a0 + Math.PI * (0.7 + rand() * 0.6);
  const tongue = a => 0.3 * Math.max(0, Math.cos(a - a0)) ** 3 + 0.1 * Math.max(0, Math.cos(a - a1)) ** 5;
  // jari-jari relatif tiap cincin, dari kulit luar ke inti
  const F = [1.04, 1.0, 0.86, 0.72, 0.58, 0.44, 0.3, 0.17];
  const jag = Array.from({ length: N }, () => rand());
  const grid = F.map((f, k) => Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2 + (k > 1 ? (rand() - 0.5) * 0.12 : 0);
    let z, col;
    if (k === 0) { z = -0.01; col = BARK; }
    else if (k === 1) { z = tongue(a) * 0.85 + 0.015 + jag[i] * 0.03; col = BARK_IN; }
    else {
      // serat kayu: makin ke luar makin ikut lidah sobekan, gerigi tajam di sepanjang serat
      const fibre = (jag[(i + k) % N] - 0.5) * 0.06 + (rand() < 0.15 ? 0.05 : 0);
      z = tongue(a) * f ** 0.8 + 0.035 + fibre;
      col = k >= F.length - 2 ? ROT : k % 2 ? WOOD : WOOD_LT; // cincin tahun bergantian; inti lapuk
      if (k >= F.length - 2) z -= 0.03; // inti cekung
    }
    return { v: [Math.cos(a) * R * f, Math.sin(a) * R * f, z], col };
  }));
  const centre = { v: [0, 0, -0.005], col: ROT };
  const pos = [], cols = [];
  const put = (...vs) => vs.forEach(({ v, col }) => { pos.push(...v); cols.push(col.r, col.g, col.b); });
  for (let k = 0; k < F.length - 1; k++) {
    for (let i = 0; i < N; i++) {
      const p0 = grid[k][i], p1 = grid[k][(i + 1) % N], p2 = grid[k + 1][(i + 1) % N], p3 = grid[k + 1][i];
      put(p0, p1, p2, p0, p2, p3);
    }
  }
  const last = grid[F.length - 1];
  for (let i = 0; i < N; i++) put(last[i], last[(i + 1) % N], centre);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return { geometry: g, tongue, a0 };
}

/** Serpih kayu: bilah pipih memanjang searah serat, meruncing & sedikit melengkung keluar. */
function sliver(w, t, len, bend) {
  const pts = [];
  const SEG = 4;
  const at = (u, sx, sy) => {
    const width = w * (1 - u) ** 0.9;
    return [sx * width, sy * t * (1 - u) + bend * u * u, len * u];
  };
  for (let k = 0; k < SEG; k++) {
    const u0 = k / SEG, u1 = (k + 1) / SEG;
    for (const sy of [-1, 1]) {
      const a = at(u0, -1, sy), b = at(u0, 1, sy), c = at(u1, 1, sy), d = at(u1, -1, sy);
      pts.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    for (const sx of [-1, 1]) {
      const a = at(u0, sx, -1), b = at(u0, sx, 1), c = at(u1, sx, 1), d = at(u1, sx, -1);
      pts.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  return g;
}

const PALE = new Color('#C9A57A'), PALE_LT = new Color('#DDBE90');

/**
 * Ujung yang patah (seperti referensi): mahkota gigi kayu runcing yang tinggi di sekeliling tepi —
 * kulit kayu di luar, kayu pucat di dalam — di atas muka patahan yang berserat.
 */
function brokenEnd(R, seed) {
  const rand = mulberry32(seed);
  const { geometry: faceGeo, tongue, a0 } = breakFace(R, rand);
  // gigi pecahan kayu
  const pos = [], cols = [];
  const put = (v, col) => { pos.push(...v); cols.push(col.r, col.g, col.b); };
  const tri = (a, b, c, col) => { put(a, col); put(b, col); put(c, col); };
  const TEETH = 9;
  const tallest = Math.floor(rand() * TEETH);
  for (let i = 0; i < TEETH; i++) {
    const w = (Math.PI * 2) / TEETH;
    const aL = i * w + (rand() - 0.5) * 0.15, aR = (i + 1) * w + (rand() - 0.5) * 0.15;
    const aP = (aL + aR) / 2 + (rand() - 0.5) * w * 0.5;
    const h = (i === tallest ? 0.36 : 0.1 + rand() * 0.2) + tongue(aP) * 0.6;
    const ring = (a, f, z) => [Math.cos(a) * R * f, Math.sin(a) * R * f, z];
    const oL = ring(aL, 1.02, 0), oR = ring(aR, 1.02, 0);
    const iL = ring(aL, 0.6, 0.03), iR = ring(aR, 0.6, 0.03);
    const peak = ring(aP, 0.82 + rand() * 0.12, h);
    tri(oL, oR, peak, BARK); // kulit kayu di luar
    tri(iR, iL, peak, i % 2 ? PALE : PALE_LT); // kayu pucat di dalam
    tri(oL, peak, iL, PALE); // sisi sobekan
    tri(oR, iR, peak, PALE_LT);
  }
  const teethGeo = new BufferGeometry();
  teethGeo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  teethGeo.setAttribute('color', new Float32BufferAttribute(cols, 3));
  faceGeo.deleteAttribute('normal');
  const geo = mergeGeometries([faceGeo, teethGeo]);
  geo.computeVertexNormals();
  const group = new Group();
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: DoubleSide });
  group.add(new Mesh(geo, mat));
  // beberapa serpih pipih di antara gigi
  const splMat = new MeshStandardMaterial({ color: '#B8946A', roughness: 0.95, flatShading: true, side: DoubleSide });
  for (let k = 0; k < 6; k++) {
    const a = a0 + (rand() - 0.5) * 2.4;
    const f = 0.5 + rand() * 0.3;
    const m = new Mesh(sliver(0.016 + rand() * 0.015, 0.006, 0.08 + rand() * 0.14, (rand() - 0.3) * 0.05), splMat);
    m.position.set(Math.cos(a) * R * f, Math.sin(a) * R * f, 0.03);
    m.rotation.z = a + Math.PI / 2;
    m.rotateY(-(0.05 + rand() * 0.2));
    group.add(m);
  }
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.userData.materials = [mat, splMat];
  return group;
}

/** Ujung lain yang membulat (seperti referensi): bibir kulit kayu melengkung & cincin tahun konsentris. */
function ringEnd(R, seed) {
  const rand = mulberry32(seed);
  const N = 24;
  const F = [1.04, 1.02, 0.95, 0.84, 0.72, 0.6, 0.48, 0.36, 0.24, 0.12];
  const off = [(rand() - 0.5) * 0.04, (rand() - 0.5) * 0.04]; // pusat cincin sedikit melenceng, alami
  const grid = F.map((f, k) => Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    const wob = 1 + (rand() - 0.5) * 0.04;
    const cx = k > 2 ? off[0] * (1 - f) : 0, cy = k > 2 ? off[1] * (1 - f) : 0;
    // bibir kulit membulat ke depan, muka sedikit cembung
    const z = k === 0 ? -0.01 : k === 1 ? 0.035 : k === 2 ? 0.05 : 0.055 + 0.015 * (1 - f);
    const col = k <= 1 ? BARK : k === 2 ? BARK_IN : k % 2 ? PALE : PALE_LT;
    return { v: [Math.cos(a) * R * f * wob + cx * R, Math.sin(a) * R * f * wob + cy * R, z], col };
  }));
  const pos = [], cols = [];
  const put = (...vs) => vs.forEach(({ v, col }) => { pos.push(...v); cols.push(col.r, col.g, col.b); });
  for (let k = 0; k < F.length - 1; k++) {
    for (let i = 0; i < N; i++) {
      const p0 = grid[k][i], p1 = grid[k][(i + 1) % N], p2 = grid[k + 1][(i + 1) % N], p3 = grid[k + 1][i];
      put(p0, p1, p2, p0, p2, p3);
    }
  }
  const last = grid[F.length - 1];
  const centre = { v: [off[0] * R, off[1] * R, 0.072], col: PALE };
  for (let i = 0; i < N; i++) put(last[i], last[(i + 1) % N], centre);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide });
  const group = new Group();
  const m = new Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  group.userData.materials = [mat];
  return group;
}

/** Tunas kecil berdaun dua (seperti referensi): batang pendek melengkung, dua daun bulat telur. */
function sprout(mat, stemMat, size) {
  const g = new Group();
  const stem = new Mesh(new ConeGeometry(0.008, 0.12, 4).translate(0, 0.06, 0), stemMat);
  g.add(stem);
  for (const s of [-1, 1]) {
    const leafG = new IcosahedronGeometry(0.045, 1).scale(1.4, 0.35, 0.8).translate(s * 0.05, 0, 0);
    const leaf = new Mesh(leafG, mat);
    leaf.position.set(0, 0.12, 0);
    leaf.rotation.z = s * 0.5;
    g.add(leaf);
  }
  g.scale.setScalar(size);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function createLogDetail(parent) {
  const group = new Group();
  group.name = 'LogDetail';
  parent.add(group);

  // ---- kedua ujung patah
  const ends = [0, LOG_AXIS.length].map((s, k) => {
    const out = k === 0 ? DIR.clone().negate() : DIR.clone();
    // pangkal yang patah bergerigi; ujung satunya membulat dengan cincin tahun
    const end = k === 0 ? brokenEnd(LOG_AXIS.radius(s), 11) : ringEnd(LOG_AXIS.radius(s), 18);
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

  // ---- tunggul dahan yang patah di punggung batang, dengan tunas di ujungnya, dan tunas-tunas kecil
  const leafMat = new MeshStandardMaterial({ color: '#6F9E3E', roughness: 0.8, flatShading: true });
  const barkMat = new MeshStandardMaterial({ color: '#5B4231', roughness: 0.9, flatShading: true });
  const stub = new Group();
  stub.name = 'LogBranchStub';
  {
    const { p, n } = surface(3.3, -0.35, -0.03);
    const len = 0.42;
    const arm = new Mesh(new ConeGeometry(0.05, len, 6).translate(0, len / 2, 0), barkMat);
    const tipEnd = ringEnd(0.03, 41);
    tipEnd.position.y = len;
    tipEnd.rotation.x = -Math.PI / 2;
    stub.add(arm, tipEnd);
    stub.position.copy(p);
    // condong ke ujung batang & ke atas
    const dir = n.clone().multiplyScalar(0.8).addScaledVector(DIR, 0.6).normalize();
    stub.quaternion.setFromUnitVectors(UP, dir);
    const sp = sprout(leafMat, barkMat, 1.1);
    sp.position.y = len - 0.02;
    sp.quaternion.copy(stub.quaternion.clone().invert());
    stub.add(sp);
    stub.userData.materials = [...tipEnd.userData.materials];
  }
  group.add(stub);
  const sprouts = [[1.4, 0.15], [2.6, -0.2], [4.1, 0.1]].map(([s, th], k) => {
    const sp = sprout(leafMat, barkMat, 0.9 + k * 0.15);
    sp.position.copy(surface(s, th, -0.01).p);
    sp.rotation.y = k * 1.3;
    group.add(sp);
    return sp;
  });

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

  const materials = [...[...ends, stumpTop, stub].flatMap(e => e.userData.materials), leafMat, barkMat, mossMat, tuftMat, sprigMat];
  return {
    group,
    ends,
    stumpTop,
    stub,
    sprouts,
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
