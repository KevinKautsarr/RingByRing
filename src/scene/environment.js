import { createWorm } from './worm.js';
import { createArchipelago } from './archipelago.js';
import { createLowlands } from './lowlands.js';
import { cloudGeometry } from './cloudShape.js';
import { bushGeometry } from './grassClumps.js';
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh,
  MeshStandardMaterial, Object3D,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scatterOnDisc } from '../core/scatter.js';
import { lerpHex } from '../core/color.js';
import { hash01 } from '../core/easing.js';
import { applyWind } from './wind.js';

const WEDGE = [45, 135];
const LITTER = 260;
const LITTER_COLORS = ['#D9822B', '#C4432B', '#E0B13A', '#B5462E', '#8A5A2B'];

/** Daun gugur pipih berbentuk belah ketupat (4 segitiga, sedikit melengkung). */
function leafGeometry() {
  const g = new BufferGeometry();
  const v = [0, 0, -0.07, 0.035, 0.008, 0, 0, 0.004, 0.07, -0.035, 0.008, 0];
  const idx = [0, 1, 3, 1, 2, 3];
  g.setIndex(idx);
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
} // cutaway di sisi +Z, dalam derajat atan2(z, x)
const SNOW = '#F7F9FB';
const STORM_CLOUD = '#59606E';
const camPos = new Vector3();
const cloudPos = new Vector3();

/** Tinggi permukaan atas pulau (tanpa noise kecil dari Blender). */
export const islandY = (x, z) => -0.3 * Math.min(1, (x * x + z * z) / 16);

/**
 * Posisi rumput (900), bunga liar (16 kelompok × 5) dan kerikil tepi (60) di bidang XZ pulau.
 * Deterministik; dipakai juga oleh render gambar statis di Blender.
 */
export function scatterLayout() {
  const grass = scatterOnDisc({ count: 380, radius: 3.85, minRadius: 0.4, seed: 11, excludeAngle: WEDGE, avoid: [{ x: 0.6, z: 1.2, r: 0.5 }] });
  const flowerCenters = scatterOnDisc({ count: 16, radius: 3.5, minRadius: 0.9, seed: 12, excludeAngle: WEDGE });
  const flowers = [];
  flowerCenters.forEach((c, k) => {
    for (let j = 0; j < 5; j++) {
      const a = hash01(k * 7 + j) * Math.PI * 2, r = 0.08 + hash01(k * 13 + j) * 0.22;
      flowers.push({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, rotY: a, scale: 0.8 + hash01(k + j * 3) * 0.5 });
    }
  });
  const pebbles = scatterOnDisc({ count: 60, radius: 3.9, minRadius: 3.3, seed: 13, excludeAngle: WEDGE });
  // serasah: lebih rapat di bawah kanopi (r 0.5–3.2)
  const litter = scatterOnDisc({ count: LITTER, radius: 3.2, minRadius: 0.5, seed: 21, excludeAngle: WEDGE });
  return { grass, flowerCenters, flowers, pebbles, litter };
}

