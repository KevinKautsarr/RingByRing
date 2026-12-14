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
