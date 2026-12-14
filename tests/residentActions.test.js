import { actionPose, ACTION_DUR, SQUIRREL_ROCK } from '../src/core/residentActions.js';
import { logSurfaceY } from '../src/scene/residents.js';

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

test('residents without a big action keep their small hop', () => {
  for (const id of ['beetle', 'fungi', 'seedling']) expect(actionPose(id, 0.2, { x: 0, y: 0, z: 0, yaw: 0 }, env)).toBeNull();
});

// ---------------------------------------------------------------- squirrel & per-turn routes
const ROCK_TOP = 0.42;
const rockEnv = {
  groundAt: () => -0.02,
  rockTopAt: (x, z) => (Math.hypot(x - SQUIRREL_ROCK.x, z - SQUIRREL_ROCK.z) < 0.22 ? ROCK_TOP : null),
};
const SQ_START = { x: -4.7, y: logSurfaceY(-4.7, 0.06), z: 0.06, yaw: 0.35 };

test('the squirrel bounds off the log to the rock, sits up there looking around, then comes home', () => {
  const D = ACTION_DUR.squirrel;
  expect(D).toBeGreaterThan(4);
  let onRock = 0, onGround = 0;
  const yaws = [];
  for (let a = 0.02; a < D; a += 0.02) {
    const p = actionPose('squirrel', a, SQ_START, rockEnv);
    if (Math.hypot(p.x - SQUIRREL_ROCK.x, p.z - SQUIRREL_ROCK.z) < 0.2 && Math.abs(p.y - ROCK_TOP) < 0.03) { onRock++; yaws.push(p.yaw); }
    if (p.z > 0.4 && p.y < 0.06) onGround++;
  }
  expect(onRock * 0.02).toBeGreaterThan(1);        // sits on the rock for over a second
  expect(Math.max(...yaws) - Math.min(...yaws)).toBeGreaterThan(0.6); // and looks around
  expect(onGround * 0.02).toBeGreaterThan(1.5);    // runs through the grass both ways
  const end = actionPose('squirrel', D - 0.001, SQ_START, rockEnv);
  expect(dist(end, SQ_START)).toBeLessThan(0.03);
  expect(end.yaw).toBeCloseTo(SQ_START.yaw, 1);
  expect(actionPose('squirrel', D + 0.1, SQ_START, rockEnv)).toBeNull();
});

test('without a rock to climb the squirrel still makes the trip and sits on the ground', () => {
  const p = actionPose('squirrel', ACTION_DUR.squirrel * 0.55, SQ_START, env);
  expect(Math.hypot(p.x - SQUIRREL_ROCK.x, p.z - SQUIRREL_ROCK.z)).toBeLessThan(0.45);
  expect(p.y).toBeCloseTo(env.groundAt(), 2);
});

const STARTS = {
  mouse: { x: -2.05, y: 0.1, z: 0.27, yaw: 0 },
  frog: { x: -0.9, y: 0.58, z: 0.13, yaw: 0.4 },
  squirrel: SQ_START,
  woodpecker: { x: 0.33, y: 0.06, z: 0.12, yaw: 4.4 },
};

test('every turn takes its own route, yet always ends exactly where it began', () => {
  for (const [id, start] of Object.entries(STARTS)) {
    const D = ACTION_DUR[id];
    let apart = 0; // how far the two routes get from each other somewhere along the way
    for (let a = 0.05; a < D; a += 0.05) {
      const at = v => actionPose(id, a, start, { ...rockEnv, variant: v });
      apart = Math.max(apart, dist(at(0.1), at(0.9)));
    }
    expect(apart, id).toBeGreaterThan(0.1);
    for (let v = 0; v < 1; v += 0.1) {
      const end = actionPose(id, D - 0.001, start, { ...rockEnv, variant: v });
      expect(dist(end, start), `${id} v=${v.toFixed(1)}`).toBeLessThan(0.03);
    }
  }
});

