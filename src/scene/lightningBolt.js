import {
  AdditiveBlending, BoxGeometry, CircleGeometry, ConeGeometry, CurvePath, CylinderGeometry, Group, IcosahedronGeometry,
  LineCurve3, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, TubeGeometry, Vector3,
} from 'three';
import { mulberry32 } from '../core/scatter.js';
import { clamp01 } from '../core/easing.js';

// Petir turun dari langit di sisi depan-kanan tajuk (tidak menembus kanopi), lalu menyambar batang
// rendah di titik patahnya — sambaran inilah yang mematahkan pohon. Ruang pulau (pohon tegak di pusat).
const SKY = new Vector3(3.2, 16, 2.5);
const BEND = new Vector3(2.1, 3.1, 1.9); // di bawah tepi tajuk, terlihat dari kamera bab tumbang
export const IMPACT = new Vector3(0.29, 0.5, 0.38); // muka batang menghadap kamera, setinggi patahan
const BREAK_Y = 0.5;

/** Garis zig-zag dari `a` ke `b` (deterministik), sebagai CurvePath dari ruas lurus. */
function jagged(a, b, segments, spread, rand) {
  const path = new CurvePath();
  let prev = a.clone();
  for (let k = 1; k <= segments; k++) {
    const t = k / segments;
    const p = a.clone().lerp(b, t);
    if (k < segments) {
      const s = spread * Math.sin(Math.PI * t);
      p.x += (rand() - 0.5) * s;
      p.z += (rand() - 0.5) * s;
      p.y += (rand() - 0.5) * s * 0.3;
    }
    path.add(new LineCurve3(prev, p));
    prev = p;
  }
  return path;
}

