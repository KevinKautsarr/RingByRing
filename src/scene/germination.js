import {
  Color, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three';
import { germinationPose, SHOOT_LEN } from '../core/germination.js';
import { SEED_REST } from '../core/seedJourney.js';
import { CHAPTERS } from '../core/chapters.js';
import { soilOpen } from '../core/soilPlug.js';

// Biji yang berkecambah, dibangun prosedural agar tiap tahap bisa dianimasikan bagian per bagian.
// Ruang pulau (y = atas). Irisan depan pulau terpotong (sudut Blender -135°…-45°, yaitu z ≥ |x| di
// ruang three), jadi akar & batang muda ditempatkan tepat di depan dinding potongan supaya terlihat.

const IDX = Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i]));
const mat = (color, extra = {}) => new MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...extra });

const COAT_DRY = new Color('#9A6638');
const COAT_WET = new Color('#6A3F22');
const COT_CREAM = new Color('#D9C79C');
const COT_GREEN = new Color('#8DBB4E');

const SEED = [0.072, 0.034, 0.04]; // setengah panjang, tinggi, tebal kulit biji
const COT = [0.064, 0.029, 0.017]; // satu keping kotiledon di dalamnya
const X_AXIS = new Vector3(1, 0, 0);
const smooth01 = v => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };

/** Separuh biji berbentuk almon (ujung runcing = mikropil di -x); depan z ≥ 0, belakang z ≤ 0. */
function seedHalf(front, size = [0.068, 0.044, 0.048]) {
  const g = new SphereGeometry(1, 14, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const taper = x < 0 ? 1 + 0.42 * x : 1 - 0.08 * x; // runcing di mikropil, membulat di ujung lain
    y *= taper;
    z *= taper;
    z = front ? Math.max(0, z) : Math.min(0, z);
    p.setXYZ(i, x * size[0], y * size[1] + 0.006 * (1 - x * x), z * size[2]);
  }
  g.computeVertexNormals();
  return g;
}

/** Ruas berbentuk tabung (pangkal di 0, sepanjang +y), dipasang di antara dua titik setiap frame. */
const unitTube = (r0, r1, sides = 6) => new CylinderGeometry(r1, r0, 1, sides, 1).translate(0, 0.5, 0);
const UP = new Vector3(0, 1, 0);
const tmpV = new Vector3();
const tmpQ = new Quaternion();
function placeBetween(obj, a, b, radius) {
  tmpV.subVectors(b, a);
  const len = tmpV.length();
  obj.visible = len > 1e-5 && radius > 1e-5;
  if (!obj.visible) return;
  obj.position.copy(a);
  obj.quaternion.setFromUnitVectors(UP, tmpV.multiplyScalar(1 / len));
  obj.scale.set(radius, len, radius);
}
/** z minimum agar titik berada di depan dinding potongan tanah. */
const front = (x, z) => Math.max(z, Math.abs(x) + 0.025);

/** Menggambar jalur 2D (bidang x-y) dengan sudut arah berubah sepanjang panjangnya. */
function march(start, length, n, angleAt, z0) {
  const pts = [start.clone()];
  const ds = length / n;
  let x = start.x, y = start.y;
  for (let k = 0; k < n; k++) {
    const a = angleAt((k + 0.5) * ds, length);
    x += Math.cos(a) * ds;
    y += Math.sin(a) * ds;
    pts.push(new Vector3(x, y, front(x, z0)));
  }
  return pts;
}

