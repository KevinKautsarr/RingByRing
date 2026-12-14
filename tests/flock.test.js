import * as THREE from 'three';
import { createFlock, flapAmount, formationSlot } from '../src/scene/flock.js';
import { stateAt } from './helpers.js';

const make = () => createFlock(new THREE.Group(), { count: 9 });
const forward = b => new THREE.Vector3(0, 0, 1).applyQuaternion(b.quaternion);

test('the flock only flies over the island in the Full Circle chapter', () => {
  const f = make();
  f.apply(stateAt('panas', 0.5));
  expect(f.group.visible).toBe(false);
  f.apply(stateAt('rumah', 0.5));
  expect(f.group.visible).toBe(true);
  expect(f.birds.length).toBe(9);
});

test('birds glide smoothly in the sky above the island, without bumping into each other', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.8));
  f.update(10);
  const a = f.birds.map(b => b.position.clone());
  f.update(10.016);
  f.birds.forEach((b, i) => expect(b.position.distanceTo(a[i])).toBeLessThan(0.15));
  f.update(16);
  f.birds.forEach((b, i) => {
    expect(b.position.distanceTo(a[i])).toBeGreaterThan(1);
    expect(b.position.y).toBeGreaterThan(2.2); // in the sky above the island and the log
  });
  for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) expect(f.birds[i].position.distanceTo(f.birds[j].position)).toBeGreaterThan(0.3);
});

test('each bird faces where it is flying', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.8));
  f.update(20);
  const p = f.birds.map(b => b.position.clone());
  f.update(20.05);
  f.birds.forEach((b, i) => {
    const v = b.position.clone().sub(p[i]).normalize();
    expect(forward(b).dot(v)).toBeGreaterThan(0.8);
  });
});

test('the flock arrives from far away as the camera pulls back', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.01)); f.update(5);
  const far = f.birds[0].position.length();
  f.apply(stateAt('rumah', 0.8)); f.update(5);
  expect(far).toBeGreaterThan(f.birds[0].position.length() + 8);
});

test('wings flap in bursts, then the bird glides with wings held out', () => {
  const s = Array.from({ length: 400 }, (_, k) => flapAmount(2, k * 0.05));
  expect(Math.min(...s)).toBeLessThan(0.05);
  expect(Math.max(...s)).toBeGreaterThan(0.95);
});

test('each bird is shaped like a bird: head with beak, body, tail, two jointed wings and tucked feet', () => {
  const f = make();
  const u = f.birds[0].userData;
  for (const k of ['head', 'beak', 'body', 'tail']) expect(u[k]).toBeTruthy();
  expect(u.wings.length).toBe(2);
  u.wings.forEach(w => expect(w.userData.tip).toBeTruthy()); // inner wing + outer wing tip
  expect(u.feet.length).toBe(2);
});

test('the flock circles the island far away, keeping formation and all heading the same way', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.8));
  const angles = [];
  for (let t = 0; t < 200; t += 5) {
    f.update(t);
    const p = f.birds.map(b => b.position.clone());
    const c = p.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(p.length);
    // far out, about as far as the clouds, at a steady distance from the island
    expect(Math.hypot(c.x, c.z)).toBeGreaterThan(26);
    expect(Math.hypot(c.x, c.z)).toBeLessThan(38);
    angles.push(Math.atan2(c.z, c.x));
    f.update(t + 0.1);
    const d = f.birds.map((b, i) => b.position.clone().sub(p[i]).setY(0).normalize());
    d.forEach(v => expect(v.dot(d[0])).toBeGreaterThan(0.95));
    // flying around the island: heading is sideways to the line from the island, not toward or away from it
    expect(Math.abs(d[0].dot(c.clone().setY(0).normalize()))).toBeLessThan(0.3);
  }
  // over time it goes all the way round
  const bins = new Set(angles.map(a => Math.floor(((a + Math.PI) / (2 * Math.PI)) * 8) % 8));
  expect(bins.size).toBe(8);
});

test('a second flock can wheel low over the world below, around the mountains, in other chapters too', () => {
  const f = createFlock(new THREE.Group(), {
    radius: 45, height: -14, period: 110, dir: -1, name: 'LowFlock',
    visibleIn: st => ['semi', 'panas'].includes(st.chapter.id), arriveIn: () => 1,
  });
  f.apply(stateAt('panas', 0.5));
  expect(f.group.visible).toBe(true);
  f.update(12);
  const c = f.birds.reduce((a, b) => a.add(b.position), new THREE.Vector3()).divideScalar(f.birds.length);
  expect(Math.hypot(c.x, c.z)).toBeGreaterThan(38);
  expect(c.y).toBeLessThan(-12);
  f.apply(stateAt('dingin', 0.5));
  expect(f.group.visible).toBe(false);
});

