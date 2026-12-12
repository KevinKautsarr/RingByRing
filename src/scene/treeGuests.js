import {
  BoxGeometry, CircleGeometry, Color, ConeGeometry, Euler, Group, Mesh, MeshStandardMaterial, Quaternion, Raycaster,
  TorusGeometry, Vector3,
} from 'three';
import { blink, blob, part, squirrel, woodpecker } from './residents.js';
import { pokeDuration, pokeOffset } from '../core/poke.js';

// Tamu musiman di pohon yang bisa disentuh (ruang pulau, pohon berdiri di pusat):
//  semi  : robin di sarangnya (tiga telur biru) di garpu dahan kanan
//  panas : tupai di dahan kiri, di samping sarang daunnya (drey)
//  gugur : pelatuk memahat lubang tidur di batang (serpih kayu berjatuhan), lalu terbang pergi;
//          tupai turun ke kaki pohon, mengubur biji ek
//  dingin: burung hantu menempati lubang buatan pelatuk; drey bersalju di dahan yang gundul
//  tumbang: lubang ikut rebah bersama pohon — dan di batang tumbang ("New Home") jadi sarang tikus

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
  woodpecker: { angle: -0.42, y: 1.74, r: 0.37 }, // berpegangan di kulit batang, kepala sejajar lubang
};

const SEASON = {
  robin: ['semi'], squirrel: ['panas', 'gugur'], drey: ['panas', 'gugur', 'dingin'], owl: ['dingin'], woodpecker: ['gugur'],
};
/** Lama reaksi tiap tamu saat disentuh (detik): lompatan dan gerak tambahannya. */
const REACT = {
  robin: Math.max(pokeDuration('robin'), 1.6), squirrel: pokeDuration('squirrel'),
  owl: pokeDuration('owl'), woodpecker: Math.max(pokeDuration('woodpecker'), 1.4),
};
const HOLLOW_FROM = ['gugur', 'dingin', 'tumbang', 'rumah']; // setelah dipahat, lubang tetap ada
const smooth = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
/** Kemajuan memahat lubang selama musim gugur (0 → 1). */
export const carveProgress = l => smooth((l - 0.08) / 0.55);
/** Pelatuk terbang pergi setelah lubang selesai. */
const leaveOf = l => smooth((l - 0.66) / 0.12);
const FRESH = new Color('#D2AE7E'), WEATHERED = new Color('#4E3524');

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
  // bibir lubang punya material sendiri: kayu segar pucat saat baru dipahat, menggelap sesudahnya
  const g = new Group();
  const rimMat = C.hollowRim.clone();
  g.add(part(new CircleGeometry(0.15, 12), C.hollow, [0, 0, 0.005], [0.85, 1.15, 1]));
  g.add(part(new TorusGeometry(0.15, 0.035, 5, 14), rimMat, [0, 0, 0], [0.85, 1.15, 0.7]));
  g.userData = { rimMat };
  return g;
}

/** Serpih kayu yang terlontar dari lubang saat dipatuk. */
function chips(n) {
  const g = new Group();
  const geo = new BoxGeometry(0.025, 0.012, 0.018);
  const m = mat('#D9B98A');
  for (let k = 0; k < n; k++) g.add(new Mesh(geo, m));
  return g;
}

function acorn() {
  const g = new Group();
  g.add(part(blob(0.03), C.acorn, [0, 0.03, 0], [0.85, 1.15, 0.85]));
  g.add(part(blob(0.03, 0), C.cap, [0, 0.055, 0], [1, 0.5, 1]));
  return g;
}

