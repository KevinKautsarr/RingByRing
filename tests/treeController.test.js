import { createTreeController } from '../src/scene/treeController.js';
import { leafColorFor, leafScaleFor } from '../src/core/treePose.js';
import { fakeAssets, getIn, snapshot } from './fakes.js';
import { stateAt } from './helpers.js';

test('growth scales trunk and staggers branch levels', () => {
  const a = fakeAssets();
  createTreeController(a).apply(stateAt('tumbuh', 0.2)); // growth 0.2
  expect(getIn(a, 'Trunk').scale.y).toBeCloseTo(0.24, 2);
  expect(getIn(a, 'Branch_1_00').scale.x).toBeGreaterThan(getIn(a, 'Branch_2_00').scale.x);
  expect(getIn(a, 'Branch_2_00').scale.x).toBeGreaterThan(0);
  expect(getIn(a, 'Branch_3_00').scale.x).toBe(0);
});
test('blossoms only in spring', () => {
  const a = fakeAssets();
  const c = createTreeController(a);
  c.apply(stateAt('semi', 0.5));
  expect(getIn(a, 'Blossom_00').visible).toBe(true);
  expect(getIn(a, 'Blossom_00').scale.x).toBeGreaterThan(0);
  c.apply(stateAt('panas', 0.5));
  expect(getIn(a, 'Blossom_00').visible).toBe(false);
});
test('leaf clusters vary in lightness and autumn mixes in the accent', () => {
  const a = fakeAssets();
  const c = createTreeController(a);
  c.apply(stateAt('panas', 0.5));
  const l0 = getIn(a, 'Leaves_00').material, l1 = getIn(a, 'Leaves_01').material;
  expect(l0).not.toBe(l1);
  expect(l0.color.getHexString()).not.toBe(l1.color.getHexString());
  const s = stateAt('gugur', 0.3);
  c.apply(s);
  expect('#' + getIn(a, 'Leaves_00').material.color.getHexString()).toBe(leafColorFor(0, s));
  expect(getIn(a, 'Leaves_01').scale.x).toBeCloseTo(leafScaleFor(1, s), 5);
});
test('tree falls toward -X and hides in rumah', () => {
  const a = fakeAssets();
  const c = createTreeController(a);
  c.apply(stateAt('tumbang', 0.9));
  expect(a.tree.rotation.z).toBeCloseTo(88 * Math.PI / 180);
  c.apply(stateAt('rumah', 0.05));
  expect(a.tree.visible).toBe(true);
  const bark = getIn(a, 'Trunk').material;
  expect(bark.transparent).toBe(true);
  expect(bark.opacity).toBeGreaterThan(0);
  expect(bark.opacity).toBeLessThan(1);
  c.apply(stateAt('rumah', 0.5));
  expect(a.tree.visible).toBe(false);
  c.apply(stateAt('semi', 0.5));
  expect(getIn(a, 'Trunk').material.opacity).toBe(1);
});
test('seed splits during tunas and sprout grows', () => {
  const a = fakeAssets();
  const c = createTreeController(a);
  c.apply(stateAt('biji', 0.5));
  expect(a.seed.visible).toBe(true);
  expect(a.sprout.visible).toBe(false);
  c.apply(stateAt('tunas', 0.6));
  expect(getIn(a, 'Seed_R').position.x).toBeGreaterThan(getIn(a, 'Seed_L').position.x);
  expect(a.sprout.visible).toBe(true);
  expect(a.sprout.scale.x).toBeCloseTo(0.6, 5);
  c.apply(stateAt('semi', 0.5));
  expect(a.sprout.visible).toBe(false);
});
test('snow whitens the terrain', () => {
  const a = fakeAssets();
  createTreeController(a).apply(stateAt('dingin', 0.5));
  expect(getIn(a, 'Terrain').material.color.getHexString()).toBe('f7f9fb');
});
test('apply is history-independent', () => {
  const a = fakeAssets(), b = fakeAssets();
  createTreeController(a).apply(stateAt('tumbang', 0.9));
  const cb = createTreeController(b);
  cb.apply(stateAt('tumbang', 0.9));
  cb.apply(stateAt('biji', 0.5));
  cb.apply(stateAt('tumbang', 0.9));
  expect(snapshot(b)).toEqual(snapshot(a));
});
test('the seed follows the bird, falls, and sinks into the soil', () => {
  const a = fakeAssets();
  const c = createTreeController(a);
  c.apply(stateAt('intro', 0.3));
  expect(a.seed.position.y).toBeGreaterThan(1);
  c.apply(stateAt('biji', 0.6));
  expect(a.seed.position.toArray()).toEqual([0, -0.5, 0]);
});
