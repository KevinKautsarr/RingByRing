import {
  RingGeometry,
  BoxGeometry, CircleGeometry, Color, ConeGeometry, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Raycaster,
  TorusGeometry, Vector3,
} from 'three';
import { blink, blob, part, squirrel, woodpecker } from './residents.js';
import { pokeDuration, pokeOffset } from '../core/poke.js';
import { guestPhase } from '../core/guestTimeline.js';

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
const OWL_ROOST_SCALE = 1.4;
// batang tumbang di bab terakhir (lihat residents.js): sumbu & jari-jari pada posisi x
const LOG = { y: x => 0.3 + 0.06 * (x + 0.45), r: x => 0.3 - 0.024 * Math.min(1, Math.max(0, (-0.45 - x) / 4.8)) };
// tepi lubang langsung cokelat gelap sewarna kulit kayu sejak mulai dipahat (tidak pucat seperti kayu baru)
const RIM = new Color('#4E3524');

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
  g.userData = { eggs };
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
  // sayap: terlipat di sisi tubuh saat bertengger, terbentang saat terbang
  const wings = [-1, 1].map(sd => {
    const w = new Group();
    w.position.set(sd * 0.09, 0.16, -0.01);
    w.add(part(blob(0.08), C.owl, [sd * 0.05, -0.04, 0], [0.55, 1.05, 0.9]));
    w.add(part(blob(0.05), C.owlLight, [sd * 0.1, -0.06, 0.01], [0.6, 0.8, 0.7]));
    body.add(w);
    return w;
  });
  g.add(body);
  g.userData = { body, head, eyes, wings };
  return g;
}

/**
 * Lubang datar: mulut gelap rata dengan kulit kayu dan bibir tipis setengah terbenam. Batang pohon low-poly
 * bersisi datar, jadi lubang diletakkan di tengah satu sisi (lihat fitToTrunk) dan dipersempit agar muat
 * di antara dua tekukan batang.
 */
