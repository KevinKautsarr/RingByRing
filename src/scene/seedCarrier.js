import {
  AdditiveBlending, CanvasTexture, ConeGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, RingGeometry, Shape, ShapeGeometry, Sprite, SpriteMaterial, Vector3,
} from 'three';
import { BEAK, RELEASE_U, seedJourney } from '../core/seedJourney.js';

const BIRD_SCALE = 2.4; // burung pembawa dilihat dari kamera intro yang jauh

function glintTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext?.('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,240,200,1)');
  grad.addColorStop(0.25, 'rgba(242,211,138,0.6)');
  grad.addColorStop(1, 'rgba(242,211,138,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

const sm = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
const clamp01 = x => Math.min(1, Math.max(0, x));
const lerp = (a, b, k) => a + (b - a) * k;

// ---- bentuk burung (ruang lokal sebelum skala: +x = depan, +y = atas, sayap ke ±z) — seekor finch kecil
const COL = {
  back: '#6B5440', breast: '#C98B4E', belly: '#EADCC4', wing: '#4E3D2E', bar: '#D8C6A4', beak: '#D9A441', eye: '#1E1A17', feet: '#8A6A55',
};
const TIP = [BEAK[0] / BIRD_SCALE, BEAK[1] / BIRD_SCALE]; // ujung paruh = titik pegang biji

function std(color) { return new MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, side: DoubleSide }); }
function blob(mat, r, pos, scale, detail = 1) {
  const m = new Mesh(new IcosahedronGeometry(r, detail), mat);
  m.position.set(...pos);
  m.scale.set(...scale);
  return m;
}
/** Bidang pipih horizontal dari titik-titik (x, z) — sayap & ekor. */
function flat(points, mat, lift = 0) {
  const sh = new Shape();
  points.forEach(([x, z], i) => (i ? sh.lineTo(x, z) : sh.moveTo(x, z)));
  const g = new ShapeGeometry(sh).rotateX(Math.PI / 2);
  // sedikit melengkung (camber): bagian tengah terangkat
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, lift * Math.sin(Math.PI * Math.min(1, Math.abs(p.getZ(i)) / 0.1)));
  g.computeVertexNormals();
  return new Mesh(g, mat);
}

