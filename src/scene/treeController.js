import { Color, Quaternion, Vector3 } from 'three';
import { lerpHex } from '../core/color.js';
import { CHAPTERS } from '../core/chapters.js';

import { backOut, clamp01, hash01, lerp } from '../core/easing.js';

const IDX = Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i]));
const SEED_POS = [0, -0.5, 0];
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
  const leaves = collect(tree, 'Leaves_').map((o, i) => ({ o, mats: ownMaterials(o), jitter: (hash01(i) - 0.5) * 0.16 }));
  const blossoms = collect(tree, 'Blossom_');
  const seedL = seed.getObjectByName('Seed_L');
  const seedR = seed.getObjectByName('Seed_R');
  const ground = terrain.getObjectByName('Terrain');
  const groundMats = ground ? ownMaterials(ground) : [];
  const tmp = new Color();
  const hsl = { h: 0, s: 0, l: 0 };

  seed.position.set(...SEED_POS);

  // Ayunan angin pada cabang utama: rotasi kecil di atas orientasi aslinya (spec §13.4).
  const level1 = branches.filter(b => b.level === 1).map(b => ({ o: b.o, base: b.o.quaternion.clone() }));
  const swayQ = new Quaternion();
  const swayAxis = new Vector3(1, 0, 0);
  let wind = 0;

  return {
    /** Gerak berbasis waktu (tidak memengaruhi apply). */
    update(t) {
      level1.forEach(({ o, base }, i) => {
        swayQ.setFromAxisAngle(swayAxis, Math.sin(t * 1.1 + i * 1.7) * wind * (Math.PI / 180));
        o.quaternion.copy(base).multiply(swayQ);
      });
    },

    apply(state) {
      const { growth, chapter } = state;
      wind = state.atmosphere?.wind ?? 0;

      // --- pohon
      trunk.scale.setScalar(lerp(0.05, 1, growth));
      for (const { o, level } of branches) {
        o.scale.setScalar(backOut(clamp01((growth - level * 0.25) / 0.25)));
      }
      const autumn = chapter.id === 'gugur';
      leaves.forEach(({ o, mats, jitter }, i) => {
        o.scale.setScalar(state.leafScale);
        o.visible = state.leafScale > 0;
        const base = autumn && i % 3 === 0 ? state.palette.accent : state.leafColor;
        tmp.set(base).getHSL(hsl);
        tmp.setHSL(hsl.h, hsl.s, clamp01(hsl.l + (autumn && i % 3 === 0 ? 0 : jitter)));
        for (const m of mats) m.color.copy(tmp);
      });
      for (const b of blossoms) b.visible = state.blossomVisible;
      tree.rotation.set(0, 0, state.fallAngle);
      tree.visible = state.treeVisible && growth > 0;

      // --- biji: utuh sampai tunas, lalu dua belahan merekah
      const i = chapter.index;
      const inTunas = i === IDX.tunas;
      seed.visible = i < IDX.tunas || (inTunas && chapter.local < 0.6);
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
