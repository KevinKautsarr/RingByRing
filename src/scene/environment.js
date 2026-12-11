import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry,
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

/** Tinggi permukaan atas pulau (tanpa noise kecil dari Blender). */
export const islandY = (x, z) => -0.3 * Math.min(1, (x * x + z * z) / 16);

/**
 * Posisi rumput (900), bunga liar (16 kelompok × 5) dan kerikil tepi (60) di bidang XZ pulau.
 * Deterministik; dipakai juga oleh render gambar statis di Blender.
 */
export function scatterLayout() {
  const grass = scatterOnDisc({ count: 900, radius: 3.85, minRadius: 0.4, seed: 11, excludeAngle: WEDGE, avoid: [{ x: 0.6, z: 1.2, r: 0.5 }] });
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
  const grassPts = layout.grass;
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
  for (const b of bushes) if (bushMat) b.material = bushMat;
  const clouds = all('Cloud_').map(o => ({ o, r: Math.hypot(o.position.x, o.position.z), a: Math.atan2(o.position.z, o.position.x) }));
  const cloudMat = clouds[0]?.o.material?.clone();
  for (const c of clouds) if (cloudMat) { c.o.material = cloudMat; c.o.castShadow = false; }
  const rocks = all('FloatRock_').map(o => ({ o, r: Math.hypot(o.position.x, o.position.z), a: Math.atan2(o.position.z, o.position.x), y: o.position.y }));
  // Pulau jauh: didorong lebih jauh dan diwarnai mendekati langit agar tampak samar.
  const far = all('FarIsland_');
  const farMat = far[0]?.material?.clone();
  for (const f of far) {
    f.position.multiplyScalar(1.3);
    f.castShadow = false;
    if (farMat) f.material = farMat;
  }
  const underground = [...all('OldRoot_'), ...all('BuriedStone_'), find('Worm')].filter(Boolean);
  const worm = find('Worm');
  const wormX = worm ? worm.position.x : 0;

  // --- lautan awan di bawah pulau (pudar oleh fog)
  const seaMat = new MeshBasicMaterial({ color: '#ffffff', fog: true });
  const sea = new Mesh(new PlaneGeometry(120, 120), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -6;
  sea.name = 'CloudSea';
  scene.add(sea);

  const tmp = new Color();
  const hsl = { h: 0, s: 0, l: 0 };
  let wind = 0;

  return {
    groups: { grass, flowers, pebbles, sea, litter },
    flowerCenters: centers.map(c => ({ x: c.x, z: c.z })),
    apply(state) {
      const { palette, snowCover } = state;
      grass.material.color.set(lerpHex(lerpHex(palette.ground, '#1F2A24', 0.12), SNOW, snowCover));
      if (farMat) farMat.color.set(lerpHex(palette.skyBottom, '#5A5048', 0.3));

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
        tmp.setHSL(hsl.h, hsl.s, Math.max(0, hsl.l - 0.05));
        bushMat.color.set(lerpHex('#' + tmp.getHexString(), SNOW, snowCover * 0.7));
      }
      if (cloudMat) cloudMat.color.set(lerpHex(lerpHex(palette.skyBottom, '#ffffff', 0.1), STORM_CLOUD, state.sunMoonMix));
      seaMat.color.set(lerpHex(palette.skyBottom, '#ffffff', 0.15));
      for (const o of underground) o.visible = state.undergroundDetail > 0.01;
      wind = state.atmosphere.wind;
    },
    /** Gerak berbasis waktu: awan, batu melayang, cacing. */
    update(dt, t, cloudSpeed = 0.2 + 0.8 * wind) {
      for (const c of clouds) {
        c.a += (dt * cloudSpeed) / c.r;
        c.o.position.x = Math.cos(c.a) * c.r;
        c.o.position.z = Math.sin(c.a) * c.r;
      }
      for (const r of rocks) {
        const a = r.a + (t * Math.PI * 2) / 90;
        r.o.position.set(Math.cos(a) * r.r, r.y + Math.sin(t * 0.5 + r.a) * 0.1, Math.sin(a) * r.r);
        r.o.rotation.y = t * 0.2 + r.a;
      }
      if (worm && !motion.reducedMotion) worm.position.x = wormX + Math.sin(t * 0.6) * 0.1;
    },
    get wind() { return wind; },
  };
}
