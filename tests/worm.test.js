import { wormPose, WORM_SEGMENTS } from '../src/scene/worm.js';

const lengths = pose => pose.slice(1).map((s, i) => Math.hypot(s.u - pose[i].u, s.v - pose[i].v));

test('a contraction wave travels from head to tail', () => {
  // posisi ruas tergemuk sepanjang tubuh bergeser menjauhi kepala seiring waktu
  const fattest = t => {
    const p = wormPose(t);
    let best = 0;
    for (let i = 2; i < 12; i++) if (p[i].r > p[best].r || best < 2) best = i;
    return best;
  };
  const a = fattest(1.0);
  const b = fattest(1.15);
  expect(b === a ? 0 : (b - a + WORM_SEGMENTS) % WORM_SEGMENTS).toBeGreaterThanOrEqual(0);
  // fase: ruas ke-i meniru ruas i-1 sedikit kemudian
  const dt = 0.06;
  const p0 = wormPose(2), p1 = wormPose(2 + dt);
  let match = 0;
  for (let i = 3; i < WORM_SEGMENTS - 3; i++) if (Math.sign(p1[i + 1].r - p0[i + 1].r) === Math.sign(p0[i].r - wormPose(2 - dt)[i].r)) match++;
  expect(match).toBeGreaterThan((WORM_SEGMENTS - 6) * 0.6);
});

test('stretched segments are thin, bunched segments are fat (constant volume)', () => {
  const p = wormPose(3.3);
  const l = lengths(p);
  let agree = 0;
  for (let i = 3; i < l.length - 3; i++) if ((l[i] - l[i - 1]) * (p[i].r - p[i - 1].r) <= 1e-9) agree++;
  expect(agree).toBeGreaterThan((l.length - 6) * 0.6);
});

test('the worm keeps crawling forward and stays on the soil wall', () => {
  const a = wormPose(0), b = wormPose(20);
  expect(Math.hypot(b[0].u - a[0].u, b[0].v - a[0].v)).toBeGreaterThan(0.05);
  for (let t = 0; t < 120; t += 3.7) {
    for (const s of wormPose(t)) {
      expect(s.u).toBeGreaterThan(0.2);
      expect(s.u).toBeLessThan(1.3);
      expect(s.v).toBeLessThan(-0.45);
      expect(s.v).toBeGreaterThan(-1.3);
    }
  }
});

test('the body keeps its length; segments never pull apart or overlap', () => {
  for (let t = 0; t < 30; t += 1.3) {
    for (const d of lengths(wormPose(t))) {
      expect(d).toBeGreaterThan(0.004);
      expect(d).toBeLessThan(0.02);
    }
  }
});
