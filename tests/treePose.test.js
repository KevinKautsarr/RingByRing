import { branchScale, leafScaleFor, leafColorFor, blossomScaleFor, treeOpacity } from '../src/core/treePose.js';
import { stateAt } from './helpers.js';

const N = 24;
const leafScales = s => Array.from({ length: N }, (_, i) => leafScaleFor(i, s));

test('a young tree already carries small leaves (tunas → tumbuh)', () => {
  const s = stateAt('tumbuh', 0.45);
  expect(s.growth).toBeCloseTo(0.45, 5);
  expect(branchScale(3, s.growth, 0)).toBeGreaterThan(0.3);
  const on = leafScales(s).filter(v => v > 0.05);
  expect(on.length).toBeGreaterThan(6);
  // daun bertumbuh berurutan, tidak serempak
  expect(Math.min(...leafScales(s))).toBeLessThan(Math.max(...leafScales(s)));
});
test('branches grow in overlapping order', () => {
  expect(branchScale(1, 0.3, 0)).toBeGreaterThan(branchScale(2, 0.3, 0));
  expect(branchScale(2, 0.3, 0)).toBeGreaterThan(branchScale(3, 0.3, 0));
  expect(branchScale(3, 1, 0)).toBe(1);
});
test('autumn turns clusters one by one, not all at once', () => {
  const panas = leafColorFor(3, stateAt('panas', 0.5));
  const mid = Array.from({ length: N }, (_, i) => leafColorFor(i, stateAt('gugur', 0.25)));
  const green = mid.filter(c => c === leafColorFor(0, stateAt('panas', 0.5)) || parseInt(c.slice(3, 5), 16) > parseInt(c.slice(1, 3), 16));
  expect(green.length).toBeGreaterThan(0);
  expect(green.length).toBeLessThan(N);
  expect(leafColorFor(3, stateAt('gugur', 0.65))).not.toBe(panas);
});
test('leaves drop gradually through late autumn and are gone in winter', () => {
  const early = leafScales(stateAt('gugur', 0.3)).filter(v => v > 0.5).length;
  const late = leafScales(stateAt('gugur', 0.8)).filter(v => v > 0.5).length;
  expect(early).toBe(N);
  expect(late).toBeGreaterThan(0);
  expect(late).toBeLessThan(N);
  expect(Math.max(...leafScales(stateAt('dingin', 0.5)))).toBe(0);
});
test('blossoms open and fall in a staggered way', () => {
  const opening = Array.from({ length: 60 }, (_, j) => blossomScaleFor(j, stateAt('semi', 0.1)));
  expect(Math.min(...opening)).toBeLessThan(Math.max(...opening));
  expect(blossomScaleFor(5, stateAt('semi', 0.6))).toBe(1);
  const falling = Array.from({ length: 60 }, (_, j) => blossomScaleFor(j, stateAt('panas', 0.12)));
  expect(falling.some(v => v === 0) && falling.some(v => v > 0)).toBe(true);
  expect(blossomScaleFor(5, stateAt('panas', 0.5))).toBe(0);
});
test('fallen tree decays and fades into the log instead of vanishing', () => {
  expect(treeOpacity(stateAt('tumbang', 0.9))).toBe(1);
  const s = stateAt('rumah', 0.05);
  expect(s.treeVisible).toBe(true);
  expect(treeOpacity(s)).toBeGreaterThan(0);
  expect(treeOpacity(s)).toBeLessThan(1);
  expect(s.logBlend).toBeGreaterThan(0);
  expect(branchScale(3, 1, stateAt('rumah', 0.05).decay)).toBeLessThan(1);
  expect(stateAt('rumah', 0.3)).toMatchObject({ treeVisible: false, logBlend: 1 });
});

const hexL = c => { const n = parseInt(c.slice(1), 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 765; };
test('spring canopy is young and sparse; summer fills it in cluster by cluster', () => {
  const spring = leafScales(stateAt('semi', 0.3));
  const summer = leafScales(stateAt('panas', 0.6));
  expect(Math.max(...spring)).toBeLessThan(0.95);
  expect(Math.min(...summer)).toBeGreaterThan(1.05);
  const mid = leafScales(stateAt('semi', 0.95));
  expect(mid.some(v => v < 0.95) && mid.some(v => v > 1.0)).toBe(true);
});
test('leaves deepen from spring light-green to summer dark-green in a wave', () => {
  const springL = Array.from({ length: N }, (_, i) => hexL(leafColorFor(i, stateAt('semi', 0.3))));
  const summerL = Array.from({ length: N }, (_, i) => hexL(leafColorFor(i, stateAt('panas', 0.6))));
  expect(Math.min(...springL)).toBeGreaterThan(Math.max(...summerL));
  const midL = Array.from({ length: N }, (_, i) => hexL(leafColorFor(i, stateAt('semi', 0.95))));
  expect(Math.max(...midL) - Math.min(...midL)).toBeGreaterThan(0.12);
});
test('summer fullness carries through autumn until leaves drop', () => {
  expect(Math.min(...leafScales(stateAt('gugur', 0.2)))).toBeGreaterThan(1.05);
});