export function createGermination({ seed, sprout, tree = null, motion = {} }) {
  // --- pohon muda: batang pohon diambil alih langsung dari batang kecambah
  const trunk = tree?.getObjectByName('Trunk') ?? null;
  let trunkH = 4.5, trunkR = 0.5;
  if (trunk?.geometry) {
    trunk.geometry.computeBoundingBox();
    const bb = trunk.geometry.boundingBox;
    if (bb && Number.isFinite(bb.max.y)) { trunkH = bb.max.y - Math.min(0, bb.min.y); trunkR = Math.max(bb.max.x, 0.05); }
  }
  const barkBase = trunk?.material?.color?.clone() ?? null;
  const YOUNG_STEM = new Color('#7E9A48');
  const WITHERED = new Color('#A88A4A');

  // sembunyikan model lama (tetap dipakai sebagai wadah posisi/skala dari treeController & burung)
  seed.traverse(o => { if (o.isMesh) o.visible = false; });
  sprout.traverse(o => { if (o.isMesh) o.visible = false; });

  // ------------------------------------------------ biji: kulit dua belahan + dua kotiledon di dalamnya
  const coatMat = mat(COAT_DRY.clone(), { roughness: 0.8, emissive: '#2A1608', emissiveIntensity: 0.25 });
  const cotInnerMat = mat(COT_CREAM.clone(), { emissive: '#2A2010', emissiveIntensity: 0.15 });
  const seedModel = new Group();
  seedModel.name = 'SeedModel';
  const coatBack = new Mesh(seedHalf(false, SEED), coatMat);
  // belahan depan berengsel di tepi bawah: membuka ke arah kamera seperti kerang
  const hinge = new Group();
  hinge.position.set(0, -SEED[1], 0);
  const coatFront = new Mesh(seedHalf(true, SEED), coatMat);
  coatFront.position.y = SEED[1];
  // hilum: bekas tangkai biji, bercak terang memanjang di sisi depan
  const hilum = new Mesh(new IcosahedronGeometry(0.008, 1), mat('#E3CFA2'));
  hilum.scale.set(2, 0.7, 0.4);
  hilum.position.set(-0.008, SEED[1] - 0.004, SEED[2] * 0.97);
  hinge.add(coatFront, hilum);
  const innerCots = new Group();
  for (const s of [1, -1]) innerCots.add(new Mesh(seedHalf(s > 0, COT), cotInnerMat));
  seedModel.add(coatBack, hinge, innerCots);
  seedModel.traverse(o => { if (o.isMesh) o.castShadow = true; });
  seed.add(seedModel);

  // ------------------------------------------------ kecambah (ruang pulau, di dalam grup sprout)
  const plant = new Group();
  plant.name = 'Germination';
  sprout.add(plant);
  const rootMat = mat('#CDBF9C', { emissive: '#2A2416', emissiveIntensity: 0.1 });
  const stemMat = mat('#C4B98C');
  const leafMat = mat('#79B043', { side: 2 });

  // embrio di ujung runcing biji (sedikit ke depan agar keluar dari dinding potongan)
  const EMBRYO = new Vector3(SEED_REST[0] - 0.045, SEED_REST[1] - 0.005, 0.07);

  const ROOT_N = 14;
  const rootSegs = Array.from({ length: ROOT_N }, () => new Mesh(unitTube(1, 0.8, 5), rootMat));
  const hairs = rootSegs.map(seg => {
    const hs = [-1, 1].map(s => {
      const h = new Mesh(unitTube(0.002, 0.001, 3), rootMat);
      h.rotation.z = s * 1.3;
      seg.add(h);
      return h;
    });
    return hs;
  });
  const laterals = [0.3, 0.48, 0.64].map((at, k) => ({ at, side: k % 2 ? 1 : -1, mesh: new Mesh(unitTube(0.006, 0.002, 4), rootMat) }));
  plant.add(...rootSegs, ...laterals.map(l => l.mesh));

  const SHOOT_N = 18;
  const stemSegs = Array.from({ length: SHOOT_N }, () => new Mesh(unitTube(1, 0.92, 6), stemMat));
  plant.add(...stemSegs);

  // kepala kecambah: dua kotiledon (krem → hijau) + dua daun sejati di antaranya. Dalam ruang kepala,
  // +x = arah tumbuh; kotiledon identik dengan yang ada di dalam biji agar perpindahannya mulus.
  const head = new Group();
  const cotMat = mat(COT_CREAM.clone());
  const cotPivots = [1, -1].map(s => {
    const pv = new Group();
    const g = seedHalf(s > 0, COT).translate(COT[0], 0, 0);
    pv.add(new Mesh(g, cotMat));
    head.add(pv);
    return { pv, s };
  });
  const leafPivots = [1, -1].map(s => {
    const pv = new Group();
    const petiole = new Mesh(unitTube(0.003, 0.0025, 4), stemMat);
    petiole.scale.set(1, 0.03, 1);
    const blade = new Mesh(new SphereGeometry(1, 8, 6), leafMat);
    blade.scale.set(0.02, 0.032, 0.004);
    blade.position.y = 0.058;
    pv.add(petiole, blade);
    head.add(pv);
    return { pv, s, blade };
  });
  plant.add(head);

  // remah tanah yang terlontar saat batang menembus permukaan
  const soilMat = mat('#4A3426');
  const crumbs = Array.from({ length: 8 }, (_, k) => {
    const m = new Mesh(new IcosahedronGeometry(0.008 + (k % 3) * 0.004, 0), soilMat);
    plant.add(m);
    return { m, a: (k / 8) * Math.PI * 2 + 0.4, d: 0.035 + (k % 4) * 0.012, h: 0.035 + (k % 3) * 0.015 };
  });

  const tip = new Vector3();
  const groundPoint = new Vector3(EMBRYO.x, 0, 0.085);
  let rootPoints = [];
  let shootPoints = [];
  let last = null;

  function place(state, t, live) {
    const p = germinationPose(state.chapter);
    const i = state.chapter.index;

    const open = soilOpen(state.chapter);
    const g = state.growth ?? 0;
    const sapling = i >= IDX.tumbuh;

    // --- biji (kulit kosong tetap di tanah selama potongan tanah masih terbuka)
    seed.visible = i <= IDX.tunas || (i === IDX.tumbuh && open > 0.001);
    const wet = (p.swell - 1) / 0.2;
    seedModel.scale.setScalar(p.swell);
    coatMat.color.copy(COAT_DRY).lerp(COAT_WET, wet);
    coatMat.roughness = 0.8 - 0.35 * wet; // kulit basah sedikit mengilap
    hinge.rotation.x = p.crack * 0.35 + p.shoot * 0.55 + (live ? Math.sin(t * 2.1) * 0.01 * p.crack : 0);
    // kotiledon di dalam biji terlihat saat kulit retak, lalu "berpindah" ke ujung batang saat tercabut
    innerCots.visible = p.shoot <= 0;

    // --- akar lembaga: keluar dari mikropil, melengkung ke bawah mengikuti gravitasi
    const rootLen = 0.42 * p.radicle;
    const nut = live ? Math.sin(t * 0.9) * 0.05 : 0; // ujung akar bergerak pelan (sirkumnutasi)
    rootPoints = march(EMBRYO, Math.max(rootLen, 1e-4), ROOT_N, (s, L) => {
      const k = 1 - Math.exp(-s / 0.07);
      return (-150 + 60 * k) * (Math.PI / 180) + nut * (s / L);
    }, 0.07);
    rootSegs.forEach((seg, k) => {
      const f = k / ROOT_N;
      placeBetween(seg, rootPoints[k], rootPoints[k + 1], rootLen > 0.002 ? 0.008 * (1 - 0.55 * f) + 0.002 : 0);
      // rambut akar tumbuh di zona belakang ujung akar
      const zone = f > 0.35 && f < 0.85 ? 1 : 0;
      hairs[k].forEach(h => { h.scale.set(1, (0.018 * p.rootHairs * zone) / Math.max(seg.scale.y, 1e-4), 1); h.visible = zone > 0 && p.rootHairs > 0.01; });
    });
    for (const lat of laterals) {
      const k = Math.min(ROOT_N - 1, Math.floor(lat.at * ROOT_N));
      const a = rootPoints[k];
      const dir = tmpV.subVectors(rootPoints[k + 1], a).normalize();
      const ang = Math.atan2(dir.y, dir.x) + lat.side * 0.95;
      const len = 0.09 * p.laterals * (1 - lat.at * 0.5);
      const b = new Vector3(a.x + Math.cos(ang) * len, a.y + Math.sin(ang) * len, 0);
      b.z = front(b.x, a.z);
      placeBetween(lat.mesh, a, b, len > 0.002 ? 0.9 : 0);
      lat.mesh.scale.x = lat.mesh.scale.z = 1;
    }

    // --- hipokotil: tumbuh ke atas; bagian ujungnya menekuk membentuk kait
    const L = SHOOT_LEN * p.shoot;
    const HOOK = 0.08;
    const sway = live ? Math.sin(t * 0.7) * 0.06 * (1 - p.hook / Math.PI) : 0;
    shootPoints = march(EMBRYO, Math.max(L, 1e-4), SHOOT_N, (s, len) => {
      let a = (90 + 18 * Math.exp(-s / 0.05)) * (Math.PI / 180);
      const into = s - (len - Math.min(HOOK, len));
      if (into > 0) a -= p.hook * (into / Math.min(HOOK, len));
      return a + sway * (s / len);
    }, 0.075);
    stemSegs.forEach((seg, k) => {
      const f = k / SHOOT_N;
      placeBetween(seg, shootPoints[k], shootPoints[k + 1], L > 0.003 ? 0.0115 - 0.003 * f : 0);
      // di atas tanah, batang pohon muda mengambil alih
      if (sapling && trunk && shootPoints[k].y > -0.005) seg.visible = false;
    });
    // titik batang menembus permukaan: pangkal pohon nanti
    for (let k = 0; k < SHOOT_N; k++) {
      const a = shootPoints[k], b = shootPoints[k + 1];
      if (a.y < 0 && b.y >= 0) { const f = -a.y / (b.y - a.y); groundPoint.lerpVectors(a, b, f); groundPoint.y = 0; break; }
    }
    stemMat.color.set('#C4B98C').lerp(COT_GREEN, p.cotGreen * 0.75); // batang menghijau terkena cahaya
    const end = shootPoints[SHOOT_N];
    const prev = shootPoints[SHOOT_N - 1];
    tip.copy(end);

    // --- kepala: kotiledon tercabut dari kulit biji, terbawa kait, lalu membuka & menghijau di atas tanah
    const pull = Math.min(1, L / 0.1);
    const startPos = tmpV.set(SEED_REST[0] - COT[0] * p.swell, SEED_REST[1], 0);
    head.position.lerpVectors(startPos, end, smooth01(pull));
    head.visible = p.shoot > 0;
    const dir = new Vector3().subVectors(end, prev);
    if (dir.lengthSq() < 1e-10) dir.set(1, 0, 0);
    dir.normalize();
    const growDir = new Vector3(1, 0, 0).lerp(dir, smooth01(pull)).normalize();
    // memutar 90° di sumbunya sendiri saat muncul, agar kotiledon membuka ke samping (terlihat kamera)
    const twist = (Math.PI / 2) * smooth01((L - SHOOT_LEN * 0.55) / (SHOOT_LEN * 0.2));
    head.quaternion.setFromUnitVectors(X_AXIS, growDir).multiply(tmpQ.setFromAxisAngle(X_AXIS, twist));
    head.scale.setScalar(p.swell * (1 - 0.15 * p.cotOpen));
    cotMat.color.copy(COT_CREAM).lerp(COT_GREEN, p.cotGreen);
    // pohon muda: kotiledon menguning, terkulai, lalu gugur ke tanah; daun pertama mengecil
    const wither = sapling ? smooth01(g / 0.1) : 0;
    const fall = sapling ? smooth01((g - 0.07) / 0.06) : 0;
    if (wither > 0) {
      cotMat.color.lerp(WITHERED, wither);
      head.position.y = head.position.y + (0.012 - head.position.y) * fall * fall;
      head.visible = fall < 0.999;
    }
    const spread = p.cotOpen * 1.2 + wither * 0.7 + (live ? Math.sin(t * 1.3) * 0.03 * p.cotOpen : 0);
    for (const { pv, s } of cotPivots) pv.rotation.set(0, -s * spread, 0);
    for (const { pv, s } of leafPivots) {
      const lv = p.leaves * (1 - wither);
      pv.visible = lv > 0.01;
      pv.scale.setScalar(Math.max(1e-4, lv));
      pv.rotation.set(0, -s * (0.12 + 0.45 * p.leaves), -Math.PI / 2);
    }

    // --- remah tanah: terlontar sedikit lalu jatuh di sekitar lubang
    const surface = new Vector3(shootPoints.find(q => q.y >= 0)?.x ?? EMBRYO.x, 0, 0.08);
    for (const c of crumbs) {
      const k = p.crumbs;
      c.m.visible = k > 0;
      const r = c.d * (0.4 + 0.6 * k);
      c.m.position.set(surface.x + Math.cos(c.a) * r, 0.006 + Math.sin(Math.min(1, k * 1.4) * Math.PI) * c.h, front(surface.x + Math.cos(c.a) * r, surface.z + Math.sin(c.a) * r * 0.6));
      c.m.rotation.set(k * 4 + c.a, k * 3, 0);
    }

    // --- grup sprout: skala penuh; akar tetap terlihat selama tanah masih terbuka
    sprout.scale.setScalar(1);
    sprout.visible = i >= IDX.tunas && (i < IDX.tumbuh || (i === IDX.tumbuh && (g < 0.14 || open > 0.001)));

    // --- pohon muda tumbuh DARI kecambah: pangkal di titik yang sama, setinggi & sekurus kecambah,
    // lalu perlahan menjadi proporsi pohon dan bergeser ke pusat pulau (tak terlihat pada skala penuh)
    if (trunk && tree) {
      const blend = sapling ? smooth01(g / 0.5) : 1;
      const u = 0.05 + 0.95 * g; // skala seragam dari treeController
      const hs0 = Math.max(0.02, tip.y) / trunkH, rs0 = 0.0115 / trunkR;
      trunk.scale.set(rs0 + (u - rs0) * blend, hs0 + (u - hs0) * blend, rs0 + (u - rs0) * blend);
      tree.position.set(groundPoint.x * (1 - blend), 0, groundPoint.z * (1 - blend));
      // batang muda masih hijau, berkayu seiring tumbuh
      if (barkBase) {
        const wood = sapling ? smooth01(g / 0.4) : 1;
        if (wood >= 1) trunk.material.color.copy(barkBase);
        else trunk.material.color.copy(YOUNG_STEM).lerp(barkBase, wood);
      }
    }
  }

  return {
    get tip() { return tip; },
    get groundPoint() { return groundPoint; },
    /** Posisi dunia ujung akar & kepala kecambah (jangkar hotspot). */
    rootTipWorld: v => plant.localToWorld(v.copy(rootPoints[rootPoints.length - 1] ?? EMBRYO)),
    headWorld: v => head.getWorldPosition(v),
    get rootPoints() { return rootPoints; },
    get shootPoints() { return shootPoints; },
    apply(state) {
      last = state;
      place(state, 0, false);
    },
    /** Gerak halus berbasis waktu (ujung akar & batang bergoyang pelan); tidak saat reduced motion. */
    update(t) {
      if (motion.reducedMotion || !last) return;
      const i = last.chapter.index;
      if (i < IDX.biji || i > IDX.tumbuh) return;
      place(last, t, true);
    },
  };
}
