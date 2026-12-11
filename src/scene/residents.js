import {
  ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, Object3D, Vector3,
} from 'three';
import { backOut } from '../core/easing.js';

// Penghuni batang tumbang (bab "Rumah Baru"): bentuk low-poly prosedural agar serasi dengan aset Blender.
// Posisi dalam ruang pulau; sisi depan batang (z+) menghadap kamera tur.

const mat = color => new MeshStandardMaterial({ color, roughness: 0.85, flatShading: true });
const M = {
  fur: mat('#8A5A3C'), furLight: mat('#D9B48A'), mouse: mat('#7A6A5C'), pink: mat('#E8A0A0'),
  frog: mat('#6FA34A'), frogBelly: mat('#C9D98A'), eye: mat('#1F1A17'),
  stem: mat('#7A9A4A'), leaf: mat('#9BC25A'),
  wpBody: mat('#2A2A2E'), wpWhite: mat('#F4F1EA'), wpRed: mat('#C4432B'), beak: mat('#3A3530'),
};

function part(geo, material, pos, scale = [1, 1, 1], rot = [0, 0, 0]) {
  const m = new Mesh(geo, material);
  m.position.set(...pos);
  m.scale.set(...scale);
  m.rotation.set(...rot);
  m.castShadow = true;
  return m;
}
const blob = r => new IcosahedronGeometry(r, 1);

function squirrel() {
  const g = new Group();
  g.add(part(blob(0.1), M.fur, [0, 0.1, 0], [0.85, 1.15, 0.85]));
  g.add(part(blob(0.06), M.furLight, [0, 0.09, 0.05], [0.8, 1, 0.6]));
  const head = new Group();
  head.position.set(0, 0.24, 0.02);
  head.add(part(blob(0.07), M.fur, [0, 0, 0]));
  head.add(part(new ConeGeometry(0.025, 0.06, 4), M.fur, [-0.04, 0.07, 0]), part(new ConeGeometry(0.025, 0.06, 4), M.fur, [0.04, 0.07, 0]));
  head.add(part(blob(0.012), M.eye, [-0.03, 0.015, 0.06]), part(blob(0.012), M.eye, [0.03, 0.015, 0.06]));
  head.add(part(blob(0.022), M.furLight, [0, 0.13 - 0.15, 0.06])); // biji yang digerogoti
  g.add(head);
  const tail = new Group();
  tail.position.set(0, 0.06, -0.08);
  tail.add(part(blob(0.08), M.fur, [0, 0.1, -0.04], [0.8, 1.6, 0.8], [-0.4, 0, 0]));
  tail.add(part(blob(0.07), M.fur, [0, 0.24, 0.0], [0.8, 1.1, 0.8]));
  g.add(tail);
  g.userData = { head, tail };
  return g;
}

function mouse() {
  const g = new Group();
  g.add(part(blob(0.06), M.mouse, [0, 0.04, 0], [0.9, 0.8, 1.3]));
  g.add(part(blob(0.04), M.mouse, [0, 0.06, 0.08]));
  g.add(part(blob(0.025), M.pink, [-0.035, 0.1, 0.07]), part(blob(0.025), M.pink, [0.035, 0.1, 0.07]));
  g.add(part(blob(0.008), M.eye, [-0.018, 0.07, 0.115]), part(blob(0.008), M.eye, [0.018, 0.07, 0.115]));
  g.add(part(blob(0.008), M.pink, [0, 0.055, 0.125]));
  return g;
}

function frog() {
  const g = new Group();
  const body = part(blob(0.08), M.frog, [0, 0.05, 0], [1.1, 0.7, 1.2]);
  const throat = part(blob(0.04), M.frogBelly, [0, 0.03, 0.07], [1, 0.7, 0.8]);
  g.add(body, throat);
  g.add(part(blob(0.03), M.frog, [-0.045, 0.1, 0.05]), part(blob(0.03), M.frog, [0.045, 0.1, 0.05]));
  g.add(part(blob(0.014), M.eye, [-0.05, 0.115, 0.07]), part(blob(0.014), M.eye, [0.05, 0.115, 0.07]));
  for (const s of [-1, 1]) g.add(part(blob(0.04), M.frog, [s * 0.08, 0.025, -0.04], [0.7, 0.5, 1.3]));
  g.userData = { throat, body };
  return g;
}

function woodpecker() {
  const g = new Group(); // tubuh tegak menempel di sisi tunggul, menghadap z+
  const body = new Group();
  body.add(part(blob(0.06), M.wpBody, [0, 0.08, 0], [0.8, 1.4, 0.8]));
  body.add(part(blob(0.04), M.wpWhite, [0, 0.07, 0.035], [0.8, 1.2, 0.5]));
  body.add(part(new ConeGeometry(0.03, 0.1, 4), M.wpBody, [0, -0.04, -0.02], [1, 1, 0.5], [Math.PI + 0.3, 0, 0]));
  const head = new Group();
  head.position.set(0, 0.17, 0.01);
  head.add(part(blob(0.045), M.wpBody, [0, 0, 0]));
  head.add(part(blob(0.03), M.wpRed, [0, 0.03, -0.015]));
  head.add(part(blob(0.01), M.wpWhite, [-0.03, 0.005, 0.025]), part(blob(0.01), M.wpWhite, [0.03, 0.005, 0.025]));
  head.add(part(new ConeGeometry(0.012, 0.07, 4), M.beak, [0, -0.005, 0.07], [1, 1, 1], [Math.PI / 2, 0, 0]));
  body.add(head);
  g.add(body);
  g.userData = { body };
  return g;
}