// the snail's crawl (x -3.35…-2.85 at z 0.65) and the bush beside it (-3.19, 0.85)
const OBSTACLES = [
  { x: -3.35, z: 0.65 }, { x: -3.1, z: 0.65 }, { x: -2.85, z: 0.65 }, { x: -3.19, z: 0.85 },
];

test('on every route the animals stay in view, on the ground or the log, and clear of the snail and bush', () => {
  for (const [id, start] of Object.entries(STARTS)) {
    if (id === 'woodpecker') continue;
    for (let v = 0; v < 1; v += 0.125) {
      const e = { ...rockEnv, variant: v };
      for (let a = 0.02; a < ACTION_DUR[id]; a += 0.02) {
        const p = actionPose(id, a, start, e);
        const where = `${id} v=${v} a=${a.toFixed(2)}`;
        expect(p.x, where).toBeGreaterThan(-5.05);
        expect(p.x, where).toBeLessThan(0.1);
        expect(p.z, where).toBeLessThan(2.2);
        for (const n of [p.x, p.y, p.z, p.yaw]) expect(Number.isFinite(n), where).toBe(true);
        expect(p.y, where).toBeGreaterThanOrEqual(-0.02 - 0.005);              // never under the ground
        if (Math.abs(p.z) < 0.25 && p.x < -0.5 && id !== 'mouse') {
          expect(p.y, where).toBeGreaterThanOrEqual(logSurfaceY(p.x, p.z) - 0.04); // never through the log
        }
        if (p.y < 0.1) for (const o of OBSTACLES) expect(Math.hypot(p.x - o.x, p.z - o.z), where).toBeGreaterThan(0.28);
      }
    }
  }
});

test('the woodpecker\'s loop varies but stays a loop around the stump, never off into the distance', () => {
  for (let v = 0; v < 1; v += 0.125) {
    let out = 0;
    for (let a = 0.05; a < ACTION_DUR.woodpecker; a += 0.05) {
      const p = actionPose('woodpecker', a, STARTS.woodpecker, { ...rockEnv, variant: v });
      out = Math.max(out, Math.hypot(p.x, p.z));
    }
    expect(out).toBeGreaterThan(1);
    expect(out).toBeLessThan(1.9);
  }
});

test('the squirrel never spins round in a single frame on its trip, rock or no rock', () => {
  for (const base of [rockEnv, env]) for (const variant of [0.1, 0.5, 0.9]) {
    let prev = null;
    for (let a = 0.01; a < ACTION_DUR.squirrel; a += 1 / 60) {
      const p = actionPose('squirrel', a, SQ_START, { ...base, variant });
      if (prev) {
        const dy = Math.abs(Math.atan2(Math.sin(p.yaw - prev.yaw), Math.cos(p.yaw - prev.yaw)));
        expect(dy, `age ${a.toFixed(2)}`).toBeLessThan(0.25);
        // a pop is a sudden change of vertical speed (beyond a landing), not a fast but steady fall
        if (prev.dy !== undefined) expect(Math.abs((p.y - prev.y) - prev.dy), `age ${a.toFixed(2)} v ${variant}`).toBeLessThan(0.03);
        p.dy = p.y - prev.y;
        expect(Math.abs(p.squash - prev.squash), `age ${a.toFixed(2)}`).toBeLessThan(0.12); // a quick crouch, but no pop
      }
      prev = p;
    }
  }
});

test('jumping off the log, the squirrel hops down to the grass instead of sailing up into the air', () => {
  for (const variant of [0.1, 0.5, 0.9]) {
    let peak = -Infinity;
    for (let a = 0.12; a < 0.45; a += 1 / 60) peak = Math.max(peak, actionPose('squirrel', a, SQ_START, { ...rockEnv, variant }).y);
    expect(peak).toBeLessThan(SQ_START.y + 0.06);
    // it is already well on its way down halfway through the hop
    expect(actionPose('squirrel', 0.12 + 0.33 * 0.5, SQ_START, { ...rockEnv, variant }).y).toBeLessThan(SQ_START.y - 0.03);
  }
});
