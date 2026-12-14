import * as THREE from 'three';
import { createIslandBody, cutFaceGeometry, shellGeometry } from '../src/scene/islandBody.js';
import { stateAt } from './helpers.js';
import { inCut } from '../src/core/islandShape.js';

const fakeTerrain = () => {
  const t = new THREE.Group();
  for (const n of ['Terrain', 'Underside', 'Cutaway']) { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()); m.name = n; t.add(m); }
  return t;
};

test('replaces the plain cone underside and cutaway with the layered rock body', () => {
  const t = fakeTerrain();
  createIslandBody(t);
  expect(t.getObjectByName('Underside').visible).toBe(false);
  expect(t.getObjectByName('Cutaway').visible).toBe(false);
  expect(t.getObjectByName('StrataShell').geometry.attributes.position.count).toBeGreaterThan(1000);
  expect(t.getObjectByName('RimMoss').count).toBeGreaterThan(100);
});

test('the shell leaves the cut-away wedge open', () => {
  const g = shellGeometry(d => !inCut(d));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 7) {
    const deg = ((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI) * 180 + 360) % 360;
    const r = Math.hypot(p.getX(i), p.getZ(i));
    if (r > 0.8) expect(deg > 46 && deg < 134).toBe(false);
  }
});

test('the cut walls lie exactly on their planes and reach from the grass down into the rock', () => {
  const g = cutFaceGeometry(45, 1);
  const p = g.attributes.position;
  let minY = 0, maxY = -9;
  for (let i = 0; i < p.count; i++) {
    expect(Math.abs(p.getX(i) - p.getZ(i))).toBeLessThan(1e-6);
    minY = Math.min(minY, p.getY(i)); maxY = Math.max(maxY, p.getY(i));
  }
  expect(maxY).toBeGreaterThan(-0.05);
  expect(minY).toBeLessThan(-2.5);
});

test('ledges take snow in winter only; moss follows the season', () => {
  const t = fakeTerrain();
  const b = createIslandBody(t);
  b.apply(stateAt('panas', 0.5));
  expect(t.getObjectByName('LedgeSnow').visible).toBe(false);
  const summer = b.materials.moss.color.getHexString();
  b.apply(stateAt('dingin', 0.6));
  expect(t.getObjectByName('LedgeSnow').visible).toBe(true);
  expect(b.materials.moss.color.getHexString()).not.toBe(summer);
});

test('rock spurs hang below the ledges, drawn together with the cliff boulders (no extra draw call)', () => {
  const t = fakeTerrain();
  createIslandBody(t);
  const m = t.getObjectByName('CliffBoulders');
  const d = new THREE.Object3D();
  let spurs = 0;
  for (let i = 0; i < m.count; i++) {
    const mat = new THREE.Matrix4();
    m.getMatrixAt(i, mat);
    mat.decompose(d.position, d.quaternion, d.scale);
    if (d.scale.y > d.scale.x * 2.2 && d.position.y < -0.8) spurs++;
  }
  expect(spurs).toBeGreaterThanOrEqual(14);
  expect(t.getObjectByName('IslandBody').children.filter(o => o.isMesh).length).toBe(7);
});

test('the rock layers on the cut walls line up with the layers on the outside of the island', async () => {
  const { strataTilt, D2R } = await import('../src/core/islandShape.js');
  for (const [deg, side] of [[45, 1], [135, -1]]) {
    const wall = cutFaceGeometry(deg, side);
    const shell = shellGeometry(d => !inCut(d));
    // a wall vertex at the shell's edge and the nearby shell vertex carry the same strata coordinate
    const v = (g, i) => ({ x: g.attributes.position.getX(i), y: g.attributes.position.getY(i), z: g.attributes.position.getZ(i), v: g.attributes.uv.getY(i) });
    let best = null;
    for (let i = 0; i < wall.attributes.position.count; i++) {
      const p = v(wall, i);
      if (Math.hypot(p.x, p.z) < 2 || p.y > -1) continue;
      for (let j = 0; j < shell.attributes.position.count; j += 1) {
        const q = v(shell, j);
        const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
        if (d < 1e-4) { best = [p.v, q.v]; break; }
      }
      if (best) break;
    }
    expect(best, `wall ${deg}`).not.toBeNull();
    expect(Math.abs(best[0] - best[1])).toBeLessThan(1e-4);
    void strataTilt; void D2R;
  }
});