/** Bibit pohon baru yang berakar di batang lapuk (nurse log). */
function seedlingMesh() {
  const g = new Group();
  g.add(part(new CylinderGeometry(0.012, 0.018, 0.3, 5), M.stem, [0, 0.15, 0]));
  for (const [s, y] of [[-1, 0.22], [1, 0.27], [-1, 0.31]]) {
    g.add(part(blob(0.05), M.leaf, [s * 0.05, y, 0], [1.3, 0.35, 0.8], [0, 0, s * 0.5]));
  }
  return g;
}

/** Titik label sedikit di atas penghuni. */
function anchorAt(object, y) {
  const a = new Object3D();
  a.position.set(0, y, 0);
  object.add(a);
  return a;
}

export const LOG_SEEDLING_POS = new Vector3(-3.95, 0.39, 0);
const SIZE = 1.6; // hewan dibesarkan agar terbaca dari kamera tur

/**
 * @param root grup habitat (ruang pulau)
 * @param log batang (Mushroom_* untuk penghuni jamur)
 * @param beetle objek kumbang yang sudah ada (berjalan di atas batang)
 */
export function createResidents(root, { log, beetle, motion = {} }) {
  const seedling = seedlingMesh();
  seedling.name = 'Seedling';
  seedling.position.copy(LOG_SEEDLING_POS);
  root.add(seedling);

  const mushrooms = [];
  log.traverse(o => { if (o.name.startsWith('Mushroom_')) mushrooms.push(o); });
  // gugus jamur paling kiri (ujung batang) sebagai titik label "Fungi & moss"
  const fungiHost = mushrooms.sort((a, b) => a.position.x - b.position.x)[0] ?? log;
  const fungi = new Group();
  fungiHost.add(fungi);

  const sq = squirrel();
  sq.name = 'Squirrel';
  sq.position.set(-4.85, 0.36, 0.05);
  sq.rotation.y = 0.35;
  const ms = mouse();
  ms.position.set(-2.05, 0.12, 0.3);
  const fr = frog();
  // katak duduk di sisi depan batang yang lembap (di atas rumput)
  fr.position.set(-1.2, 0.2, 0.33);
  fr.rotation.y = 0.35;
  const wp = woodpecker();
  wp.position.set(0.02, 0.12, 0.36);
  root.add(sq, ms, fr, wp);

  const beetleHost = beetle ?? new Group();
  if (!beetle) root.add(beetleHost);

  const list = [
    { id: 'fungi', object: fungi, anchor: anchorAt(fungi, 0.05), pop: false },
    { id: 'beetle', object: beetleHost, anchor: anchorAt(beetleHost, 0.12), pop: false },
    { id: 'mouse', object: ms, anchor: anchorAt(ms, 0.05), pop: true },
    { id: 'frog', object: fr, anchor: anchorAt(fr, 0.02), pop: true },
    { id: 'woodpecker', object: wp, anchor: anchorAt(wp, 0.25), pop: true },
    { id: 'squirrel', object: sq, anchor: anchorAt(sq, 0.32), pop: true },
    { id: 'seedling', object: seedling, anchor: anchorAt(seedling, 0.35), pop: false },
  ];

  const still = () => motion.reducedMotion;
  return {
    list,
    apply(state) {
      const r = state.residents ?? [];
      list.forEach((res, k) => {
        const v = state.habitatVisible ? (r[k] ?? 0) : 0;
        res.object.visible = v > 0.001;
        if (res.pop) res.object.scale.setScalar(backOut(v) * SIZE);
      });
      // bibit tumbuh di atas batang
      seedling.scale.setScalar(Math.max(1e-4, backOut(r[6] ?? 0) * 0.55));
      // pose dasar dipulihkan tiap apply (hasil tidak bergantung riwayat)
      sq.userData.head.rotation.set(0, 0, 0);
      sq.userData.tail.rotation.set(0, 0, 0);
      fr.userData.throat.scale.set(1, 0.7, 0.8);
      wp.userData.body.rotation.set(0, 0, 0);
      ms.position.z = 0.3;
      fr.position.y = 0.2;
    },
    /** Gerak hidup berbasis waktu; diam saat reduced motion. */
    update(t) {
      if (still()) return;
      // tupai: menggerogoti biji, sesekali menoleh, ekor berkedut
      sq.userData.head.rotation.x = Math.sin(t * 9) * 0.06;
      sq.userData.head.rotation.y = Math.sin(t * 0.7) > 0.6 ? 0.6 : 0;
      sq.userData.tail.rotation.x = Math.pow(Math.max(0, Math.sin(t * 1.3)), 8) * 0.35;
      // tikus: mengintip keluar-masuk lubang
      ms.position.z = 0.3 + 0.07 * (0.5 + 0.5 * Math.sin(t * 0.9));
      // katak: tenggorokan mengembang
      const th = 0.7 + 0.35 * Math.max(0, Math.sin(t * 3.1));
      fr.userData.throat.scale.set(1 + (th - 0.7), th, 0.8 + (th - 0.7));
      // pelatuk: mematuk cepat beberapa kali, lalu jeda
      const ph = t % 2.4;
      wp.userData.body.rotation.x = ph < 0.6 ? Math.max(0, Math.sin(ph * 42)) * 0.32 : 0;
    },
  };
}
