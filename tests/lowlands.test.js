import * as THREE from 'three';
import { createLowlands, riverPaths } from '../src/scene/lowlands.js';

test('rivers wind across the land in long meanders', () => {
  const rivers = riverPaths();
  expect(rivers.length).toBeGreaterThanOrEqual(3);
  for (const r of rivers) {
    expect(r.length).toBeGreaterThan(20);
    // a meander turns one way, then the other, several times
    let flips = 0, prev = 0;
    for (let i = 2; i < r.length; i++) {
      const a = Math.atan2(r[i - 1].y - r[i - 2].y, r[i - 1].x - r[i - 2].x);
      const b = Math.atan2(r[i].y - r[i - 1].y, r[i].x - r[i - 1].x);
      const turn = Math.sign(Math.sin(b - a));
      if (turn && prev && turn !== prev) flips++;
      if (turn) prev = turn;
    }
    expect(flips).toBeGreaterThanOrEqual(3);
  }
});

test('tall rock pillars with green caps stand up out of the land, and low clouds drift over it', () => {
  const l = createLowlands(new THREE.Group());
  expect(l.pillars.length).toBeGreaterThanOrEqual(6);
  for (const p of l.pillars) {
    const r = Math.hypot(p.position.x, p.position.z);
    const surface = -30 - 600 + Math.sqrt(600 * 600 - r * r);
    expect(Math.abs(p.position.y - surface)).toBeLessThan(0.5); // rooted on the curved ground
    expect(p.userData.height / p.userData.width).toBeGreaterThan(1.8); // tall and narrow
  }
  expect(l.clouds.length).toBeGreaterThanOrEqual(8);
});

import { stateAt } from './helpers.js';

test('the world below follows the seasons of our island', () => {
  const l = createLowlands(new THREE.Group());
  const col = id => { l.apply(stateAt(id, 0.6)); return l.ground.material.color.clone(); };
  const summer = col('panas'), autumn = col('gugur'), winter = col('dingin');
  expect(summer.g).toBeGreaterThan(summer.r); // green
  expect(autumn.r).toBeGreaterThan(autumn.g * 0.95); // turned orange-brown
  expect(winter.r + winter.g + winter.b).toBeGreaterThan(summer.r + summer.g + summer.b + 0.5); // snow
});

test('mountains are layered: forested slopes, bare rock above, snow on the tallest', () => {
  const l = createLowlands(new THREE.Group());
  expect(l.mountains.length).toBeGreaterThanOrEqual(12);
  for (const m of l.mountains) {
    expect(m.getObjectByName('Forest')).toBeTruthy();
    expect(m.getObjectByName('Rock')).toBeTruthy();
  }
  expect(l.mountains.filter(m => m.getObjectByName('Snow')).length).toBeGreaterThanOrEqual(3);
});

test('far-off weather follows ours: rain veils in the storm, snow veils in winter, clear in summer', () => {
  const l = createLowlands(new THREE.Group());
  const veil = id => { l.apply(stateAt(id, 0.5)); return Math.max(...l.veils.map(v => v.visible ? v.material.opacity : 0)); };
  expect(veil('panas')).toBe(0);
  expect(veil('tumbang')).toBeGreaterThan(0.1);
  expect(veil('dingin')).toBeGreaterThan(0.1);
});
