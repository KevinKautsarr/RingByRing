import { DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry } from 'three';
import { hash01 } from '../core/easing.js';

// Area spawn: silinder r 5, y 0–9 (spec §8).
const RADIUS = 5;
const HEIGHT = 9;

const TYPES = {
  rain:    { size: [0.018, 0.38], speed: 9,   sway: 0,    spin: 0,   color: () => '#A9B6C8', opacity: 0.6 },
  petal:   { size: [0.08, 0.06],  speed: 0.6, sway: 0.5,  spin: 2,   color: s => s.palette.accent, opacity: 0.95 },
  leaf:    { size: [0.13, 0.09],  speed: 0.9, sway: 0.8,  spin: 3,   color: s => s.palette.foliage, opacity: 1 },
  snow:    { size: [0.05, 0.05],  speed: 0.5, sway: 0.3,  spin: 1,   color: () => '#F7F9FB', opacity: 0.95 },
  firefly: { size: [0.05, 0.05],  speed: 0,   sway: 0.4,  spin: 0,   color: () => '#F2D38A', opacity: 1, low: true },
};

/** Satu InstancedMesh untuk hujan / kelopak / daun / salju / kunang-kunang. */
export function createParticles(scene, { max }) {
  const material = new MeshBasicMaterial({ color: '#ffffff', transparent: true, side: DoubleSide, depthWrite: false, fog: true });
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, Math.max(1, max));
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.name = 'Particles';
  scene.add(mesh);

  const dummy = new Object3D();
  let type = 'none';

  return {
    mesh,
    apply(state) {
      type = state.particles.type;
      const spec = TYPES[type];
      mesh.count = spec && max > 0 ? Math.round(state.particles.density * max) : 0;
      if (spec) {
        material.color.set(spec.color(state));
        material.opacity = spec.opacity;
      }
    },
    /** Posisi hanya fungsi dari waktu `t` dan indeks: tidak ada state yang menumpuk. */
    update(_dt, t) {
      const spec = TYPES[type];
      if (!spec || mesh.count === 0) return;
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
      scene.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
