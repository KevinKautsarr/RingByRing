import * as THREE from 'three';
import { createParticles } from '../src/scene/particles.js';
import { stateAt } from './helpers.js';

const pos = (mesh, i) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); return new THREE.Vector3().setFromMatrixPosition(m); };
const scale = (mesh, i) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); return new THREE.Vector3().setFromMatrixScale(m); };

function run(id, l, t) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 3, 9);
  camera.updateMatrixWorld();
  const p = createParticles(new THREE.Scene(), { max: 300, camera });
  p.apply(stateAt(id, l));
  p.update(0.016, t);
  return p;
}

test('autumn leaves are real leaf shapes in varied colours, falling from the crown', () => {
  const p = run('gugur', 0.9, 3);
  expect(p.mesh.geometry.type).not.toBe('PlaneGeometry');
  const cols = new Set();
  const c = new THREE.Color();
  for (let i = 0; i < 40; i++) { p.mesh.getColorAt(i, c); cols.add(c.getHexString()); }
  expect(cols.size).toBeGreaterThan(4);
  // tidak ada yang muncul jauh di atas kanopi
  for (let i = 0; i < p.mesh.count; i++) expect(pos(p.mesh, i).y).toBeLessThan(6);
});

test('some leaves have landed and lie on the island instead of vanishing mid-air', () => {
  const p = run('gugur', 0.9, 40);
  let resting = 0;
  for (let i = 0; i < p.mesh.count; i++) {
    const v = pos(p.mesh, i);
    if (Math.hypot(v.x, v.z) < 3.5 && v.y < 0.05 && scale(p.mesh, i).x > 0.01) resting++;
  }
  expect(resting).toBeGreaterThan(10);
});

test('a leaf swings side to side as it falls, not straight down', () => {
  const xs = [];
  for (let t = 10; t < 13; t += 0.25) xs.push(pos(run('gugur', 0.9, t).mesh, 5).x);
  const turns = xs.slice(2).filter((x, k) => Math.sign(x - xs[k + 1]) !== Math.sign(xs[k + 1] - xs[k])).length;
  expect(turns).toBeGreaterThan(0);
});

test('snowflakes are soft dots that face the camera', () => {
  const p = run('dingin', 0.5, 5);
  expect(p.mesh.material.map).not.toBeNull();
  const m = new THREE.Matrix4(); p.mesh.getMatrixAt(0, m);
  const q = new THREE.Quaternion(); m.decompose(new THREE.Vector3(), q, new THREE.Vector3());
  expect(Math.abs(q.dot(new THREE.Quaternion()))).toBeCloseTo(1, 5); // kamera tanpa rotasi
});

test('shaking the tree in autumn sends an extra handful of leaves down at once', () => {
  const camera = new THREE.PerspectiveCamera();
  const p = createParticles(new THREE.Scene(), { max: 300, camera });
  const s = stateAt('gugur', 0.3);
  p.apply(s);
  p.update(0.016, 5);
  const before = p.mesh.count;
  p.burst();
  p.apply(s);
  p.update(0.016, 6);
  expect(p.mesh.count).toBeGreaterThan(before);
  p.apply(s);
  p.update(0.016, 30);
  p.apply(s);
  expect(p.mesh.count).toBe(before);
});

test('in the storm the rain splashes on the front of the island too, once the soil has closed again', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 3, 12);
  const front = (state) => {
    const p = createParticles(new THREE.Scene(), { max: 600, camera });
    p.apply(state);
    const m = new THREE.Matrix4(), v = new THREE.Vector3();
    let n = 0;
    for (let t = 1; t < 4; t += 0.05) {
      p.update(0.05, t);
      for (let i = 0; i < p.splashes.count; i++) {
        p.splashes.getMatrixAt(i, m); v.setFromMatrixPosition(m);
        const deg = (Math.atan2(-v.z, v.x) * 180) / Math.PI;
        if (deg > -135 && deg < -45) n++;
      }
    }
    return n;
  };
  expect(front(stateAt('tumbang', 0.5))).toBeGreaterThan(0);
  expect(front(stateAt('biji', 0.6))).toBe(0); // tanah masih terbelah: tetes jatuh ke lubang
});
