import * as THREE from 'three';
import { createLightningBolt } from '../src/scene/lightningBolt.js';
import { stateAt } from './helpers.js';

const make = () => {
  const tree = new THREE.Group();
  const bolt = createLightningBolt(new THREE.Scene(), tree);
  return { tree, bolt };
};
test('bolt shows only around the strike', () => {
  const { bolt } = make();
  bolt.apply(stateAt('tumbang', 0.3));
  expect(bolt.mesh.visible).toBe(false);
  bolt.apply(stateAt('tumbang', 0.36));
  expect(bolt.mesh.visible).toBe(true);
  expect(bolt.light.intensity).toBeGreaterThan(0);
  bolt.apply(stateAt('panas', 0.5));
  expect(bolt.mesh.visible).toBe(false);
  expect(bolt.light.intensity).toBe(0);
});
test('the bolt strikes the trunk low down, exactly where it snaps, not the crown', () => {
  const { bolt } = make();
  expect(bolt.impact.y).toBeLessThan(0.8);
  expect(Math.hypot(bolt.impact.x, bolt.impact.z)).toBeLessThan(0.6);
  bolt.mesh.updateMatrixWorld(true);
  let lowest = Infinity;
  bolt.mesh.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    lowest = Math.min(lowest, o.geometry.boundingBox.min.y);
  });
  expect(Math.abs(lowest - bolt.impact.y)).toBeLessThan(0.2);
});
test('sparks burst from the impact, then a charred, splintered stump stays as the tree falls', () => {
  const { tree, bolt } = make();
  bolt.apply(stateAt('tumbang', 0.3));
  expect(bolt.stump.visible).toBe(false);
  expect(bolt.sparks.visible).toBe(false);
  bolt.apply(stateAt('tumbang', 0.38));
  expect(bolt.sparks.visible).toBe(true);
  bolt.apply(stateAt('tumbang', 0.6));
  expect(bolt.stump.visible).toBe(true);
  expect(bolt.ember.visible).toBe(true);
  expect(bolt.ember.parent).not.toBe(tree); // stays on the stump, at the break
  expect(bolt.ember.position.distanceTo(bolt.impact)).toBeLessThan(0.15);
  bolt.apply(stateAt('tumbang', 0.95));
  expect(bolt.ember.visible).toBe(false);
  expect(bolt.stump.visible).toBe(true);
});

test('the number of lit lights never changes, so the storm does not force every shader to recompile', () => {
  const scene = new THREE.Scene();
  const bolt = createLightningBolt(scene, new THREE.Group());
  const counted = () => {
    let n = 0;
    scene.traverseVisible(o => { if (o.isLight) n++; });
    return n;
  };
  const counts = new Set();
  for (const id of ['panas', 'tumbang', 'rumah']) {
    for (let l = 0; l <= 1; l += 0.02) { bolt.apply(stateAt(id, l)); counts.add(counted()); }
  }
  expect([...counts]).toHaveLength(1);
});
