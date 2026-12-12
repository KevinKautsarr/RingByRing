import {
  AdditiveBlending, Color, DataTexture, DoubleSide, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, PlaneGeometry,
  RingGeometry, Vector3,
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

const TYPES = {
  rain:    { size: [0.014, 0.4],  speed: 9,   sway: 0,    spin: 0,   color: () => '#B4C1D2', opacity: 0.55 },
  petal:   { size: [0.08, 0.06],  speed: 0.6, sway: 0.5,  spin: 2,   color: s => s.palette.accent, opacity: 0.95 },
  leaf:    { size: [0.13, 0.09],  speed: 0.9, sway: 0.8,  spin: 3,   color: s => s.palette.foliage, opacity: 1 },
  snow:    { size: [0.05, 0.05],  speed: 0.5, sway: 0.3,  spin: 1,   color: () => '#F7F9FB', opacity: 0.95 },
  firefly: { size: [0.05, 0.05],  speed: 0,   sway: 0.4,  spin: 0,   color: () => '#F2D38A', opacity: 1, low: true },
};

/** Satu InstancedMesh untuk hujan / kelopak / daun / salju / kunang-kunang, plus percikan hujan. */
export function createParticles(scene, { max, camera = null }) {
  const material = new MeshBasicMaterial({ color: '#ffffff', transparent: true, side: DoubleSide, depthWrite: false, fog: true });
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, Math.max(1, max));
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
      const onIsland = lr < ISLAND_R && !inCutaway(lx, lz);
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

  return {
    mesh,
    splashes,
    apply(state) {
      const next = state.particles.type;
      const spec = TYPES[next];
      mesh.count = spec && max > 0 ? Math.round(state.particles.density * max) : 0;
      wind = state.atmosphere?.wind ?? 0;
      if (next !== type) {
        material.map = next === 'rain' ? streak : null;
        material.needsUpdate = true;
      }
      type = next;
      if (type !== 'rain') splashes.count = 0;
      if (spec) {
        material.color.set(spec.color(state));
        material.opacity = spec.opacity;
      }
    },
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
      const top = spec.low ? 2.2 : HEIGHT;
      for (let i = 0; i < mesh.count; i++) {
        const a = hash01(i) * Math.PI * 2;
        const r = Math.sqrt(hash01(i + 1000)) * RADIUS;
        const phase = hash01(i + 2000);
        const y = top - (((phase * top) + t * spec.speed) % top);
        const sway = Math.sin(t * 1.3 + phase * 12) * spec.sway;
        dummy.position.set(Math.cos(a) * r + sway, spec.low ? 0.2 + y + Math.sin(t + i) * 0.2 : y, Math.sin(a) * r);
        dummy.rotation.set(t * spec.spin + phase * 6, phase * 6.28, t * spec.spin * 0.7);
        const flicker = spec.low ? 0.6 + 0.4 * Math.sin(t * 3 + phase * 20) : 1;
        dummy.scale.set(spec.size[0] * flicker, spec.size[1] * flicker, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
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
    },
  };
}
