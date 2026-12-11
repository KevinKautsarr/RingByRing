import { sampleCamera, warpProgress, fitFov } from '../src/core/cameraPath.js';
import keys from '../src/core/data/cameraKeys.json';

const dist = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));

test('hits each key exactly', () => {
  for (const k of keys) {
    const s = sampleCamera(k.at);
    s.position.forEach((v, i) => expect(v).toBeCloseTo(k.position[i], 4));
    s.target.forEach((v, i) => expect(v).toBeCloseTo(k.target[i], 4));
  }
});
test('clamps out-of-range progress', () => {
  expect(sampleCamera(-1)).toEqual(sampleCamera(0));
  expect(sampleCamera(2)).toEqual(sampleCamera(1));
});
test('the story ends framed on the fallen log so its residents stay in view during the epilogue', () => {
  const end = sampleCamera(1);
  expect(end.target[0]).toBeLessThan(-1);
  expect(end.position[2]).toBeGreaterThan(6);
});
test('fov is 45 in tumbang', () => {
  const k = keys.find(k => k.fov === 45);
  expect(sampleCamera(k.at).fov).toBe(45);
});
test('fitFov widens for portrait', () => {
  expect(fitFov(35, 16 / 9)).toBe(35);
  expect(fitFov(35, 9 / 19.5)).toBeGreaterThan(35);
  expect(fitFov(35, 0.2)).toBeLessThanOrEqual(70);
});
test('camera barely moves inside a hold zone', () => {
  const k = keys[4];
  const a = sampleCamera(k.at - k.hold / 2).position, b = sampleCamera(k.at + k.hold / 2).position;
  expect(dist(a, b)).toBeLessThanOrEqual(0.03 * dist(k.position, keys[5].position) * 2 + 1e-6);
});
test('warp is monotonic', () => {
  let prev = -Infinity;
  for (let p = 0; p <= 1; p += 0.001) {
    const w = warpProgress(p);
    expect(w).toBeGreaterThanOrEqual(prev);
    prev = w;
  }
});
test('camera never goes below the cutaway floor', () => {
  for (let p = 0; p <= 1; p += 0.002) expect(sampleCamera(p).position[1]).toBeGreaterThan(-1.1);
});
