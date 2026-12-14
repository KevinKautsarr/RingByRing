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

const wingUp = c => c.bird.userData.wings[0].shoulder.rotation.x;
const tipOf = c => c.bird.userData.beakTip.getWorldPosition(new THREE.Vector3());

test('the carrier is a real little bird: head with eyes and beak, body, fanned tail, two jointed wings, tucked feet', () => {
  const { c } = make();
  const u = c.bird.userData;
  for (const k of ['body', 'head', 'beak', 'tail', 'beakTip']) expect(u[k]).toBeTruthy();
  expect(u.eyes.length).toBe(2);
  expect(u.feet.length).toBe(2);
  expect(u.wings.length).toBe(2);
  u.wings.forEach(w => { expect(w.shoulder).toBeTruthy(); expect(w.tip).toBeTruthy(); });
});

test('it flaps hard while climbing away and glides with wings held out on the swoop down', () => {
  const range = l => {
    const { c } = make();
    c.apply(stateAt('intro', l));
    const a = [];
    for (let t = 0; t < 2; t += 0.02) { c.update(t); a.push(wingUp(c)); }
    return Math.max(...a) - Math.min(...a);
  };
  expect(range(0.8)).toBeGreaterThan(0.9); // climbing: full wingbeats
  expect(range(0.3)).toBeLessThan(0.3); // swooping: gliding
});

test('the downstroke is quicker than the upstroke, and the outer wing folds on the way up', () => {
  const { c } = make();
  c.apply(stateAt('intro', 0.8));
  let down = 0, up = 0, foldUp = 0, foldDown = 0, prev;
  for (let t = 0; t < 3; t += 0.005) {
    c.update(t);
    const w = c.bird.userData.wings[0];
    const a = -w.shoulder.rotation.x; // + = wing raised
    if (prev !== undefined) {
      const fold = Math.abs(w.tip.rotation.y);
      if (a < prev) { down++; foldDown += fold; } else { up++; foldUp += fold; }
    }
    prev = a;
  }
  expect(down).toBeLessThan(up);
  expect(foldUp / up).toBeGreaterThan(foldDown / down);
});

test('the seed stays held at the tip of the beak through every wingbeat', () => {
  const { c, seed } = make();
  c.apply(stateAt('intro', 0.3));
  for (let t = 0; t < 1; t += 0.07) {
    c.update(t);
    expect(seed.position.distanceTo(tipOf(c))).toBeLessThan(0.01);
  }
});
