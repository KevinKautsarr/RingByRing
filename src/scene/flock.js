import {
  BoxGeometry, BufferGeometry, ConeGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  Matrix4, MeshBasicMaterial, Object3D, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Kawanan burung di bab terakhir (Full Circle): sangat jauh di belakang pulau, tampak sebagai siluet samar.
// Mereka melintas lurus dan tenang dalam formasi V yang rapi — semua menghadap arah yang sama, mengepak
// hampir serempak lalu meluncur bersama — kemudian menghilang di cakrawala dan kawanan berikutnya melintas.

const UP = new Vector3(0, 1, 0);
const sm = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
const FAR = new Vector3(-1, 0.3, -0.6).normalize().multiplyScalar(30);

// lingkaran besar mengitari pulau, sejauh awan: kawanan terlihat melintas jauh di belakang pulau
const RADIUS = 31;
const HEIGHT = 3.8;
const PERIOD = 150; // detik untuk satu putaran penuh

// Tiap burung meniru burung di depannya (seperti pelikan): kepak & luncur merambat ke belakang barisan.
const WAVE = 0.28; // detik per posisi di belakang pemimpin

/** 1 = mengepak, 0 = meluncur dengan sayap terbentang. `rank` = posisi di belakang pemimpin (0 = pemimpin). */
export function flapAmount(rank, t) {
  const period = 4.6;
  const ph = (((t - rank * WAVE) % period) + period) % period;
  const on = period * 0.55;
  return sm(ph / 0.35) * (1 - sm((ph - on) / 0.45));
}


// Bentuk burung dibuat sekali: badan (tubuh+kepala+paruh+ekor+kaki digabung), sayap dalam & ujung sayap per sisi.
// Tiap burung hanyalah kerangka (Object3D tanpa mesh); seluruh kawanan digambar dengan 5 InstancedMesh.
const triGeo = pts => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  return g;
};
const plain = g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; };
const BODY_GEO = mergeGeometries([
  plain(new IcosahedronGeometry(0.07, 1).scale(0.9, 0.8, 2.5)),
  plain(new IcosahedronGeometry(0.052, 1).translate(0, 0.035, 0.2)),
  plain(new ConeGeometry(0.016, 0.06, 4).rotateX(Math.PI / 2).translate(0, 0.03, 0.27)),
  triGeo([0, 0.01, -0.15, -0.08, 0, -0.33, 0.08, 0, -0.33]), // ekor kipas di belakang tubuh
  // kaki kecil terlipat ke belakang di bawah tubuh
  ...[-1, 1].map(s => plain(new BoxGeometry(0.012, 0.012, 0.09).rotateX(0.25).translate(s * 0.025, -0.055, -0.1))),
]);
/** Sayap dua ruas: bagian dalam lebar, ujung meruncing dan menyapu ke belakang (bisa menekuk saat mengepak). */
const WING_IN = [-1, 1].map(s => triGeo([
  0, 0, 0.08, s * 0.22, 0, 0.05, s * 0.22, 0, -0.06,
  0, 0, 0.08, s * 0.22, 0, -0.06, 0, 0, -0.07,
]));
const WING_TIP = [-1, 1].map(s => triGeo([0, 0, 0.05, s * 0.26, 0, -0.1, 0, 0, -0.06]));

function wing(s) {
  const root = new Group();
  root.position.set(s * 0.05, 0.03, 0.03);
  const tip = new Group();
  tip.position.set(s * 0.22, 0, 0);
  root.add(tip);
  root.userData.tip = tip;
  return root;
}

/** Kerangka satu burung (tanpa mesh): bagian-bagiannya ditandai untuk pose & pengujian. */
function birdRig() {
  const g = new Group();
  const part = (x, y, z) => { const o = new Object3D(); o.position.set(x, y, z); return o; };
  const body = part(0, 0, 0), head = part(0, 0.035, 0.2), beak = part(0, 0.03, 0.27), tail = part(0, 0, -0.25);
  const feet = [-1, 1].map(s => part(s * 0.025, -0.055, -0.1));
  const wings = [-1, 1].map(s => wing(s));
  g.add(body, head, beak, tail, ...feet, ...wings);
  g.rotation.order = 'YXZ';
  g.userData = { body, head, beak, tail, feet, wings };
  return g;
}

