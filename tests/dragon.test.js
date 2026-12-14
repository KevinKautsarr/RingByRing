import * as THREE from 'three';
import { createDragon, dragonGenome, flightPath, wingStroke, hatchlingGenome, companionPose } from '../src/scene/dragon.js';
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

// ---- anak naga: generasi berikutnya, hanya di bab terakhir
const makePair = () => {
  const world = new THREE.Group();
  const parent = createDragon(world, { seed: 7 });
  const baby = createDragon(world, { genome: hatchlingGenome(3), shownIn: ['rumah'], follow: parent });
  parent.watch(baby);
  return { parent, baby };
};
const runBoth = ({ parent, baby }, id, from, frames) => {
  parent.apply(stateAt(id, 0.5)); baby.apply(stateAt(id, 0.5));
  for (let k = 0; k < frames; k++) { const t = from + k / 30; parent.update(1 / 30, t); baby.update(1 / 30, t); }
};

test('the hatchling is a young dragon: about a third of the size, a big head, short neck and tail, horn nubs, quicker wingbeats', () => {
  const a = dragonGenome(7), h = hatchlingGenome(3);
  const len = g => g.torso + g.neck + g.tail + g.head;
  expect(h.scale * h.wingspan).toBeGreaterThan(0.2 * a.scale * a.wingspan);
  expect(h.scale * h.wingspan).toBeLessThan(0.4 * a.scale * a.wingspan);
  expect(h.head / len(h)).toBeGreaterThan(a.head / len(a) * 1.3);
  expect(h.neck / h.torso).toBeLessThan(a.neck / a.torso);
  expect(h.tail / h.torso).toBeLessThan(a.tail / a.torso);
  expect(h.hornCurl).toBeLessThan(a.hornCurl);
  expect(h.plates).toBeLessThan(a.plates);
  expect(h.flapHz).toBeGreaterThan(1);
  expect(JSON.stringify(hatchlingGenome(3))).toBe(JSON.stringify(h));
});

test('the hatchling is green with magenta spines and mauve wings', () => {
  const pal = hatchlingGenome(3).palette;
  const hsl = hex => new THREE.Color(hex).getHSL({});
  for (const k of ['back', 'side', 'belly']) {
    const c = hsl(pal[k]);
    expect(c.h, k).toBeGreaterThan(0.15);
    expect(c.h, k).toBeLessThan(0.36);
  }
  for (const k of ['plate', 'membrane']) {
    const c = hsl(pal[k]);
    expect(c.h > 0.8 || c.h < 0.02, k).toBe(true);
  }
  // the colours reach the mesh
  const { baby } = makePair();
  const col = baby.mesh.geometry.attributes.color;
  let greens = 0;
  const c = new THREE.Color(), o = {};
  for (let i = 0; i < col.count; i += 3) { c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).getHSL(o); if (o.h > 0.15 && o.h < 0.36) greens++; }
  expect(greens / (col.count / 3)).toBeGreaterThan(0.4);
});

test('the hatchling only comes out in the last chapter, alongside its parent', () => {
  const pair = makePair();
  for (const id of ['tumbuh', 'semi', 'panas', 'gugur']) {
    runBoth(pair, id, 0, 200);
    expect(pair.parent.group.visible, id).toBe(true);
    expect(pair.baby.group.visible, id).toBe(false);
  }
  runBoth(pair, 'rumah', 10, 200);
  expect(pair.baby.group.visible).toBe(true);
  expect(pair.parent.group.visible).toBe(true);
});

test('it stays close to its parent, never far away and never inside it', () => {
  const pair = makePair();
  runBoth(pair, 'rumah', 0, 30);
  for (let k = 0; k < 120; k++) {
    runBoth(pair, 'rumah', 1 + k * 1.5, 3);
    const d = pair.baby.group.position.distanceTo(pair.parent.group.position);
    expect(d).toBeGreaterThan(5);
    expect(d).toBeLessThan(25);
  }
});

// ---- interaksi induk & anak
const localOf = (from, to) => new THREE.Vector3().subVectors(to.group.position, from.group.position)
  .applyQuaternion(from.group.quaternion.clone().invert());

test('it does not keep one place: right, left, below, above, behind and now and then darting ahead', () => {
  const pair = makePair();
  runBoth(pair, 'rumah', 0, 30);
  const seen = { left: 0, right: 0, below: 0, above: 0, behind: 0, ahead: 0 };
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 400; k++) {
    runBoth(pair, 'rumah', 1 + k * 0.5, 15);
    const rel = localOf(pair.parent, pair.baby);
    if (rel.x > 2.5) seen.left++;
    if (rel.x < -2.5) seen.right++;
    if (rel.y < -2.5) seen.below++;
    if (rel.y > 2) seen.above++;
    if (rel.z < -3) seen.behind++;
    if (rel.z > 3) seen.ahead++;
    lo = Math.min(lo, rel.y); hi = Math.max(hi, rel.y);
  }
  for (const [k, n] of Object.entries(seen)) expect(n, k).toBeGreaterThan(15);
  expect(seen.behind).toBeGreaterThan(seen.ahead); // mostly trailing, like a young animal
  expect(hi - lo).toBeGreaterThan(6);
});

