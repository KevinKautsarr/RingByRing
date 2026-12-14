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

// ---------------------------------------------------------------- a natural underside, not a stacked cake
const PHIS = Array.from({ length: 96 }, (_, j) => (j / 96) * Math.PI * 2);
const facesByBand = () => STRATA.map((_, b) => SHELL_ROWS.find(r => r.kind === 'face' && r.band === b)).filter(Boolean);
const profile = row => {
  const rs = PHIS.map(phi => shellRadius(row, phi));
  const mean = rs.reduce((a, b) => a + b) / rs.length;
  return rs.map(r => r / mean - 1);
};
const corr = (a, b) => {
  const dot = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0);
  return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
};

test('big rock masses run down through the layers, instead of every layer being its own ring', () => {
  const faces = facesByBand().slice(1, -1);
  let sum = 0;
  for (let i = 1; i < faces.length; i++) sum += corr(profile(faces[i - 1]), profile(faces[i]));
  expect(sum / (faces.length - 1)).toBeGreaterThan(0.5);
  // and those masses are big: at one depth the island is clearly wider one way than another
  const mid = faces[Math.floor(faces.length / 2)];
  const rs = PHIS.map(phi => shellRadius(mid, phi));
  expect(Math.max(...rs) / Math.min(...rs)).toBeGreaterThan(1.35);
});

test('the ledges are worn: flush with the rock in places, jutting out further elsewhere', () => {
  const shares = [];
  for (let b = 1; b < STRATA.length - 1; b++) {
    const lip = SHELL_ROWS.find(r => r.kind === 'lip' && r.band === b);
    const face = SHELL_ROWS.find(r => r.kind === 'face' && r.band === b);
    const over = PHIS.map(phi => (shellRadius(lip, phi) - shellRadius(face, phi)) / shellRadius(face, phi));
    const flush = over.filter(o => o < 0.006).length / over.length;
    shares.push(flush);
    expect(flush, `band ${b}`).toBeGreaterThan(0.12); // every layer is worn somewhere…
    expect(flush, `band ${b}`).toBeLessThan(0.75);    // …but none has lost its ledge entirely
    expect(Math.max(...over), `band ${b}`).toBeGreaterThan(0.06);
    expect(Math.max(...over), `band ${b}`).toBeLessThan(0.3); // a ledge, not a shelf
  }
  expect(shares.reduce((a, b) => a + b) / shares.length).toBeGreaterThan(0.25);
});

test('the rim stays a clean circle where it meets the grass, and nothing pokes out past it near the top', () => {
  const lip0 = SHELL_ROWS.find(r => r.kind === 'lip' && r.band === 0);
  for (const phi of PHIS) expect(shellRadius(lip0, phi) / ISLAND_R).toBeLessThan(1.1);
});

test('a worn-away ledge is not painted as a dark recess either, so no shadow line runs all the way round', async () => {
  const { rowShade } = await import('../src/core/islandShape.js');
  for (let b = 1; b < STRATA.length - 1; b++) {
    const under = SHELL_ROWS.find(r => r.kind === 'under' && r.band === b);
    const shades = PHIS.map(phi => rowShade(under, phi));
    expect(Math.max(...shades), `band ${b}`).toBeGreaterThan(0.9);   // worn: lit like the rock face
    expect(Math.min(...shades), `band ${b}`).toBeLessThan(0.8);      // deep recess: in shadow
  }
});

test('rock layers dip and wave around the island instead of lying perfectly level', async () => {
  const { strataTilt } = await import('../src/core/islandShape.js');
  const ys = PHIS.map(phi => strataTilt(phi));
  expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.1);
  expect(Math.max(...ys.map(Math.abs))).toBeLessThan(0.2); // a gentle dip, layers still read as layers
});
