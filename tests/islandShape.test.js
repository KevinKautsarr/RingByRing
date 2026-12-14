import { SHELL_ROWS, STRATA, shellRadius, shellCenter, baseRadius, topY, ISLAND_R, RIM_Y, TIP } from '../src/core/islandShape.js';

test('the shell meets the grassy top exactly at the rim', () => {
  for (let phi = 0; phi < 6.28; phi += 0.3) expect(shellRadius(SHELL_ROWS[0], phi)).toBe(ISLAND_R);
  expect(topY(ISLAND_R, 0)).toBeCloseTo(RIM_Y, 6);
});

test('the rock is layered: several strata, each with a jutting lip over a recess', () => {
  expect(STRATA.length).toBeGreaterThanOrEqual(6);
  let overhangs = 0;
  for (let i = 1; i < SHELL_ROWS.length - 1; i++) {
    const a = SHELL_ROWS[i], b = SHELL_ROWS[i + 1];
    if (a.kind === 'lip' && b.kind === 'face') continue;
    if (a.kind === 'under' && b.kind === 'lip' && shellRadius(b, 1) > shellRadius(a, 1)) overhangs++;
  }
  expect(overhangs).toBeGreaterThanOrEqual(3);
});

test('it narrows towards an off-centre tip below', () => {
  const top = SHELL_ROWS[1], low = SHELL_ROWS[SHELL_ROWS.length - 1];
  expect(shellRadius(low, 0)).toBeLessThan(shellRadius(top, 0) * 0.35);
  expect(TIP.y).toBeLessThan(-3);
  const c = shellCenter(TIP.y);
  expect(Math.hypot(c.x, c.z)).toBeGreaterThan(0.2);
  expect(baseRadius(-1)).toBeGreaterThan(baseRadius(-2));
});