function carrierBird() {
  const mats = Object.fromEntries(Object.entries(COL).map(([k, c]) => [k, std(c)]));
  const bird = new Group();
  const pose = new Group(); // kepakan menggerakkan pose; posisi & arah terbang di `bird`
  bird.add(pose);

  const body = new Group();
  body.add(blob(mats.back, 0.06, [0.01, 0.095, 0], [1.55, 0.9, 0.95]));
  body.add(blob(mats.breast, 0.05, [0.05, 0.08, 0], [1.1, 0.95, 0.9]));
  body.add(blob(mats.belly, 0.045, [0.0, 0.07, 0], [1.4, 0.75, 0.8]));
  pose.add(body);

  // kepala di leher: sedikit menahan diri agar tetap mendatar saat tubuh menukik
  const head = new Group();
  head.position.set(0.085, 0.115, 0);
  head.add(blob(mats.back, 0.038, [0.028, 0.004, 0], [1.1, 1, 1]));
  head.add(blob(mats.breast, 0.03, [0.04, -0.012, 0], [1, 0.8, 0.9]));
  const eyes = [1, -1].map(s => {
    const e = blob(mats.eye, 0.008, [0.05, 0.012, s * 0.03], [1, 1, 0.6], 0);
    head.add(e);
    return e;
  });
  const beakLen = 0.034;
  const beak = new Mesh(new ConeGeometry(0.014, beakLen, 5).rotateZ(-Math.PI / 2), mats.beak);
  const tipInHead = new Vector3(TIP[0], TIP[1], 0).sub(head.position);
  beak.position.set(tipInHead.x - beakLen / 2, tipInHead.y, 0);
  head.add(beak);
  const beakTip = new Object3D();
  beakTip.position.copy(tipInHead);
  head.add(beakTip);
  pose.add(head);

  // ekor kipas bertakik
  const tail = new Group();
  tail.position.set(-0.07, 0.1, 0);
  tail.add(flat([[0.01, -0.018], [-0.09, -0.04], [-0.105, -0.012], [-0.09, 0], [-0.105, 0.012], [-0.09, 0.04], [0.01, 0.018]], mats.wing, 0.004));
  pose.add(tail);

  // kaki terlipat di bawah perut
  const feet = [1, -1].map(s => {
    const f = new Mesh(new ConeGeometry(0.006, 0.04, 3).rotateZ(Math.PI / 2 + 0.5), mats.feet);
    f.position.set(-0.015, 0.045, s * 0.016);
    pose.add(f);
    return f;
  });

  // sayap dua ruas: bahu (lengan) + ujung (bulu primer) yang bisa menekuk di pergelangan
  const wings = [1, -1].map(s => {
    const side = new Group();
    side.scale.z = s; // sisi kiri = cermin sisi kanan
    side.position.set(0.02, 0.11, 0);
    const shoulder = new Group();
    shoulder.position.z = 0.03;
    shoulder.add(flat([[0.035, 0], [0.03, 0.09], [-0.035, 0.095], [-0.06, 0.03], [-0.055, 0]], mats.wing, 0.008));
    const bar = flat([[0.034, 0.002], [0.03, 0.088], [0.012, 0.09], [0.016, 0.002]], mats.bar, 0.009);
    bar.position.y = 0.001;
    shoulder.add(bar);
    const tip = new Group();
    tip.position.set(0, 0, 0.09);
    // bulu primer: ujung meruncing dengan tepi belakang bergerigi
    tip.add(flat([[0.03, 0], [0.0, 0.07], [-0.035, 0.115], [-0.045, 0.09], [-0.055, 0.095], [-0.058, 0.065], [-0.07, 0.065], [-0.065, 0.03], [-0.035, 0]], mats.wing, 0.004));
    shoulder.add(tip);
    side.add(shoulder);
    pose.add(side);
    return { side, shoulder, tip };
  });

  bird.traverse(o => { if (o.isMesh) o.castShadow = true; });
  bird.userData = { pose, body, head, beak, beakTip, eyes, tail, feet, wings };
  return bird;
}

/**
 * Sudut sayap untuk fase kepak s (0–1): kepak turun cepat (40% siklus), kepak naik lebih lambat sambil
 * ujung sayap terlipat ke belakang. Kembalikan { lift (+ = terangkat), fold (0–1), bob (gerak naik tubuh) }.
 */
function stroke(s) {
  const UP = 0.95, DOWN = -0.55, D = 0.4;
  if (s < D) {
    const k = sm(s / D);
    return { lift: lerp(UP, DOWN, k), fold: 0, bob: Math.sin(Math.PI * (s / D)) };
  }
  const k = (s - D) / (1 - D);
  return { lift: lerp(DOWN, UP, sm(k)), fold: Math.sin(Math.PI * k), bob: -0.45 * Math.sin(Math.PI * k) };
}
const GLIDE = { lift: 0.14, fold: 0.05, bob: 0 }; // sayap terbentang, sedikit membentuk huruf V

/**
 * Burung yang membawa biji di bab intro, kilau kecil di sekitar biji, dan riak debu saat biji mendarat.
 * Posisi seluruhnya dari seedJourney (progres scroll); hanya kepakan sayap yang berbasis waktu.
 */
