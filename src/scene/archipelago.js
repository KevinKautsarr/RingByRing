import {
  Box3,
  CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial,
  TubeGeometry, Vector3, Float32BufferAttribute, InstancedMesh, Matrix4, Quaternion,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/scatter.js';

// Kepulauan di kejauhan (seperti gambar acuan): puluhan pulau melayang berbagai ukuran di segala arah,
// atas berumput, bawah batu meruncing; sebagian berhutan, berpuncak batu, atau berupa tiang batu.
// Makin jauh makin larut dalam kabut langit — hanya bayang-bayang samar.

const GREEN = new Color('#5E9440'), ROCK = new Color('#6E655C'), TREE = new Color('#2F5A2E'), EARTH = new Color('#6B5039'), VINE = new Color('#6E7A38');
// sedikit tapi beragam: hutan lebat, rumpun pohon, tiang batu tinggi, berpuncak, padang
// indeks terakhir: tetangga dekat pulau utama yang tersambung akar dengannya
const KINDS = ['forest', 'grove', 'pillar', 'forest', 'peak', 'grove', 'pillar', 'meadow', 'forest', 'grove', 'peak', 'pillar', 'grove'];
/** Pulau yang mengapung dekat pulau lain (anak → induk) dan pasangan yang tersambung akar. */
const NEAR = { 1: 0, 6: 5, 9: 8, 2: 3 };
const ROOTS = [[0, 1], [5, 6], [8, 9], [3, 2], [12, 'main'], [12, 0]];
const NEIGHBOUR = new Vector3(-28, -1.8, -18); // agak jauh dari pulau utama, tetap terikat akar
const NEIGHBOUR_SIZE = 4;
const BIG = new Set([0, 1, 4, 8]);

/**
 * Detail kecil untuk pulau naga (seperti pulau utama, tapi sedikit): rumpun rumput, pakis, bongkah batu,
 * dan bunga-bunga kecil — semuanya di cincin tepi, tengah pulau tetap kosong untuk wyvern.
 * Rumput/pakis/bunga digabung jadi satu mesh masing-masing supaya murah (sedikit draw call).
 */
function dressNeighbour(isl, rand) {
  const { size, mats } = isl.userData;
  const top = size * 0.08;
  const ring = (lo = 0.64, hi = 0.94) => {
    const a = rand() * Math.PI * 2, r = size * (lo + (hi - lo) * rand());
    return [Math.cos(a) * r, Math.sin(a) * r, a];
  };
  const add = (geos, mat, name) => {
    const g = mergeGeometries(geos.map(x => { x.deleteAttribute('uv'); return x; }));
    const m = new Mesh(g, mat);
    m.name = name;
    isl.add(m);
    return m;
  };
  // rumput: rumpun-rumpun bilah tipis yang condong ke luar
  const grass = [];
  for (let k = 0; k < 34; k++) {
    const [x, z] = ring(0.62, 0.96);
    for (let b = 0; b < 4; b++) {
      const h = 0.22 + rand() * 0.28;
      const blade = new ConeGeometry(0.035, h, 3).translate(0, h / 2, 0);
      blade.rotateZ((rand() - 0.5) * 0.7).rotateY(rand() * Math.PI * 2);
      grass.push(blade.translate(x + (rand() - 0.5) * 0.18, top, z + (rand() - 0.5) * 0.18));
    }
  }
  add(grass, mats.tree, 'DetailGrass');
  // pakis: daun memanjang yang menjuntai keluar dari pusat rumpun
  const ferns = [];
  for (let k = 0; k < 5; k++) {
    const [x, z] = ring(0.75, 0.86);
    for (let f = 0; f < 7; f++) {
      const L = 0.45 + rand() * 0.3;
      const frond = new ConeGeometry(0.11, L, 4).scale(1, 1, 0.22).translate(0, L / 2, 0);
      frond.rotateX(0.95 + rand() * 0.35).rotateY((f / 7) * Math.PI * 2 + rand() * 0.3);
      ferns.push(frond.translate(x, top + 0.02, z));
    }
  }
  add(ferns, mats.tree, 'DetailFern');
  // bongkah batu berlumut di tepi
  const boulders = [];
  for (let k = 0; k < 4; k++) {
    const [x, z] = ring(0.72, 0.84);
    const r0 = 0.22 + rand() * 0.22;
    boulders.push(jag(new IcosahedronGeometry(r0, 0), rand, 0.3).scale(1.3, 0.75, 1).translate(x, top + r0 * 0.35, z));
  }
  add(boulders, mats.rock, 'DetailBoulder');
  // bunga kecil: putih, merah muda, kuning
  const petals = ['#F4EFE6', '#E9A3B8', '#F2D06B'].map(h => new Color(h));
  const flowers = [];
  for (let k = 0; k < 16; k++) {
    const [x, z] = ring(0.64, 0.95);
    const col = petals[k % petals.length];
    const stem = 0.12 + rand() * 0.1;
    const head = new IcosahedronGeometry(0.055, 0).translate(x, top + stem, z);
    const n = head.attributes.position.count;
    head.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [col.r, col.g, col.b][i % 3]), 3));
    flowers.push(head);
  }
  const flowerMat = new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, fog: false });
  isl.userData.flowers = add(flowers, flowerMat, 'DetailFlowers');
}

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

