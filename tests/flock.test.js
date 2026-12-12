import * as THREE from 'three';
import { createFlock, flapAmount } from '../src/scene/flock.js';
import { stateAt } from './helpers.js';

const make = () => createFlock(new THREE.Group(), { count: 9 });
const forward = b => new THREE.Vector3(0, 0, 1).applyQuaternion(b.quaternion);

test('the flock only flies over the island in the Full Circle chapter', () => {
  const f = make();
  f.apply(stateAt('panas', 0.5));
  expect(f.group.visible).toBe(false);
  f.apply(stateAt('rumah', 0.5));
  expect(f.group.visible).toBe(true);
  expect(f.birds.length).toBe(9);
});

test('birds glide smoothly in the sky above the island, without bumping into each other', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.8));
  f.update(10);
  const a = f.birds.map(b => b.position.clone());
  f.update(10.016);
  f.birds.forEach((b, i) => expect(b.position.distanceTo(a[i])).toBeLessThan(0.15));
  f.update(16);
  f.birds.forEach((b, i) => {
    expect(b.position.distanceTo(a[i])).toBeGreaterThan(1);
    expect(b.position.y).toBeGreaterThan(2.2); // in the sky above the island and the log
  });
  for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) expect(f.birds[i].position.distanceTo(f.birds[j].position)).toBeGreaterThan(0.3);
});

test('each bird faces where it is flying', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.8));
  f.update(20);
  const p = f.birds.map(b => b.position.clone());
  f.update(20.05);
  f.birds.forEach((b, i) => {
    const v = b.position.clone().sub(p[i]).normalize();
    expect(forward(b).dot(v)).toBeGreaterThan(0.8);
  });
});

test('the flock arrives from far away as the camera pulls back', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.01)); f.update(5);
  const far = f.birds[0].position.length();
  f.apply(stateAt('rumah', 0.8)); f.update(5);
  expect(far).toBeGreaterThan(f.birds[0].position.length() + 8);
});

test('wings flap in bursts, then the bird glides with wings held out', () => {
  const s = Array.from({ length: 400 }, (_, k) => flapAmount(2, k * 0.05));
  expect(Math.min(...s)).toBeLessThan(0.05);
  expect(Math.max(...s)).toBeGreaterThan(0.95);
});

test('each bird is shaped like a bird: head with beak, body, tail, two jointed wings and tucked feet', () => {
  const f = make();
  const u = f.birds[0].userData;
  for (const k of ['head', 'beak', 'body', 'tail']) expect(u[k]).toBeTruthy();
  expect(u.wings.length).toBe(2);
  u.wings.forEach(w => expect(w.userData.tip).toBeTruthy()); // inner wing + outer wing tip
  expect(u.feet.length).toBe(2);
});

test('the flock flies a straight, steady course in formation, all heading the same way', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.8));
  const dirs = [];
  for (const t of [30, 31, 32]) {
    f.update(t);
    const p = f.birds.map(b => b.position.clone());
    f.update(t + 0.1);
    dirs.push(...f.birds.map((b, i) => b.position.clone().sub(p[i]).setY(0).normalize()));
  }
  // every bird, at every moment, flies (almost) the same heading
  dirs.forEach(d => expect(d.dot(dirs[0])).toBeGreaterThan(0.97));
});
