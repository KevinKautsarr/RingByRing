import * as THREE from 'three';
import { wyvernGenome, buildWyvern, createWyvern } from '../src/scene/wyvern.js';

const g = wyvernGenome();
const d = buildWyvern(g);

test('a wyvern: wings are its forelimbs, two hind legs, no separate front legs', () => {
  expect(d.legs.length).toBe(2);
  expect(d.wings.length).toBe(2);
  d.wings.forEach(w => expect(w.fingers.length).toBeGreaterThanOrEqual(3));
});

test('many joints so neck, tail and wings bend smoothly', () => {
  expect(d.neck.length).toBeGreaterThanOrEqual(16);
  expect(d.tail.length).toBeGreaterThanOrEqual(28);
  d.wings.forEach(w => w.fingers.forEach(f => expect(f.length).toBe(4)));
});

test('a little smaller than first planned (owner asked): about 11 across the wings and 7.5 from nose to tail', () => {
  const w = createWyvern(new THREE.Group());
  w.mesh.geometry.computeBoundingBox();
  const b = w.mesh.geometry.boundingBox, s = g.scale;
  expect((b.max.x - b.min.x) * s).toBeGreaterThan(10);
  expect((b.max.x - b.min.x) * s).toBeLessThan(12.5);
  expect((b.max.z - b.min.z) * s).toBeGreaterThan(6.5);
  expect((b.max.z - b.min.z) * s).toBeLessThan(8.5);
});

test('lying and standing heights follow its size, so it still rests on the ground', () => {
  const perch = new THREE.Vector3(0, 0, 0);
  const w = createWyvern(new THREE.Group(), { perch });
  w.apply(stateAt('panas', 0.5)); for (let i = 0; i < 50; i++) w.update(0.05, i * 0.05);
  expect(w.group.position.y).toBeLessThan(0.95 * g.scale + 0.1);
  expect(w.group.position.y).toBeGreaterThan(0.6 * g.scale);
});

test('within budget and properly skinned', () => {
  const w = createWyvern(new THREE.Group());
  const geo = w.mesh.geometry;
  expect(geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3).toBeLessThanOrEqual(30000);
  expect(w.mesh.material.length ?? 1).toBeLessThanOrEqual(2);
  const sw = geo.attributes.skinWeight;
  for (let i = 0; i < sw.count; i += 97) expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1, 4);
});

test('coloured like the hatchling (owner asked): green above, magenta spine tips; olive-green wings that blend with the body (owner asked)', () => {
  const w = createWyvern(new THREE.Group());
  const { position: P, color: C, glow: G } = w.mesh.geometry.attributes;
  const top = [0, 0, 0], acc = [0, 0, 0];
  let topN = 0, accN = 0;
  for (let i = 0; i < P.count; i++) {
    const c = [C.getX(i), C.getY(i), C.getZ(i)];
    if (G.getX(i) > 0.5) { c.forEach((v, k) => { acc[k] += v; }); accN++; }
    else if (P.getY(i) > 0.3 && Math.abs(P.getX(i)) < 0.4) { c.forEach((v, k) => { top[k] += v; }); topN++; }
  }
  expect(top[1]).toBeGreaterThan(top[0]); expect(top[1]).toBeGreaterThan(top[2]); // green back
  expect(acc[0]).toBeGreaterThan(acc[1]); expect(acc[2]).toBeGreaterThan(acc[1]); // magenta accents
  expect(accN).toBeGreaterThan(P.count * 0.02); // spine & claw tips only — the wings no longer glow
  const mem = w.mesh.geometry.groups[1];
  let mr = 0, mg = 0, mb = 0;
  for (let i = mem.start; i < mem.start + mem.count; i++) { mr += C.getX(i); mg += C.getY(i); mb += C.getZ(i); }
  expect(mg).toBeGreaterThan(mr); expect(mg).toBeGreaterThan(mb); // green membrane, same family as the body
});

test('a crest of blade spines runs from the neck to the tail tip, shrinking toward the tail', () => {
  expect(d.spines.rows).toBe(1);
  expect(d.spines.count).toBeGreaterThanOrEqual(40);
  expect(d.feats.firstSpine).toBeGreaterThan(d.feats.lastSpine * 2);
});