function boltGroup() {
  const rand = mulberry32(77);
  const g = new Group();
  const core = new MeshBasicMaterial({ color: '#F4F7FF', transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const glow = new MeshBasicMaterial({ color: '#9DB4FF', transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const upper = jagged(SKY, BEND, 12, 2.2, rand);
  const lower = jagged(BEND, IMPACT, 7, 0.55, rand);
  const main = new CurvePath();
  for (const c of [...upper.curves, ...lower.curves]) main.add(c);
  const tube = (path, r, segs, m) => new Mesh(new TubeGeometry(path, segs, r, 4, false), m);
  g.add(tube(main, 0.045, 96, core), tube(main, 0.16, 96, glow));
  // cabang petir dari lintasan utama, menjalar ke udara
  for (const [t, dir] of [[0.3, new Vector3(-2.5, -3.2, 1.2)], [0.55, new Vector3(1.8, -2.4, 1.5)], [0.78, new Vector3(1.2, -0.9, -0.6)]]) {
    const from = main.getPoint(t);
    const branch = jagged(from, from.clone().add(dir), 6, 0.8, rand);
    g.add(tube(branch, 0.022, 24, core), tube(branch, 0.08, 24, glow));
  }
  return { g, core, glow };
}

/** Tunggul yang patah: kulit kayu, serpihan kayu pucat mencuat di bidang patah, bekas hangus. */
function brokenStump() {
  const g = new Group();
  g.name = 'BrokenStump';
  const bark = new MeshStandardMaterial({ color: '#5B3E2C', roughness: 0.95, flatShading: true });
  const wood = new MeshStandardMaterial({ color: '#D2B282', roughness: 0.9, flatShading: true });
  const char = new MeshStandardMaterial({ color: '#1E1612', roughness: 1, flatShading: true });
  const body = new Mesh(new CylinderGeometry(0.42, 0.5, BREAK_Y + 0.05, 10), bark);
  body.position.y = (BREAK_Y - 0.05) / 2;
  const face = new Mesh(new CircleGeometry(0.41, 10), wood);
  face.rotation.x = -Math.PI / 2;
  face.position.y = BREAK_Y + 0.002;
  g.add(body, face);
  const rand = mulberry32(31);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2 + rand() * 0.3;
    const r = 0.12 + rand() * 0.27;
    const h = 0.1 + rand() * 0.26;
    const sp = new Mesh(new ConeGeometry(0.05 + rand() * 0.05, h, 3), k % 4 === 0 ? char : wood);
    sp.position.set(Math.cos(a) * r, BREAK_Y + h / 2 - 0.02, Math.sin(a) * r);
    sp.rotation.set((rand() - 0.5) * 0.5, rand() * 3, (rand() - 0.5) * 0.5);
    g.add(sp);
  }
  // bekas hangus di sisi yang tersambar
  const scar = new Mesh(new BoxGeometry(0.22, 0.34, 0.03), char);
  const n = Math.atan2(IMPACT.x, IMPACT.z);
  scar.position.set(Math.sin(n) * 0.44, BREAK_Y - 0.16, Math.cos(n) * 0.44);
  scar.rotation.set(0, n, 0);
  g.add(scar);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/** Percikan api dari titik sambaran: arah acak tetap, posisi fungsi dari umur. */
function sparkGroup() {
  const g = new Group();
  const rand = mulberry32(5);
  const mat = new MeshBasicMaterial({ color: '#FFD27A', transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
  const geo = new IcosahedronGeometry(0.025, 0);
  const dirs = [];
  for (let k = 0; k < 26; k++) {
    const a = rand() * Math.PI * 2, up = 0.2 + rand() * 0.9;
    dirs.push(new Vector3(Math.cos(a), up, Math.sin(a)).normalize().multiplyScalar(0.8 + rand() * 1.4));
    g.add(new Mesh(geo, mat));
  }
  g.userData = { dirs, mat };
  return g;
}

/**
 * Kilat yang menyambar batang di titik patahnya (state.strike), cahaya kilat, percikan api, tunggul patah
 * yang hangus, dan bara yang menyala di bidang patah lalu padam. Seluruhnya fungsi dari progres bab tumbang.
 */
export function createLightningBolt(scene, tree) {
  const host = tree.parent ?? scene; // ruang pulau: ikut naik-turun bersama pulau
  const { g: mesh, core, glow } = boltGroup();
  mesh.name = 'LightningBolt';
  mesh.visible = false;
  mesh.renderOrder = 5;
  host.add(mesh);

  const light = new PointLight('#DDE6FF', 0, 18, 1.5);
  light.position.copy(IMPACT).add(new Vector3(0.6, 0.8, 0.8));
  host.add(light);

  const stump = brokenStump();
  stump.visible = false;
  host.add(stump);

  const sparks = sparkGroup();
  sparks.name = 'Sparks';
  sparks.visible = false;
  host.add(sparks);

  const ember = new Group();
  ember.name = 'Ember';
  const emberCore = new Mesh(new IcosahedronGeometry(0.09, 0), new MeshBasicMaterial({ color: '#FF9A3C', transparent: true, toneMapped: false }));
  ember.add(emberCore);
  ember.position.copy(IMPACT).add(new Vector3(-0.05, 0.02, -0.04));
  ember.visible = false;
  host.add(ember);
  // Lampu bara tidak di dalam grup yang disembunyikan: three hanya menghitung lampu yang terlihat, dan
  // jumlah lampu yang berubah memaksa setiap shader di adegan dikompilasi ulang (sentakan ±250 ms).
  // Lampu ini selalu ada; padamnya lewat intensitas.
  const emberLight = new PointLight('#FF7A2A', 0, 3, 2);
  emberLight.position.copy(ember.position);
  host.add(emberLight);

  return {
    mesh,
    light,
    ember,
    stump,
    sparks,
    impact: IMPACT,
    apply(state) {
      const strike = state.strike ?? 0;
      mesh.visible = strike > 0.02;
      // dua kedip: kuat, redup sebentar, kuat lagi (fungsi dari strike, bukan waktu)
      const flicker = strike > 0.55 ? 1 : 0.35 + 0.65 * strike;
      core.opacity = strike * flicker;
      glow.opacity = 0.45 * strike * flicker;
      light.intensity = 40 * strike;

      const { id, local } = state.chapter;
      const tumbang = id === 'tumbang';
      // percikan: menyembur dari titik sambaran, jatuh oleh gravitasi, lalu padam
      const age = tumbang ? (local - 0.355) / 0.12 : -1;
      sparks.visible = age > 0 && age < 1;
      if (sparks.visible) {
        const { dirs, mat } = sparks.userData;
        sparks.children.forEach((m, k) => {
          const d = dirs[k];
          const s = age * 0.9;
          m.position.set(IMPACT.x + d.x * s, IMPACT.y + d.y * s - 1.6 * s * s, IMPACT.z + d.z * s);
        });
        mat.opacity = 1 - age;
      }
      // tunggul patah muncul begitu pohon mulai roboh, bertahan sampai batang tumbang menggantikannya
      stump.visible = (tumbang && local >= 0.37) || (id === 'rumah' && state.treeVisible);

      const e = tumbang && local >= 0.36 ? 1 - clamp01((local - 0.36) / 0.4) : 0;
      ember.visible = e > 0.01;
      emberCore.material.opacity = e;
      emberCore.scale.setScalar(0.6 + 0.4 * e);
      emberLight.intensity = 2.5 * e;
    },
  };
}
