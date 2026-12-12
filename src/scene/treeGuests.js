import {
  CircleGeometry, ConeGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, TorusGeometry, Vector3,
} from 'three';
import { blink, blob, M, part, squirrel } from './residents.js';
import { pokeDuration, pokeOffset } from '../core/poke.js';

// Tamu musiman di pohon yang bisa disentuh (ruang pulau, pohon berdiri di pusat):
//  semi  : robin di sarangnya (tiga telur biru) di garpu dahan kanan
//  panas : tupai di dahan kiri, di samping sarang daunnya (drey)
//  gugur : tupai turun ke kaki pohon, mengubur biji ek
//  dingin: burung hantu mengintip dari lubang batang; drey bersalju di dahan yang gundul

const mat = (color, extra = {}) => new MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });
const C = {
  robinBack: mat('#7A5A3C'), robinBreast: mat('#D9692E'), robinBelly: mat('#EFE4D2'), beak: mat('#2E2A26'),
  nest: mat('#8A6A42'), nestDark: mat('#5E4630'), egg: mat('#8FC9D6', { roughness: 0.5 }),
  drey: mat('#6B5233'), dreyLeaf: mat('#7E8A3C'), snow: mat('#F3F6F9'),
  owl: mat('#9A7550'), owlLight: mat('#D9C29C'), owlFace: mat('#E8D9BC'), owlEye: mat('#E3B23C'), pupil: mat('#15110E'),
  hollow: mat('#1C130D'), hollowRim: mat('#4E3524'), acorn: mat('#8C6A3F'), cap: mat('#5A4329'),
};

// Tempat di pohon (ruang pulau), diukur dari model pohon dewasa.
export const SPOTS = {
  nest: new Vector3(0.93, 3.06, -0.04), // di dahan Branch_1_00, sisi kanan
  branchSquirrel: new Vector3(-0.52, 3.02, -0.38), // di atas Branch_1_01
  drey: new Vector3(-0.98, 3.52, -0.78),
  ground: new Vector3(0.62, -0.03, 0.78), // kaki pohon, menghadap kamera musim gugur
  hollow: new Vector3(0, 2.05, 0.34), // muka depan batang
};

const SEASON = { robin: ['semi'], squirrel: ['panas', 'gugur'], drey: ['panas', 'gugur', 'dingin'], owl: ['dingin'] };

function robin() {
  const g = new Group();
  const body = new Group();
  body.add(part(blob(0.07), C.robinBack, [0, 0.07, -0.01], [0.9, 0.85, 1.25]));
  body.add(part(blob(0.055), C.robinBreast, [0, 0.07, 0.04], [0.95, 0.95, 0.8]));
  body.add(part(blob(0.04), C.robinBelly, [0, 0.035, 0.035], [0.9, 0.7, 0.8]));
  const head = new Group();
  head.position.set(0, 0.135, 0.04);
  head.add(part(blob(0.045), C.robinBack, [0, 0, 0]));
  head.add(part(blob(0.032), C.robinBreast, [0, -0.012, 0.025], [1, 0.9, 0.8]));
  const beakTop = part(new ConeGeometry(0.009, 0.034, 4), C.beak, [0, 0.002, 0.058], [1, 1, 1], [Math.PI / 2, 0, 0]);
  const beakLow = part(new ConeGeometry(0.007, 0.028, 4), C.beak, [0, -0.006, 0.054], [1, 1, 1], [Math.PI / 2, 0, 0]);
  head.add(beakTop, beakLow);
  const eyes = [-1, 1].map(s => {
    const e = part(blob(0.008, 0), C.beak, [s * 0.03, 0.012, 0.028]);
    head.add(e);
    return e;
  });
  body.add(head);
  const tail = part(new ConeGeometry(0.03, 0.09, 4), C.robinBack, [0, 0.08, -0.1], [1, 1, 0.35], [-2.1, 0, 0]);
  body.add(tail);
  const wings = [-1, 1].map(s => {
    const w = part(blob(0.045, 0), C.robinBack, [s * 0.055, 0.08, -0.02], [0.35, 0.7, 1.3]);
    body.add(w);
    return w;
  });
  g.add(body);
  g.userData = { body, head, beakLow, tail, wings, eyes };
  return g;
}