// ---- tidur sepanjang cerita, bangun di bab terakhir, beristirahat di pulau tetangga
import { wakeOf, restPose } from '../src/core/wyvernRest.js';
import { stateAt } from './helpers.js';

test('it sleeps through the whole story, the last chapter included (owner asked)', () => {
  for (const [id, l] of [['semi', 0.5], ['dingin', 0.5], ['rumah', 0.05], ['rumah', 0.3], ['rumah', 0.9]]) expect(wakeOf(stateAt(id, l))).toBe(0);
});

test('it wakes only when someone comes to ride it, and settles back to sleep afterwards', () => {
  const w = createWyvern(new THREE.Group(), { perch: new THREE.Vector3(0, 0, 0) });
  w.apply(stateAt('rumah', 0.6));
  for (let i = 0; i < 60; i++) w.update(0.05, i * 0.05);
  expect(w.wake).toBe(0);
  w.wakeUp();
  for (let i = 0; i < 60; i++) w.update(0.05, 3 + i * 0.05);
  expect(w.wake).toBeGreaterThan(0.95);
  w.sleep();
  for (let i = 0; i < 120; i++) w.update(0.05, 6 + i * 0.05);
  expect(w.wake).toBeLessThan(0.05);
});

test('asleep it lies curled and breathes; awake its head is up and turns', () => {
  const s = [0, 1, 2, 3].map(t => restPose(0, t)), a = [0, 3, 6, 9].map(t => restPose(1, t));
  expect(s[0].lie).toBe(1);
  expect(a[0].lie).toBe(0);
  expect(Math.max(...s.map(p => p.breathe)) - Math.min(...s.map(p => p.breathe))).toBeGreaterThan(0.02);
  expect(a[0].neckLift).toBeGreaterThan(s[0].neckLift + 0.5);
  expect(Math.max(...a.map(p => p.headYaw)) - Math.min(...a.map(p => p.headYaw))).toBeGreaterThan(0.3);
  expect(s[0].wingFold).toBe(1);
  expect(a[0].wingFold).toBe(1);
});

test('the tail wave travels from the base to the tip', () => {
  // a later joint repeats what an earlier joint did a moment before
  const t = 4.2, lag = 16 * 0.025;
  expect(restPose(1, t).tailWave(20)).toBeCloseTo(restPose(1, t - lag).tailWave(4), 5);
  expect(Math.abs(restPose(1, t).tailWave(20) - restPose(1, t).tailWave(4))).toBeGreaterThan(1e-3);
});

test('it rests on the neighbour island in every chapter, on top of it', () => {
  const parent = new THREE.Group(), perch = new THREE.Vector3(-17, 2, -11);
  const w = createWyvern(parent, { perch });
  for (const id of ['tumbuh', 'dingin', 'tumbang', 'rumah']) {
    w.apply(stateAt(id, 0.5));
    w.update(0.016, 5);
    expect(w.group.visible).toBe(true);
    expect(Math.hypot(w.group.position.x - perch.x, w.group.position.z - perch.z)).toBeLessThan(0.5);
    expect(w.group.position.y).toBeGreaterThan(perch.y);
  }
});

test('waking lifts the head well above where it slept', () => {
  const w = createWyvern(new THREE.Group(), { perch: new THREE.Vector3(0, 0, 0) });
  const headY = () => { w.group.updateMatrixWorld(true); return w.d.head.getWorldPosition(new THREE.Vector3()).y; };
  w.apply(stateAt('panas', 0.5)); for (let i = 0; i < 200; i++) w.update(0.05, i * 0.05);
  const asleep = headY();
  w.apply(stateAt('rumah', 0.6)); w.wakeUp(); for (let i = 0; i < 200; i++) w.update(0.05, 10 + i * 0.05);
  expect(headY()).toBeGreaterThan(asleep + 1.2);
});

test('snow settles on it in winter', () => {
  const w = createWyvern(new THREE.Group(), { perch: new THREE.Vector3(0, 0, 0) });
  w.apply(stateAt('panas', 0.5)); expect(w.snow.value).toBe(0);
  w.apply(stateAt('dingin', 0.6)); expect(w.snow.value).toBeGreaterThan(0.3);
});

