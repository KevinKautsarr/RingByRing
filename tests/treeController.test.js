import { createTreeController } from '../src/scene/treeController.js';
import palettes from '../src/core/data/palettes.json';
import { fakeAssets, getIn, snapshot } from './fakes.js';
import { stateAt } from './helpers.js';

test('growth scales trunk and staggers branch levels', () => {
  const a = fakeAssets();
  createTreeController(a).apply(stateAt('tumbuh', 0.3)); // growth 0.3
  expect(getIn(a, 'Trunk').scale.y).toBeCloseTo(0.335, 2);
  expect(getIn(a, 'Branch_1_00').scale.x).toBeGreaterThan(0);
  expect(getIn(a, 'Branch_2_00').scale.x).toBe(0);
});
test('blossoms only in spring', () => {
  const a = fakeAssets();
  const c = createTreeController(a);
  c.apply(stateAt('semi', 0.5));
  expect(getIn(a, 'Blossom_00').visible).toBe(true);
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
  c.apply(stateAt('gugur', 0.5));
  expect('#' + getIn(a, 'Leaves_00').material.color.getHexString()).toBe(palettes.chapters.gugur.accent.toLowerCase());
});
test('tree falls toward -X and hides in rumah', () => {
  const a = fakeAssets();
  const c = createTreeController(a);
  c.apply(stateAt('tumbang', 0.9));
  expect(a.tree.rotation.z).toBeCloseTo(88 * Math.PI / 180);
  c.apply(stateAt('rumah', 0.5));
  expect(a.tree.visible).toBe(false);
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