const SIDE = 1.15, BACK = 1.3, LIFT = 0.07;

/**
 * Tempat burung ke-i dalam formasi pada waktu t: `side` (+ = kiri), `back` (di belakang pemimpin), `up`,
 * dan `rank` (posisi di belakang pemimpin, kontinu). Burung tersusun berurutan melintang formasi; puncak V
 * bergeser pelan di sepanjang urutan itu, jadi bentuknya berganti antara V simetris, V timpang, dan satu
 * garis miring (echelon) — tanpa ada burung yang saling menyilang.
 */
export function formationSlot(i, n, t, ph = 0) {
  const c = (n - 1) / 2;
  const s = Math.sin((2 * Math.PI * t) / 240 + ph); // berganti bentuk sangat pelan
  const shape = Math.max(-1, Math.min(1, 1.25 * s * s * s)); // lebih sering V, sesekali echelon
  const apex = c + c * shape;
  const d = i - apex;
  const E = 0.15;
  const rank = Math.sqrt(d * d + E) - Math.sqrt(E); // lembut di puncak, tanpa patahan
  return { side: d * SIDE, back: rank * BACK, up: rank * LIFT, rank };
}

/**
 * Kawanan burung yang terbang melingkar dalam formasi V.
 * Opsi: `radius`, `height` (y pusat), `period` (detik/putaran), `dir` (1 = searah jarum jam dari atas),
 * `centre` ([x, z] pusat lingkaran), `visibleIn(state)` (kapan tampak), `arriveIn(state)` (0–1: datang dari jauh), `scale`, `opacity`.
 */
