import * as THREE from 'three';
import { createDragon, dragonGenome, flightPath, wingStroke } from '../src/scene/dragon.js';
import { stateAt } from './helpers.js';

const make = (seed = 7) => createDragon(new THREE.Group(), { seed });

test('one skinned, faceted body bound to a real skeleton: every vertex weighted to at most four bones, summing to one', () => {
  const d = make();
  const { mesh } = d;
  expect(mesh.isSkinnedMesh).toBe(true);
  expect(mesh.skeleton.bones.length).toBeGreaterThanOrEqual(60);
  expect(mesh.skeleton.bones.length).toBeLessThanOrEqual(110);
  const w = mesh.geometry.attributes.skinWeight, idx = mesh.geometry.attributes.skinIndex;
  const nb = mesh.skeleton.bones.length;
  let badSum = 0, badIdx = 0;
  for (let i = 0; i < w.count; i++) {
    const s = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
    if (Math.abs(s - 1) > 1e-4) badSum++;
    if (Math.max(idx.getX(i), idx.getY(i), idx.getZ(i), idx.getW(i)) >= nb) badIdx++;
  }
  expect(badSum).toBe(0);
  expect(badIdx).toBe(0);
  const tris = mesh.geometry.attributes.position.count / 3;
  expect(tris).toBeGreaterThan(6000);
  expect(tris).toBeLessThan(15000);
  // low-poly: flat-shaded, coloured per facet; a separate translucent, two-sided wing membrane
  const [hide, membrane] = mesh.material;
  expect(hide.flatShading).toBe(true);
  expect(hide.vertexColors).toBe(true);
  expect(membrane.side).toBe(THREE.DoubleSide);
  expect(membrane.transparent).toBe(true);
});

test('a classic Western dragon: four legs, two bat wings of several fingers, long neck and tail, horns', () => {
  const d = make();
  const names = d.mesh.skeleton.bones.map(b => b.name);
  for (const leg of ['legFL', 'legFR', 'legHL', 'legHR']) expect(names.filter(n => n.startsWith(leg)).length).toBeGreaterThanOrEqual(4);
  for (const side of ['L', 'R']) {
    const fingers = new Set(names.filter(n => n.startsWith(`wing${side}_finger`)).map(n => n.split('_')[1]));
    expect(fingers.size).toBeGreaterThanOrEqual(3);
  }
  expect(names.filter(n => n.startsWith('neck')).length).toBeGreaterThanOrEqual(7);
  expect(names.filter(n => n.startsWith('tail')).length).toBeGreaterThanOrEqual(12);
  expect(d.genome.horns).toBeGreaterThanOrEqual(2);
  // about 12 nose to tail and 18 across the wings (before the scene scale)
  const box = new THREE.Box3().setFromBufferAttribute(d.mesh.geometry.attributes.position);
  const size = box.getSize(new THREE.Vector3());
  expect(size.z).toBeGreaterThan(10);
  expect(size.z).toBeLessThan(14.5);
  expect(size.x).toBeGreaterThan(15);
  expect(size.x).toBeLessThan(21);
});

test('the seed makes a different, still plausible dragon', () => {
  const a = dragonGenome(1), b = dragonGenome(99);
  expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  expect(JSON.stringify(dragonGenome(1))).toBe(JSON.stringify(a));
  for (const g of [a, b]) {
    expect(g.wingspan).toBeGreaterThan(15);
    expect(g.neck + g.torso + g.tail + g.head).toBeGreaterThan(10);
  }
});

test('the wings beat heavily: a quick, wide downstroke, a slower folded upstroke, under 1 Hz', () => {
  let down = 0, foldDown = 0, foldUp = 0, n = 0, nd = 0;
  for (let i = 0; i < 400; i++) {
    const p = i / 400;
    const a = wingStroke(p), b = wingStroke(p + 0.0025);
    if (b.lift < a.lift) { down++; foldDown += a.fold; nd++; } else { foldUp += a.fold; }
    n++;
  }
  expect(down / n).toBeLessThan(0.48);
  expect(foldUp / (n - nd)).toBeGreaterThan(foldDown / nd + 0.15);
  expect(dragonGenome(7).flapHz).toBeLessThan(1);
});

test('its flight path roams the world: around the island, never through it, high and low', () => {
  const g = dragonGenome(7);
  const p = new THREE.Vector3();
  let minR = Infinity, maxR = 0, minY = Infinity, maxY = -Infinity;
  for (let t = 0; t < 900; t += 0.5) {
    flightPath(g, t, p);
    const r = Math.hypot(p.x, p.z);
    minR = Math.min(minR, r); maxR = Math.max(maxR, r);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  expect(minR).toBeGreaterThan(28);
  expect(maxR).toBeGreaterThan(90);
  expect(minY).toBeGreaterThan(-28);
  expect(maxY).toBeLessThan(18);
  expect(maxY - minY).toBeGreaterThan(15);
});

test('it flies forward along the path, banks into turns and moves its wings', () => {
  const d = make();
  d.apply(stateAt('panas', 0.5));
  d.update(1 / 60, 10);
  const a = d.group.position.clone();
  const wing = d.mesh.skeleton.bones.find(b => b.name === 'wingL_humerus');
  const r0 = wing.quaternion.clone();
  for (let k = 1; k <= 60; k++) d.update(1 / 60, 10 + k / 60);
  const b = d.group.position.clone();
  expect(a.distanceTo(b)).toBeGreaterThan(2);
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(d.group.quaternion);
  expect(fwd.dot(b.clone().sub(a).normalize())).toBeGreaterThan(0.8);
  expect(wing.quaternion.angleTo(r0)).toBeGreaterThan(0.01);
});

test('it appears in the bright seasons and stays away underground, in the storm and in winter', () => {
  const d = make();
  for (const id of ['semi', 'panas', 'gugur', 'rumah']) {
    d.apply(stateAt(id, 0.5));
    for (let k = 0; k < 200; k++) d.update(1 / 30, k / 30);
    expect(d.group.visible).toBe(true);
  }
  for (const id of ['biji', 'tumbang', 'dingin']) {
    d.apply(stateAt(id, 0.5));
    for (let k = 0; k < 200; k++) d.update(1 / 30, k / 30);
    expect(d.group.visible).toBe(false);
  }
});

test('with reduced motion it only glides: the wings hold still instead of beating', () => {
  const d = createDragon(new THREE.Group(), { seed: 7, reducedMotion: true });
  d.apply(stateAt('panas', 0.5));
  for (let k = 0; k < 300; k++) d.update(1 / 30, k / 30);
  const wing = d.mesh.skeleton.bones.find(b => b.name === 'wingL_humerus');
  const q0 = wing.quaternion.clone();
  let most = 0;
  for (let k = 0; k < 60; k++) {
    d.update(1 / 30, 10 + k / 30);
    most = Math.max(most, wing.quaternion.angleTo(q0));
  }
  expect(most).toBeLessThan(0.12);
});
