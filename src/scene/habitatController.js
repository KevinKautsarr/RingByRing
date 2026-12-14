import { Group, Raycaster, Vector3 } from 'three';
import { backOut, clamp01 } from '../core/easing.js';
import { createResidents, LOG_SEEDLING_POS } from './residents.js';
import { createLogDetail } from './logDetail.js';
import { pokeDuration, pokeOffset } from '../core/poke.js';
import { actionPose, ACTION_DUR } from '../core/residentActions.js';
import { createIdleTurns } from '../core/idleTurns.js';

// Garis atas batang tumbang (dari build_assets.py: pangkal (-0.45, 0.3, 0), arah (-1, -0.06, 0)).
const LOG_BASE = new Vector3(-0.45, 0.3, 0);
const LOG_DIR = new Vector3(-1, -0.06, 0).normalize();
const LOG_R = 0.3;
// biji baru jatuh ke atas batang tumbang, tempat bibit (penghuni terakhir) tumbuh
const SEED_TO = LOG_SEEDLING_POS.clone();
const SEED_FROM = SEED_TO.clone().add(new Vector3(0, 1.1, 0));

const logTop = s => LOG_BASE.clone().addScaledVector(LOG_DIR, s).add(new Vector3(0, LOG_R, 0));
const islandY = (x, z) => -0.3 * Math.min(1, (x * x + z * z) / 16);

/**
 * Tinggi tanah pulau di (x, z) dalam ruang pulau: raycast ke mesh terrain sungguhan (termasuk
 * noise permukaannya), di-cache per 2 cm; tanpa terrain jatuh ke perkiraan profil pulau.
 */
function makeGroundAt(terrain) {
  if (!terrain) return islandY;
  const ray = new Raycaster();
  const origin = new Vector3();
  const down = new Vector3(0, -1, 0);
  const cache = new Map();
  return (x, z) => {
    const key = Math.round(x * 50) * 100000 + Math.round(z * 50);
    let y = cache.get(key);
    if (y !== undefined) return y;
    const space = terrain.parent;
    terrain.updateWorldMatrix(true, true);
    origin.set(x, 6, z);
    if (space) space.localToWorld(origin);
    ray.set(origin, down);
    const hit = ray.intersectObject(terrain, true)[0];
    y = islandY(x, z);
    if (hit) y = (space ? space.worldToLocal(hit.point.clone()) : hit.point).y;
    cache.set(key, y);
    return y;
  };
}
/**
 * Puncak batu (TopBoulders di pulau) pada (x, z) ruang habitat, atau null bila tak ada batu di sana.
 * Batu dicari malas (pulau mungkin dirakit setelah habitat) dan hasilnya di-cache.
 */
function makeRockTopAt(root) {
  const ray = new Raycaster();
  const origin = new Vector3();
  const down = new Vector3(0, -1, 0);
  const cache = new Map();
  return (x, z) => {
    const key = Math.round(x * 50) * 100000 + Math.round(z * 50);
    if (cache.has(key)) return cache.get(key);
    const space = root.parent;
    const rocks = space?.getObjectByName('TopBoulders');
    if (!rocks) return null; // belum dirakit: jangan di-cache
    space.updateWorldMatrix(true, true);
    origin.set(x, 6, z);
    space.localToWorld(origin);
    ray.set(origin, down);
    const hit = ray.intersectObject(rocks, true)[0];
    const y = hit ? space.worldToLocal(hit.point.clone()).y : null;
    cache.set(key, y);
    return y;
  };
}

/** Hewan yang bergiliran beraksi saat pengunjung tidak berinteraksi. */
const TURN_IDS = ['frog', 'mouse', 'squirrel', 'woodpecker'];

/** Arah hadap yang berbelok halus saat arah gerak berbalik (bukan membalik seketika). */
const smoothYaw = c => Math.PI / 2 + (Math.PI / 2) * Math.tanh(c * 5);

function staggered(nodes, growth) {
  const n = nodes.length;
  nodes.forEach((o, i) => o.scale.setScalar(backOut(clamp01((growth - (i / n) * 0.5) / 0.5))));
}

