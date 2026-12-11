import * as THREE from 'three';
import { createSeedCarrier } from '../src/scene/seedCarrier.js';
import { stateAt } from './helpers.js';
import { seedJourney } from '../src/core/seedJourney.js';

const bird = () => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.05)); m.name = 'Bird'; g.add(m); return g; };
const make = (reducedMotion = false) => {
  const island = new THREE.Group();
  const seed = new THREE.Group();
  const c = createSeedCarrier(island, bird(), seed, { reducedMotion });
  return { island, seed, c };
};
test('carrier bird appears only while crossing the intro', () => {
  const { c } = make();
  c.apply(stateAt('intro', 0.3));
  expect(c.bird.visible).toBe(true);
  expect(c.bird.position.x).toBeGreaterThan(0);
  c.apply(stateAt('biji', 0.5));
  expect(c.bird.visible).toBe(false);
});
test('a glint marks the small seed and a ripple shows where it lands', () => {
  const { c } = make();
  const s = stateAt('intro', 0.57);
  c.apply(s);
  expect(c.glint.visible).toBe(true);
  expect(c.glint.position.y).toBeCloseTo(seedJourney(s.chapter).seed.pos[1], 5);
  c.apply(stateAt('intro', 0.7));
  expect(c.ripple.visible).toBe(true);
  c.apply(stateAt('semi', 0.5));
  expect(c.glint.visible).toBe(false);
  expect(c.ripple.visible).toBe(false);
});
test('wings do not flap under reduced motion', () => {
  const { c } = make(true);
  c.apply(stateAt('intro', 0.3));
  const before = c.bird.rotation.z;
  c.update(1.234);
  expect(c.bird.rotation.z).toBe(before);
});
