import { seedJourney, SEED_REST, LAND } from '../src/core/seedJourney.js';
import { stateAt } from './helpers.js';

const j = (id, l) => seedJourney(stateAt(id, l).chapter);

test('a bird flies in carrying the seed at the start of the story', () => {
  expect(j('intro', 0.02).bird.visible).toBe(false);
  const a = j('intro', 0.3);
  expect(a.bird.visible).toBe(true);
  expect(a.bird.carrying).toBe(true);
  // biji menempel di paruh burung
  expect(Math.hypot(...a.seed.pos.map((v, i) => v - a.bird.pos[i]))).toBeLessThan(0.3);
});
test('the bird lets go above the island and the seed falls to the ground', () => {
  const rel = j('intro', 0.5);
  expect(Math.abs(rel.bird.pos[0])).toBeLessThan(0.3);
  const mid = j('intro', 0.57);
  expect(mid.bird.carrying).toBe(false);
  expect(mid.seed.pos[1]).toBeLessThan(rel.seed.pos[1]);
  expect(mid.seed.pos[1]).toBeGreaterThan(LAND[1]);
  expect(j('intro', 0.75).seed.pos).toEqual(LAND);
  expect(j('intro', 0.7).ripple).toBeGreaterThan(0);
});
test('the bird keeps flying away and leaves the frame', () => {
  expect(j('intro', 0.85).bird.pos[0]).toBeLessThan(-3);
  expect(j('intro', 0.98).bird.visible).toBe(false);
  expect(j('biji', 0.5).bird.visible).toBe(false);
});
test('rain pushes the seed into the soil during the seed chapter', () => {
  const s = j('biji', 0.15).seed.pos;
  expect(s[1]).toBeLessThan(LAND[1]);
  expect(s[1]).toBeGreaterThan(SEED_REST[1]);
  expect(j('biji', 0.5).seed.pos).toEqual(SEED_REST);
  expect(j('tunas', 0.2).seed.pos).toEqual(SEED_REST);
});