test('moving from place to place it swings wide around its parent, never through it', () => {
  let closest = Infinity;
  for (let T = 0; T < 200; T += 0.05) {
    const c = companionPose(T, 0.7);
    closest = Math.min(closest, Math.hypot(c.x, c.y, c.z));
  }
  expect(closest).toBeGreaterThan(5);
});

test('falling behind, it beats its wings hard to catch up; once close it glides', () => {
  const pair = makePair();
  runBoth(pair, 'rumah', 0, 60);
  let catching = 0, nCatch = 0, easing = 0, nEase = 0;
  for (let k = 0; k < 2400; k++) {
    const t = 2 + k / 30;
    runBoth(pair, 'rumah', t, 1);
    const ph = pair.baby.genome.phases[0];
    const dz = (companionPose(t + 0.1, ph).z - companionPose(t - 0.1, ph).z) / 0.2;
    if (dz > 1) { catching += pair.baby.motion.flap; nCatch++; }
    if (dz < -1) { easing += pair.baby.motion.flap; nEase++; }
  }
  expect(nCatch).toBeGreaterThan(50);
  expect(nEase).toBeGreaterThan(50);
  expect(catching / nCatch).toBeGreaterThan(easing / nEase + 0.15);
});

test('the parent looks back at its young now and then, turning its head toward the side the hatchling is on', () => {
  const pair = makePair();
  runBoth(pair, 'rumah', 0, 30);
  let checks = 0, right = 0;
  for (let k = 0; k < 1800; k++) {
    runBoth(pair, 'rumah', 1 + k / 30, 1);
    const { look, watch } = pair.parent.motion;
    if (watch > 0.6 && Math.abs(look) > 0.2) {
      checks++;
      const rel = localOf(pair.parent, pair.baby);
      if (Math.sign(look) === Math.sign(rel.x)) right++;
    }
  }
  expect(checks).toBeGreaterThan(30);
  expect(right / checks).toBeGreaterThan(0.85);
});

test('the parent calls and the hatchling answers a moment later', () => {
  const pair = makePair();
  runBoth(pair, 'rumah', 0, 30);
  const calls = [], answers = [];
  let pOpen = false, bOpen = false;
  for (let k = 0; k < 1800; k++) {
    const t = 1 + k / 30;
    runBoth(pair, 'rumah', t, 1);
    const p = pair.parent.motion.jaw > 0.3, b = pair.baby.motion.jaw > 0.3;
    if (p && !pOpen) calls.push(t);
    if (b && !bOpen) answers.push(t);
    pOpen = p; bOpen = b;
  }
  expect(calls.length).toBeGreaterThanOrEqual(3);
  for (const c of calls) {
    const reply = answers.find(a => a > c);
    expect(reply, `call at ${c.toFixed(1)}`).toBeDefined();
    expect(reply - c).toBeGreaterThan(0.3);
    expect(reply - c).toBeLessThan(1.5);
  }
});

// ---- detail kepala & leher
test('a detailed head and neck: a crown of quills, spiky cheeks along the jaw, brow spikes and a spiny mane', () => {
  const f = make().features;
  expect(f.crown).toBeGreaterThanOrEqual(14);
  expect(f.cheek).toBeGreaterThanOrEqual(10);
  expect(f.brow).toBeGreaterThanOrEqual(4);
  expect(f.mane).toBeGreaterThanOrEqual(16);
});

test('the crown flares out around the skull, and the front cheek spines move with the jaw', () => {
  const d = make();
  const names = d.mesh.skeleton.bones.map(b => b.name);
  const head = names.indexOf('head'), jaw = names.indexOf('jaw');
  const pos = d.mesh.geometry.attributes.position, si = d.mesh.geometry.attributes.skinIndex, sw = d.mesh.geometry.attributes.skinWeight;
  let widest = 0, onJaw = 0;
  for (let i = 0; i < pos.count; i++) {
    if (si.getX(i) === head && sw.getX(i) > 0.99) widest = Math.max(widest, Math.abs(pos.getX(i)));
    if (si.getX(i) === jaw && sw.getX(i) > 0.99) onJaw++;
  }
  expect(widest).toBeGreaterThan(0.75); // the skull itself is ~0.37 wide each side
  expect(onJaw).toBeGreaterThanOrEqual(10 * 12 + 8 * 12); // ten lower teeth plus at least four jaw spines a side (12 vertices each)
});

test('the hatchling has only a small crown: nubs, not a full frill', () => {
  const adult = make();
  const baby = createDragon(new THREE.Group(), { genome: hatchlingGenome(3) });
  expect(baby.features.crown).toBeGreaterThan(0);
  expect(baby.features.crownSize).toBeLessThan(adult.features.crownSize * 0.6);
});
