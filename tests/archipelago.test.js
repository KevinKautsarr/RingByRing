import * as THREE from 'three';
import { createArchipelago } from '../src/scene/archipelago.js';

const palette = { skyBottom: '#E8E4DA', skyTop: '#B8CCE0', ground: '#6E9A44' };

test('many floating islands hang far off in every direction, big and small', () => {
  const a = createArchipelago(new THREE.Group());
  expect(a.islands.length).toBeGreaterThanOrEqual(9);
  expect(a.islands.length).toBeLessThanOrEqual(14);
  const bins = new Set(), sizes = [];
  for (const isl of a.islands) {
    const r = Math.hypot(isl.position.x, isl.position.z);
    expect(r).toBeGreaterThan(18);
    expect(r).toBeLessThan(62); // inside the sky dome
    bins.add(Math.floor(((Math.atan2(isl.position.z, isl.position.x) + Math.PI) / (2 * Math.PI)) * 8) % 8);
    sizes.push(isl.userData.size);
  }
  expect(bins.size).toBeGreaterThanOrEqual(6);
  expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(3);
});

test('each one is a grassy top over a rocky underside that tapers to a point below', () => {
  const a = createArchipelago(new THREE.Group());
  for (const isl of a.islands) {
    isl.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(isl);
    expect(isl.getObjectByName('Top')).toBeTruthy();
    expect(isl.getObjectByName('Rock')).toBeTruthy();
    expect(isl.position.y - box.min.y).toBeGreaterThan(isl.userData.size * 0.8);
  }
});

test('the further away, the more it fades into the sky haze', () => {
  const a = createArchipelago(new THREE.Group());
  a.apply({ palette });
  const sky = new THREE.Color(palette.skyBottom);
  const sorted = [...a.islands].sort((p, q) => p.position.length() - q.position.length());
  const diff = isl => { const c = isl.getObjectByName('Top').material.color; return Math.abs(c.r - sky.r) + Math.abs(c.g - sky.g) + Math.abs(c.b - sky.b); };
  expect(diff(sorted[0])).toBeGreaterThan(diff(sorted[sorted.length - 1]));
  for (const isl of a.islands) expect(isl.getObjectByName('Top').material.fog).toBe(false);
});

test('no two alike: forested ones, tall rock pillars, peaks, meadows — and no waterfalls', () => {
  const a = createArchipelago(new THREE.Group());
  const count = n => a.islands.filter(i => i.children.filter(c => c.name === n).length).length;
  expect(a.islands.filter(i => i.children.filter(c => c.name === 'Tree').length >= 8).length).toBeGreaterThanOrEqual(3);
  expect(count('Waterfall')).toBe(0);
  expect(a.islands.filter(i => i.userData.kind === 'pillar').length).toBeGreaterThanOrEqual(2);
  expect(new Set(a.islands.map(i => i.userData.kind)).size).toBeGreaterThanOrEqual(4);
});
