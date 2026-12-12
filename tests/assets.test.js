import { inspectGlb } from '../scripts/glb-inspect.mjs';

const SPEC = {
  terrain: { names: ['Terrain', 'Underside', 'Cutaway', 'Rocks', 'HangingRoot_00'], maxTris: 6000 },
  environment: {
    names: ['GrassTuft', 'Flower', 'Pebble', 'Bush_00', 'FloatRock_00', 'Cloud_00', 'FarIsland_00', 'Worm', 'OldRoot_00', 'BuriedStone_00'],
    maxTris: 6000,
  },
  seed: { names: ['Seed_L', 'Seed_R'], maxTris: 400 },
  sprout: { names: ['Sprout_Stem', 'Sprout_Leaf_0', 'Sprout_Leaf_1', 'Sprout_Root'], maxTris: 800 },
  tree: { names: ['Trunk', 'Roots', 'Leaves_00', 'Blossom_00', 'Branch_1_00'], maxTris: 25000 },
  log: { names: ['Log', 'Stump', 'Moss_00', 'Mushroom_00'], maxTris: 8000 },
  critters: { names: ['Bird', 'Beetle', 'Snail'], maxTris: 2000 },
};

for (const [file, s] of Object.entries(SPEC)) test(`${file}.glb matches spec`, () => {
  const g = inspectGlb(`public/models/${file}.glb`);
  for (const n of s.names) expect(g.nodeNames).toContain(n);
  expect(g.triangles).toBeLessThanOrEqual(s.maxTris);
});
test('tree has 30 leaf clusters (6 on the forked crown) and 72 blossoms', () => {
  const n = inspectGlb('public/models/tree.glb').nodeNames;
  expect(n.filter(x => x.startsWith('Leaves_'))).toHaveLength(30);
  expect(n.filter(x => x.startsWith('Blossom_'))).toHaveLength(72);
  // percabangan batang utama memakai nama cabang tingkat 1 agar tumbuh & melapuk seperti cabang lain
  expect(n).toContain('Branch_1_05');
  expect(n).toContain('Branch_1_06');
});
test('log has 7 mushrooms', () =>
  expect(inspectGlb('public/models/log.glb').nodeNames.filter(x => x.startsWith('Mushroom_'))).toHaveLength(7));
test('total budget', () => {
  const all = Object.keys(SPEC).map(f => inspectGlb(`public/models/${f}.glb`));
  expect(all.reduce((s, g) => s + g.bytes, 0)).toBeLessThanOrEqual(3 * 1024 * 1024);
  expect(all.reduce((s, g) => s + g.triangles, 0)).toBeLessThanOrEqual(56000);
});
test('environment counts match spec §13.1', () => {
  const n = inspectGlb('public/models/environment.glb').nodeNames;
  const count = p => n.filter(x => x.startsWith(p)).length;
  expect([count('Bush_'), count('FloatRock_'), count('Cloud_'), count('FarIsland_'), count('OldRoot_'), count('BuriedStone_')])
    .toEqual([6, 5, 6, 3, 4, 6]);
  expect(count('HangingRoot_')).toBe(0);
  expect(inspectGlb('public/models/terrain.glb').nodeNames.filter(x => x.startsWith('HangingRoot_'))).toHaveLength(8);
});
