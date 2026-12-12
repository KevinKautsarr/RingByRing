import { orbitLimit, orbitPosition, stepOrbit } from '../src/core/orbit.js';
import { activeHotspots, HOTSPOTS } from '../src/core/hotspots.js';
import { pokeOffset } from '../src/core/poke.js';
import { CHAPTERS } from '../src/core/chapters.js';
import { stateAt } from './helpers.js';

test('orbiting keeps the camera at the same distance and height around its target', () => {
  const p = orbitPosition([3, 2, 8], [0, 1, 0], Math.PI / 2);
  expect(Math.hypot(p[0], p[2])).toBeCloseTo(Math.hypot(3, 8), 6);
  expect(p[1]).toBe(2);
  expect(orbitPosition([3, 2, 8], [0, 1, 0], 0)).toEqual([3, 2, 8]);
});

test('above ground the view turns up to 90° each way; inside the soil only a little', () => {
  expect(orbitLimit(stateAt('panas', 0.5))).toBeCloseTo(Math.PI / 2, 6);
  expect(orbitLimit(stateAt('biji', 0.5))).toBeLessThan(0.45);
});

test('dragging turns the view, scrolling eases it back to the story framing', () => {
  let o = { yaw: 0, target: 0 };
  o = stepOrbit(o, { drag: 1.2, limit: Math.PI / 2, scrolling: false, dt: 1 / 60 });
  expect(o.target).toBeCloseTo(1.2, 6);
  for (let k = 0; k < 120; k++) o = stepOrbit(o, { drag: 0, limit: Math.PI / 2, scrolling: false, dt: 1 / 60 });
  expect(o.yaw).toBeCloseTo(1.2, 2);
  o = stepOrbit(o, { drag: 5, limit: Math.PI / 2, scrolling: false, dt: 1 / 60 });
  expect(o.target).toBeCloseTo(Math.PI / 2, 6);
  for (let k = 0; k < 240; k++) o = stepOrbit(o, { drag: 0, limit: Math.PI / 2, scrolling: true, dt: 1 / 60 });
  expect(Math.abs(o.yaw)).toBeLessThan(0.05);
});

test('every chapter from seed to winter offers something to tap, plus the fallen log at the end', () => {
  const chapters = new Set(HOTSPOTS.map(h => h.chapter));
  for (const id of ['biji', 'tunas', 'tumbuh', 'semi', 'panas', 'gugur', 'dingin']) expect(chapters.has(id)).toBe(true);
  for (const h of HOTSPOTS) {
    expect(CHAPTERS.some(c => c.id === h.chapter)).toBe(true);
    expect(h.title.length).toBeGreaterThan(3);
    expect(h.body.length).toBeGreaterThan(40);
  }
});

test('hotspots show only while their chapter is settled on screen', () => {
  const ids = s => activeHotspots(s).map(h => h.id);
  expect(ids(stateAt('biji', 0.55))).toContain('seed');
  expect(ids(stateAt('biji', 0.02))).not.toContain('seed');
  expect(ids(stateAt('panas', 0.5))).not.toContain('seed');
  for (const h of activeHotspots(stateAt('semi', 0.5))) {
    expect(h.opacity).toBeGreaterThan(0);
    expect(h.opacity).toBeLessThanOrEqual(1);
  }
});

test('a poked animal jumps and lands back exactly where it was', () => {
  expect(pokeOffset('frog', 0.0).y).toBe(0);
  expect(pokeOffset('frog', 0.3).y).toBeGreaterThan(0.05);
  const end = pokeOffset('frog', 5);
  expect(end.y).toBe(0);
  expect(end.squash).toBe(1);
  expect(pokeOffset('squirrel', 0.3).y).toBeGreaterThan(0);
  expect(pokeOffset(null, 0.3).y).toBe(0);
});
