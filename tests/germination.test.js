import * as THREE from 'three';
import { germinationPose } from '../src/core/germination.js';
import { createGermination } from '../src/scene/germination.js';
import { stateAt } from './helpers.js';

const pose = (id, l) => germinationPose(stateAt(id, l).chapter);

test('the seed swells as it drinks the rain', () => {
  expect(pose('biji', 0.1).swell).toBeCloseTo(1, 2);
  expect(pose('biji', 1).swell).toBeGreaterThan(1.15);
});

test('the root comes out first, then the shoot', () => {
  const p = pose('tunas', 0.18);
  expect(p.radicle).toBeGreaterThan(0.05);
  expect(p.shoot).toBe(0);
  expect(pose('tunas', 0.6).shoot).toBeGreaterThan(0.3);
});

test('stages only move forward through the chapter', () => {
  let prev = pose('tunas', 0);
  for (let l = 0.02; l <= 1; l += 0.02) {
    const p = pose('tunas', l);
    for (const k of ['crack', 'radicle', 'shoot', 'cotOpen', 'leaves', 'laterals']) expect(p[k]).toBeGreaterThanOrEqual(prev[k] - 1e-9);
    prev = p;
  }
});

test('the shoot pushes up hooked and straightens only after it breaks the surface', () => {
  const g = createGermination(fakeAssets());
  for (let l = 0.25; l <= 1; l += 0.05) {
    const s = stateAt('tunas', l);
    g.apply(s);
    const p = germinationPose(s.chapter);
    if (g.tip.y < -0.02) expect(p.hook).toBeGreaterThan(2.5);
  }
  g.apply(stateAt('tunas', 1));
  expect(g.tip.y).toBeGreaterThan(0.25);
  expect(germinationPose(stateAt('tunas', 1).chapter).hook).toBeLessThan(0.1);
});

test('cotyledons open and leaves unfold only above ground', () => {
  for (let l = 0; l <= 1; l += 0.05) {
    const p = pose('tunas', l);
    if (p.cotOpen > 0) expect(p.shoot).toBeGreaterThan(0.6);
    if (p.leaves > 0) expect(p.cotOpen).toBeGreaterThan(0.5);
  }
});

test('roots and shoot stay in front of the cut-away soil walls so they are visible', () => {
  const g = createGermination(fakeAssets());
  g.apply(stateAt('tunas', 1));
  for (const p of [...g.rootPoints, ...g.shootPoints]) expect(p.z).toBeGreaterThanOrEqual(Math.abs(p.x) + 0.01);
});

test('the empty seed coat stays behind underground; the sprout stays until the tree takes over', () => {
  const a = fakeAssets();
  const g = createGermination(a);
  g.apply(stateAt('tunas', 0.9));
  expect(a.seed.visible).toBe(true);
  expect(a.sprout.visible).toBe(true);
  expect(a.sprout.scale.x).toBe(1);
  g.apply(stateAt('panas', 0.5));
  expect(a.sprout.visible).toBe(false);
});

test('apply is history-independent', () => {
  const a = fakeAssets(), b = fakeAssets();
  const ga = createGermination(a), gb = createGermination(b);
  ga.apply(stateAt('tunas', 0.7));
  gb.apply(stateAt('tunas', 0.2));
  gb.apply(stateAt('tunas', 0.7));
  expect(gb.tip.toArray()).toEqual(ga.tip.toArray());
});

test('the young tree grows out of the sprout itself, not beside it', () => {
  const a = fakeAssets({ tree: true });
  const g = createGermination(a);
  g.apply(stateAt('tunas', 1));
  const ground = g.groundPoint.clone();
  const sproutHeight = g.tip.y;
  g.apply(stateAt('tumbuh', 0.01));
  expect(Math.hypot(a.tree.position.x - ground.x, a.tree.position.z - ground.z)).toBeLessThan(0.01);
  const trunk = a.tree.getObjectByName('Trunk');
  expect(trunk.scale.y * 4.5).toBeCloseTo(sproutHeight, 1); // batang muda setinggi tunas
  expect(trunk.scale.x * 0.5).toBeLessThan(0.02); // dan sekurus tunas
  g.apply(stateAt('tumbuh', 0.6));
  expect(a.tree.position.length()).toBeLessThan(1e-6);
  expect(trunk.scale.x).toBeCloseTo(trunk.scale.y, 5);
});

test('the young stem starts green and turns to bark as it grows', () => {
  const a = fakeAssets({ tree: true });
  const g = createGermination(a);
  const bark = a.tree.getObjectByName('Trunk').material;
  const base = bark.color.clone();
  g.apply(stateAt('tumbuh', 0.02));
  expect(bark.color.g).toBeGreaterThan(bark.color.r);
  g.apply(stateAt('panas', 0.5));
  expect(bark.color.equals(base)).toBe(true);
});

test('cotyledons wither and the sprout leaves once the soil has closed', () => {
  const a = fakeAssets({ tree: true });
  const g = createGermination(a);
  g.apply(stateAt('tumbuh', 0.05));
  expect(a.sprout.visible).toBe(true);
  g.apply(stateAt('tumbuh', 0.7));
  expect(a.sprout.visible).toBe(false);
  expect(a.seed.visible).toBe(false);
});

function fakeAssets({ tree = false } = {}) {
  const mesh = name => Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()), { name });
  const seed = new THREE.Group();
  seed.add(mesh('Seed_L'), mesh('Seed_R'));
  seed.position.set(0, -0.5, 0);
  const sprout = new THREE.Group();
  sprout.add(mesh('Sprout_Stem'));
  const out = { seed, sprout, motion: { reducedMotion: false } };
  if (tree) {
    out.tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(1, 4.5, 1).translate(0, 2.25, 0), new THREE.MeshStandardMaterial({ color: '#4A2E1E' }));
    trunk.name = 'Trunk';
    out.tree.add(trunk);
  }
  return out;
}