// ---- in flight
const flyState = (o = {}) => ({ position: new THREE.Vector3(0, 30, 0), heading: 0, pitch: 0, bank: 0, flap: 0.35, ...o });
const yawOf = (bone) => {
  const q = bone.getWorldQuaternion(new THREE.Quaternion());
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  return Math.atan2(f.x, f.z);
};
const tipOf = (w, side = 0) => {
  const fingers = w.d.wings[side].fingers[0];
  return fingers[fingers.length - 1].getWorldPosition(new THREE.Vector3());
};

test('in a turn the tail lags behind the body, joint by joint', () => {
  const w = createWyvern(new THREE.Group());
  w.setMode('fly');
  const s = flyState();
  for (let t = 0; t < 2; t += 1 / 60) w.pose(s, 1 / 60, t);
  for (let t = 2; t < 3; t += 1 / 60) { s.heading += 1.1 / 60; w.pose(s, 1 / 60, t); }
  w.group.updateMatrixWorld(true);
  const d0 = Math.abs(yawOf(w.d.tail[0]) - s.heading);
  const d10 = Math.abs(yawOf(w.d.tail[10]) - s.heading);
  const d27 = Math.abs(yawOf(w.d.tail[27]) - s.heading);
  expect(d27 - d0).toBeGreaterThan(0.25);
  expect(d27).toBeGreaterThan(d10);
  expect(d10).toBeGreaterThan(d0);
});

test('the body takes the heading, pitch and bank it is given', () => {
  const w = createWyvern(new THREE.Group());
  w.setMode('fly');
  w.pose(flyState({ heading: 0.7, pitch: 0.3, bank: 0.4 }), 1 / 60, 0);
  w.group.updateMatrixWorld(true);
  const nose = new THREE.Vector3(0, 0, 1).applyQuaternion(w.group.quaternion);
  expect(Math.atan2(nose.x, nose.z)).toBeCloseTo(0.7, 2);
  expect(nose.y).toBeGreaterThan(0.25); // nose up
  // banked into a left turn (positive bank): the left wing (+x) dips
  const left = new THREE.Vector3(1, 0, 0).applyQuaternion(w.group.quaternion);
  expect(left.y).toBeLessThan(-0.3);
  expect(Math.abs(w.group.position.y - 30)).toBeLessThan(0.2); // only the small bob of the wingbeat
});

test('flapping moves the wing tips; gliding holds them still', () => {
  const range = (flap) => {
    const w = createWyvern(new THREE.Group());
    w.setMode('fly');
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t < 3; t += 1 / 60) {
      w.pose(flyState({ flap }), 1 / 60, t);
      w.group.updateMatrixWorld(true);
      const y = tipOf(w).y;
      if (t > 1) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    }
    return hi - lo;
  };
  expect(range(1)).toBeGreaterThan(3);
  expect(range(0)).toBeLessThan(0.3);
});

test('the wrist folds on the upstroke', () => {
  const w = createWyvern(new THREE.Group());
  w.setMode('fly');
  let prev = null, up = 0, upN = 0, down = 0, downN = 0;
  for (let t = 0; t < 4; t += 1 / 60) {
    w.pose(flyState({ flap: 1 }), 1 / 60, t);
    w.group.updateMatrixWorld(true);
    const y = tipOf(w).y;
    const q = w.d.wings[0].wrist.quaternion;
    const fold = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
    if (prev !== null && t > 1) { if (y > prev) { up += fold; upN++; } else { down += fold; downN++; } }
    prev = y;
  }
  expect(up / upN).toBeGreaterThan(down / downN + 0.2);
});

test('taking off unfolds the wings from the resting fold to full spread', () => {
  const w = createWyvern(new THREE.Group());
  w.wakeUp();
  for (let i = 0; i < 100; i++) w.update(0.05, i * 0.05);
  const spanAt = (u) => {
    w.takeoffPose(u, flyState({ flap: 0 }), 1 / 60, 0);
    w.group.updateMatrixWorld(true);
    return tipOf(w, 0).distanceTo(tipOf(w, 1));
  };
  const folded = spanAt(0), spread = spanAt(1);
  expect(spread).toBeGreaterThan(folded + 4);
  expect(spanAt(0.5)).toBeGreaterThan(folded);
  // landing is the same move backwards
  w.landPose(1, flyState({ flap: 0 }), 1 / 60, 0);
  w.group.updateMatrixWorld(true);
  expect(Math.abs(tipOf(w, 0).distanceTo(tipOf(w, 1)) - folded)).toBeLessThan(0.5);
});