export function createSeedCarrier(island, _birdTemplate, seed, motion) {
  // dibuat prosedural (bukan klon model Bird lama): sayap bersendi supaya kepakannya hidup
  const bird = carrierBird();
  bird.name = 'CarrierBird';
  bird.visible = false;
  bird.scale.setScalar(BIRD_SCALE);
  island.add(bird);

  const glint = new Sprite(new SpriteMaterial({
    map: glintTexture(), color: '#F2D38A', transparent: true, blending: AdditiveBlending, depthWrite: false,
  }));
  glint.name = 'SeedGlint';
  glint.visible = false;
  island.add(glint);

  const ripple = new Mesh(
    new RingGeometry(0.9, 1, 48),
    new MeshBasicMaterial({ color: '#F4E9D8', transparent: true, depthWrite: false, side: DoubleSide }),
  );
  ripple.name = 'SeedRipple';
  ripple.rotation.x = -Math.PI / 2;
  ripple.visible = false;
  island.add(ripple);

  const { pose, head, tail, wings, beakTip } = bird.userData;
  let power = 0, pitch = 0, kick = 0;
  let carrying = false;
  const tmp = new Vector3();
  const holdSeed = () => {
    if (!carrying) return;
    // ujung paruh → ruang pulau (rantai matriks lokal, tidak bergantung pada posisi pulau di dunia)
    bird.updateMatrix();
    bird.updateMatrixWorld(true);
    tmp.copy(beakTip.position).applyMatrix4(head.matrix).applyMatrix4(pose.matrix).applyMatrix4(bird.matrix);
    seed.position.copy(tmp);
    glint.position.copy(seed.position);
  };
  /** Pose seluruh tubuh untuk waktu t (t = null → luncur diam, untuk gerak dikurangi). */
  const pose3 = t => {
    const FREQ = 3.4; // kepakan per detik (terlihat dari kamera intro yang jauh)
    let w = GLIDE;
    let p = Math.max(power, kick);
    if (t !== null && p > 0.02) {
      const f = stroke(((t * FREQ) % 1 + 1) % 1);
      w = { lift: lerp(GLIDE.lift, f.lift, p), fold: lerp(GLIDE.fold, f.fold, p), bob: f.bob * p };
    } else p = 0;
    wings.forEach(({ shoulder, tip }) => {
      shoulder.rotation.x = -w.lift;
      // ujung sayap tertinggal sedikit di belakang bahu & terlipat ke belakang saat kepak naik
      tip.rotation.x = -0.35 * (w.lift - GLIDE.lift) * 0.5 - 0.05;
      tip.rotation.y = -0.9 * w.fold;
      shoulder.rotation.y = -0.25 * w.fold;
    });
    pose.position.y = 0.006 * w.bob;
    // hidung sedikit naik saat mengepak keras; kepala menahan agar tetap mendatar
    pose.rotation.z = 0.12 * p * (0.5 + 0.5 * w.bob);
    head.rotation.z = -0.6 * (pitch + pose.rotation.z);
    // ekor: terbuka lebar & menekuk turun saat meluncur/mengerem, merapat saat mengepak
    tail.scale.z = lerp(1.35, 0.85, p);
    tail.rotation.z = lerp(-0.18, 0.05, p);
    holdSeed();
  };
  return {
    bird, glint, ripple,
    apply(state) {
      const j = seedJourney(state.chapter);
      bird.visible = j.bird.visible;
      if (j.bird.visible) {
        const [x, y, z] = j.bird.pos;
        const [dx, dy, dz] = j.bird.dir;
        bird.position.set(x, y, z);
        pitch = Math.atan2(dy, Math.hypot(dx, dz));
        bird.rotation.set(0, Math.atan2(-dz, dx), pitch, 'YZX');
        // menukik: meluncur; mendatar: kepak ringan; menanjak pergi: kepak penuh
        power = clamp01(0.45 + 2.2 * dy);
        // sesaat setelah biji dilepas: beberapa kepakan kuat untuk naik lagi
        const after = j.bird.u - RELEASE_U;
        kick = after > 0 ? 0.9 * (1 - sm(after / 0.12)) : 0;
      }
      carrying = j.bird.visible && j.bird.carrying;
      pose3(null);
      glint.visible = j.seed.glint > 0.01;
      if (!carrying) glint.position.set(...j.seed.pos);
      glint.material.opacity = j.seed.glint;
      glint.scale.setScalar(0.35 + 0.15 * j.seed.glint);

      ripple.visible = j.ripple > 0;
      ripple.position.set(j.seed.pos[0], j.seed.pos[1] + 0.01, j.seed.pos[2]);
      ripple.scale.setScalar(0.05 + 0.55 * j.ripple);
      ripple.material.opacity = 0.7 * (1 - j.ripple);
    },
    update(t) {
      if (!bird.visible || motion.reducedMotion) return;
      pose3(t); // biji tetap di paruh mengikuti kepakan
    },
  };
}
