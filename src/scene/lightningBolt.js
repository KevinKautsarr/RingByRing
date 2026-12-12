import {
  AdditiveBlending, CurvePath, Group, IcosahedronGeometry, LineCurve3, Mesh, MeshBasicMaterial, PointLight,
  TubeGeometry, Vector3,
} from 'three';
import { mulberry32 } from '../core/scatter.js';
import { clamp01 } from '../core/easing.js';

// Puncak kanopi pohon tegak (dari build_assets: pusat kanopi (0.10, -0.09) Blender, puncak z 6.75).
const HIT = new Vector3(0.1, 6.3, 0.09);
const SKY = new Vector3(3.2, 16, 2.5);
// Petir menjalar turun di sisi depan batang ke tanah (terlihat kamera bab tumbang).
const TRUNK_TOP = new Vector3(0.42, 4.9, 0.3); // dari cabang Fork_00 turun ke batang
const TRUNK_FOOT = new Vector3(0.12, 0.25, 0.36);
const EMBER_LOCAL = new Vector3(0.43, 4.68, -0.06); // di cabang Fork_00, ikut berputar saat pohon roboh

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
  const main = jagged(SKY, HIT, 14, 2.4, rand);
  const tube = (path, r, segs, m) => new Mesh(new TubeGeometry(path, segs, r, 4, false), m);
  g.add(tube(main, 0.045, 56, core), tube(main, 0.16, 56, glow));
  const run = jagged(TRUNK_TOP, TRUNK_FOOT, 12, 0.35, rand);
  g.add(tube(run, 0.04, 48, core), tube(run, 0.14, 48, glow));
  // dua cabang petir dari titik tengah lintasan utama
  for (const [t, dir] of [[0.35, new Vector3(-2.5, -3.5, 1.2)], [0.6, new Vector3(1.8, -2.6, 1.5)]]) {
    const from = main.getPoint(t);
    const branch = jagged(from, from.clone().add(dir), 6, 0.9, rand);
    g.add(tube(branch, 0.022, 24, core), tube(branch, 0.08, 24, glow));
  }
  return { g, core, glow };
}

/**
 * Kilat yang menyambar puncak pohon (state.strike), cahaya kilatnya, dan bara kecil di ujung batang
 * yang ikut roboh lalu padam. Seluruhnya fungsi dari progres bab tumbang.
 */
export function createLightningBolt(scene, tree) {
  const { g: mesh, core, glow } = boltGroup();
  mesh.name = 'LightningBolt';
  mesh.visible = false;
  mesh.renderOrder = 5;
  scene.add(mesh);

  const light = new PointLight('#DDE6FF', 0, 18, 1.5);
  light.position.copy(HIT).add(new Vector3(0.4, 1.2, 0.6));
  scene.add(light);

  const ember = new Group();
  ember.name = 'Ember';
  const emberCore = new Mesh(new IcosahedronGeometry(0.09, 0), new MeshBasicMaterial({ color: '#FF9A3C', transparent: true, toneMapped: false }));
  const emberLight = new PointLight('#FF7A2A', 0, 3, 2);
  ember.add(emberCore, emberLight);
  ember.position.copy(EMBER_LOCAL);
  ember.visible = false;
  tree.add(ember);

  return {
    mesh,
    light,
    ember,
    apply(state) {
      const strike = state.strike ?? 0;
      mesh.visible = strike > 0.02;
      // dua kedip: kuat, redup sebentar, kuat lagi (fungsi dari strike, bukan waktu)
      const flicker = strike > 0.55 ? 1 : 0.35 + 0.65 * strike;
      core.opacity = strike * flicker;
      glow.opacity = 0.45 * strike * flicker;
      light.intensity = 40 * strike;

      const { id, local } = state.chapter;
      const e = id === 'tumbang' && local >= 0.36 ? 1 - clamp01((local - 0.36) / 0.4) : 0;
      ember.visible = e > 0.01 && state.treeVisible;
      emberCore.material.opacity = e;
      emberCore.scale.setScalar(0.6 + 0.4 * e);
      emberLight.intensity = 2.5 * e;
    },
  };
}
