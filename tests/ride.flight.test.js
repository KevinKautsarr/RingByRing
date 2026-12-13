import { createFlight } from '../src/ride/flightModel.js';
import { createWorldBounds } from '../src/ride/worldBounds.js';

const open = createWorldBounds(); // open sky round the start point
const run = (f, input, seconds, bounds = open, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) f.step(input, dt, bounds); };
const at = () => ({ position: { x: 0, y: 20, z: 0 }, heading: 0 });

test('W speeds up and S slows down, within limits; it never hovers', () => {
  const f = createFlight(at());
  expect(f.state.speed).toBeCloseTo(12, 5);
  run(f, { throttle: 1, turn: 0, climb: 0 }, 10);
  expect(f.state.speed).toBeCloseTo(26, 1);
  run(f, { throttle: 1, turn: 0, climb: 0 }, 2);
  expect(f.state.speed).toBeLessThanOrEqual(26 + 1e-6);
  run(f, { throttle: -1, turn: 0, climb: 0 }, 10);
  expect(f.state.speed).toBeCloseTo(6, 1);
  expect(f.state.speed).toBeGreaterThanOrEqual(6 - 1e-6);
  run(f, { throttle: 0, turn: 0, climb: 0 }, 10);
  expect(f.state.speed).toBeCloseTo(12, 1); // let go: back to cruise
});

test('it flies the way it faces: heading 0 is +z', () => {
  const f = createFlight(at());
  run(f, { throttle: 0, turn: 0, climb: 0 }, 1);
  expect(f.state.position.z).toBeGreaterThan(10);
  expect(Math.abs(f.state.position.x)).toBeLessThan(1e-6);
});

test('A/D turn it and it banks into the turn, then levels out when released', () => {
  const f = createFlight(at());
  run(f, { throttle: 0, turn: 1, climb: 0 }, 2);
  expect(f.state.heading).toBeGreaterThan(1);
  expect(f.state.bank).toBeGreaterThan(0.3);
  expect(f.state.bank).toBeLessThanOrEqual(0.6 + 1e-6);
  run(f, { throttle: 0, turn: 0, climb: 0 }, 3);
  expect(Math.abs(f.state.bank)).toBeLessThan(0.05);
  const g = createFlight(at());
  run(g, { throttle: 0, turn: -1, climb: 0 }, 2);
  expect(g.state.heading).toBeLessThan(-1); expect(g.state.bank).toBeLessThan(-0.3);
});

test('Space climbs with the nose up, Shift dives with the nose down', () => {
  const f = createFlight(at());
  run(f, { throttle: 0, turn: 0, climb: 1 }, 2);
  expect(f.state.position.y).toBeGreaterThan(30);
  expect(f.state.pitch).toBeGreaterThan(0.3);
  const g = createFlight(at());
  run(g, { throttle: 0, turn: 0, climb: -1 }, 1);
  expect(g.state.position.y).toBeLessThan(14);
  expect(g.state.pitch).toBeLessThan(-0.3);
});

test('flap is strong when speeding up or climbing and near zero when gliding down', () => {
  const f = createFlight(at());
  run(f, { throttle: 1, turn: 0, climb: 1 }, 2);
  expect(f.state.flap).toBeGreaterThan(0.9);
  run(f, { throttle: 0, turn: 0, climb: -1 }, 3);
  expect(f.state.flap).toBeLessThan(0.05);
  run(f, { throttle: 0, turn: 0, climb: 0 }, 3);
  expect(f.state.flap).toBeCloseTo(0.35, 1);
});

test('with reduced motion the top speed is lower', () => {
  const f = createFlight(at(), { reducedMotion: true });
  run(f, { throttle: 1, turn: 0, climb: 0 }, 10);
  expect(f.state.speed).toBeCloseTo(16, 1);
});

test('full speed into a mountain slides along it instead of stopping dead', () => {
  const m = { x: 100, z: 0, baseY: -40, foot: 30, height: 60 };
  const bounds = createWorldBounds({ mountains: [m] });
  // aimed a little off the peak's axis, at full speed, low on the slope
  const f = createFlight({ position: { x: 40, y: -12, z: 6 }, heading: Math.PI / 2 }, {});
  f.state.speed = 26;
  let contact = false, travelled = 0;
  const last = { ...f.state.position };
  for (let t = 0; t < 6; t += 1 / 60) {
    f.step({ throttle: 1, turn: 0, climb: 0 }, 1 / 60, bounds);
    const p = f.state.position;
    const h = Math.hypot(p.x - m.x, p.z - m.z), cr = m.foot * Math.max(0, 1 - (p.y - m.baseY) / m.height);
    expect(h).toBeGreaterThanOrEqual(cr - 1e-6); // never inside the cone
    if (h - cr < 6) contact = true;
    travelled += Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z);
    Object.assign(last, p);
  }
  expect(contact).toBe(true);
  expect(f.state.speed).toBeGreaterThan(6);
  expect(travelled).toBeGreaterThan(6 * 26 * 0.5); // kept moving, not pinned against the rock
});

test('holding full speed at the side edge turns it softly back inward instead of pinning it to a wall', () => {
  const bounds = createWorldBounds();
  const f = createFlight({ position: { x: 0, y: 20, z: 150 }, heading: 0 }); // flying straight out (+z)
  let travelled = 0, maxR = 0;
  const last = { ...f.state.position };
  for (let t = 0; t < 20; t += 1 / 60) {
    f.step({ throttle: 1, turn: 0, climb: 0 }, 1 / 60, bounds);
    const p = f.state.position;
    maxR = Math.max(maxR, Math.hypot(p.x, p.z));
    travelled += Math.hypot(p.x - last.x, p.z - last.z);
    Object.assign(last, p);
  }
  expect(maxR).toBeLessThanOrEqual(185 + 1e-6);
  expect(travelled).toBeGreaterThan(20 * 20); // kept flying at speed the whole time
  const p = f.state.position;
  expect(Math.hypot(p.x, p.z)).toBeLessThan(175); // it came back inward
});