/** Bab "Rumah Baru": batang tumbang, lumut, jamur, kumbang, siput, dan biji baru yang jatuh. */
export function createHabitatController({ log, critters, seed, motion = {}, terrain = null }) {
  const groundAt = makeGroundAt(terrain);
  const root = new Group();
  root.name = 'Habitat';
  root.add(log);

  const byPrefix = p => {
    const out = [];
    log.traverse(o => { if (o.name.startsWith(p)) out.push(o); });
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };
  const moss = byPrefix('Moss_');
  // dua jamur paling kiri di punggung batang (Mushroom_02 & _03) tidak dipakai
  const DROPPED = ['Mushroom_02', 'Mushroom_03'];
  const mushrooms = byPrefix('Mushroom_').filter(o => {
    if (!DROPPED.includes(o.name)) return true;
    o.visible = false;
    return false;
  });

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
  // ujung patah bergerigi, lumut alami & rumput kecil; gumpal lumut lama dari aset disembunyikan
  const detail = createLogDetail(log);
  fadeMats.push(...detail.materials);
  moss.forEach(o => { o.visible = false; });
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

  const residents = createResidents(root, { log, beetle, motion, groundAt });

  // Sentuhan pengguna. Tikus, katak & pelatuk menjalankan aksi (berlari, melompat ke tanah, terbang
  // berputar) yang berangkat dari pose mereka saat itu; yang lain melompat kecil. Pose asli disimpan dan
  // dipulihkan sebelum pose berikutnya dihitung (juga saat reduced motion, ketika pose tidak diperbarui).
  const pokes = {};
  const saved = new Map();
  let clock = 0;
  const env = { groundAt, rockTopAt: makeRockTopAt(root) };
  // giliran otomatis: tiap aksi membawa varian rutenya sendiri (sentuhan pengguna memakai rute bawaan)
  const turnEnv = {};
  const turns = createIdleTurns({ ids: TURN_IDS, durOf: id => ACTION_DUR[id] ?? 0, seed: 2718 });
  let turnsReady = false;
  const save = obj => {
    if (saved.has(obj)) return;
    saved.set(obj, {
      pos: obj.position.clone(), rot: obj.rotation.clone(), scale: obj.scale.clone(), visible: obj.visible,
      wings: obj.userData.wings?.map(w => w.rotation.z), body: obj.userData.body?.rotation.x,
    });
  };
  const release = () => {
    for (const [obj, a] of saved) {
      obj.position.copy(a.pos); obj.rotation.copy(a.rot); obj.scale.copy(a.scale); obj.visible = a.visible;
      a.wings?.forEach((z, k) => { obj.userData.wings[k].rotation.z = z; });
      if (a.body !== undefined) obj.userData.body.rotation.x = a.body;
    }
    saved.clear();
  };
  const overlay = t => {
    for (const r of residents.list) {
      const age = t - (pokes[r.id] ?? -99);
      const o = r.object;
      const act = !motion.reducedMotion && ACTION_DUR[r.id] && o.visible
        ? actionPose(r.id, age, { x: o.position.x, y: o.position.y, z: o.position.z, yaw: o.rotation.y }, turnEnv[r.id] ?? env)
        : null;
      if (act) {
        save(o);
        const shadow = residents.shadows?.[r.id];
        if (shadow) { save(shadow); shadow.visible = false; }
        o.position.set(act.x, act.y, act.z);
        o.rotation.order = 'YXZ';
        o.rotation.set(act.pitch, act.yaw, 0);
        o.scale.y *= act.squash;
        const u = o.userData;
        if (act.flap > 0 && u.wings) {
          u.wings.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * (0.2 + Math.abs(Math.sin(t * 26)) * 1.1) * act.flap; });
        }
        continue;
      }
      const h = pokeOffset(r.id, age);
      if (!h.y && !h.spin && h.squash === 1) continue;
      save(o);
      const sx = 1 / Math.sqrt(Math.max(0.5, h.squash));
      o.position.y += h.y;
      o.rotation.y += h.spin;
      o.scale.x *= sx; o.scale.y *= h.squash; o.scale.z *= sx;
    }
  };

  return {
    root,
    newSeed,
    residents: residents.list,
    critterParts: residents.parts,
    /** Hewan penghuni disentuh: melompat sebentar. */
    poke(id) {
      if (!residents.list.some(r => r.id === id)) return false;
      // selama aksi/lompatan masih berjalan, ketukan berikutnya diabaikan (tidak ada animasi terpotong)
      const dur = (!motion.reducedMotion && ACTION_DUR[id]) || pokeDuration(id);
      if (clock - (pokes[id] ?? -99) < dur) return false;
      pokes[id] = clock;
      delete turnEnv[id];
      turns.userPoked(clock, id);
      return true;
    },
    apply(state) {
      release();
      log.visible = state.habitatVisible;
      setFade(state.habitatVisible ? state.logBlend : 1);
      staggered(moss, state.habitatGrowth);
      // lumut di batang menjalar pelan sepanjang bab New Home, satu gumpal demi satu
      detail.apply(state.chapter.id === 'rumah' ? Math.min(1, Math.max(0, (state.chapter.local - 0.05) / 0.6)) : 0);
      staggered(mushrooms, state.habitatGrowth);
      newSeed.visible = state.habitatVisible && state.newSeedDrop > 0;
      newSeed.position.lerpVectors(SEED_FROM, SEED_TO, state.newSeedDrop * state.newSeedDrop);
      // biji tenggelam ke dalam bibit begitu bibit tumbuh
      newSeed.visible = newSeed.visible && (state.residents?.[6] ?? 0) < 0.5;
      residents.apply(state);
      // giliran baru boleh dimulai hanya bila rumah terlihat & semua hewan sudah muncul penuh
      const r = state.residents ?? [];
      turnsReady = !motion.reducedMotion && state.habitatVisible
        && TURN_IDS.every(id => (r[residents.list.findIndex(x => x.id === id)] ?? 0) > 0.98);
      if (beetle) beetle.position.copy(logTop(2.1));
      if (snail) snail.position.set(-3.1, groundAt(-3.1, 0.65), 0.65);
    },
    /** Gerak berbasis waktu (tidak memengaruhi apply). */
    update(t) {
      clock = t;
      release();
      // reduced motion: kumbang, siput, dan penghuni lain diam di pose dasar dari apply
      if (motion.reducedMotion) { overlay(t); return; }
      residents.update(t);
      const turn = turns.update(t, turnsReady);
      if (turn) {
        pokes[turn.id] = t;
        turnEnv[turn.id] = { ...env, variant: turn.variant };
      }
      if (beetle) {
        // berjalan, berhenti sejenak, lalu lanjut; berbelok halus di ujung lintasan
        const w = t * 0.35 + Math.sin(t * 1.3) * 0.25;
        const s = 2.1 + Math.sin(w) * 0.35;
        beetle.position.copy(logTop(s));
        beetle.rotation.y = smoothYaw(Math.cos(w));
      }
      if (snail) {
        const x = -3.1 + Math.sin(t * 0.08) * 0.25;
        const z = 0.65;
        snail.position.set(x, groundAt(x, z), z);
        snail.rotation.y = smoothYaw(Math.cos(t * 0.08));
      }
      overlay(t);
    },
  };
}
