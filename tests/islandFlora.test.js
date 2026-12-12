import * as THREE from 'three';
import { createIslandFlora, floraLayout } from '../src/scene/islandFlora.js';
import { inCut } from '../src/core/islandShape.js';
import { stateAt } from './helpers.js';
import { leafColorFor } from '../src/core/treePose.js';

const deg = p => ((Math.atan2(p.z, p.x) * 180) / Math.PI + 360) % 360;

test('ferns, boulders and the two neighbour trees stay clear of the cut, the trunk and the fallen log', () => {
  const { ferns, boulders, trees } = floraLayout();
  expect(ferns.length).toBeGreaterThanOrEqual(30);
  expect(boulders.length).toBeGreaterThanOrEqual(6);
  expect(trees.length).toBe(2);
  for (const p of [...ferns, ...boulders, ...trees]) {
    expect(inCut(deg(p))).toBe(false);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(1.3);
    expect(Math.hypot(p.x, p.z)).toBeLessThan(3.95);
    if (p.x < 0) expect(Math.abs(p.z)).toBeGreaterThan(0.85); // batang tumbang berbaring di z ≈ 0
  }
  for (const t of trees) expect(t.z).toBeLessThan(0); // di belakang, tidak menghalangi pohon utama
});

test('the neighbour trees only appear in spring, growing up from the ground', () => {
  const f = createIslandFlora(new THREE.Group());
  for (const [id, l] of [['intro', 0.5], ['tunas', 0.5], ['tumbuh', 0.9]]) {
    f.apply(stateAt(id, l));
    expect(f.trees.every(t => !t.visible)).toBe(true);
  }
  f.apply(stateAt('semi', 0.3));
  const mid = f.trees.map(t => t.scale.y);
  f.apply(stateAt('semi', 0.95));
  const full = f.trees.map(t => t.scale.y);
  mid.forEach((h, k) => { expect(h).toBeGreaterThan(0); expect(h).toBeLessThan(full[k] * 0.8); });
  f.apply(stateAt('panas', 0.5));
  expect(f.trees.map(t => t.scale.y)).toEqual(full);
});

test('their leaves match the main tree in spring and summer, turn gold in autumn, and are gone in winter', () => {
  const f = createIslandFlora(new THREE.Group());
  for (const [id, l] of [['semi', 0.9], ['panas', 0.5]]) {
    const s = stateAt(id, l);
    f.apply(s);
    f.crownMaterials.forEach((m, i) => expect('#' + m.color.getHexString()).toBe(leafColorFor(i, s).toLowerCase()));
  }
  f.apply(stateAt('gugur', 0.5));
  expect(f.crowns.every(c => c.visible)).toBe(true);
  expect(f.crownMaterials[0].color.r).toBeGreaterThan(f.crownMaterials[0].color.b * 2);
  f.apply(stateAt('dingin', 0.5));
  expect(f.crowns.every(c => !c.visible)).toBe(true);
});
