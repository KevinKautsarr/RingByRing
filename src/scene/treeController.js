import { Color } from 'three';
import { lerpHex } from '../core/color.js';
import { CHAPTERS } from '../core/chapters.js';

const clamp01 = v => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;
const backOut = t => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const s = 1.70158;
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};
const IDX = Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i]));
const SEED_POS = [0, -0.5, 0];
const SNOW = '#F7F9FB';

/** Hash deterministik 0–1 dari indeks (variasi warna daun tetap sama setiap kali). */
const hash01 = i => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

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

  return {
    apply(state) {
      const { growth, chapter } = state;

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
