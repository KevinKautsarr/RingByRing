import * as THREE from 'three';
import { createIslandFlora, floraLayout } from '../src/scene/islandFlora.js';
import { inCut } from '../src/core/islandShape.js';
import { stateAt } from './helpers.js';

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

test('the neighbour trees follow the seasons: blossom, green, gold, bare', () => {
  const f = createIslandFlora(new THREE.Group());
  const crown = () => f.materials.crown.color.getHexString();
  f.apply(stateAt('semi', 0.5));
  const spring = crown();
  f.apply(stateAt('panas', 0.5));
  const summer = crown();
  f.apply(stateAt('gugur', 0.5));
  const autumn = crown();
  expect(new Set([spring, summer, autumn]).size).toBe(3);
  expect(f.crowns.every(c => c.visible)).toBe(true);
  f.apply(stateAt('dingin', 0.5));
  expect(f.crowns.every(c => !c.visible)).toBe(true);
});
