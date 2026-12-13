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

test('bigger than the red dragon: about 14 across the wings and 9 from nose to tail', () => {
  const w = createWyvern(new THREE.Group());
  w.mesh.geometry.computeBoundingBox();
  const b = w.mesh.geometry.boundingBox, s = g.scale;
  expect((b.max.x - b.min.x) * s).toBeGreaterThan(12.5);
  expect((b.max.x - b.min.x) * s).toBeLessThan(15.5);
  expect((b.max.z - b.min.z) * s).toBeGreaterThan(8);
  expect((b.max.z - b.min.z) * s).toBeLessThan(10.5);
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