function island(rand, size, kind, { clearMiddle = 0 } = {}) {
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
  mats.earth = new MeshStandardMaterial({ roughness: 1, flatShading: true, fog: false });
  // bawah pulau = tanah yang terangkat: lapisan-lapisan tak beraturan (tanah lalu batu) yang mengecil,
  // ujungnya tumpul & bergerigi dengan bongkahan menggantung — bukan kerucut runcing
  const pillar = kind === 'pillar';
  const depth = size * (pillar ? 3.2 + rand() * 1.4 : 1.2 + rand() * 0.9);
  const L = pillar ? 5 : 3 + Math.floor(rand() * 2);
  const shrink = pillar ? 0.4 : 0.62;
  const rock = new Group();
  rock.name = 'Rock';
  let y = -lip / 2, ox = 0, oz = 0;
  for (let k = 0; k < L; k++) {
    const h = (depth / L) * (0.75 + rand() * 0.5);
    const r0 = size * (0.97 - shrink * (k / L)) * (0.92 + rand() * 0.1);
    const r1 = size * (0.97 - shrink * ((k + 1) / L)) * (0.85 + rand() * 0.15);
    const layer = new Mesh(jag(new CylinderGeometry(r0, r1, h, 8 + Math.floor(rand() * 3), 2), rand, 0.42), k === 0 ? mats.earth : mats.rock);
    ox += (rand() - 0.5) * size * 0.14;
    oz += (rand() - 0.5) * size * 0.14;
    layer.position.set(ox, y - h / 2, oz);
    layer.rotation.y = rand() * 3;
    layer.name = 'Layer';
    rock.add(layer);
    y -= h * 0.92;
  }
  // bongkahan & taring batu yang menggantung dari dasar
  const bottomR = size * (0.97 - shrink);
  const drips = pillar ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 3);
  for (let i = 0; i < drips; i++) {
    const h = size * (0.3 + rand() * 0.6);
    const d = new Mesh(jag(new ConeGeometry(bottomR * (0.25 + rand() * 0.25), h, 6, 2).rotateX(Math.PI), rand, 0.3), mats.rock);
    const a = rand() * Math.PI * 2, r = bottomR * rand() * 0.6;
    d.position.set(ox + Math.cos(a) * r, y - h / 2 + h * 0.1, oz + Math.sin(a) * r);
    d.name = 'Drip';
    rock.add(d);
  }
  // lumut/rumput yang menjuntai dari tepi atas
  for (let i = 0; i < 5; i++) {
    const a = rand() * Math.PI * 2, s0 = size * (0.12 + rand() * 0.12);
    const m = new Mesh(new IcosahedronGeometry(1, 0).scale(s0 * 1.2, s0 * (1.6 + rand() * 1.4), s0 * 0.7), mats.top);
    m.position.set(Math.cos(a) * size * 0.93, -lip - s0, Math.sin(a) * size * 0.93);
    m.rotation.y = -a;
    m.name = 'Drape';
    rock.add(m);
  }
  g.add(rock);
  const trees = { forest: 9 + Math.floor(rand() * 8), grove: 3 + Math.floor(rand() * 4), pillar: 2 + Math.floor(rand() * 3), peak: 1 + Math.floor(rand() * 3), meadow: Math.floor(rand() * 2) }[kind];
  const treeData = [];
  for (let i = 0; i < trees; i++) {
    const h = size * (0.22 + rand() * 0.28);
    const a = rand() * Math.PI * 2;
    // tengah pulau bisa dikosongkan (tempat wyvern berbaring): pohon hanya di cincin luar
    const r = size * (clearMiddle + (0.8 - clearMiddle) * Math.sqrt(rand()));
    treeData.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, h, base: lip / 2, grow: 1 });
  }
  if (kind === 'peak') {
    const h = size * (0.8 + rand() * 0.8);
    const pk = new Mesh(jag(new ConeGeometry(size * 0.45, h, 6, 2).translate(0, h / 2 + lip / 2, 0), rand, 0.3), mats.rock);
    pk.position.set((rand() - 0.5) * size * 0.5, 0, (rand() - 0.5) * size * 0.5);
    pk.name = 'Peak';
    g.add(pk);
  }
  g.userData = { size, mats, kind, trees: treeData, layers: L, drips };
  bake(g, mats);
  return g;
}

