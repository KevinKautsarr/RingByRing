import * as THREE from 'three';
import { createParticles } from '../src/scene/particles.js';
import { stateAt } from './helpers.js';

const axisY = (mesh, i) => {
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  return new THREE.Vector3().setFromMatrixColumn(m, 1);
};
const posOf = (mesh, i) => {
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  return new THREE.Vector3().setFromMatrixPosition(m);
};
/** Tetes yang sedang jatuh (yang sudah mendarat disembunyikan dengan skala 0). */
const falling = (mesh, n) => {
  const out = [];
  for (let i = 0; i < mesh.count && out.length < n; i++) if (axisY(mesh, i).length() > 0) out.push(i);
  return out;
};
function storm(wind) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 3, 9);
  camera.updateMatrixWorld();
  const p = createParticles(new THREE.Scene(), { max: 400, camera });
  const s = stateAt('tumbang', 0.4);
  p.apply({ ...s, atmosphere: { ...s.atmosphere, wind } });
  p.update(0.016, 2);
  return { p, camera };
}

test('rain streaks lean with the wind', () => {
  const calm = storm(0).p, windy = storm(1).p;
  const lean = mesh => { const y = axisY(mesh, falling(mesh, 1)[0]).normalize(); return Math.hypot(y.x, y.z); };
  expect(lean(calm.mesh)).toBeLessThan(0.05);
  expect(lean(windy.mesh)).toBeGreaterThan(0.15);
});

test('rain streaks face the camera so none turns edge-on', () => {
  const { p, camera } = storm(0.5);
  const idx = falling(p.mesh, 12);
  expect(idx.length).toBe(12);
  for (const i of idx) {
    const m = new THREE.Matrix4();
    p.mesh.getMatrixAt(i, m);
    const normal = new THREE.Vector3().setFromMatrixColumn(m, 2).normalize();
    const toCam = camera.position.clone().sub(posOf(p.mesh, i)).normalize();
    const along = axisY(p.mesh, i).normalize();
    toCam.sub(along.multiplyScalar(toCam.dot(along))).normalize();
    expect(Math.abs(normal.dot(toCam))).toBeGreaterThan(0.95);
  }
});

test('drops differ in length (faster drops streak longer)', () => {
  const { p } = storm(0.3);
  const lengths = falling(p.mesh, 40).map(i => +axisY(p.mesh, i).length().toFixed(3));
  expect(new Set(lengths).size).toBeGreaterThan(10);
});

test('drops splash on the island when they land, and only in the rain', () => {
  const { p } = storm(0.3);
  const counts = [];
  for (let t = 2; t < 3; t += 0.05) { p.update(0.05, t); counts.push(p.splashes.count); }
  expect(Math.max(...counts)).toBeGreaterThan(5);
  for (let i = 0; i < p.splashes.count; i++) {
    const pos = posOf(p.splashes, i);
    expect(Math.hypot(pos.x, pos.z)).toBeLessThan(4);
    // tidak di atas irisan depan pulau yang dipotong (tidak ada tanah di sana)
    const deg = (Math.atan2(-pos.z, pos.x) * 180) / Math.PI;
    expect(deg > -135 && deg < -45).toBe(false);
    expect(pos.y).toBeLessThan(0.1);
  }
  p.apply(stateAt('dingin', 0.5));
  p.update(0.016, 3);
  expect(p.splashes.count).toBe(0);
});
