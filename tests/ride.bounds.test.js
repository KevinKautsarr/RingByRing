import { createWorldBounds } from '../src/ride/worldBounds.js';

const B = createWorldBounds({ mountains: [{ x: 100, z: 0, baseY: -40, foot: 30, height: 60 }], islands: [{ x: 0, y: 0, z: 0, r: 6 }] });
const v = (x, y, z) => ({ x, y, z });
const mag = p => Math.hypot(p.x, p.y, p.z);

test('open sky pushes nothing', () => {
  expect(mag(B.push(v(40, 20, -40), v(0, 0, 0)))).toBeLessThan(1e-6);
});

test('near the side edge it is turned back inward, harder the closer it gets', () => {
  const a = B.push(v(170, 20, 0), v(0, 0, 0)), b = B.push(v(182, 20, 0), v(0, 0, 0));
  expect(a.x).toBeLessThan(0);
  expect(b.x).toBeLessThan(a.x);
});

test('the ceiling and the ground push back', () => {
  expect(B.push(v(0, 68, 40), v(0, 0, 0)).y).toBeLessThan(0);
  expect(B.push(v(40, -24, 40), v(0, 0, 0)).y).toBeGreaterThan(0);
});

test('a full-speed dive never ends a frame below the ground', () => {
  const p = v(40, 10, 40);
  for (let i = 0; i < 200; i++) { p.y -= 40 / 60; B.resolve(p); }
  expect(p.y).toBeGreaterThanOrEqual(B.groundAt(40, 40) + 3 - 1e-6);
});

test('mountains and islands are solid, and the side edge cannot be crossed', () => {
  const m = B.resolve(v(100, -10, 0));
  expect(Math.hypot(m.x - 100, m.z)).toBeGreaterThan(1);
  const i = B.resolve(v(1, 0, 1));
  expect(mag(i)).toBeGreaterThanOrEqual(6 - 1e-6);
  const e = B.resolve(v(200, 20, 0));
  expect(Math.hypot(e.x, e.z)).toBeLessThanOrEqual(185 + 1e-6);
  const c = B.resolve(v(0, 90, 40));
  expect(c.y).toBeLessThanOrEqual(70 + 1e-6);
});

test('resolve also reports the surface normal it pushed against, so flight can slide along it', () => {
  const p = v(1, 0, 1);
  const n = B.resolve(p).normal;
  expect(n).toBeTruthy();
  expect(n.x).toBeGreaterThan(0); expect(n.z).toBeGreaterThan(0);
  expect(B.resolve(v(40, 20, -40)).normal).toBeNull();
});

test('bounds read from the real world: every mountain gets its true height, every island its spheres', async () => {
  const THREE = await import('three');
  const { createLowlands } = await import('../src/scene/lowlands.js');
  const { createArchipelago } = await import('../src/scene/archipelago.js');
  const { boundsFromWorld, MAIN_ISLAND } = await import('../src/ride/worldBounds.js');
  const root = new THREE.Group();
  const lowlands = createLowlands(root), archipelago = createArchipelago(root);
  const d = boundsFromWorld({ lowlands, archipelago });
  expect(d.mountains.length).toBe(lowlands.mountains.length + lowlands.hills.filter(h => h.kind === 'roll').length); // rolling hills are cones too
  for (const m of d.mountains.slice(0, lowlands.mountains.length)) { expect(m.height).toBeGreaterThan(5); expect(m.foot).toBeGreaterThan(0); }
  // each island is a stack of spheres from peak to hanging rock (review fix), plus the main island
  expect(d.islands.length).toBeGreaterThanOrEqual(archipelago.islands.length + (archipelago.distant?.length ?? 0) + MAIN_ISLAND.length);
});

test('the new hills and karst towers are solid to the flying dragon too', async () => {
  const THREE = await import('three');
  const { createLowlands } = await import('../src/scene/lowlands.js');
  const { createWorldBounds, boundsFromWorld } = await import('../src/ride/worldBounds.js');
  const lowlands = createLowlands(new THREE.Group());
  const B = createWorldBounds(boundsFromWorld({ lowlands, archipelago: null }, { extra: [] }));
  for (const h of lowlands.hills) {
    const p = { x: h.x + 0.1, y: h.baseY + h.height * 0.5, z: h.z };
    B.resolve(p);
    expect(Math.hypot(p.x - h.x - 0.1, p.y - (h.baseY + h.height * 0.5), p.z - h.z)).toBeGreaterThan(0.3);
  }
});
