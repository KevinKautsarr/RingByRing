import { soilOpen } from '../core/soilPlug.js';
import {
  AdditiveBlending, BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4,
  MeshBasicMaterial, NormalBlending, Object3D, PlaneGeometry, Quaternion, RingGeometry, Vector3,
} from 'three';
import { hash01 } from '../core/easing.js';

// Area spawn: silinder r 5, y 0–9 (spec §8).
const RADIUS = 5;
const HEIGHT = 9;

// Hujan: tetes jatuh dari HEIGHT sampai RAIN_FLOOR; di atas pulau berhenti di tanah lalu memercik.
const RAIN_FLOOR = -4;
const ISLAND_R = 3.9;
const SPLASH_LIFE = 0.28;
const islandY = (x, z) => -0.3 * Math.min(1, (x * x + z * z) / 16);
/** Irisan depan pulau yang dipotong (build_assets: WEDGE -135°…-45° di ruang Blender, y = -z). */
const inCutaway = (x, z) => {
  const deg = (Math.atan2(-z, x) * 180) / Math.PI;
  return deg > -135 && deg < -45;
};

/** Gradien alfa garis hujan: ekor (atas) transparan → kepala tetes (bawah) pekat. */
function streakTexture() {
  const n = 16;
  const data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    data.set([255, 255, 255, Math.round(255 * (i / (n - 1)) ** 1.6)], i * 4);
  }
  const tex = new DataTexture(data, 1, n);
  tex.needsUpdate = true;
  return tex;
}

/** Titik lembut (salju, kunang-kunang): inti padat, tepi memudar. */
function softDotTexture() {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - (n - 1) / 2, y - (n - 1) / 2) / (n / 2);
    const a = Math.max(0, 1 - d) ** 1.6;
    data.set([255, 255, 255, Math.round(255 * a)], (y * n + x) * 4);
  }
  const tex = new DataTexture(data, n, n);
  tex.needsUpdate = true;
  return tex;
}

/** Segitiga-segitiga → BufferGeometry (dua sisi; normal tidak dipakai MeshBasic). */
function tris(pts) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pts.flat(), 3));
  return g;
}
/** Daun: belah ketupat memanjang yang terlipat sedikit di tulang daun, dengan tangkai pendek. Panjang 1. */
function leafShape() {
  const tip = [0, 0, 0.5], base = [0, 0, -0.42], l = [-0.3, 0.06, 0.02], r = [0.3, 0.06, 0.02];
  const ql = [-0.18, 0.04, 0.28], qr = [0.18, 0.04, 0.28], bl = [-0.17, 0.035, -0.24], br = [0.17, 0.035, -0.24];
  const stem0 = [-0.015, 0, -0.42], stem1 = [0.015, 0, -0.42], stem2 = [0, 0.01, -0.58];
  return tris([tip, ql, [0, 0, 0.1], tip, [0, 0, 0.1], qr, ql, l, [0, 0, 0.1], qr, [0, 0, 0.1], r,
    l, bl, [0, 0, 0.1], r, [0, 0, 0.1], br, bl, base, [0, 0, 0.1], br, [0, 0, 0.1], base, stem0, stem2, stem1]);
}
/** Kelopak: tetes air yang sedikit cekung (kipas segitiga). Panjang 1. */
function petalShape() {
  const out = [];
  const n = 8;
  const at = a => {
    const w = Math.sin(a) * 0.38 * (1 + 0.25 * Math.cos(a));
    const z = -Math.cos(a) * 0.5;
    return [w, 0.12 * (w * w) * 4 + 0.03 * (z + 0.5), z];
  };
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI, a1 = ((k + 1) / n) * Math.PI;
    for (const s of [1, -1]) {
      const p0 = at(a0), p1 = at(a1);
      out.push([0, 0.04, 0.05], [p0[0] * s, p0[1], p0[2]], [p1[0] * s, p1[1], p1[2]]);
    }
  }
  return tris(out);
}

// warna per partikel dikalikan ke warna dasar bab (material.color)
const VARIANTS = {
  leaf: [[1, 1, 1], [1.08, 0.72, 0.55], [0.98, 1.12, 0.62], [0.72, 0.56, 0.46], [1.1, 0.86, 0.5], [0.9, 0.5, 0.42]],
  petal: [[1, 1, 1], [1.12, 1.08, 1.1], [1, 0.9, 0.95], [1.15, 1.15, 1.15]],
  snow: [[0.86, 0.9, 0.97], [0.8, 0.86, 0.95], [0.92, 0.94, 0.98]],
  firefly: [[1, 1, 1], [1, 0.92, 0.7]],
};