/** Gabungkan semua mesh di bawah `node` menjadi satu geometri (dengan group per material). */
function template(node) {
  node.updateMatrixWorld(true);
  const meshes = [];
  node.traverse(o => { if (o.isMesh) meshes.push(o); });
  const inv = new Matrix4().copy(node.matrixWorld).invert();
  const geos = meshes.map(m => {
    let g = m.geometry.clone();
    g.applyMatrix4(new Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  // Pertahankan warna per-vertex hanya bila semua bagian memilikinya (syarat mergeGeometries).
  const keepColor = geos.every(g => g.attributes.color);
  for (const g of geos) {
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && !(keepColor && k === 'color')) g.deleteAttribute(k);
    }
  }
  const materials = meshes.map(m => {
    const c = m.material.clone();
    c.vertexColors = keepColor;
    return c;
  });
  node.visible = false;
  if (geos.length === 1) return { geometry: geos[0], material: materials[0], materials };
  return { geometry: mergeGeometries(geos, true), material: materials, materials };
}

/**
 * InstancedMesh dari titik scatter. `tint`: variasi kecerahan (±) dan rona per instance,
 * dikalikan ke warna material sehingga tiap rumpun sedikit berbeda.
 */
function instanced(tpl, points, yOffset = 0, tint = null, seed = 0) {
  const mesh = new InstancedMesh(tpl.geometry, tpl.material, points.length);
  const d = new Object3D();
  const c = new Color();
  points.forEach((p, i) => {
    d.position.set(p.x, islandY(p.x, p.z) + yOffset, p.z);
    d.rotation.set(0, p.rotY, 0);
    // rumput: tinggi lebih bervariasi daripada lebarnya
    d.scale.set(p.scale, p.scale * (tint?.tall ? 0.7 + hash01(seed + i * 3) * 0.7 : 1), p.scale);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
    if (tint) {
      const l = 1 - tint.light + hash01(seed + i) * tint.light * 2;
      const warm = (hash01(seed + i * 7 + 1) - 0.5) * tint.hue;
      mesh.setColorAt(i, c.setRGB(Math.min(1, l * (1 + warm)), Math.min(1, l), Math.min(1, l * (1 - warm))));
    }
  });
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Rumput, bunga liar, kerikil, semak, awan, batu melayang, pulau jauh, lautan awan, detail bawah tanah.
 * Grup `environment` (dari GLB) ikut ditambahkan ke pulau oleh pemanggil.
 */
export function createEnvironment(scene, { environment }, motion) {
  const find = name => environment.getObjectByName(name);
  const all = prefix => {
    const out = [];
    environment.traverse(o => { if (o.name.startsWith(prefix) && o.parent === environment) out.push(o); });
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };

  // --- rumput
  const grassTpl = template(find('GrassTuft'));
  const layout = scatterLayout();
  // rumput pendek & jarang: sekadar sentuhan di sela tanaman, bukan hamparan penuh
  const grassPts = layout.grass.map(p => ({ ...p, scale: p.scale * 0.6 }));
  const grass = instanced(grassTpl, grassPts, -0.02, { light: 0.14, hue: 0.12, tall: true }, 101);
  grass.name = 'GrassInstances';
  applyWind(grass.material, { amplitude: 0.08, kind: 'grass' });
  environment.add(grass);

  // --- bunga liar: 16 kelompok × 5
  const flowerTpl = template(find('Flower'));
  const { flowerCenters: centers, flowers: flowerPts } = layout;
  const flowers = instanced(flowerTpl, flowerPts, -0.01, { light: 0.08, hue: 0.1 }, 202);
  flowers.name = 'FlowerInstances';
  environment.add(flowers);
  const petalMat = flowerTpl.materials.find(m => m.name === 'Petal') ?? flowerTpl.materials[1] ?? flowerTpl.materials[0];
  const flowerBase = flowerPts.map((_, i) => { const m = new Matrix4(); flowers.getMatrixAt(i, m); return m; });
  let lastFlowerScale = -1;

  // --- kerikil di tepi
  const pebbleTpl = template(find('Pebble'));
  const pebbles = instanced(pebbleTpl, layout.pebbles, 0, { light: 0.18, hue: 0.06 }, 303);
  pebbles.name = 'PebbleInstances';
  environment.add(pebbles);

  // --- serasah daun di tanah (musim gugur), muncul acak sesuai urutan hash
  const litterPts = layout.litter;
  const litter = new InstancedMesh(leafGeometry(), new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide, flatShading: true }), LITTER);
  litter.name = 'LeafLitter';
  litter.receiveShadow = true;
  {
    const d = new Object3D();
    const c = new Color();
    const order = litterPts.map((_, i) => i).sort((a, b) => hash01(a + 500) - hash01(b + 500));
    order.forEach((src, i) => {
      const p = litterPts[src];
      d.position.set(p.x, islandY(p.x, p.z) + 0.012, p.z);
      d.rotation.set((hash01(src + 7) - 0.5) * 0.5, p.rotY, (hash01(src + 9) - 0.5) * 0.5);
      d.scale.setScalar(p.scale);
      d.updateMatrix();
      litter.setMatrixAt(i, d.matrix);
      litter.setColorAt(i, c.set(LITTER_COLORS[Math.floor(hash01(src + 3) * LITTER_COLORS.length)]));
    });
  }
  litter.count = 0;
  environment.add(litter);

  // --- objek bernama
  const bushes = all('Bush_');
  const bushMat = bushes[0]?.material?.clone();
  if (bushMat) Object.assign(bushMat, { vertexColors: true, flatShading: true });
  bushes.forEach((b, k) => {
    if (bushMat) b.material = bushMat;
    if (!b.isMesh) return;
    // ganti ikosahedron polos dengan gundukan gumpalan daun, dipaskan ke ukuran semak semula
    b.geometry.computeBoundingBox();
    const box = b.geometry.boundingBox;
    const w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    const geo = bushGeometry(k + 1);
    geo.computeBoundingBox();
    const gb = geo.boundingBox;
    const f = w / Math.max(gb.max.x - gb.min.x, gb.max.z - gb.min.z);
    geo.scale(f, f, f).translate(0, box.min.y, 0);
    b.geometry.dispose?.();
    b.geometry = geo;
  });
  // Awan mengorbit DI LUAR lintasan kamera (kamera paling jauh ±10 dari pusat), dibesarkan agar
  // ukuran tampaknya tetap; masing-masing punya material sendiri agar bisa memudar bila terlalu dekat.
  // tata letak: sedikit, menyebar — ada yang jauh di dekat pulau lain, ada yang rendah dekat pegunungan,
  // tidak ada yang berkerumun di atas pulau utama
  const CLOUD_LAYOUT = [
    { r: 16, y: 5.5, s: 1.0 }, { r: 26, y: 2.5, s: 1.3 }, { r: 34, y: -6, s: 1.6 },
    { r: 22, y: -3, s: 1.1 }, { r: 40, y: 6, s: 1.7 }, { r: 30, y: -10, s: 1.5 },
  ];
  const clouds = all('Cloud_').slice(0, CLOUD_LAYOUT.length).map((o, i) => {
    const { r, y: ly, s: ls } = CLOUD_LAYOUT[i];
    o.position.y = ly;
    o.scale.multiplyScalar(ls);
    const base = o.material ?? null;
    if (base) {
      o.material = base.clone();
      o.material.transparent = true;
      // cumulus lembut: gumpalan bulat berbayang halus, puncak terang & perut teduh (warna per titik)
      Object.assign(o.material, { vertexColors: true, flatShading: false, roughness: 1, metalness: 0 });
      o.material.emissive?.set('#30343C');
      o.material.needsUpdate = true;
    }
    if (o.isMesh) {
      o.geometry.dispose?.();
      o.geometry = cloudGeometry(i + 1);
    }
    o.castShadow = false;
    o.scale.multiplyScalar(1.5);
    return { o, r, a: Math.atan2(o.position.z, o.position.x), y: o.position.y, s: o.scale.x, phase: i * 1.7 };
  });
  for (const c of clouds) {
    c.o.position.x = Math.cos(c.a) * c.r;
    c.o.position.z = Math.sin(c.a) * c.r;
  }
  const cloudMat = clouds.length ? clouds[0].o.material : null;
  // batu-batu kecil yang melayang di sekitar pulau tidak dipakai lagi
  for (const o of all('FloatRock_')) o.visible = false;
  const rocks = [];
  // Pulau jauh lama diganti kepulauan prosedural: puluhan pulau melayang di segala arah, pudar oleh kabut langit
  for (const f of all('FarIsland_')) f.visible = false;
  const archipelago = createArchipelago(scene);
  const underground = [...all('OldRoot_'), ...all('BuriedStone_')].filter(Boolean);
  // cacing GLB lama diganti cacing prosedural yang merayap secara peristaltik
  const glbWorm = find('Worm');
  if (glbWorm) glbWorm.visible = false;
  const worm = createWorm(environment, motion);

  // --- daratan jauh di bawah: dunia bulat berhutan, bergunung, bersungai (siluet berkabut); cakrawala melengkung
  const lowlands = createLowlands(scene);
  archipelago.clearOf(lowlands); // pulau jauh tak boleh menabrak gunung & bukit di bawah
  const sea = lowlands.ground;

  const tmp = new Color();
  const hsl = { h: 0, s: 0, l: 0 };
  let wind = 0;

  return {
    groups: { grass, flowers, pebbles, sea, litter },
    archipelago,
    lowlands,
    worm,
    flowerCenters: centers.map(c => ({ x: c.x, z: c.z })),
    apply(state) {
      const { palette, snowCover } = state;
      grass.material.color.set(lerpHex(lerpHex(palette.ground, '#1F2A24', 0.12), SNOW, snowCover));
      archipelago.apply(state);

      litter.count = Math.round(state.leafLitter * LITTER);

      const fs = state.flowerScale;
      flowers.visible = fs > 0.001;
      if (fs !== lastFlowerScale) {
        const s = new Matrix4().makeScale(fs, fs, fs);
        flowerBase.forEach((m, i) => flowers.setMatrixAt(i, new Matrix4().multiplyMatrices(m, s)));
        flowers.instanceMatrix.needsUpdate = true;
        lastFlowerScale = fs;
      }
      petalMat.color.set(lerpHex(palette.accent, '#ffffff', 0.3));

      if (bushMat) {
        tmp.set(palette.foliage).getHSL(hsl);
        tmp.setHSL(hsl.h, hsl.s, Math.min(1, hsl.l + 0.06));
        bushMat.color.set(lerpHex('#' + tmp.getHexString(), SNOW, snowCover * 0.7));
      }
      const cloudColor = lerpHex(lerpHex(palette.skyBottom, '#ffffff', 0.1), STORM_CLOUD, state.sunMoonMix);
      for (const c of clouds) c.o.material?.color?.set(cloudColor);
      lowlands.apply(state);
      for (const o of underground) o.visible = state.undergroundDetail > 0.01;
      worm.root.visible = state.undergroundDetail > 0.01;
      wind = state.atmosphere.wind;
    },
    /** Gerak berbasis waktu: awan, batu melayang, cacing. */
    update(dt, t, cloudSpeed = 0.2 + 0.8 * wind, camera = null) {
      if (!motion.reducedMotion) lowlands.update(t);
      if (camera) camera.getWorldPosition(camPos);
      for (const c of clouds) {
        c.a += (dt * cloudSpeed) / c.r;
        c.o.position.x = Math.cos(c.a) * c.r;
        c.o.position.z = Math.sin(c.a) * c.r;
        if (!motion.reducedMotion) {
          // mengapung pelan dan "bernapas" sedikit, tiap awan dengan fasenya sendiri
          c.o.position.y = c.y + Math.sin(t * 0.13 + c.phase) * 0.3;
          const b = 1 + Math.sin(t * 0.21 + c.phase * 2) * 0.03;
          c.o.scale.set(c.s * b, c.s * (2 - b), c.s * b);
        }
        if (camera && c.o.material) {
          // pengaman: awan yang terlalu dekat dengan kamera memudar, tidak menutupi pandangan
          const d = c.o.getWorldPosition(cloudPos).distanceTo(camPos);
          const k = Math.min(1, Math.max(0, (d - 3.5) / 3.5));
          const fade = k * k * (3 - 2 * k);
          c.o.material.opacity = fade;
          c.o.material.depthWrite = fade > 0.98;
          c.o.visible = fade > 0.01;
        }
      }
      for (const r of rocks) {
        const a = r.a + (t * Math.PI * 2) / 90;
        r.o.position.set(Math.cos(a) * r.r, r.y + Math.sin(t * 0.5 + r.a) * 0.1, Math.sin(a) * r.r);
        r.o.rotation.y = t * 0.2 + r.a;
      }
      worm.update(t);
    },
    get wind() { return wind; },
  };
}
