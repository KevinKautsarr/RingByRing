import { Quaternion, Vector3 } from 'three';
import { lerpHex } from '../core/color.js';
import { CHAPTERS } from '../core/chapters.js';

import { clamp01, lerp } from '../core/easing.js';
import { seedJourney } from '../core/seedJourney.js';
import { blossomScaleFor, branchScale, leafColorFor, leafScaleFor, treeOpacity } from '../core/treePose.js';

const IDX = Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i]));
const SNOW = '#F7F9FB';

function collect(root, prefix) {
  const out = [];
  root.traverse(o => { if (o.name.startsWith(prefix)) out.push(o); });
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Material milik mesh ini sendiri (atau semua mesh anak bila node adalah grup multi-material). */
function ownMaterials(node) {
  const mats = [];
  node.traverse(o => {
    if (o.isMesh && (o === node || o.parent === node) && o.material) {
      o.material = o.material.clone();
      mats.push(o.material);
    }
  });
  return mats;
}

/**
 * Menerapkan SceneState ke pohon, biji, tunas, dan permukaan pulau.
 * Semua nilai ditulis ulang setiap kali `apply`, sehingga hasil tidak bergantung pada riwayat.
 */
export function createTreeController({ tree, seed, sprout, terrain }) {
  const trunk = tree.getObjectByName('Trunk');
  const branches = collect(tree, 'Branch_').map(o => ({ o, level: Number(o.name.split('_')[1]) }));
  const leaves = collect(tree, 'Leaves_').map(o => ({ o, mats: ownMaterials(o) }));
  const blossoms = collect(tree, 'Blossom_');
  const seedL = seed.getObjectByName('Seed_L');
  const seedR = seed.getObjectByName('Seed_R');
  const ground = terrain.getObjectByName('Terrain');
  const groundMats = ground ? ownMaterials(ground) : [];
  // Semua material pohon (untuk memudar menjadi batang tumbang di bab rumah).
  const treeMats = new Set();
  tree.traverse(o => { if (o.isMesh && o.material) treeMats.add(o.material); });
  let lastOpacity = 1;
  const setOpacity = v => {
    if (v === lastOpacity) return;
    for (const m of treeMats) {
      const t = v < 1;
      if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
      m.opacity = v;
      m.depthWrite = !t;
    }
    lastOpacity = v;
  };


  // Ayunan angin pada cabang utama: rotasi kecil di atas orientasi aslinya (spec §13.4).
  const level1 = branches.filter(b => b.level === 1).map(b => ({ o: b.o, base: b.o.quaternion.clone() }));
  const swayQ = new Quaternion();
  const swayAxis = new Vector3(1, 0, 0);
  let wind = 0;
  let shakeAt = -99;
  let clock = 0;

  return {
    /** Gerak berbasis waktu (tidak memengaruhi apply). */
    update(t) {
      clock = t;
      // digoyang pengguna: ayunan kuat yang meluruh dalam ~2,5 detik
      const age = t - shakeAt;
      const shake = age > 0 && age < 2.5 ? Math.sin(age * 9) * 6 * (1 - age / 2.5) ** 2 : 0;
      level1.forEach(({ o, base }, i) => {
        swayQ.setFromAxisAngle(swayAxis, (Math.sin(t * 1.1 + i * 1.7) * wind + shake * (i % 2 ? 1 : -0.8)) * (Math.PI / 180));
        o.quaternion.copy(base).multiply(swayQ);
      });
    },

    /** Pengguna mengguncang pohon (musim gugur). */
    shake() { shakeAt = clock; },

    apply(state) {
      const { growth, chapter } = state;
      wind = state.atmosphere?.wind ?? 0;

      // --- pohon (pose per gugus dari treePose.js)
      trunk.scale.setScalar(lerp(0.05, 1, growth));
      for (const { o, level } of branches) o.scale.setScalar(branchScale(level, growth, state.decay));
      leaves.forEach(({ o, mats }, i) => {
        const sc = leafScaleFor(i, state);
        o.scale.setScalar(sc);
        o.visible = sc > 0.001;
        const hex = leafColorFor(i, state);
        for (const m of mats) m.color.set(hex);
      });
      blossoms.forEach((b, j) => {
        const sc = blossomScaleFor(j, state);
        b.scale.setScalar(sc);
        b.visible = sc > 0.001;
      });
      tree.rotation.set(0, 0, state.fallAngle);
      tree.visible = state.treeVisible && growth > 0;
      setOpacity(Math.max(0, treeOpacity(state)));

      // --- biji: utuh sampai tunas, lalu dua belahan merekah
      const i = chapter.index;
      const inTunas = i === IDX.tunas;
      seed.visible = i < IDX.tunas || (inTunas && chapter.local < 0.6);
      const journey = seedJourney(chapter).seed;
      seed.position.set(...journey.pos);
      seed.scale.setScalar(journey.scale);
      const split = inTunas ? clamp01(chapter.local / 0.3) * 0.03 : 0;
      seedL.position.set(-split, 0, 0);
      seedR.position.set(split, 0, 0);

      // --- tunas: tumbuh di bab tunas, hilang begitu pohon mengambil alih
      const sproutScale = inTunas ? chapter.local : i > IDX.tunas ? 1 : 0;
      sprout.scale.setScalar(sproutScale);
      sprout.visible = sproutScale > 0 && growth <= 0.15;

      // --- permukaan pulau: warna tanah + salju
      const groundHex = lerpHex(state.palette.ground, SNOW, state.snowCover);
      for (const m of groundMats) m.color.set(groundHex);
    },
  };
}