const TYPES = {
  rain:    { size: [0.014, 0.4],  speed: 9,   sway: 0,    spin: 0,   color: () => '#B4C1D2', opacity: 0.55 },
  // jatuh dari kanopi: kelopak berputar spiral pelan, daun berayun seperti bandul lalu tergeletak
  petal:   { size: [0.1, 0.1], speed: 0.38, sway: 0.35, spin: 2.2, color: s => s.palette.accent, opacity: 0.95, from: 'crown', rest: 4 },
  leaf:    { size: [0.15, 0.15],  speed: 0.5, sway: 0.55, spin: 3,   color: s => s.palette.foliage, opacity: 1, from: 'crown', rest: 6 },
  // salju dari langit: melayang, berputar arus, ukuran beragam (yang dekat tampak lebih besar)
  snow:    { size: [0.07, 0.07], speed: 0.42, sway: 0.25, spin: 0,   color: () => '#F7F9FB', opacity: 0.95, from: 'sky', rest: 2.5, dot: true },
  firefly: { size: [0.09, 0.09],  speed: 0,   sway: 0.4,  spin: 0,   color: () => '#F2D38A', opacity: 1, low: true, dot: true },
};

/** Satu InstancedMesh untuk hujan / kelopak / daun / salju / kunang-kunang, plus percikan hujan. */
export function createParticles(scene, { max, camera = null }) {
  const material = new MeshBasicMaterial({ color: '#ffffff', transparent: true, side: DoubleSide, depthWrite: false, fog: true });
  const plane = new PlaneGeometry(1, 1);
  const shapes = { leaf: leafShape(), petal: petalShape() };
  const dot = softDotTexture();
  const mesh = new InstancedMesh(plane, material, Math.max(1, max));
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.name = 'Particles';
  // kecerahan per partikel sedikit berbeda: memberi kesan kedalaman
  const tint = new Color();
  for (let i = 0; i < Math.max(1, max); i++) mesh.setColorAt(i, tint.setScalar(0.68 + 0.32 * hash01(i + 4000)));
  scene.add(mesh);
  const streak = streakTexture();

  // percikan: cincin kecil yang mengembang dan memudar saat tetes menyentuh tanah pulau
  const ring = new RingGeometry(0.72, 1, 16);
  ring.rotateX(-Math.PI / 2);
  const splashMat = new MeshBasicMaterial({ color: '#C9D3E0', transparent: true, opacity: 0.38, blending: AdditiveBlending, depthWrite: false, fog: true });
  const splashes = new InstancedMesh(ring, splashMat, Math.max(1, max));
  splashes.count = 0;
  splashes.frustumCulled = false;
  splashes.name = 'RainSplashes';
  splashes.setColorAt(0, tint.setScalar(1));
  scene.add(splashes);

  const dummy = new Object3D();
  const m4 = new Matrix4();
  const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), P = new Vector3(), cam = new Vector3();
  let type = 'none';
  let wind = 0;

  /** Titik jatuh tetes i pada putaran k (berganti tiap putaran agar tidak berulang di tempat sama). */
  const landing = (i, k) => {
    const h = i * 1.618 + k * 7.31;
    const a = hash01(h + 11) * Math.PI * 2;
    const r = Math.sqrt(hash01(h + 1000)) * RADIUS;
    return [Math.cos(a) * r, Math.sin(a) * r, r];
  };

  let soilGap = false;
  function updateRain(t) {
    const L = HEIGHT - RAIN_FLOOR;
    const gust = 1 + 0.25 * Math.sin(t * 0.7) + 0.1 * Math.sin(t * 2.3);
    const vx = wind * 3.2 * gust, vz = wind * 0.9 * gust;
    if (camera) camera.getWorldPosition(cam); else cam.set(0, 3, 50);
    let n = 0;
    for (let i = 0; i < mesh.count; i++) {
      const sp = TYPES.rain.speed * (0.8 + 0.45 * hash01(i + 3000));
      const u = hash01(i + 2000) * L + t * sp;
      const k = Math.floor(u / L);
      const y = HEIGHT - (u - k * L);
      const [lx, lz, lr] = landing(i, k);
      // irisan depan hanya berlubang selama tanah terbelah (bab biji–tunas); setelah tertutup tetes memercik di sana juga
      const onIsland = lr < ISLAND_R && !(soilGap && inCutaway(lx, lz));
      const g = onIsland ? islandY(lx, lz) : RAIN_FLOOR;
      // garis mengikuti arah jatuh (miring oleh angin); posisi bergeser ke hilir selama jatuh
      Y.set(vx, -sp, vz);
      const len = TYPES.rain.size[1] * (sp / TYPES.rain.speed) * (1 + 0.35 * wind);
      Y.normalize();
      const above = y - g;
      P.set(lx - (above * vx) / sp, y, lz - (above * vz) / sp);
      if (above > 0) {
        // billboard silindris: lebar garis selalu menghadap kamera
        Z.copy(cam).sub(P);
        Z.addScaledVector(Y, -Z.dot(Y)).normalize();
        X.crossVectors(Y, Z).normalize();
        m4.makeBasis(X.multiplyScalar(TYPES.rain.size[0]), Y.multiplyScalar(len), Z);
        m4.setPosition(P.x, P.y + len / 2, P.z);
      } else {
        m4.makeScale(0, 0, 0);
        // percikan sesaat setelah tetes menyentuh tanah
        const age = -above / sp;
        if (onIsland && age < SPLASH_LIFE && n < splashes.instanceMatrix.count) {
          const q = age / SPLASH_LIFE;
          const sc = 0.02 + 0.085 * (1 - (1 - q) ** 3);
          dummy.position.set(lx, g + 0.02, lz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(sc, 1, sc);
          dummy.updateMatrix();
          splashes.setMatrixAt(n, dummy.matrix);
          splashes.setColorAt(n, tint.setScalar((1 - q) * (0.6 + 0.4 * hash01(i + 5000))));
          n++;
        }
      }
      mesh.setMatrixAt(i, m4);
    }
    splashes.count = n;
    splashes.instanceMatrix.needsUpdate = true;
    if (splashes.instanceColor) splashes.instanceColor.needsUpdate = true;
  }

  const camQ = new Quaternion();
  let baseCount = 0;
  let burstAt = null;
  let lastT = 0;
  const burstN = Math.round(max * 0.5);

  /**
   * Kelopak, daun, salju: tiap partikel menjalani siklus jatuh → tergeletak di tanah → muncul lagi
   * di tempat lain. Semua fungsi murni dari (i, t).
   */
  function updateFalling(spec, t, from = 0, to = mesh.count, burstAt = null) {
    const crown = spec.from === 'crown';
    for (let i = from; i < to; i++) {
      const h = i * 1.31;
      const sp = spec.speed * (0.75 + 0.5 * hash01(h + 1));
      const top0 = crown ? 3.2 + hash01(h + 2) * 2.4 : HEIGHT;
      const fall = (top0 + 0.6) / sp;
      const period = fall + spec.rest * (0.6 + 0.8 * hash01(h + 3));
      const u = t + hash01(h + 4) * period * 3;
      // hembusan: daun tambahan lepas bersamaan dari kanopi, sedikit berselang
      const k = burstAt === null ? Math.floor(u / period) : 1000;
      const age = burstAt === null ? u - k * period : t - burstAt - hash01(h + 13) * 1.2;
      if (age < 0 || (burstAt !== null && age > period)) {
        mesh.setMatrixAt(i, m4.makeScale(0, 0, 0));
        continue;
      }
      // titik asal berganti tiap siklus
      const a = hash01(h + k * 3.7 + 5) * Math.PI * 2;
      const r0 = crown ? Math.sqrt(hash01(h + k * 2.1 + 6)) * 2.6 : Math.sqrt(hash01(h + k * 2.9 + 7)) * (RADIUS + 1);
      let x = Math.cos(a) * r0, z = Math.sin(a) * r0;
      const w = 1.1 + hash01(h + 8) * 1.2; // frekuensi ayunan
      const ph = hash01(h + 9) * 6.28;
      const tf = Math.min(age, fall);
      // daun & kelopak melayang-berhenti: turun lebih cepat di tengah ayunan, melambat di ujungnya
      const glide = spec.dot ? 0 : 0.32 / w;
      let y = top0 - sp * (tf + glide * Math.sin(2 * (w * tf + ph)) - glide * Math.sin(2 * ph));
      const swing = Math.sin(w * tf + ph);
      const drift = (wind * 0.9 + 0.12) * tf;
      // arus udara untuk salju; ayunan bandul untuk daun & kelopak
      const curl = spec.dot ? 0.25 * Math.sin(tf * 0.7 + ph) + 0.12 * Math.sin(tf * 1.9 + ph * 2) : spec.sway * swing;
      x += drift + curl * Math.cos(ph);
      z += curl * Math.sin(ph) * 0.8 + 0.1 * drift;
      const rr = Math.hypot(x, z);
      const ground = rr < ISLAND_R ? islandY(x, z) + 0.01 : RAIN_FLOOR;
      const landed = y <= ground;
      if (landed) y = ground;
      const restAge = landed ? age - (top0 - ground) / sp : 0;
      const restLife = period - (top0 - ground) / sp;
      // menyusut halus di akhir masa tergeletak; di bawah pulau langsung hilang
      const fade = landed ? (ground === RAIN_FLOOR ? 0 : 1 - Math.max(0, Math.min(1, (restAge - restLife * 0.6) / (restLife * 0.4)))) : Math.min(1, age * 2.5);
      const size = spec.size[0] * (0.7 + 0.6 * hash01(h + 10)) * fade;
      dummy.position.set(x, y, z);
      if (spec.dot) {
        dummy.quaternion.copy(camQ);
        dummy.scale.set(size, size, size);
      } else if (landed) {
        dummy.rotation.set(0, hash01(h + k + 11) * 6.28, 0);
        dummy.scale.setScalar(size);
      } else {
        // miring searah ayunan; sebagian daun berguling di sumbu panjangnya
        const tumble = hash01(h + 12) > 0.7 ? tf * spec.spin : 0;
        const tilt = Math.cos(w * tf + ph) * 0.9;
        dummy.rotation.set(tilt + tumble, ph + tf * 0.4, Math.sin(w * tf + ph) * 0.5);
        dummy.scale.setScalar(size);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
  }

  /** Kunang-kunang: melayang rendah di sekitar batang tumbang, berkedip lembut. */
  function updateFireflies(spec, t) {
    for (let i = 0; i < mesh.count; i++) {
      const a = hash01(i) * Math.PI * 2;
      const r = 0.6 + Math.sqrt(hash01(i + 1000)) * 3.2;
      const ph = hash01(i + 2000) * 6.28;
      const x = Math.cos(a + t * 0.05) * r + Math.sin(t * 0.43 + ph) * 0.35;
      const z = Math.sin(a + t * 0.05) * r + Math.cos(t * 0.37 + ph * 1.3) * 0.35;
      const y = islandY(x, z) + 0.25 + 0.9 * hash01(i + 3000) + Math.sin(t * 0.8 + ph) * 0.18;
      const blink = Math.max(0, Math.sin(t * (1.2 + hash01(i + 5) * 1.5) + ph)) ** 2;
      const size = spec.size[0] * (0.25 + 0.75 * blink);
      dummy.position.set(x, y, z);
      dummy.quaternion.copy(camQ);
      dummy.scale.set(size, size, size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
  }

  return {
    mesh,
    splashes,
    apply(state) {
      const next = state.particles.type;
      const spec = TYPES[next];
      baseCount = spec && max > 0 ? Math.round(state.particles.density * max) : 0;
      // hembusan musim gugur: separuh anggaran tambahan dipakai untuk daun yang luruh bersamaan
      mesh.count = next === 'leaf' && burstAt !== null ? Math.min(max, baseCount + burstN) : baseCount;
      wind = state.atmosphere?.wind ?? 0;
      soilGap = soilOpen(state.chapter) > 0.05;
      if (next !== type) {
        material.map = next === 'rain' ? streak : spec?.dot ? dot : null;
        material.blending = next === 'firefly' ? AdditiveBlending : NormalBlending;
        mesh.geometry = shapes[next] ?? plane;
        material.needsUpdate = true;
        // variasi warna per partikel (daun merah/emas/cokelat, salju sedikit kebiruan, ...)
        const vars = VARIANTS[next];
        for (let i = 0; i < Math.max(1, max); i++) {
          const b = 0.68 + 0.32 * hash01(i + 4000);
          if (vars) {
            const v = vars[Math.floor(hash01(i + 4400) * vars.length)];
            const k = next === 'leaf' || next === 'petal' ? 0.82 + 0.18 * hash01(i + 4000) : b;
            tint.setRGB(v[0] * k, v[1] * k, v[2] * k);
          } else tint.setScalar(b);
          mesh.setColorAt(i, tint);
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      type = next;
      if (type !== 'rain') splashes.count = 0;
      if (spec) {
        material.color.set(spec.color(state));
        material.opacity = spec.opacity;
      }
    },
    /** Hembusan angin (disentuh pengguna di musim gugur): segenggam daun luruh bersamaan. */
    burst() {
      burstAt = lastT;
    },
    get bursting() { return burstAt !== null; },
    /** Posisi hanya fungsi dari waktu `t` dan indeks: tidak ada state yang menumpuk. */
    update(_dt, t) {
      const spec = TYPES[type];
      if (!spec || mesh.count === 0) {
        splashes.count = 0;
        return;
      }
      if (type === 'rain') {
        updateRain(t);
        mesh.instanceMatrix.needsUpdate = true;
        return;
      }
      if (camera) { camera.getWorldPosition(cam); camera.getWorldQuaternion(camQ); }
      lastT = t;
      if (burstAt !== null && t - burstAt > 14) burstAt = null;
      if (type === 'firefly') updateFireflies(spec, t);
      else {
        updateFalling(spec, t, 0, Math.min(baseCount, mesh.count));
        if (mesh.count > baseCount) updateFalling(spec, t, baseCount, mesh.count, burstAt);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      scene.remove(mesh, splashes);
      mesh.geometry.dispose();
      material.dispose();
      ring.dispose();
      splashMat.dispose();
      streak.dispose();
      dot.dispose();
      plane.dispose();
      for (const g of Object.values(shapes)) g.dispose();
    },
  };
}