export function createTreeGuests(island, { motion = {}, trunk = null } = {}) {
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
  const wp = woodpecker();
  wp.scale.setScalar(1.7);
  const chipG = chips(10);
  const acorns = [0, 1, 2].map(k => {
    const a = acorn();
    a.position.copy(SPOTS.ground).add(new Vector3(0.16 + k * 0.07, 0, 0.05 - k * 0.06));
    return a;
  });
  root.add(nestG, rb, sq, dr, hol, ow, wp, chipG, ...acorns);

  const guests = { robin: rb, squirrel: sq, owl: ow, woodpecker: wp };
  const pokes = {}; // id → waktu disentuh
  let now = 0;
  let season = null;
  let show = {};
  let carve = 0, leave = 0;

  const anchors = {
    robin: new Vector3(), squirrel: new Vector3(), squirrelGround: new Vector3(), owl: new Vector3(),
    woodpecker: new Vector3(),
  };
  const W = SPOTS.woodpecker;
  // Tempat lubang & pelatuk di kulit batang (ruang pulau, pohon tegak). Nilai awal dari ukuran pohon;
  // bila mesh batang tersedia, ditempelkan tepat ke permukaannya lewat raycast (lihat fitToTrunk).
  const hole = { point: SPOTS.hollow.clone(), normal: new Vector3(0, 0, 1) };
  let wpYaw = W.angle + Math.PI;
  const wpBase = new Vector3(Math.sin(W.angle) * W.r, W.y, Math.cos(W.angle) * W.r);
  const holeMouth = new Vector3();
  const owlBase = new Vector3();
  const holeQ = new Quaternion();
  const syncHole = () => {
    holeMouth.copy(hole.point).addScaledVector(hole.normal, 0.03);
    owlBase.copy(hole.point).addScaledVector(hole.normal, -0.03).add(new Vector3(0, -0.2, 0));
    holeQ.setFromUnitVectors(new Vector3(0, 0, 1), hole.normal);
  };
  syncHole();
  let fitted = false;
  function fitToTrunk() {
    fitted = true;
    trunk.updateWorldMatrix(true, false);
    const ray = new Raycaster();
    const cast = (angle, y) => {
      const dir = new Vector3(Math.sin(angle), 0, Math.cos(angle));
      const from = island.localToWorld(dir.clone().multiplyScalar(3).setY(y));
      ray.set(from, dir.clone().negate().transformDirection(island.matrixWorld));
      const hit = ray.intersectObject(trunk, false)[0];
      if (!hit) return null;
      const n = hit.face.normal.clone().transformDirection(trunk.matrixWorld);
      const inv = island.matrixWorld.clone().invert();
      n.transformDirection(inv).setY(0).normalize();
      return { point: hit.point.applyMatrix4(inv), normal: n };
    };
    const h = cast(0, SPOTS.hollow.y);
    if (h) { hole.point.copy(h.point); hole.normal.copy(h.normal); syncHole(); }
    const w = cast(W.angle, W.y);
    if (w) {
      wpBase.copy(w.point).addScaledVector(w.normal, 0.05);
      wpYaw = Math.atan2(w.normal.x, w.normal.z) + Math.PI;
    }
  }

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
      applyPoke('owl', ow, owlBase, 1.6);
    }

    if (vis('woodpecker') > 0) placeWoodpecker(t, live);
    else chipG.visible = false;
  }

  /** Pelatuk: memahat dalam semburan patukan cepat, berhenti menoleh, lalu terbang pergi saat selesai. */
  function placeWoodpecker(t, live) {
    const u = wp.userData;
    const age = now - (pokes.woodpecker ?? -99);
    const poked = age > 0 && age < 1.4;
    const phase = t % 2.6;
    const drumming = leave === 0 && (poked || (live && phase < 1.1 && carve < 1));
    const peck = drumming ? Math.abs(Math.sin(t * (poked ? 34 : 26))) : 0;
    u.body.rotation.x = 0.06 + peck * 0.32;
    u.head.rotation.set(peck * 0.25, !drumming && live ? Math.sin(t * 1.3) * 0.6 : 0, 0);
    u.eyes.forEach(e => { e.scale.y = Math.max(0.1, 1 - blink(t, 5)); });
    u.wings.forEach((w, k) => { w.rotation.z = leave > 0 ? (k ? -1 : 1) * Math.abs(Math.sin(t * 30)) * 1.2 : 0; });
    // terbang: menjauh dari batang, naik, lalu mengecil hingga hilang dari pandangan
    const away = wpBase.clone().add(new Vector3(0.9 * leave, 1.4 * leave * leave, 1.2 * leave));
    applyPoke('woodpecker', wp, away, 1.7 * (1 - 0.6 * leave));
    wp.rotation.set(0, wpYaw + leave * 2.2, 0);

    // serpih kayu: terlontar dari mulut lubang dan jatuh, hanya saat sedang mematuk
    const active = drumming && (live || poked);
    chipG.visible = show.woodpecker > 0 && active;
    chipG.children.forEach((c, k) => {
      const a = ((t * 1.3 + k * 0.137) % 1);
      const dir = (k % 2 ? 1 : -1) * (0.3 + (k * 0.37) % 0.4);
      c.position.set(holeMouth.x + dir * a * 0.5, holeMouth.y - 2.6 * a * a + 0.25 * a, holeMouth.z + a * 0.45);
      c.rotation.set(t * 7 + k, t * 5 + k * 2, 0);
    });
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
    hollow: hol,
    /** @returns id tamu yang sedang terlihat dan bisa disentuh */
    visibleIds: () => Object.keys(guests).filter(id => (show[id] ?? 0) > 0.5),
    poke(id) {
      if (!(id in guests)) return false;
      // reaksi (kicau, putar kepala, patukan) harus selesai dulu sebelum bisa disentuh lagi
      if (now - (pokes[id] ?? -99) < REACT[id]) return false;
      pokes[id] = now;
      return true;
    },
    apply(state) {
      const id = state.chapter.id;
      season = id;
      const standing = state.treeVisible && (state.fallAngle ?? 0) === 0 && state.growth >= 1;
      if (standing && trunk && !fitted) fitToTrunk();
      show = Object.fromEntries(Object.entries(SEASON).map(([k, list]) => [k, standing && list.includes(id) ? 1 : 0]));
      nestG.visible = show.robin > 0;
      rb.visible = show.robin > 0;
      sq.visible = show.squirrel > 0;
      dr.visible = show.drey > 0;
      dr.userData.snow.visible = id === 'dingin';
      ow.visible = show.owl > 0;

      // pelatuk & lubang: dipahat selama musim gugur, bertahan sesudahnya, ikut rebah bersama pohon
      const l = state.chapter.local;
      carve = id === 'gugur' ? carveProgress(l) : HOLLOW_FROM.includes(id) ? 1 : 0;
      leave = id === 'gugur' ? leaveOf(l) : 0;
      if (show.woodpecker) show.woodpecker = 1 - leave;
      wp.visible = show.woodpecker > 0.02;
      const onTree = state.treeVisible && state.growth >= 1;
      hol.visible = onTree && carve > 0.01;
      // pohon rebah memutar sumbu z di pangkalnya: lubang ikut berputar
      const a = state.fallAngle ?? 0;
      const { x, y, z } = hole.point;
      hol.position.set(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z);
      hol.quaternion.setFromEuler(new Euler(0, 0, a)).multiply(holeQ);
      hol.scale.setScalar(1.5 * (0.2 + 0.8 * carve));
      hol.userData.rimMat.color.copy(FRESH).lerp(WEATHERED, id === 'gugur' ? 0 : 1);
      place(now, false);
      // titik jangkar hotspot (ruang pulau → dunia oleh pemanggil)
      anchors.robin.copy(SPOTS.nest).add(new Vector3(0, 0.5, 0));
      anchors.squirrel.copy(SPOTS.branchSquirrel).add(new Vector3(0, 0.62, 0));
      anchors.squirrelGround.copy(SPOTS.ground).add(new Vector3(0, 0.6, 0));
      anchors.owl.copy(hole.point).add(new Vector3(0, 0.45, 0.08));
      anchors.woodpecker.copy(wpBase).add(new Vector3(0, 0.78, 0));
    },
    update(t) {
      now = t;
      place(t, !motion.reducedMotion);
    },
  };
}