export function createFlock(parent, {
  count = 9, reducedMotion = false, radius = RADIUS, height = HEIGHT, period = PERIOD, dir = 1, phase = 20,
  visibleIn = st => st.chapter.id === 'rumah', arriveIn = st => sm((st.chapter.local - 0.3) / 0.35),
  scale = 1.25, opacity = 0.5, name = 'Flock', centre: [cx, cz] = [0, 0],
} = {}) {
  const ang = t => -dir * ((t + phase) / period) * Math.PI * 2;
  /** Pemimpin kawanan: mengitari pusatnya, jari-jari & ketinggian berubah pelan (bukan lingkaran sempurna). */
  const centre = (t, out) => {
    const a = ang(t);
    const r = radius * (1 + 0.05 * Math.sin(0.043 * t + phase));
    const y = height + 0.6 * Math.sin(a * 2) + 0.45 * Math.sin(0.031 * t + phase * 0.7) + 0.2 * Math.sin(t * 0.25);
    return out.set(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
  };
  const group = new Group();
  group.name = name;
  group.visible = false;
  // sangat jauh: hanya siluet samar yang larut ke warna langit
  const mat = new MeshBasicMaterial({ color: '#5E6470', transparent: true, opacity, side: 2, fog: false });
  const birds = Array.from({ length: count }, () => birdRig());
  birds.forEach(b => { b.scale.setScalar(scale); group.add(b); });
  const inst = (geo, nm) => {
    const m = new InstancedMesh(geo, mat, count);
    m.name = nm;
    m.frustumCulled = false; // kawanan bergerak terus; batasnya tak perlu dihitung ulang tiap frame
    group.add(m);
    return m;
  };
  const bodies = inst(BODY_GEO, 'FlockBodies');
  const wingsIn = [inst(WING_IN[0], 'FlockWingsL'), inst(WING_IN[1], 'FlockWingsR')];
  const tips = [inst(WING_TIP[0], 'FlockTipsL'), inst(WING_TIP[1], 'FlockTipsR')];
  const mw = new Matrix4(), mt = new Matrix4();
  parent.add(group);

  let arrive = 1;
  // burung 0 di tengah urutan (pemimpin saat formasi V), lalu bergantian kiri-kanan ke luar
  const mid = Math.floor((count - 1) / 2);
  const order = i => (i === 0 ? mid : mid + (i % 2 ? 1 : -1) * Math.ceil(i / 2));
  const c0 = new Vector3(), c1 = new Vector3(), tan = new Vector3(), side = new Vector3();
  const heading = t => {
    centre(t + 0.05, c1); centre(t - 0.05, c0);
    return Math.atan2(c1.x - c0.x, c1.z - c0.z);
  };
  const posOf = (i, t, out) => {
    centre(t + 0.05, c1); centre(t - 0.05, c0);
    tan.subVectors(c1, c0).setY(0).normalize(); // arah terbang pemimpin
    side.crossVectors(UP, tan).normalize();
    centre(t, c0);
    // lintasan = pusat formasi, jadi kawanan tetap mengitari titik yang sama apa pun bentuknya
    let mb = 0, ms = 0;
    for (let k = 0; k < count; k++) { const sl = formationSlot(k, count, t, phase); mb += sl.back; ms += sl.side; }
    mb /= count; ms /= count;
    const slot = formationSlot(order(i), count, t, phase);
    out.copy(c0).addScaledVector(tan, mb - slot.back).addScaledVector(side, slot.side - ms);
    out.y += slot.up;
    // ayunan kecil saja, supaya tetap teratur tapi tidak kaku
    out.y += 0.05 * Math.sin(t * 0.9 + i * 1.3);
    out.addScaledVector(side, 0.04 * Math.sin(t * 0.6 + i * 2.1));
    return out.addScaledVector(FAR, 1 - arrive);
  };

  const p = new Vector3(), q = new Vector3(), v = new Vector3();
  return {
    group,
    birds,
    apply(state) {
      group.visible = visibleIn(state);
      // datang dari kejauhan (mis. saat kamera mulai mundur memperlihatkan langit)
      arrive = arriveIn(state);
    },
    update(time) {
      if (!group.visible) return;
      const t = reducedMotion ? 20 : time;
      // miring bersama ke dalam belokan, sebanding laju belok
      let dh = heading(t + 0.5) - heading(t - 0.5);
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const bank = Math.max(-0.35, Math.min(0.35, -dh * 4.5));
      birds.forEach((b, i) => {
        posOf(i, t, p);
        posOf(i, t + 0.05, q);
        v.subVectors(q, p).normalize();
        // kepak meniru burung di depan: gelombang merambat dari pemimpin ke ujung barisan
        const lag = formationSlot(order(i), count, t, phase).rank * WAVE;
        const f = reducedMotion ? 0 : flapAmount(lag / WAVE, t);
        const beat = Math.sin((t - lag) * 9);
        b.position.copy(p);
        b.position.y += beat * 0.025 * f;
        b.rotation.set(-Math.asin(Math.max(-1, Math.min(1, v.y))), Math.atan2(v.x, v.z), reducedMotion ? 0 : bank);
        b.userData.wings.forEach((w, k) => {
          const s = k ? 1 : -1; // sayap kiri (−x) & kanan (+x)
          w.rotation.z = -s * (f * beat * 0.75 + (1 - f) * 0.1);
          w.userData.tip.rotation.z = -s * f * Math.sin((t - lag) * 9 - 0.6) * 0.5;
        });
        // salin pose kerangka ke instance (ruang lokal kawanan)
        b.updateMatrix();
        bodies.setMatrixAt(i, b.matrix);
        b.userData.wings.forEach((w, k) => {
          w.updateMatrix();
          w.userData.tip.updateMatrix();
          mw.multiplyMatrices(b.matrix, w.matrix);
          wingsIn[k].setMatrixAt(i, mw);
          tips[k].setMatrixAt(i, mt.multiplyMatrices(mw, w.userData.tip.matrix));
        });
      });
      for (const m of [bodies, ...wingsIn, ...tips]) m.instanceMatrix.needsUpdate = true;
    },
  };
}
