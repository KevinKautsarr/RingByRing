import * as THREE from 'three';
import { wyvernGenome, buildWyvern, createWyvern } from '../src/scene/wyvern.js';

const g = wyvernGenome();
const d = buildWyvern(g);

test('a wyvern: wings are its forelimbs, two hind legs, no separate front legs', () => {
  expect(d.legs.length).toBe(2);
  expect(d.wings.length).toBe(2);
  d.wings.forEach(w => expect(w.fingers.length).toBeGreaterThanOrEqual(3));
});

test('many joints so neck, tail and wings bend smoothly', () => {
  expect(d.neck.length).toBeGreaterThanOrEqual(16);
  expect(d.tail.length).toBeGreaterThanOrEqual(28);
  d.wings.forEach(w => w.fingers.forEach(f => expect(f.length).toBe(4)));
});

test('a little smaller than first planned (owner asked): about 11 across the wings and 7.5 from nose to tail', () => {
  const w = createWyvern(new THREE.Group());
  w.mesh.geometry.computeBoundingBox();
  const b = w.mesh.geometry.boundingBox, s = g.scale;
  expect((b.max.x - b.min.x) * s).toBeGreaterThan(10);
  expect((b.max.x - b.min.x) * s).toBeLessThan(12.5);
  expect((b.max.z - b.min.z) * s).toBeGreaterThan(6.5);
  expect((b.max.z - b.min.z) * s).toBeLessThan(8.5);
});

test('lying and standing heights follow its size, so it still rests on the ground', () => {
  const perch = new THREE.Vector3(0, 0, 0);
  const w = createWyvern(new THREE.Group(), { perch });
  w.apply(stateAt('panas', 0.5)); for (let i = 0; i < 50; i++) w.update(0.05, i * 0.05);
  expect(w.group.position.y).toBeLessThan(0.95 * g.scale + 0.1);
  expect(w.group.position.y).toBeGreaterThan(0.6 * g.scale);
});

test('within budget and properly skinned', () => {
  const w = createWyvern(new THREE.Group());
  const geo = w.mesh.geometry;
  expect(geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3).toBeLessThanOrEqual(30000);
  expect(w.mesh.material.length ?? 1).toBeLessThanOrEqual(2);
  const sw = geo.attributes.skinWeight;
  for (let i = 0; i < sw.count; i += 97) expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1, 4);
});

test('coloured like the hatchling (owner asked): green above, magenta spine tips, mauve wings', () => {
  const w = createWyvern(new THREE.Group());
  const { position: P, color: C, glow: G } = w.mesh.geometry.attributes;
  const top = [0, 0, 0], acc = [0, 0, 0];
  let topN = 0, accN = 0;
  for (let i = 0; i < P.count; i++) {
    const c = [C.getX(i), C.getY(i), C.getZ(i)];
    if (G.getX(i) > 0.5) { c.forEach((v, k) => { acc[k] += v; }); accN++; }
    else if (P.getY(i) > 0.3 && Math.abs(P.getX(i)) < 0.4) { c.forEach((v, k) => { top[k] += v; }); topN++; }
  }
  expect(top[1]).toBeGreaterThan(top[0]); expect(top[1]).toBeGreaterThan(top[2]); // green back
  expect(acc[0]).toBeGreaterThan(acc[1]); expect(acc[2]).toBeGreaterThan(acc[1]); // magenta accents
  expect(accN).toBeGreaterThan(P.count * 0.05);
  const mem = w.mesh.geometry.groups[1];
  let mr = 0, mg = 0, mb = 0;
  for (let i = mem.start; i < mem.start + mem.count; i++) { mr += C.getX(i); mg += C.getY(i); mb += C.getZ(i); }
  expect(mr).toBeGreaterThan(mg); expect(mb).toBeGreaterThan(mg); // mauve membrane
});

test('two rows of back spines run from the neck to the tail tip, shrinking toward the tail', () => {
  expect(d.spines.rows).toBe(2);
  expect(d.spines.count).toBeGreaterThanOrEqual(2 * 30);
  expect(d.feats.firstSpine).toBeGreaterThan(d.feats.lastSpine * 2);
});