function hollow() {
  const g = new Group();
  const rimMat = C.hollowRim.clone();
  const mouth = new Mesh(new RingGeometry(0, 0.15, 18, 2).scale(0.85, 1.15, 1).translate(0, 0, 0.012), C.hollow);
  const rim = new Mesh(new TorusGeometry(0.15, 0.03, 5, 20).scale(0.85, 1.15, 0.5).translate(0, 0, 0.006), rimMat);
  g.add(mouth, rim);
  const setWidth = k => { mouth.scale.x = rim.scale.x = k; };
  g.userData = { rimMat, setWidth };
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

const sm = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
/** Terbang melengkung dari `a` ke `b`: naik `arc` di tengah lintasan. */
const flyPos = (a, b, u, arc) => a.clone().lerp(b, u).add(new Vector3(0, Math.sin(u * Math.PI) * arc, 0));
const yawOf = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
/** Jari-jari batang pada ketinggian y (perkiraan dari model pohon) + jarak tubuh hewan. */
const trunkR = y => Math.max(0.28, 0.5 - 0.055 * y) + 0.06;
const onTrunk = (angle, y) => new Vector3(Math.sin(angle) * trunkR(y), y, Math.cos(angle) * trunkR(y));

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
  dr.scale.setScalar(1.7); // cukup besar untuk menelan tupai yang masuk ke dalamnya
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
  let phases = {};
  let carve = 0, leave = 0;
  const phaseOf = id => phases[id] ?? { phase: 'away', u: 0 };

  const anchors = {
    robin: new Vector3(), squirrel: new Vector3(), squirrelGround: new Vector3(), owl: new Vector3(),
    woodpecker: new Vector3(),
  };
  const W = SPOTS.woodpecker;
  // Tempat lubang & pelatuk di kulit batang (ruang pulau, pohon tegak). Nilai awal dari ukuran pohon;
  // bila mesh batang tersedia, ditempelkan tepat ke permukaannya lewat raycast (lihat fitToTrunk).
  const hole = { point: SPOTS.hollow.clone(), normal: new Vector3(0, 0, 1), tilt: new Vector3(0, 0, 1), width: 1 };
  let wpYaw = W.angle + Math.PI;
  const wpBase = new Vector3(Math.sin(W.angle) * W.r, W.y, Math.cos(W.angle) * W.r);
  const holeMouth = new Vector3();
  const owlBase = new Vector3();
  const holeQ = new Quaternion();
  const syncHole = () => {
    holeMouth.copy(hole.point).addScaledVector(hole.normal, 0.03);
    // di dalam lubang hanya kepala yang tampak: pusat kepala tepat di mulut lubang, tubuh di dalam batang
    owlBase.copy(hole.point).addScaledVector(hole.normal, 0.01).add(new Vector3(0, -0.24 * OWL_ROOST_SCALE - 0.02, 0));
    // ikuti kemiringan sisi batang (batang meruncing), supaya mulut lubang rata menempel tanpa tertembus kulit kayu
    holeQ.setFromUnitVectors(new Vector3(0, 0, 1), hole.tilt);
    // pelatuk berpegangan tegak di kulit batang tepat di bawah lubang (sisi batang terlalu sempit untuk
    // bertengger di sampingnya), kepala setinggi bibir bawah, paruh menghunjam bibir lubang yang dipahatnya
    const n = hole.normal;
    const lipY = hole.point.y - 0.15 * 1.15 * 1.5 * 0.85;
    const reach = (0.065 + 0.035 + 0.01) * 1.7; // paruh + jarak kepala ke depan
    wpBase.copy(hole.point).addScaledVector(n, reach - 0.04);
    wpBase.y = lipY - 0.18 * 1.7;
    wpYaw = Math.atan2(-n.x, -n.z);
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
      n.transformDirection(inv);
      const tilt = n.clone();
      n.setY(0).normalize();
      const pos = trunk.geometry.attributes.position;
      const verts = [hit.face.a, hit.face.b, hit.face.c]
        .map(k => new Vector3().fromBufferAttribute(pos, k).applyMatrix4(trunk.matrixWorld).applyMatrix4(inv));
      return { point: hit.point.applyMatrix4(inv), normal: n, tilt, verts };
    };
    // muka depan batang (menghadap kamera musim gugur, dan setelah rebah menjadi muka depan batang tumbang),
    // lalu dipusatkan di sisi datar yang terkena
    const AIM = 0.2;
    const h = cast(AIM, SPOTS.hollow.y);
    if (h) {
      // geser ke tengah sisi datar yang terkena (bukan di tekukan): titik pada bidang sisi itu yang terdekat
      // ke sumbu batang; sumbu = tengah antara muka depan & belakang
      const back = cast(AIM + Math.PI, SPOTS.hollow.y);
      const axis = back ? h.point.clone().add(back.point).multiplyScalar(0.5) : new Vector3(0, h.point.y, 0);
      axis.y = h.point.y;
      const n = h.normal;
      const centre = axis.clone().addScaledVector(n, n.dot(h.point.clone().sub(axis)));
      const t = new Vector3(n.z, 0, -n.x);
      const along = h.verts.map(v => v.clone().sub(centre).dot(t));
      const faceW = Math.max(...along) - Math.min(...along);
      hole.point.copy(centre);
      hole.normal.copy(n);
      hole.tilt.copy(h.tilt);
      hole.width = Math.min(1, (0.8 * faceW) / (2 * 0.15 * 0.85 * 1.5));
      hol.userData.setWidth(hole.width);
      syncHole();
    }
  }

  // titik datang & pergi (ruang pulau), dipilih agar terlihat dari kamera bab masing-masing
  const perch = SPOTS.nest.clone().add(new Vector3(0.02, 0.08, 0.05));
  const ROBIN_FROM = perch.clone().add(new Vector3(4, 2, -2.95)); // kanan layar kamera musim semi
  const ROBIN_TO = perch.clone().add(new Vector3(-4.2, 2.6, 3));
  const SQ_CANOPY = SPOTS.branchSquirrel.clone().add(new Vector3(0.25, 1.05, -0.2)); // tersembunyi di daun
  const SQ_PEEK = SPOTS.branchSquirrel.clone().add(new Vector3(0.12, 0.5, 0.05));
  const A_BRANCH = Math.atan2(SPOTS.branchSquirrel.x, SPOTS.branchSquirrel.z);
  const A_GROUND = Math.atan2(SPOTS.ground.x, SPOTS.ground.z);
  const A_DREY = Math.atan2(SPOTS.drey.x, SPOTS.drey.z);
  const angLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

  /** Kepak sayap: 0 = terlipat, 1 = terbang penuh. */
  const flap = (wings, f, t, speed, amp) => wings.forEach((w, k) => {
    w.rotation.z = (k ? -1 : 1) * f * (0.25 + Math.abs(Math.sin(t * speed)) * amp);
  });

  /** Robin terbang datang (melambat saat mendarat) atau pergi (makin cepat). */
  function robinFlight(r, t) {
    const u = rb.userData;
    const arriving = r.phase === 'arrive';
    const e = arriving ? 1 - (1 - r.u) ** 2 : r.u ** 2;
    const [from, to] = arriving ? [ROBIN_FROM, perch] : [perch, ROBIN_TO];
    const pos = flyPos(from, to, e, 0.6);
    const next = flyPos(from, to, Math.min(1, e + 0.02), 0.6);
    const flying = arriving ? 1 - sm((r.u - 0.85) / 0.15) : sm(r.u / 0.12);
    rb.position.copy(pos);
    rb.scale.setScalar(2.2);
    rb.rotation.set(0, angLerp(-0.6, yawOf(pos, next), flying), 0);
    u.body.rotation.set(0.35 * flying, 0, 0);
    u.head.rotation.set(0, 0, 0);
    u.beakLow.rotation.x = Math.PI / 2;
    flap(u.wings, flying, t, 24, 1.1);
  }

  // ---- tupai: model duduk tegak; saat berlari tubuhnya dicondongkan sejajar arah lari (punggung ke atas
  // permukaan), dengan gaya melompat-lompat khas tupai. Pose: { pos, fwd, up, gait, look, lean }
  // (lean: condong tubuh — 1.25 berlari, 0.55 menggali, 0 duduk tegak).
  const A_DOWN = -0.85; // sisi batang yang menghadap kamera musim gugur: turun di sini
  const A_UP = -0.3;
  const UP = new Vector3(0, 1, 0);
  const out = a => new Vector3(Math.sin(a), 0, Math.cos(a));
  const restFwd = yaw => new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const lerpV = (a, b, t) => a.clone().lerp(b, t);
  /** Berjalan di tanah dalam beberapa lompatan kecil. */
  const bounds = (from, to, v, n, h) => lerpV(from, to, v).add(new Vector3(0, Math.abs(Math.sin(v * n * Math.PI)) * h, 0));

  function squirrelPose(r) {
    const B = SPOTS.branchSquirrel, G = SPOTS.ground;
    const u = r.u;
    if (r.phase === 'arrive') {
      // turun dari dalam kanopi (kepala di bawah, tersembunyi daun), mengintip, lalu meloncat ke dahan & duduk
      if (u < 0.4) return { pos: lerpV(SQ_CANOPY, SQ_PEEK, sm(u / 0.4)), fwd: new Vector3(0.2, -1, 0.3), up: new Vector3(0.3, 0, 1), gait: 1, lean: 1.25 };
      const v = (u - 0.4) / 0.6;
      const land = sm((v - 0.7) / 0.3);
      return { pos: flyPos(SQ_PEEK, B, v, 0.18), fwd: lerpV(new Vector3(0.2, -1, 0.3), restFwd(2.2), sm(v * 1.3)), up: UP, gait: 0, lean: 1.25 * (1 - land) };
    }
    if (r.phase === 'drop') {
      const J = onTrunk(A_BRANCH, 2.9), T = onTrunk(A_DOWN, 0.32);
      if (u < 0.1) return { pos: B.clone(), fwd: lerpV(restFwd(2.2), J.clone().sub(B).setY(0), sm(u / 0.1)), up: UP, gait: 0, lean: 1.25 * sm(u / 0.1) };
      if (u < 0.2) { const v = (u - 0.1) / 0.1; return { pos: lerpV(B, J, v), fwd: J.clone().sub(B).setY(0), up: UP, gait: 1, lean: 1.25 }; }
      if (u < 0.75) {
        // menuruni batang kepala di bawah; berhenti sejenak di tengah untuk melihat sekeliling
        const raw = (u - 0.2) / 0.55;
        const v = raw < 0.45 ? raw : raw < 0.58 ? 0.45 : 0.45 + (raw - 0.58) * (0.55 / 0.42);
        const ang = angLerp(A_BRANCH, A_DOWN, sm(v / 0.45));
        const y = 2.9 - 2.58 * v;
        const next = onTrunk(angLerp(A_BRANCH, A_DOWN, sm(Math.min(1, (v + 0.02) / 0.45))), y - 0.05);
        const pos = onTrunk(ang, y);
        const paused = raw >= 0.45 && raw < 0.58;
        return { pos, fwd: next.sub(pos), up: out(ang), gait: paused ? 0 : 1, look: paused ? Math.sin(((raw - 0.45) / 0.13) * Math.PI * 2) * 0.8 : 0, lean: 1.25 };
      }
      // tiga lompatan kecil dari kaki batang ke tempat menggali, lalu duduk menggali
      const v = (u - 0.75) / 0.25;
      const pos = bounds(T.clone().addScaledVector(out(A_DOWN), 0.1).setY(G.y), G, sm(v), 3, 0.1);
      const settle = sm((v - 0.8) / 0.2);
      return { pos, fwd: lerpV(G.clone().sub(T).setY(0).normalize(), restFwd(0.6), settle), up: UP, gait: v < 0.85 ? 1 : 0, lean: 1.25 - 0.7 * settle };
    }
    // pergi: berhenti menggali, melompat ke kaki batang, memanjat memutar, berlari di dahan masuk ke drey
    const T0 = onTrunk(A_UP, 0.15), top = onTrunk(A_DREY, 3.25);
    if (u < 0.08) return { pos: G.clone(), fwd: lerpV(restFwd(0.6), T0.clone().sub(G).setY(0), sm(u / 0.08)), up: UP, gait: 0, lean: 0.55 + 0.7 * sm(u / 0.08) };
    if (u < 0.3) {
      const v = (u - 0.08) / 0.22;
      const foot = T0.clone().addScaledVector(out(A_UP), 0.12).setY(G.y);
      return { pos: bounds(G, foot, v, 3, 0.1), fwd: foot.clone().sub(G).setY(0), up: UP, gait: 1, lean: 1.25 };
    }
    if (u < 0.78) {
      const v = (u - 0.3) / 0.48;
      const ang = angLerp(A_UP, A_DREY, sm(v));
      const pos = onTrunk(ang, 0.15 + 3.1 * v);
      const next = onTrunk(angLerp(A_UP, A_DREY, sm(Math.min(1, v + 0.02))), 0.15 + 3.1 * (v + 0.02));
      return { pos, fwd: next.sub(pos), up: out(ang), gait: 1, lean: 1.25 };
    }
    const v = (u - 0.78) / 0.22;
    return { pos: lerpV(top, SPOTS.drey, sm(v)), fwd: SPOTS.drey.clone().sub(top), up: UP, gait: 1, lean: 1.25 };
  }
  const basis = new Matrix4();
  /** Arahkan objek: +z lokal ke `fwd`, +y lokal menjauhi permukaan `up`. */
  function orient(obj, fwd, up) {
    const z = fwd.clone().normalize();
    const x = new Vector3().crossVectors(up, z);
    if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
    x.normalize();
    const y = new Vector3().crossVectors(z, x);
    obj.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
  }

  /** Tubuh burung hantu (bukan kepala) tampak? Di dalam lubang hanya kepalanya yang mengintip. */
  const owlBody = on => ow.userData.body.children.forEach(c => { if (c !== ow.userData.head) c.visible = on; });
  const bez = (p0, p1, p2, p3, v) => {
    const w = 1 - v;
    return p0.clone().multiplyScalar(w * w * w).addScaledVector(p1, 3 * w * w * v).addScaledVector(p2, 3 * w * v * v).addScaledVector(p3, v * v * v);
  };

  /**
   * Burung hantu datang: menukik dari jauh, meluncur tanpa suara, berbelok naik di depan batang, mengerem dengan
   * sayap terbentang, lalu menyusup ke lubang hingga hanya kepalanya yang tampak. Pergi: keluar lalu terbang.
   */
  function owlFlight(r, t) {
    const u = ow.userData;
    const n = hole.normal;
    const roostYaw = Math.atan2(n.x, n.z);
    const mouth = hole.point.clone().addScaledVector(n, 0.5).add(new Vector3(0, -0.25, 0));
    const to = hole.point.clone().add(new Vector3(-5, 3.2, -2.5));
    let pos, next, flying, flare = 0, glide = 0, scale = 1.6, body = true;
    if (r.phase === 'arrive') {
      const P0 = hole.point.clone().add(new Vector3(-4.6, 3.4, 4.2));
      const P1 = P0.clone().add(new Vector3(2.4, -2.6, 0.2));
      const P2 = mouth.clone().addScaledVector(n, 1.4).add(new Vector3(0.9, -0.5, 0));
      if (r.u < 0.82) {
        const v = r.u / 0.82;
        const e = 1 - (1 - v) ** 1.8; // melambat menjelang batang
        pos = bez(P0, P1, P2, mouth, e);
        next = bez(P0, P1, P2, mouth, Math.min(1, e + 0.015));
        flying = 1;
        glide = v > 0.25 && v < 0.65 ? 1 : 0; // meluncur di tengah lintasan
        flare = sm((v - 0.72) / 0.28); // mengerem: tubuh tegak, sayap terbentang lebar
      } else {
        const v = (r.u - 0.82) / 0.18;
        pos = lerpV(mouth, owlBase, sm(v)).add(new Vector3(0, Math.sin(v * Math.PI) * 0.08, 0));
        next = owlBase;
        flying = 1 - sm(v * 1.6);
        scale = 1.6 + (OWL_ROOST_SCALE - 1.6) * sm(v);
        body = v < 0.7; // tubuh lenyap ke dalam batang, kepala tertinggal di mulut lubang
      }
    } else if (r.u < 0.2) {
      const v = r.u / 0.2;
      pos = lerpV(owlBase, mouth, sm(v)).add(new Vector3(0, Math.sin(v * Math.PI) * 0.1, 0));
      next = mouth; flying = sm(v); scale = OWL_ROOST_SCALE + (1.6 - OWL_ROOST_SCALE) * sm(v);
      body = v > 0.15;
    } else {
      const e = ((r.u - 0.2) / 0.8) ** 2;
      pos = flyPos(mouth, to, e, 0.8); next = flyPos(mouth, to, Math.min(1, e + 0.02), 0.8); flying = 1;
    }
    ow.position.copy(pos);
    ow.scale.setScalar(scale);
    owlBody(body);
    const travel = pos.distanceToSquared(next) > 1e-8 ? yawOf(pos, next) : roostYaw;
    const yaw = angLerp(roostYaw, travel, flying * (1 - flare * 0.8));
    // miring ke arah belokan saat meluncur
    const ahead = next.clone().sub(pos);
    const bank = flying * (1 - flare) * Math.max(-0.5, Math.min(0.5, ahead.x * Math.cos(yaw) - ahead.z * Math.sin(yaw))) * 6;
    ow.rotation.order = 'YXZ';
    ow.rotation.set(0, yaw, bank);
    u.body.rotation.set(0.6 * flying * (1 - flare) - 0.35 * flare, 0, 0);
    u.head.rotation.set(-0.3 * flying * (1 - flare) + 0.3 * flare, 0, 0);
    u.eyes.forEach(e => { e.scale.y = 1; });
    if (glide && flare === 0) u.wings.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * 1.25 * flying; });
    else flap(u.wings, flying, t, flare > 0 ? 8 : 13, flare > 0 ? 1.6 : 1.3);
  }

  function place(t, live) {
    const vis = id => show[id] ?? 0;
    // --- robin: menoleh, mengibas ekor, sesekali berkicau
    const rp = phaseOf('robin');
    if (vis('robin') > 0 && rp.phase !== 'here') robinFlight(rp, t);
    else if (vis('robin') > 0) {
      const u = rb.userData;
      const turn = live ? Math.sin(t * 0.9) * 0.6 + (Math.sin(t * 2.7) > 0.85 ? 0.5 : 0) : 0.3;
      u.body.rotation.x = 0;
      u.head.rotation.set(live ? Math.sin(t * 1.7) * 0.1 : 0, turn, 0);
      u.tail.rotation.x = -2.1 + (live ? Math.max(0, Math.sin(t * 3.1)) ** 8 * 0.4 : 0);
      const sing = singing('robin', t);
      u.beakLow.rotation.x = Math.PI / 2 + (sing > 0 ? Math.abs(Math.sin(t * 28)) * 0.45 * sing : 0);
      u.wings.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * (sing > 0 ? Math.abs(Math.sin(t * 22)) * 0.6 * sing : 0); });
      u.eyes.forEach(e => { e.scale.y = Math.max(0.1, 1 - blink(t, 4)); });
      rb.rotation.set(0, -0.6, 0);
      applyPoke('robin', rb, perch, 2.2);
    }

    // --- tupai: di dahan (musim panas) atau di kaki pohon mengubur biji (musim gugur); berpindah di antaranya
    const sp = phaseOf('squirrel');
    const autumn = season === 'gugur';
    if (vis('squirrel') > 0) {
      const u = sq.userData;
      u.tail.forEach((s, k) => { s.rotation.x = (live ? Math.sin(t * 2.2 - k * 0.6) * 0.18 : 0) + (k === 0 ? -0.6 : 0.25); });
      u.eyes.forEach(e => { e.scale.y = Math.max(0.1, 1 - blink(t, 7)); });
      sq.rotation.order = 'YXZ';
      if (sp.phase !== 'here') {
        const m = squirrelPose(sp);
        // lompatan berlari: tubuh memanjang-memendek, naik-turun dari permukaan
        const g = live ? m.gait : 0;
        const stride = Math.sin(t * 15);
        sq.position.copy(m.pos).addScaledVector(m.up, (0.02 + Math.abs(stride) * 0.035) * g);
        sq.scale.setScalar(1.8);
        orient(sq, m.fwd, m.up);
        const lean = m.lean;
        u.body.rotation.set(lean + stride * 0.12 * g, 0, 0);
        // kepala tetap memandang ke depan saat tubuh condong
        const headX = lean >= 0.55 ? 0.3 + (-0.85 - 0.3) * Math.min(1, (lean - 0.55) / 0.7) : (lean / 0.55) * (autumn ? 0.3 : 0);
        u.head.rotation.set(headX, m.look ?? 0, 0);
        u.paws.rotation.x = g ? Math.sin(t * 15) * 0.6 : -0.3;
        // ekor rata ke belakang mengikuti tubuh saat berlari
        u.tail.forEach((sg, k) => { sg.rotation.x = k === 0 ? -0.15 + stride * 0.1 * g : 0.12 + Math.sin(t * 6 - k) * 0.06 * g; });
        u.nut.visible = !autumn;
      } else {
        const base = autumn ? SPOTS.ground.clone() : SPOTS.branchSquirrel.clone();
        // gugur: menggali (tubuh menunduk, kaki depan bergantian); panas: duduk, menggerogoti, waspada
        const dig = autumn && live ? Math.max(0, Math.sin(t * 9)) : 0;
        u.body.rotation.set(autumn ? 0.55 + dig * 0.15 : (live ? Math.sin(t * 0.7) * 0.05 : 0), 0, 0);
        u.head.rotation.set(autumn ? 0.3 : 0, live ? Math.sin(t * 0.5) * 0.7 : 0.4, 0);
        u.paws.rotation.x = autumn ? -0.6 + dig * 0.5 : (live ? Math.sin(t * 6) * 0.15 : 0);
        u.nut.visible = !autumn;
        sq.rotation.set(0, autumn ? 0.6 : 2.2, 0);
        applyPoke('squirrel', sq, base, 1.8);
      }
    }
    const acornsOut = autumn && (sp.phase === 'here' || sp.phase === 'leave');
    acorns.forEach((a, k) => { a.visible = acornsOut; a.position.y = SPOTS.ground.y - (live ? (Math.sin(t * 0.3 + k) > 0.7 ? 0.02 : 0) : 0); });

    // --- burung hantu: mengantuk, sesekali membuka mata lebar; disentuh → memutar kepala & berkedip
    const op = phaseOf('owl');
    if (vis('owl') > 0 && op.phase !== 'here') owlFlight(op, t);
    else if (vis('owl') > 0) {
      const u = ow.userData;
      const age = now - (pokes.owl ?? -99);
      const poked = age > 0 && age < pokeDuration('owl');
      const swivel = poked ? Math.sin((age / pokeDuration('owl')) * Math.PI) * 2.2 : (live ? Math.sin(t * 0.25) * 0.35 : 0);
      u.body.rotation.x = 0;
      u.head.rotation.set(0, swivel, live ? Math.sin(t * 0.6) * 0.08 : 0);
      const sleepy = poked ? 0 : 0.55 + (live ? 0.35 * Math.max(0, Math.sin(t * 0.4)) : 0);
      const lid = Math.max(sleepy, live ? blink(t, 11) : 0);
      u.eyes.forEach(e => { e.scale.y = Math.max(0.08, 1 - lid); });
      flap(u.wings, 0, t, 0, 0);
      owlBody(false);
      ow.rotation.order = 'YXZ';
      ow.rotation.set(0, Math.atan2(hole.normal.x, hole.normal.z), 0);
      applyPoke('owl', ow, owlBase, OWL_ROOST_SCALE);
    }

    if (vis('woodpecker') > 0) placeWoodpecker(t, live);
    else chipG.visible = false;
  }

  /** Pelatuk: memahat dalam semburan patukan cepat, berhenti menoleh, lalu terbang pergi saat selesai. */
  function placeWoodpecker(t, live) {
    const u = wp.userData;
    const wph = phaseOf('woodpecker');
    if (wph.phase === 'arrive') {
      // datang terbang dari jauh, melambat, lalu mencengkeram kulit batang
      const from = wpBase.clone().add(new Vector3(2.2, 2.2, 4.5));
      const e = 1 - (1 - wph.u) ** 2;
      const pos = flyPos(from, wpBase, e, 0.5);
      const next = flyPos(from, wpBase, Math.min(1, e + 0.02), 0.5);
      const flying = 1 - sm((wph.u - 0.8) / 0.2);
      wp.position.copy(pos);
      wp.scale.setScalar(1.7);
      wp.rotation.order = 'YXZ';
      wp.rotation.set(flying * (Math.PI / 2 - 0.25), angLerp(wpYaw, yawOf(pos, next), flying), 0);
      u.body.rotation.set(0.06, 0, 0);
      u.head.rotation.set(0, 0, 0);
      flap(u.wings, flying, t, 30, 1.1);
      chipG.visible = false;
      return;
    }
    wp.rotation.order = 'YXZ';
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
    const away = wpBase.clone().add(new Vector3(3.2 * leave * leave, 2.6 * leave * leave, 4 * leave * leave));
    applyPoke('woodpecker', wp, away, 1.7 * (1 - 0.5 * leave));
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
    visibleIds: () => Object.keys(guests).filter(id => (show[id] ?? 0) > 0.5 && phaseOf(id).phase === 'here'),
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
      const l = state.chapter.local;
      phases = Object.fromEntries(['robin', 'squirrel', 'woodpecker', 'owl']
        .map(k => [k, standing ? guestPhase(k, id, l) : { phase: 'away', u: 0 }]));
      show = Object.fromEntries(Object.keys(phases).map(k => [k, phases[k].phase === 'away' ? 0 : 1]));
      show.drey = standing && SEASON.drey.includes(id) ? 1 : 0;
      // sarang tetap di dahan setelah robin pergi (telurnya sudah menetas)
      nestG.visible = standing && ['semi', 'panas', 'gugur', 'dingin'].includes(id);
      nestG.userData.eggs.forEach(e => { e.visible = id === 'semi'; });
      rb.visible = show.robin > 0;
      // tupai yang sudah masuk ke dalam drey tertutup sepenuhnya, lalu disembunyikan
      sq.visible = show.squirrel > 0 && !(phases.squirrel.phase === 'leave' && phases.squirrel.u > 0.96);
      dr.visible = show.drey > 0;
      dr.userData.snow.visible = id === 'dingin';
      ow.visible = show.owl > 0;

      // pelatuk & lubang: dipahat selama musim gugur, bertahan sesudahnya, ikut rebah bersama pohon
      carve = id === 'gugur' ? carveProgress(l) : HOLLOW_FROM.includes(id) ? 1 : 0;
      leave = id === 'gugur' ? leaveOf(l) : 0;
      wp.visible = show.woodpecker > 0;
      const onTree = state.treeVisible && state.growth >= 1;
      // di bab terakhir pohon diganti batang tumbang: lubang yang sama menjadi pintu rumah tikus
      const onLog = id === 'rumah';
      hol.visible = (onTree || onLog) && carve > 0.01;
      // pohon rebah memutar sumbu z di pangkalnya: lubang ikut berputar
      const a = state.fallAngle ?? 0;
      const { x, y, z } = hole.point;
      hol.position.set(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z);
      if (onLog) {
        // tempelkan ke permukaan batang tumbang (sedikit lebih ramping daripada batang pohon)
        const axis = new Vector3(hol.position.x, LOG.y(hol.position.x), 0);
        hol.position.sub(axis).setLength(LOG.r(hol.position.x)).add(axis);
      }
      hol.quaternion.setFromEuler(new Euler(0, 0, a)).multiply(holeQ);
      hol.scale.setScalar(1.5 * (0.2 + 0.8 * carve));
      hol.userData.rimMat.color.copy(RIM);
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
