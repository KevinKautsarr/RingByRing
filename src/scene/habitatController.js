import { Group, Vector3 } from 'three';
import { backOut, clamp01 } from '../core/easing.js';
import { createResidents, LOG_SEEDLING_POS } from './residents.js';

// Garis atas batang tumbang (dari build_assets.py: pangkal (-0.45, 0.3, 0), arah (-1, -0.06, 0)).
const LOG_BASE = new Vector3(-0.45, 0.3, 0);
const LOG_DIR = new Vector3(-1, -0.06, 0).normalize();
const LOG_R = 0.3;
// biji baru jatuh ke atas batang tumbang, tempat bibit (penghuni terakhir) tumbuh
const SEED_TO = LOG_SEEDLING_POS.clone();
const SEED_FROM = SEED_TO.clone().add(new Vector3(0, 1.1, 0));

const logTop = s => LOG_BASE.clone().addScaledVector(LOG_DIR, s).add(new Vector3(0, LOG_R, 0));
const islandY = (x, z) => -0.3 * Math.min(1, (x * x + z * z) / 16);

function staggered(nodes, growth) {
  const n = nodes.length;
  nodes.forEach((o, i) => o.scale.setScalar(backOut(clamp01((growth - (i / n) * 0.5) / 0.5))));
}

/** Bab "Rumah Baru": batang tumbang, lumut, jamur, kumbang, siput, dan biji baru yang jatuh. */
export function createHabitatController({ log, critters, seed, motion = {} }) {
  const root = new Group();
  root.name = 'Habitat';
  root.add(log);

  const byPrefix = p => {
    const out = [];
    log.traverse(o => { if (o.name.startsWith(p)) out.push(o); });
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };
  const moss = byPrefix('Moss_');
  const mushrooms = byPrefix('Mushroom_');

  const beetle = critters.getObjectByName('Beetle');
  const snail = critters.getObjectByName('Snail');
  for (const c of [beetle, snail]) if (c) log.add(c);

  // Material batang & tunggul milik sendiri, agar bisa memudar masuk tanpa memengaruhi aset lain.
  const fadeMats = [];
  for (const name of ['Log', 'Stump']) {
    log.getObjectByName(name)?.traverse(o => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        fadeMats.push(o.material);
      }
    });
  }
  let lastFade = 1;
  const setFade = v => {
    if (v === lastFade) return;
    for (const m of fadeMats) {
      const t = v < 1;
      if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
      m.opacity = v;
      m.depthWrite = !t;
    }
    lastFade = v;
  };

  const newSeed = seed.clone(true);
  newSeed.name = 'NewSeed';
  root.add(newSeed);

  const residents = createResidents(root, { log, beetle, motion });

  return {
    root,
    newSeed,
    residents: residents.list,
    critterParts: residents.parts,
    apply(state) {
      log.visible = state.habitatVisible;
      setFade(state.habitatVisible ? state.logBlend : 1);
      staggered(moss, state.habitatGrowth);
      staggered(mushrooms, state.habitatGrowth);
      newSeed.visible = state.habitatVisible && state.newSeedDrop > 0;
      newSeed.position.lerpVectors(SEED_FROM, SEED_TO, state.newSeedDrop * state.newSeedDrop);
      // biji tenggelam ke dalam bibit begitu bibit tumbuh
      newSeed.visible = newSeed.visible && (state.residents?.[6] ?? 0) < 0.5;
      residents.apply(state);
      if (beetle) beetle.position.copy(logTop(2.1));
      if (snail) snail.position.set(-3.1, islandY(-3.1, 0.65), 0.65);
    },
    /** Gerak berbasis waktu (tidak memengaruhi apply). */
    update(t) {
      // reduced motion: kumbang, siput, dan penghuni lain diam di pose dasar dari apply
      if (motion.reducedMotion) return;
      residents.update(t);
      if (beetle) {
        const s = 2.1 + Math.sin(t * 0.35) * 0.35;
        beetle.position.copy(logTop(s));
        beetle.rotation.y = Math.cos(t * 0.35) > 0 ? Math.PI : 0;
      }
      if (snail) {
        const x = -3.1 + Math.sin(t * 0.08) * 0.25;
        const z = 0.65;
        snail.position.set(x, islandY(x, z), z);
        snail.rotation.y = Math.cos(t * 0.08) > 0 ? Math.PI : 0;
      }
    },
  };
}