const UNIT_CONE = new ConeGeometry(1, 1, 5).translate(0, 0.5, 0);
const _m = new Matrix4(), _p = new Vector3(), _q = new Quaternion(), _s = new Vector3();
/**
 * Gabungkan bagian-bagian pulau per material (atas+lumut, tanah, batu+taring+puncak) jadi satu mesh
 * masing-masing, dan semua pohon jadi satu InstancedMesh — dari ±25 draw call per pulau menjadi 4.
 */
function bake(g, mats) {
  g.updateMatrixWorld(true);
  const inv = new Matrix4().copy(g.matrixWorld).invert();
  const buckets = new Map();
  g.traverse(o => {
    if (!o.isMesh) return;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    geo.deleteAttribute('uv');
    geo.applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld));
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(geo);
  });
  for (const c of [...g.children]) g.remove(c);
  const named = new Map([[mats.top, 'Top'], [mats.earth, 'Earth'], [mats.rock, 'Rock']]);
  for (const [mat, geos] of buckets) {
    const m = new Mesh(mergeGeometries(geos), mat);
    m.name = named.get(mat) ?? 'Part';
    g.add(m);
  }
  const { trees } = g.userData;
  if (trees.length) {
    const inst = new InstancedMesh(UNIT_CONE, mats.tree, trees.length);
    inst.name = 'Trees';
    g.add(inst);
    g.userData.setGrow = (k) => {
      trees.forEach((t, i) => {
        t.grow = k;
        _p.set(t.x, t.base * k, t.z);
        _s.set(t.h * 0.35 * k, t.h * k, t.h * 0.35 * k);
        inst.setMatrixAt(i, _m.compose(_p, _q.identity(), _s));
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.computeBoundingBox();
    };
    g.userData.setGrow(1);
  } else g.userData.setGrow = () => {};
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
    const last = i === KINDS.length - 1;
    // pulau tetangga cukup besar untuk wyvern yang beristirahat di atasnya
    const isl = island(rand, last ? NEIGHBOUR_SIZE : size, kind, { clearMiddle: last ? 0.62 : 0 });
    // kebanyakan di bawah mata: puncak hijaunya terlihat
    isl.position.set(Math.cos(a) * r, big ? -4.5 + rand() * 3.5 : -6 + rand() * 8, Math.sin(a) * r);
    if (i === KINDS.length - 1) isl.position.copy(NEIGHBOUR);
    else if (NEAR[i] !== undefined && islands[NEAR[i]]) {
      // mengapung dekat induknya
      const host = islands[NEAR[i]], b = rand() * Math.PI * 2, d = 5.5 + rand() * 3;
      isl.position.set(host.position.x + Math.cos(b) * d, host.position.y + (rand() - 0.5) * 3, host.position.z + Math.sin(b) * d);
      if (Math.hypot(isl.position.x, isl.position.z) < 19) isl.position.setLength(isl.position.length() + 6);
    }
    isl.rotation.y = rand() * Math.PI * 2;
    const rr = Math.hypot(isl.position.x, isl.position.z);
    isl.userData.haze = 0.3 + 0.35 * Math.min(1, Math.max(0, (rr - 18) / 44));
    isl.name = `SkyIsland_${String(i).padStart(2, '0')}`;
    group.add(isl);
    islands.push(isl);
  });
  // ---- lapisan jauh: pulau-pulau yang tersebar acak sampai dekat pegunungan, ada yang bergerombol,
  // ada yang tinggi di langit, ada yang rendah dekat daratan; makin jauh makin menjadi siluet
  const FAR_KINDS = ['forest', 'grove', 'pillar', 'peak', 'meadow'];
  const distant = [];
  const farOne = (pos, size, kind) => {
    const isl = island(rand, size, kind);
    isl.position.copy(pos);
    isl.rotation.y = rand() * Math.PI * 2;
    const rr = Math.hypot(pos.x, pos.z);
    isl.userData.haze = 0.62 + 0.33 * Math.min(1, Math.max(0, (rr - 60) / 120));
    isl.name = `FarIsland_${String(distant.length).padStart(2, '0')}`;
    group.add(isl);
    distant.push(isl);
    return isl;
  };
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2 + 0.3 + (rand() - 0.5) * 0.4;
    const r = 65 + rand() * 115;
    // ketinggian: sebagian tinggi di langit, sebagian rendah melayang di atas hutan
    const y = rand() < 0.35 ? 6 + rand() * 14 : -22 + rand() * 20;
    const size = 1.2 + rand() * rand() * 5.5;
    const host = farOne(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), size, FAR_KINDS[Math.floor(rand() * FAR_KINDS.length)]);
    // kadang ditemani satu-dua pulau kecil di dekatnya
    const kids = rand() < 0.5 ? 1 + Math.floor(rand() * 2) : 0;
    for (let n = 0; n < kids; n++) {
      const b = rand() * Math.PI * 2, d = size * 2 + 3 + rand() * 5;
      const p = host.position.clone().add(new Vector3(Math.cos(b) * d, (rand() - 0.5) * 6, Math.sin(b) * d));
      if (Math.hypot(p.x, p.z) > 62) farOne(p, 0.6 + rand() * size * 0.4, FAR_KINDS[Math.floor(rand() * FAR_KINDS.length)]);
    }
  }

  // ---- akar berlumut yang menjuntai antarpulau (seperti acuan), 2 helai per sambungan
  const vineMat = new MeshStandardMaterial({ roughness: 1, flatShading: true, fog: false });
  const anchor = (isl, toward) => {
    const { size } = isl.userData;
    const d = toward.clone().sub(isl.position).setY(0).normalize();
    return isl.position.clone().addScaledVector(d, size * 0.9).add(new Vector3(0, -size * 0.12, 0));
  };
  const vines = [];
  ROOTS.forEach(([i, j]) => {
    const A = islands[i];
    const Bpos = j === 'main' ? new Vector3(0, 0, 0) : islands[j].position;
    const start = anchor(A, Bpos);
    const end = j === 'main'
      ? (() => { const d = A.position.clone().setY(0).normalize(); return new Vector3(d.x * 3.85, -0.35, d.z * 3.85); })()
      : anchor(islands[j], A.position);
    for (let k = 0; k < 2; k++) {
      const off = new Vector3((rand() - 0.5) * 0.6, (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.6);
      const s0 = start.clone().add(off), e0 = end.clone().add(off.multiplyScalar(0.5));
      // melengkung turun di bawah ujung yang lebih rendah, seperti tali yang tergantung
      const sag = Math.max(s0.distanceTo(e0) * (0.18 + rand() * 0.14), Math.abs(s0.y - e0.y) / 2 + 0.8);
      const pts = Array.from({ length: 11 }, (_, n) => {
        const t = n / 10;
        return s0.clone().lerp(e0, t).add(new Vector3(0, -sag * 4 * t * (1 - t), 0));
      });
      const curve = new CatmullRomCurve3(pts);
      const thick = 0.05 + rand() * 0.05 + (j === 'main' ? 0.03 : 0);
      const v = new Group();
      v.add(new Mesh(new TubeGeometry(curve, 48, thick, 5, false), vineMat));
      // lumut menggantung di beberapa titik akar
      const tufts = 1 + Math.floor(rand() * 3);
      for (let n = 0; n < tufts; n++) {
        const p = curve.getPoint(0.2 + rand() * 0.6);
        const len = 0.3 + rand() * 0.6;
        const m = new Mesh(new ConeGeometry(thick * 2.2, len, 5).rotateX(Math.PI).translate(0, -len / 2, 0), vineMat);
        m.position.copy(p);
        m.name = 'Moss';
        v.add(m);
      }
      v.userData = { from: j === 'main' ? 'main' : i, to: j === 'main' ? i : j, start: s0, end: e0, mid: curve.getPoint(0.5) };
      v.name = 'Vine';
      group.add(v);
      vines.push(v);
    }
  });

  const sky = new Color(), c = new Color(), snow = new Color('#F2F5F8'), ground = new Color(), leaf = new Color();
  let lastGrow = -1;
  const EARLY = ['intro', 'biji', 'tunas'];
  const neighbour = islands[KINDS.length - 1];
  dressNeighbour(neighbour, mulberry32(seed + 9));
  neighbour.userData.haze = 0.1; // pulau naga: dekat & penting, hampir tanpa kabut supaya hijaunya segar
  neighbour.updateMatrixWorld(true);
  // titik istirahat wyvern: tengah permukaan atas pulau tetangga
  const perch = neighbour.localToWorld(new Vector3(0, NEIGHBOUR_SIZE * 0.08, 0));
  return {
    group,
    islands,
    neighbour,
    perch,
    distant,
    /**
     * Geser pulau-pulau jauh menjauh dari gunung, bukit & menara batu daratan di bawah supaya tak ada
     * yang menabrak/menancap ke lerengnya. Pulau dekat (yang bersulur) tidak digeser.
     */
    clearOf(lowlands) {
      if (!lowlands) return;
      const solids = [
        ...lowlands.mountains.map(m => ({ x: m.position.x, z: m.position.z, foot: m.userData.foot, top: m.position.y + m.userData.height })),
        ...(lowlands.hills ?? []).map(h => ({ x: h.x, z: h.z, foot: h.foot, top: h.baseY + h.height })),
        ...lowlands.pillars.map(p => ({ x: p.position.x, z: p.position.z, foot: p.userData.width + 1, top: p.position.y + p.userData.height })),
      ];
      const box = new Box3();
      for (const isl of distant) {
        for (let pass = 0; pass < 30; pass++) {
          box.setFromObject(isl);
          const rad = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
          const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
          const hit = solids.find(o => box.min.y <= o.top + 1 && Math.hypot(cx - o.x, cz - o.z) <= o.foot + rad);
          if (!hit) break;
          // dorong menyamping keluar dari kaki gunung (arah dari pusat gunung ke pulau)
          let dx = cx - hit.x, dz = cz - hit.z;
          const d = Math.hypot(dx, dz) || 1;
          if (d < 1e-3) { dx = cx; dz = cz; }
          const need = hit.foot + rad + 1.5 - d;
          isl.position.x += (dx / d) * need;
          isl.position.z += (dz / d) * need;
          isl.updateMatrixWorld(true);
        }
      }
    },
    vines,
    /** Warna mengikuti langit tiap musim; yang jauh makin pudar ke warna langit. */
    apply(state) {
      const { palette, chapter } = state;
      sky.set(palette.skyBottom);
      // pohon-pohon di pulau lain tumbuh bersama pohon utama: anakan di awal, membesar sepanjang Growing
      const l = chapter?.local ?? 1;
      const grow = EARLY.includes(chapter?.id) ? 0.15 : chapter?.id === 'tumbuh' ? 0.15 + 0.85 * l * l * (3 - 2 * l) : 1;
      if (grow !== lastGrow) { lastGrow = grow; for (const isl of [...islands, ...distant]) isl.userData.setGrow(grow); }
      // musim pulau utama: warna tanah & daun mengikuti, salju di musim dingin
      const s = 0.85 * (state.snowCover ?? 0);
      ground.set(palette.ground);
      leaf.set(palette.foliage).lerp(TREE, 0.3);
      for (const isl of [...islands, ...distant]) {
        const { mats, haze } = isl.userData;
        const tint = (m, base, k, sn = 0) => {
          m.color.copy(c.copy(base).lerp(sky, haze * k).lerp(snow, sn));
          m.emissive.copy(sky).multiplyScalar(haze * k * 0.25);
        };
        // hijau di atas tetap terbaca walau jauh; batu di bawah lebih larut ke langit
        tint(mats.top, ground, 0.6, s);
        tint(mats.tree, leaf, 0.6, s * 0.6);
        tint(mats.rock, ROCK, 0.85);
        tint(mats.earth, EARTH, 0.8);
      }
      vineMat.color.copy(c.copy(VINE).lerp(sky, 0.3).lerp(snow, s * 0.4));
      // bunga di pulau naga: tidak ada di musim dingin & badai
      if (neighbour.userData.flowers) neighbour.userData.flowers.visible = s < 0.15 && chapter?.id !== 'tumbang';
    },
  };
}
