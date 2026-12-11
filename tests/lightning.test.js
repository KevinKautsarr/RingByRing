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
test('an ember glows where the bolt hit, riding the falling tree, then dies out', () => {
  const { tree, bolt } = make();
  expect(bolt.ember.parent).toBe(tree);
  bolt.apply(stateAt('tumbang', 0.5));
  expect(bolt.ember.visible).toBe(true);
  bolt.apply(stateAt('tumbang', 0.95));
  expect(bolt.ember.visible).toBe(false);
  bolt.apply(stateAt('tumbang', 0.2));
  expect(bolt.ember.visible).toBe(false);
});
