import * as THREE from 'three';
import { clumpGeometry, seedHeadGeometry, rockGeometry } from '../src/scene/grassClumps.js';
import { createIslandFlora, floraLayout } from '../src/scene/islandFlora.js';
import { inCut } from '../src/core/islandShape.js';
import { stateAt } from './helpers.js';

const deg = p => ((Math.atan2(p.z, p.x) * 180) / Math.PI + 360) % 360;

test('a grass clump is a fan of long, tapering, arching blades, dark at the base and light at the tips', () => {
  const g = clumpGeometry(3);
  const p = g.attributes.position, c = g.attributes.color;
  expect(p.count).toBeGreaterThan(300); // ~20+ blades of several segments
  let maxY = 0, maxR = 0;
  for (let i = 0; i < p.count; i++) { maxY = Math.max(maxY, p.getY(i)); maxR = Math.max(maxR, Math.hypot(p.getX(i), p.getZ(i))); }
  expect(maxY).toBeGreaterThan(0.4);
  expect(maxR).toBeGreaterThan(0.18); // outer blades lean out
  let lowL = 0, nl = 0, highL = 0, nh = 0;
  for (let i = 0; i < p.count; i++) {
    const l = c.getX(i) + c.getY(i) + c.getZ(i);
    if (p.getY(i) < 0.05) { lowL += l; nl++; }
    if (p.getY(i) > maxY * 0.7) { highL += l; nh++; }
  }
  expect(highL / nh).toBeGreaterThan(lowL / nl + 0.3);
});

test('seed heads are thin stalks topped with grains; rocks are lumpy, not plain icosahedra', () => {
  const s = seedHeadGeometry(1);
  s.computeBoundingBox();
  expect(s.boundingBox.max.y).toBeGreaterThan(0.5);
  const r = rockGeometry(2);
  expect(r.attributes.position.count).toBeGreaterThan(60);
  const radii = [];
  for (let i = 0; i < r.attributes.position.count; i++) radii.push(new THREE.Vector3().fromBufferAttribute(r.attributes.position, i).length());
  expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(0.15);
});

test('clumps gather at the feet of the boulders and stay clear of the cut and the fallen log', () => {
  const { clumps, boulders, rocks } = floraLayout();
  expect(clumps.length).toBeGreaterThanOrEqual(30);
  expect(rocks.length).toBeGreaterThan(boulders.length * 2); // each boulder has smaller stones around it
  for (const p of clumps) {
    expect(inCut(deg(p))).toBe(false);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(1.3);
    expect(Math.hypot(p.x, p.z)).toBeLessThan(3.95);
    if (p.x < 0) expect(Math.abs(p.z)).toBeGreaterThan(0.85);
  }
  const atRock = clumps.filter(p => boulders.some(b => Math.hypot(p.x - b.x, p.z - b.z) < 0.75));
  expect(atRock.length).toBeGreaterThanOrEqual(clumps.length * 0.4);
});

test('clumps are fresh green in spring, seed in summer, turn straw-gold in autumn and bow under snow', () => {
  const f = createIslandFlora(new THREE.Group());
  const m = f.materials;
  f.apply(stateAt('semi', 0.5));
  expect(f.seedHeads.visible).toBe(false);
  const spring = m.clump.color.clone();
  expect(spring.g).toBeGreaterThan(spring.r * 1.3);
  f.apply(stateAt('panas', 0.5));
  expect(f.seedHeads.visible).toBe(true);
  f.apply(stateAt('gugur', 0.5));
  expect(f.seedHeads.visible).toBe(true);
  expect(m.clump.color.r).toBeGreaterThan(m.clump.color.g * 0.9);
  f.apply(stateAt('dingin', 0.5));
  expect(f.seedHeads.visible).toBe(false);
  const e = new THREE.Matrix4(); f.clumps.getMatrixAt(0, e);
  const winterH = new THREE.Vector3().setFromMatrixColumn(e, 1).length();
  f.apply(stateAt('panas', 0.5)); f.clumps.getMatrixAt(0, e);
  expect(winterH).toBeLessThan(new THREE.Vector3().setFromMatrixColumn(e, 1).length() * 0.8);
});

test('a bush is a mound of leafy lumps, wider than tall, sitting flat on the ground', async () => {
  const { bushGeometry } = await import('../src/scene/grassClumps.js');
  const g = bushGeometry(1);
  g.computeBoundingBox();
  const b = g.boundingBox;
  expect(g.attributes.position.count).toBeGreaterThan(300);
  expect(b.max.x - b.min.x).toBeGreaterThan(b.max.y - b.min.y);
  expect(b.min.y).toBeGreaterThan(-0.05);
});

test('tropical plants come in distinct shapes: broad leaves, leafy sprigs, palm fronds and sword leaves', async () => {
  const m = await import('../src/scene/grassClumps.js');
  const size = g => { g.computeBoundingBox(); const b = g.boundingBox; return { w: Math.max(b.max.x - b.min.x, b.max.z - b.min.z), h: b.max.y - b.min.y }; };
  const broad = size(m.broadleafGeometry(1)), sprig = size(m.sprigGeometry(1)), palm = size(m.palmGeometry(1)), sword = size(m.swordGeometry(1));
  expect(broad.w).toBeGreaterThan(broad.h); // wide leaves spread out low
  expect(sprig.h).toBeGreaterThan(sprig.w * 1.5); // an upright stem
  expect(palm.h).toBeGreaterThan(0.4);
  expect(sword.h).toBeGreaterThan(0.4);
});

test('the island mixes plant kinds instead of carpeting it with one grass', () => {
  const { plants } = floraLayout();
  const kinds = new Set(plants.map(p => p.kind));
  expect([...kinds].sort()).toEqual(['broadleaf', 'palm', 'sprig', 'sword']);
  for (const k of kinds) expect(plants.filter(p => p.kind === k).length).toBeGreaterThanOrEqual(6);
  for (const p of plants) {
    expect(inCut(deg(p))).toBe(false);
    if (p.x < 0) expect(Math.abs(p.z)).toBeGreaterThan(0.85);
  }
  const f = createIslandFlora(new THREE.Group());
  expect(Object.keys(f.plants).sort()).toEqual(['broadleaf', 'palm', 'sprig', 'sword']);
});
