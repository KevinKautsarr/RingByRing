import {
  BoxGeometry, BufferGeometry, ConeGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, Vector3,
} from 'three';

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

/** 1 = mengepak, 0 = meluncur dengan sayap terbentang. Kawanan berirama hampir serempak. */
export function flapAmount(i, t) {
  const period = 4.6;
  const ph = (((t + i * 0.18) % period) + period) % period;
  const on = period * 0.55;
  return sm(ph / 0.35) * (1 - sm((ph - on) / 0.45));
}


/** Sayap dua ruas: bagian dalam lebar, ujung meruncing dan menyapu ke belakang (bisa menekuk saat mengepak). */
function wing(mat, s) {
  const tri = pts => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pts, 3));
    g.computeVertexNormals();
    return new Mesh(g, mat);
  };
  const root = new Group();
  root.position.set(s * 0.05, 0.03, 0.03);
  root.add(tri([
    0, 0, 0.08, s * 0.22, 0, 0.05, s * 0.22, 0, -0.06,
    0, 0, 0.08, s * 0.22, 0, -0.06, 0, 0, -0.07,
  ]));
  const tip = new Group();
  tip.position.set(s * 0.22, 0, 0);
  tip.add(tri([0, 0, 0.05, s * 0.26, 0, -0.1, 0, 0, -0.06]));
  root.add(tip);
  root.userData.tip = tip;
  return root;
}

function birdMesh(mat) {
  const g = new Group();
  const body = new Mesh(new IcosahedronGeometry(0.07, 1).scale(0.9, 0.8, 2.5), mat);
  const head = new Mesh(new IcosahedronGeometry(0.052, 1), mat);
  head.position.set(0, 0.035, 0.2);
  const beak = new Mesh(new ConeGeometry(0.016, 0.06, 4).rotateX(Math.PI / 2), mat);
  beak.position.set(0, 0.03, 0.27);
  // ekor kipas di belakang tubuh
  const tg = new BufferGeometry();
  tg.setAttribute('position', new Float32BufferAttribute([
    0, 0.01, -0.15, -0.08, 0, -0.33, 0.08, 0, -0.33,
  ], 3));
  tg.computeVertexNormals();
  const tail = new Mesh(tg, mat);
  // kaki kecil terlipat ke belakang di bawah tubuh
  const feet = [-1, 1].map(s => {
    const f = new Mesh(new BoxGeometry(0.012, 0.012, 0.09), mat);
    f.position.set(s * 0.025, -0.055, -0.1);
    f.rotation.x = 0.25;
    return f;
  });
  const wings = [-1, 1].map(s => wing(mat, s));
  g.add(body, head, beak, tail, ...feet, ...wings);
  g.rotation.order = 'YXZ';
  g.userData = { body, head, beak, tail, feet, wings };
  return g;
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
  /** Pusat kawanan: mengitari pulau dengan kecepatan tetap, naik-turun sangat halus. */
  const centre = (t, out) => {
    const a = ang(t);
    return out.set(cx + Math.cos(a) * radius, height + 0.6 * Math.sin(a * 2) + 0.25 * Math.sin(t * 0.25), cz + Math.sin(a) * radius);
  };
  const group = new Group();
  group.name = name;
  group.visible = false;
  // sangat jauh: hanya siluet samar yang larut ke warna langit
  const mat = new MeshBasicMaterial({ color: '#5E6470', transparent: true, opacity, side: 2, fog: false });
  const birds = Array.from({ length: count }, () => birdMesh(mat));
  birds.forEach(b => { b.scale.setScalar(scale); group.add(b); });
  parent.add(group);

  let arrive = 1;
  const c0 = new Vector3(), tan = new Vector3(), side = new Vector3();
  const posOf = (i, t, out) => {
    centre(t, c0);
    // arah terbang = garis singgung lingkaran
    const a = ang(t);
    tan.set(dir * Math.sin(a), 0, -dir * Math.cos(a));
    side.crossVectors(UP, tan).normalize();
    // formasi V yang rapi: pemimpin di depan, sisanya bergantian kiri-kanan di belakangnya
    const row = Math.ceil(i / 2), s = i === 0 ? 0 : (i % 2 ? 1 : -1);
    out.copy(c0).addScaledVector(tan, -row * 1.3).addScaledVector(side, s * row * 1.15);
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
      birds.forEach((b, i) => {
        posOf(i, t, p);
        posOf(i, t + 0.05, q);
        v.subVectors(q, p).normalize();
        const f = reducedMotion ? 0 : flapAmount(i, t);
        const beat = Math.sin(t * 9 + i * 0.4);
        b.position.copy(p);
        b.position.y += beat * 0.025 * f;
        b.rotation.set(-Math.asin(Math.max(-1, Math.min(1, v.y))), Math.atan2(v.x, v.z), 0);
        b.userData.wings.forEach((w, k) => {
          const s = k ? 1 : -1; // sayap kiri (−x) & kanan (+x)
          w.rotation.z = -s * (f * beat * 0.75 + (1 - f) * 0.1);
          w.userData.tip.rotation.z = -s * f * Math.sin(t * 9 + i * 0.4 - 0.6) * 0.5;
        });
      });
    },
  };
}