test('a flock can wheel round a point other than the island, such as a far mountain', () => {
  const f = createFlock(new THREE.Group(), { radius: 20, height: 5, centre: [-150, -40], visibleIn: () => true, arriveIn: () => 1 });
  f.apply(stateAt('panas', 0.5));
  f.update(7);
  const c = f.birds.reduce((s, b) => s.add(b.position), new THREE.Vector3()).divideScalar(f.birds.length);
  expect(Math.hypot(c.x + 150, c.z + 40)).toBeLessThan(26);
  expect(Math.hypot(c.x + 150, c.z + 40)).toBeGreaterThan(12);
});

// ---- kawanan yang lebih alami (pelikan, angsa): rapi, tapi tidak kaku
test('the wingbeat ripples back from the leader, each bird copying the one ahead', () => {
  // first moment of flapping after a glide, for a bird `rank` places behind the leader
  const onset = rank => {
    let gliding = false;
    for (let t = 0; t < 20; t += 0.01) {
      const f = flapAmount(rank, t);
      if (f < 0.05) gliding = true;
      else if (gliding && f > 0.5) return t;
    }
    return NaN;
  };
  const lead = onset(0), fourth = onset(4);
  expect(fourth - lead).toBeGreaterThan(0.7);
  expect(fourth - lead).toBeLessThan(1.6);
});

test('the formation slowly changes between a V, a lopsided V and a single slanting line, without birds crossing', () => {
  const n = 9;
  let symmetric = false, echelon = false;
  for (let t = 0; t < 400; t += 1) {
    const slots = Array.from({ length: n }, (_, i) => formationSlot(i, n, t, 0));
    const left = slots.filter(s => s.side > 0.5).length, right = slots.filter(s => s.side < -0.5).length;
    if (Math.abs(left - right) <= 1) symmetric = true;
    if (Math.min(left, right) === 0) echelon = true;
    // birds keep their order across the formation, so the lines never tangle
    for (let i = 1; i < n; i++) expect(slots[i].side).toBeGreaterThan(slots[i - 1].side);
    // tidy spacing: neither bunched up nor straggling
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const d = Math.hypot(slots[i].side - slots[j].side, slots[i].back - slots[j].back);
      expect(d).toBeGreaterThan(0.9);
    }
    // everyone behind the leader rides a little higher than the bird ahead (upwash off its wingtip)
    const lead = slots.reduce((a, s) => (s.back < a.back ? s : a));
    slots.forEach(s => { if (s.back > lead.back + 1) expect(s.up).toBeGreaterThan(lead.up); });
  }
  expect(symmetric).toBe(true);
  expect(echelon).toBe(true);
});

test('the whole flock banks together into its turn', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.8));
  for (let t = 10; t < 150; t += 10) {
    f.update(t);
    const c = f.birds.reduce((a, b) => a.add(b.position), new THREE.Vector3()).divideScalar(f.birds.length);
    const toCentre = c.clone().setY(0).negate().normalize();
    f.birds.forEach(b => {
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(b.quaternion);
      expect(up.dot(toCentre)).toBeGreaterThan(0.05); // leaning in, toward the middle of the circle
      expect(up.y).toBeGreaterThan(0.85); // a gentle bank, not a roll
    });
  }
});

test('the path wanders a little instead of tracing a perfect circle', () => {
  const f = make();
  f.apply(stateAt('rumah', 0.8));
  const rs = [], ys = [];
  for (let t = 0; t < 300; t += 3) {
    f.update(t);
    const c = f.birds[0].position;
    rs.push(Math.hypot(c.x, c.z)); ys.push(c.y);
  }
  const spread = a => Math.max(...a) - Math.min(...a);
  expect(spread(rs)).toBeGreaterThan(2.5);
  expect(spread(ys)).toBeGreaterThan(0.8);
});

test('cheap to draw: a whole flock is a handful of instanced meshes, and each instance follows its bird', () => {
  const f = createFlock(new THREE.Group(), { count: 9 });
  let meshes = 0;
  f.group.traverse(o => { if (o.isMesh) meshes++; });
  expect(meshes).toBeLessThanOrEqual(5);
  f.apply({ chapter: { id: 'rumah', local: 1 } });
  f.update(12.3);
  const body = f.group.children.find(o => o.isInstancedMesh && o.name === 'FlockBodies');
  expect(body.count).toBe(9);
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  f.birds.forEach((b, i) => {
    body.getMatrixAt(i, m);
    p.setFromMatrixPosition(m);
    expect(p.distanceTo(b.position)).toBeLessThan(1e-4); // float32 instance matrices
  });
  // a wing tip instance sits out at the bird's wingtip, not at its body
  const tip = f.group.children.find(o => o.name === 'FlockTipsR');
  tip.getMatrixAt(0, m);
  p.setFromMatrixPosition(m);
  f.group.updateMatrixWorld(true);
  const want = f.birds[0].userData.wings[1].userData.tip.getWorldPosition(new THREE.Vector3());
  expect(p.distanceTo(f.group.worldToLocal(want))).toBeLessThan(1e-4);
});