function nest() {
  const g = new Group();
  const ring = part(new TorusGeometry(0.11, 0.045, 5, 12), C.nest, [0, 0.03, 0], [1, 1, 0.75], [Math.PI / 2, 0, 0]);
  const base = part(blob(0.1, 1), C.nestDark, [0, 0.0, 0], [1, 0.45, 1]);
  g.add(ring, base);
  // ranting yang mencuat
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    g.add(part(new ConeGeometry(0.006, 0.12, 3), C.nest, [Math.cos(a) * 0.12, 0.03, Math.sin(a) * 0.12], [1, 1, 1], [Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3]));
  }
  const eggs = [[-0.03, 0.02], [0.03, 0.025], [0, -0.03]].map(([x, z]) => part(blob(0.024), C.egg, [x, 0.045, z], [0.85, 1.05, 0.85], [0.6, 0, 0.3]));
  g.add(...eggs);
  return g;
}

function drey() {
  const g = new Group();
  g.add(part(blob(0.2, 1), C.drey, [0, 0, 0], [1.1, 0.85, 1]));
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4, y = Math.sin(k * 1.7) * 0.1;
    g.add(part(blob(0.07, 0), C.dreyLeaf, [Math.cos(a) * 0.17, y, Math.sin(a) * 0.16], [1, 0.5, 1.2], [k, k * 0.5, 0]));
  }
  const snow = part(blob(0.17, 1), C.snow, [0, 0.11, 0], [1.15, 0.35, 1.05]);
  g.add(snow);
  g.userData = { snow };
  return g;
}

function owl() {
  const g = new Group();
  const body = new Group();
  body.add(part(blob(0.11), C.owl, [0, 0.1, 0], [1, 1.15, 0.9]));
  body.add(part(blob(0.08), C.owlLight, [0, 0.08, 0.05], [0.9, 1, 0.6]));
  const head = new Group();
  head.position.set(0, 0.24, 0);
  head.add(part(blob(0.09), C.owl, [0, 0, 0], [1.1, 0.95, 1]));
  const eyes = [];
  for (const s of [-1, 1]) {
    head.add(part(new CircleGeometry(0.045, 10), C.owlFace, [s * 0.042, 0, 0.083], [1, 1, 1], [0, s * 0.2, 0]));
    const eye = new Group();
    eye.position.set(s * 0.042, 0.002, 0.088);
    eye.add(part(blob(0.024), C.owlEye, [0, 0, 0], [1, 1, 0.5]));
    eye.add(part(blob(0.012, 0), C.pupil, [0, 0, 0.01], [1, 1, 0.5]));
    head.add(eye);
    eyes.push(eye);
    head.add(part(new ConeGeometry(0.022, 0.06, 4), C.owl, [s * 0.065, 0.075, 0], [1, 1, 0.6], [0, 0, -s * 0.35]));
  }
  head.add(part(new ConeGeometry(0.012, 0.03, 4), C.beak, [0, -0.02, 0.095], [1, 1, 1], [Math.PI / 1.7, 0, 0]));
  body.add(head);
  g.add(body);
  g.userData = { body, head, eyes };
  return g;
}

function hollow() {
  const g = new Group();
  g.add(part(new CircleGeometry(0.15, 12), C.hollow, [0, 0, 0.005], [0.85, 1.15, 1]));
  g.add(part(new TorusGeometry(0.15, 0.035, 5, 14), C.hollowRim, [0, 0, 0], [0.85, 1.15, 0.7]));
  return g;
}

function acorn() {
  const g = new Group();
  g.add(part(blob(0.03), C.acorn, [0, 0.03, 0], [0.85, 1.15, 0.85]));
  g.add(part(blob(0.03, 0), C.cap, [0, 0.055, 0], [1, 0.5, 1]));
  return g;
}