// ---- tidur sepanjang cerita, bangun di bab terakhir, beristirahat di pulau tetangga
import { wakeOf, restPose } from '../src/core/wyvernRest.js';
import { stateAt } from './helpers.js';

test('it sleeps through the whole story, the last chapter included (owner asked)', () => {
  for (const [id, l] of [['semi', 0.5], ['dingin', 0.5], ['rumah', 0.05], ['rumah', 0.3], ['rumah', 0.9]]) expect(wakeOf(stateAt(id, l))).toBe(0);
});

test('it wakes only when someone comes to ride it, and settles back to sleep afterwards', () => {
  const w = createWyvern(new THREE.Group(), { perch: new THREE.Vector3(0, 0, 0) });
  w.apply(stateAt('rumah', 0.6));
  for (let i = 0; i < 60; i++) w.update(0.05, i * 0.05);
  expect(w.wake).toBe(0);
  w.wakeUp();
  for (let i = 0; i < 60; i++) w.update(0.05, 3 + i * 0.05);
  expect(w.wake).toBeGreaterThan(0.95);
  w.sleep();
  for (let i = 0; i < 120; i++) w.update(0.05, 6 + i * 0.05);
  expect(w.wake).toBeLessThan(0.05);
});

test('asleep it lies curled and breathes; awake its head is up and turns', () => {
  const s = [0, 1, 2, 3].map(t => restPose(0, t)), a = [0, 3, 6, 9].map(t => restPose(1, t));
  expect(s[0].lie).toBe(1);
  expect(a[0].lie).toBe(0);
  expect(Math.max(...s.map(p => p.breathe)) - Math.min(...s.map(p => p.breathe))).toBeGreaterThan(0.02);
  expect(a[0].neckLift).toBeGreaterThan(s[0].neckLift + 0.5);
  expect(Math.max(...a.map(p => p.headYaw)) - Math.min(...a.map(p => p.headYaw))).toBeGreaterThan(0.3);
  expect(s[0].wingFold).toBe(1);
  expect(a[0].wingFold).toBe(1);
});

test('the tail wave travels from the base to the tip', () => {
  // a later joint repeats what an earlier joint did a moment before
  const t = 4.2, lag = 16 * 0.025;
  expect(restPose(1, t).tailWave(20)).toBeCloseTo(restPose(1, t - lag).tailWave(4), 5);
  expect(Math.abs(restPose(1, t).tailWave(20) - restPose(1, t).tailWave(4))).toBeGreaterThan(1e-3);
});

test('it rests on the neighbour island in every chapter, on top of it', () => {
  const parent = new THREE.Group(), perch = new THREE.Vector3(-17, 2, -11);
  const w = createWyvern(parent, { perch });
  for (const id of ['tumbuh', 'dingin', 'tumbang', 'rumah']) {
    w.apply(stateAt(id, 0.5));
    w.update(0.016, 5);
    expect(w.group.visible).toBe(true);
    expect(Math.hypot(w.group.position.x - perch.x, w.group.position.z - perch.z)).toBeLessThan(0.5);
    expect(w.group.position.y).toBeGreaterThan(perch.y);
  }
});

test('waking lifts the head well above where it slept', () => {
  const w = createWyvern(new THREE.Group(), { perch: new THREE.Vector3(0, 0, 0) });
  const headY = () => { w.group.updateMatrixWorld(true); return w.d.head.getWorldPosition(new THREE.Vector3()).y; };
  w.apply(stateAt('panas', 0.5)); for (let i = 0; i < 200; i++) w.update(0.05, i * 0.05);
  const asleep = headY();
  w.apply(stateAt('rumah', 0.6)); w.wakeUp(); for (let i = 0; i < 200; i++) w.update(0.05, 10 + i * 0.05);
  expect(headY()).toBeGreaterThan(asleep + 1.2);
});

test('snow settles on it in winter', () => {
  const w = createWyvern(new THREE.Group(), { perch: new THREE.Vector3(0, 0, 0) });
  w.apply(stateAt('panas', 0.5)); expect(w.snow.value).toBe(0);
  w.apply(stateAt('dingin', 0.6)); expect(w.snow.value).toBeGreaterThan(0.3);
});
