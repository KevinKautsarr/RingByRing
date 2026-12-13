import * as THREE from 'three';
import { createFlight } from '../src/ride/flightModel.js';
import { createWorldBounds, boundsFromWorld } from '../src/ride/worldBounds.js';
import { flyHome } from '../src/ride/autopilot.js';
import { createRideSession, createCameraBlend } from '../src/ride/rideSession.js';
import { startRide } from '../src/ride/rideMode.js';
import { createArchipelago } from '../src/scene/archipelago.js';

const rng = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);

test('flying home always gets there: 300 random starts, every one home within 60 s', () => {
  const bounds = createWorldBounds();
  const land = { x: -28, y: 8, z: -18 };
  let worst = 0;
  for (let n = 0; n < 300; n++) {
    const a = rng() * Math.PI * 2, r = 5 + rng() * 150;
    const f = createFlight({ position: { x: land.x + Math.cos(a) * r, y: 5 + rng() * 50, z: land.z + Math.sin(a) * r }, heading: rng() * 7 });
    f.state.speed = 6 + rng() * 20;
    let t = 0, home = false;
    for (; t < 60 && !home; t += 1 / 60) home = flyHome(f, land, 1 / 60, bounds);
    expect(home).toBe(true);
    worst = Math.max(worst, t);
  }
  expect(worst).toBeLessThan(60);
});

test('a return home that somehow drags on lands anyway, so the page is never stuck', () => {
  const s = createRideSession();
  s.start(); s.loaded();
  for (let t = 0; t < 3; t += 1 / 60) s.step(1 / 60);
  s.land();
  for (let t = 0; t < 46; t += 1 / 60) s.step(1 / 60, { home: false });
  expect(['landing', 'done']).toContain(s.phase);
});

test('the camera blend never jumps, even when Esc cuts the take-off short', () => {
  const s = createRideSession();
  const b = createCameraBlend();
  s.start(); s.loaded();
  let prev = b.update(s, 1 / 60, 1.5), maxStep = 0;
  for (let t = 0; t < 1.1; t += 1 / 60) { s.step(1 / 60); const k = b.update(s, 1 / 60, 1.5); maxStep = Math.max(maxStep, Math.abs(k - prev)); prev = k; }
  expect(prev).toBeGreaterThan(0.5);
  s.land();
  for (let t = 0; t < 3; t += 1 / 60) { s.step(1 / 60); const k = b.update(s, 1 / 60, 1.5); maxStep = Math.max(maxStep, Math.abs(k - prev)); prev = k; }
  expect(maxStep).toBeLessThan(0.05);
  expect(prev).toBeLessThan(0.01); // back on the story shot by the time it has landed
});

test('islands are solid from the tip of their peaks to the bottom of their hanging rock, with room for the body', () => {
  const root = new THREE.Group();
  const archipelago = createArchipelago(root);
  root.updateMatrixWorld(true);
  const B = createWorldBounds({ ...boundsFromWorld({ archipelago, lowlands: { mountains: [] } }, { extra: [] }), side: 1e4, ceiling: 1e4, ground: { radius: 1e5, top: -1e4 } });
  for (const isl of archipelago.islands) {
    const box = new THREE.Box3().setFromObject(isl);
    const c = box.getCenter(new THREE.Vector3());
    for (const y of [box.max.y - 0.2, box.min.y + 0.3]) {
      const p = { x: c.x, y, z: c.z };
      B.resolve(p);
      expect(Math.hypot(p.x - c.x, p.y - y, p.z - c.z)).toBeGreaterThan(0.5); // was inside: pushed out
    }
  }
});

test('if starting the ride fails part-way, the page is never left locked', () => {
  const style = { overflow: '' };
  const cls = new Set();
  const g = globalThis;
  const saved = { document: g.document, window: g.window };
  g.document = { documentElement: { style }, body: { classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) } } };
  g.window = new EventTarget();
  try {
    const wyvern = { group: new THREE.Group(), wakeUp() {}, sleep() {}, setMode() {} };
    expect(() => startRide({ stage: {}, wyvern, world: null, scroll: { scrollToProgress() {} }, ui: null, progress: 0.9, storyShot: () => null })).toThrow();
    expect(style.overflow).toBe('');
    expect(cls.has('is-riding')).toBe(false);
  } finally { g.document = saved.document; g.window = saved.window; }
});