export function createTreeGuests(island, { motion = {} } = {}) {
  const root = new Group();
  root.name = 'TreeGuests';
  island.add(root);

  const nestG = nest();
  nestG.position.copy(SPOTS.nest);
  const rb = robin();
  rb.position.copy(SPOTS.nest).add(new Vector3(0.02, 0.08, 0.05));
  rb.scale.setScalar(2.2);
  nestG.scale.setScalar(1.7);
  const sq = squirrel();
  sq.scale.setScalar(1.8);
  const dr = drey();
  dr.position.copy(SPOTS.drey);
  const hol = hollow();
  hol.position.copy(SPOTS.hollow);
  const ow = owl();
  ow.position.copy(SPOTS.hollow).add(new Vector3(0, -0.2, -0.03));
  ow.scale.setScalar(1.6);
  hol.scale.setScalar(1.5);
  const acorns = [0, 1, 2].map(k => {
    const a = acorn();
    a.position.copy(SPOTS.ground).add(new Vector3(0.16 + k * 0.07, 0, 0.05 - k * 0.06));
    return a;
  });
  root.add(nestG, rb, sq, dr, hol, ow, ...acorns);

  const guests = { robin: rb, squirrel: sq, owl: ow };
  const pokes = {}; // id → waktu disentuh
  let now = 0;
  let season = null;
  let show = {};

  const anchors = {
    robin: new Vector3(), squirrel: new Vector3(), squirrelGround: new Vector3(), owl: new Vector3(),
  };

  function place(t, live) {
    const vis = id => show[id] ?? 0;
    // --- robin: menoleh, mengibas ekor, sesekali berkicau
    if (vis('robin') > 0) {
      const u = rb.userData;
      const turn = live ? Math.sin(t * 0.9) * 0.6 + (Math.sin(t * 2.7) > 0.85 ? 0.5 : 0) : 0.3;
      u.head.rotation.set(live ? Math.sin(t * 1.7) * 0.1 : 0, turn, 0);
      u.tail.rotation.x = -2.1 + (live ? Math.max(0, Math.sin(t * 3.1)) ** 8 * 0.4 : 0);
      const sing = singing('robin', t);
      u.beakLow.rotation.x = Math.PI / 2 + (sing > 0 ? Math.abs(Math.sin(t * 28)) * 0.45 * sing : 0);
      u.wings.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * (sing > 0 ? Math.abs(Math.sin(t * 22)) * 0.6 * sing : 0); });
      u.eyes.forEach(e => { e.scale.y = Math.max(0.1, 1 - blink(t, 4)); });
      rb.rotation.y = -0.6;
      applyPoke('robin', rb, SPOTS.nest.clone().add(new Vector3(0.02, 0.08, 0.05)), 2.2);
    }

    // --- tupai: di dahan (musim panas) atau di kaki pohon mengubur biji (musim gugur)
    if (vis('squirrel') > 0) {
      const u = sq.userData;
      const autumn = season === 'gugur';
      const base = autumn ? SPOTS.ground.clone() : SPOTS.branchSquirrel.clone();
      // gugur: menggali (tubuh menunduk, kaki depan bergantian); panas: duduk, menggerogoti, waspada
      const dig = autumn && live ? Math.max(0, Math.sin(t * 9)) : 0;
      u.body.rotation.x = autumn ? 0.55 + dig * 0.15 : (live ? Math.sin(t * 0.7) * 0.05 : 0);
      u.head.rotation.set(autumn ? 0.3 : 0, live ? Math.sin(t * 0.5) * 0.7 : 0.4, 0);
      u.paws.rotation.x = autumn ? -0.6 + dig * 0.5 : (live ? Math.sin(t * 6) * 0.15 : 0);
      u.nut.visible = !autumn;
      u.tail.forEach((s, k) => { s.rotation.x = (live ? Math.sin(t * 2.2 - k * 0.6) * 0.18 : 0) + (k === 0 ? -0.6 : 0.25); });
      u.eyes.forEach(e => { e.scale.y = Math.max(0.1, 1 - blink(t, 7)); });
      sq.rotation.set(0, autumn ? 0.6 : 2.2, 0);
      applyPoke('squirrel', sq, base, 1.8);
      acorns.forEach((a, k) => { a.visible = autumn; a.position.y = SPOTS.ground.y - (live ? (Math.sin(t * 0.3 + k) > 0.7 ? 0.02 : 0) : 0); });
    } else acorns.forEach(a => { a.visible = false; });

    // --- burung hantu: mengantuk, sesekali membuka mata lebar; disentuh → memutar kepala & berkedip
    if (vis('owl') > 0) {
      const u = ow.userData;
      const age = now - (pokes.owl ?? -99);
      const poked = age > 0 && age < pokeDuration('owl');
      const swivel = poked ? Math.sin((age / pokeDuration('owl')) * Math.PI) * 2.2 : (live ? Math.sin(t * 0.25) * 0.35 : 0);
      u.head.rotation.set(0, swivel, live ? Math.sin(t * 0.6) * 0.08 : 0);
      const sleepy = poked ? 0 : 0.55 + (live ? 0.35 * Math.max(0, Math.sin(t * 0.4)) : 0);
      const lid = Math.max(sleepy, live ? blink(t, 11) : 0);
      u.eyes.forEach(e => { e.scale.y = Math.max(0.08, 1 - lid); });
      applyPoke('owl', ow, SPOTS.hollow.clone().add(new Vector3(0, -0.2, -0.03)), 1.6);
    }
  }

  const singing = (id, t) => {
    const age = now - (pokes[id] ?? -99);
    const poked = age > 0 && age < 1.6 ? 1 : 0;
    // kicauan sendiri sesekali
    const self = Math.sin(t * 0.45) > 0.93 ? 0.7 : 0;
    return Math.max(poked, self);
  };

  function applyPoke(id, obj, base, scale) {
    const o = pokeOffset(id, now - (pokes[id] ?? -99));
    obj.position.copy(base);
    obj.position.y += o.y;
    obj.userData.body.rotation.y = o.spin;
    const sq2 = 1 / Math.sqrt(Math.max(0.5, o.squash));
    obj.scale.set(scale * sq2, scale * o.squash, scale * sq2);
  }

  return {
    root,
    anchors,
    objects: guests,
    /** @returns id tamu yang sedang terlihat dan bisa disentuh */
    visibleIds: () => Object.keys(guests).filter(id => (show[id] ?? 0) > 0.5),
    poke(id) {
      if (!(id in guests)) return false;
      pokes[id] = now;
      return true;
    },
    apply(state) {
      const id = state.chapter.id;
      season = id;
      const standing = state.treeVisible && (state.fallAngle ?? 0) === 0 && state.growth >= 1;
      show = Object.fromEntries(Object.entries(SEASON).map(([k, list]) => [k, standing && list.includes(id) ? 1 : 0]));
      nestG.visible = show.robin > 0;
      rb.visible = show.robin > 0;
      sq.visible = show.squirrel > 0;
      dr.visible = show.drey > 0;
      dr.userData.snow.visible = id === 'dingin';
      ow.visible = hol.visible = show.owl > 0;
      place(now, false);
      // titik jangkar hotspot (ruang pulau → dunia oleh pemanggil)
      anchors.robin.copy(SPOTS.nest).add(new Vector3(0, 0.5, 0));
      anchors.squirrel.copy(SPOTS.branchSquirrel).add(new Vector3(0, 0.62, 0));
      anchors.squirrelGround.copy(SPOTS.ground).add(new Vector3(0, 0.6, 0));
      anchors.owl.copy(SPOTS.hollow).add(new Vector3(0, 0.45, 0.08));
    },
    update(t) {
      now = t;
      place(t, !motion.reducedMotion);
    },
  };
}