test('asleep, no part of it sinks into the ground — the head rests on it (owner asked)', () => {
  const perch = new THREE.Vector3(0, 0, 0);
  const w = createWyvern(new THREE.Group(), { perch });
  const v = new THREE.Vector3();
  for (const t of [0, 1.3, 2.6]) { // through a breath
    w.update(0.05, t);
    w.group.updateMatrixWorld(true);
    w.mesh.skeleton.update();
    const pos = w.mesh.geometry.attributes.position;
    let min = Infinity;
    for (let i = 0; i < pos.count; i += 2) { w.mesh.getVertexPosition(i, v); v.applyMatrix4(w.mesh.matrixWorld); min = Math.min(min, v.y); }
    expect(min).toBeGreaterThan(perch.y - 0.06);
    expect(min).toBeLessThan(perch.y + 0.35); // still lying on it, not floating
  }
});

test('in a turn both legs trail like the tail: they swing the same way, the feet more than the knees, and settle back after', () => {
  const w = createWyvern(new THREE.Group());
  w.setMode('fly');
  const s = flyState();
  const local = (b) => w.group.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
  for (let t = 0; t < 2; t += 1 / 60) w.pose(s, 1 / 60, t);
  w.group.updateMatrixWorld(true);
  const straight = w.d.legs.map(L => ({ knee: local(L.knee), toe: local(L.toe) }));
  const tail0 = local(w.d.tail[27]);
  const footQ = w.d.legs.map(L => [L.foot.quaternion.clone(), L.toe.quaternion.clone()]);
  for (let t = 2; t < 3; t += 1 / 60) { s.heading += 1.1 / 60; s.pitch = 0.3 * Math.sin(t * 3); w.pose(s, 1 / 60, t); }
  w.group.updateMatrixWorld(true);
  // owner: only the leg swings; the foot and toes do not twist on their own, they stay in line with the leg
  w.d.legs.forEach((L, i) => {
    expect(L.foot.quaternion.angleTo(footQ[i][0])).toBeLessThan(1e-6);
    expect(L.toe.quaternion.angleTo(footQ[i][1])).toBeLessThan(1e-6);
  });
  const tailShift = local(w.d.tail[27]).x - tail0.x;
  w.d.legs.forEach((L, i) => {
    const toeShift = local(L.toe).x - straight[i].toe.x;
    const kneeShift = local(L.knee).x - straight[i].knee.x;
    expect(Math.sign(toeShift)).toBe(Math.sign(tailShift)); // swing out the same way the tail does
    expect(Math.abs(toeShift)).toBeGreaterThan(0.12);
    expect(Math.abs(toeShift)).toBeGreaterThan(Math.abs(kneeShift)); // whip-like: the tip moves most
  });
  for (let t = 3; t < 5; t += 1 / 60) w.pose(s, 1 / 60, t);
  w.group.updateMatrixWorld(true);
  w.d.legs.forEach((L, i) => expect(local(L.toe).distanceTo(straight[i].toe)).toBeLessThan(0.02));
});

test('asleep it curls up: head and tail both come round to the same side of the body', () => {
  const w = createWyvern(new THREE.Group(), { perch: new THREE.Vector3(), facing: 0 });
  w.update(0.05, 0);
  w.group.updateMatrixWorld(true);
  const at = n => w.mesh.worldToLocal(w.mesh.skeleton.getBoneByName(n).getWorldPosition(new THREE.Vector3()));
  const head = at('head'), tip = at('tail27'), base = at('tail0');
  expect(head.x).toBeGreaterThan(0.8);           // neck curled to the side, head beside the chest
  expect(tip.x).toBeGreaterThan(1.5);            // tail wrapped round the same side…
  expect(tip.z).toBeGreaterThan(base.z + 0.5);   // …and coming back forward
});
