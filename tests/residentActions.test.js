import { actionPose, ACTION_DUR } from '../src/core/residentActions.js';

const env = { groundAt: () => -0.02 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('the mouse scurries out of its hole, runs a loop on the ground and goes home', () => {
  const start = { x: -2.05, y: 0.1, z: 0.27, yaw: 0 };
  let far = 0, onGround = 0;
  for (let a = 0.05; a < ACTION_DUR.mouse; a += 0.05) {
    const p = actionPose('mouse', a, start, env);
    far = Math.max(far, dist(p, start));
    if (p.z > 0.5 && Math.abs(p.y - env.groundAt()) < 0.03) onGround++;
  }
  expect(far).toBeGreaterThan(0.7);
  expect(onGround).toBeGreaterThan(20);
  expect(dist(actionPose('mouse', ACTION_DUR.mouse - 0.001, start, env), start)).toBeLessThan(0.03);
  expect(actionPose('mouse', ACTION_DUR.mouse + 0.1, start, env)).toBeNull();
});

test('the frog leaps from the log to the ground, hops along, and leaps back up', () => {
  const start = { x: -0.9, y: 0.58, z: 0.13, yaw: 0.4 };
  let lowest = 9, highest = -9;
  for (let a = 0.02; a < ACTION_DUR.frog; a += 0.02) {
    const p = actionPose('frog', a, start, env);
    lowest = Math.min(lowest, p.y); highest = Math.max(highest, p.y);
  }
  expect(lowest).toBeLessThan(0.02);           // sampai di tanah
  expect(highest).toBeGreaterThan(start.y + 0.1); // lompatan kembali ke batang melambung
  const end = actionPose('frog', ACTION_DUR.frog - 0.001, start, env);
  expect(dist(end, start)).toBeLessThan(0.03);
  expect(end.yaw).toBeCloseTo(0.4, 1);
});

test('the woodpecker flies a wide loop and lands back on the stump', () => {
  const start = { x: 0.33, y: 0.06, z: 0.12, yaw: 4.4 };
  let up = 0, out = 0, flaps = 0;
  for (let a = 0.05; a < ACTION_DUR.woodpecker; a += 0.05) {
    const p = actionPose('woodpecker', a, start, env);
    up = Math.max(up, p.y - start.y);
    out = Math.max(out, Math.hypot(p.x, p.z));
    if (p.flap > 0.5) flaps++;
  }
  expect(up).toBeGreaterThan(0.8);
  expect(out).toBeGreaterThan(1);
  expect(flaps).toBeGreaterThan(30);
  const end = actionPose('woodpecker', ACTION_DUR.woodpecker - 0.001, start, env);
  expect(dist(end, start)).toBeLessThan(0.03);
  expect(end.pitch).toBeCloseTo(0, 1);
});

test('other residents keep their small hop', () => {
  expect(actionPose('squirrel', 0.2, { x: 0, y: 0, z: 0, yaw: 0 }, env)).toBeNull();
});
