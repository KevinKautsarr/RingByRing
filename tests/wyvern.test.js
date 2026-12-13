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

test('charcoal above, ember glow on the spines and under the wings', () => {
  const w = createWyvern(new THREE.Group());
  const { position: P, color: C, glow: G } = w.mesh.geometry.attributes;
  let topLum = 0, topN = 0, glowN = 0;
  for (let i = 0; i < P.count; i++) {
    if (G.getX(i) > 0.5) glowN++;
    else if (P.getY(i) > 0.3 && Math.abs(P.getX(i)) < 0.4) { topLum += 0.2126 * C.getX(i) + 0.7152 * C.getY(i) + 0.0722 * C.getZ(i); topN++; }
  }
  expect(topLum / topN).toBeLessThan(0.08);
  expect(glowN).toBeGreaterThan(P.count * 0.05);
});

test('two rows of back spines run from the neck to the tail tip, shrinking toward the tail', () => {
  expect(d.spines.rows).toBe(2);
  expect(d.spines.count).toBeGreaterThanOrEqual(2 * 30);
  expect(d.feats.firstSpine).toBeGreaterThan(d.feats.lastSpine * 2);
});

// ---- tidur sepanjang cerita, bangun di bab terakhir, beristirahat di pulau tetangga
import { wakeOf, restPose } from '../src/core/wyvernRest.js';
import { stateAt } from './helpers.js';

test('it sleeps through the story and wakes early in the last chapter', () => {
  expect(wakeOf(stateAt('semi', 0.5))).toBe(0);
  expect(wakeOf(stateAt('dingin', 0.5))).toBe(0);
  expect(wakeOf(stateAt('rumah', 0.05))).toBe(0);
  expect(wakeOf(stateAt('rumah', 0.2))).toBeGreaterThan(0.2);
  expect(wakeOf(stateAt('rumah', 0.2))).toBeLessThan(0.8);
  expect(wakeOf(stateAt('rumah', 0.3))).toBe(1);
  expect(wakeOf(stateAt('rumah', 0.9))).toBe(1);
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
  w.apply(stateAt('rumah', 0.6)); for (let i = 0; i < 200; i++) w.update(0.05, 10 + i * 0.05);
  expect(headY()).toBeGreaterThan(asleep + 1.2);
});

test('snow settles on it in winter', () => {
  const w = createWyvern(new THREE.Group(), { perch: new THREE.Vector3(0, 0, 0) });
  w.apply(stateAt('panas', 0.5)); expect(w.snow.value).toBe(0);
  w.apply(stateAt('dingin', 0.6)); expect(w.snow.value).toBeGreaterThan(0.3);
});
