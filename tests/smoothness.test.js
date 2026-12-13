import { warmupPoints, createResolutionGovernor } from '../src/core/smoothness.js';
import { chapterRanges } from '../src/core/chapters.js';
import keys from '../src/core/data/cameraKeys.json';

test('warm-up visits every chapter, every camera key and both edges of each chapter', () => {
  const pts = warmupPoints();
  for (const r of chapterRanges()) {
    const inside = pts.filter(p => p >= r.start && p <= r.end);
    expect(inside.length, r.id).toBeGreaterThanOrEqual(3);
  }
  for (const k of keys) expect(pts).toContain(k.at);
  expect([...pts].sort((a, b) => a - b)).toEqual(pts);
  expect(new Set(pts).size).toBe(pts.length);
  for (const p of pts) { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); }
});

const run = (gov, ms, seconds) => {
  let out = null;
  for (let t = 0; t < seconds * 1000; t += ms) { const r = gov.sample(ms); if (r !== null) out = r; }
  return out;
};

test('sustained slow frames lower the resolution step by step, never below the floor', () => {
  const gov = createResolutionGovernor({ cap: 2, floor: 1 });
  expect(gov.ratio).toBe(2);
  expect(run(gov, 30, 1.5)).toBeLessThan(2);
  run(gov, 30, 20);
  expect(gov.ratio).toBe(1);
});

test('a single hitch does not change the resolution', () => {
  const gov = createResolutionGovernor({ cap: 2, floor: 1 });
  run(gov, 16, 2);
  gov.sample(200);
  run(gov, 16, 2);
  expect(gov.ratio).toBe(2);
});

test('a long pause (tab hidden) is ignored', () => {
  const gov = createResolutionGovernor({ cap: 1.5, floor: 0.75 });
  for (let i = 0; i < 5; i++) gov.sample(5000);
  expect(gov.ratio).toBe(1.5);
});

test('resolution comes back when frames are fast again, but stops trying a level that was too heavy', () => {
  const gov = createResolutionGovernor({ cap: 2, floor: 1 });
  run(gov, 30, 1.5);
  const lowered = gov.ratio;
  run(gov, 12, 6);
  expect(gov.ratio).toBeGreaterThan(lowered);
  // the higher level is slow again: drop back and stay there
  run(gov, 30, 1.5);
  const settled = gov.ratio;
  run(gov, 12, 20);
  expect(gov.ratio).toBe(settled);
});
