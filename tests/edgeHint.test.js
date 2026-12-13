import { edgePoint } from '../src/core/edgeHint.js';

const W = 1280, H = 800, M = 56;

test('a target off to the left is pinned to the left edge, pointing left', () => {
  const p = edgePoint({ x: -30, y: 1 }, W, H, M);
  expect(p.x).toBeCloseTo(M, 5);
  expect(p.y).toBeGreaterThan(M); expect(p.y).toBeLessThan(H - M);
  expect(Math.abs(Math.abs(p.angle) - Math.PI)).toBeLessThan(0.1);
});

test('a target up and to the right is pinned on the top or right edge, pointing that way', () => {
  const p = edgePoint({ x: 10, y: 10 }, W, H, M);
  expect(p.x === W - M || p.y === M).toBe(true);
  expect(p.angle).toBeLessThan(0); expect(p.angle).toBeGreaterThan(-Math.PI / 2);
});

test('a target straight behind still gets a side to point to', () => {
  const p = edgePoint({ x: 0, y: 0 }, W, H, M);
  expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
  expect(p.x === M || p.x === W - M).toBe(true);
});
