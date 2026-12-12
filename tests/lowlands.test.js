import * as THREE from 'three';
import { createLowlands } from '../src/scene/lowlands.js';

import { riverNetwork, nearWater, SPAN } from '../src/scene/lowlands.js';

test('the rivers are one connected network: branches join the main river, which runs into a lake', () => {
  const { rivers, lakes } = riverNetwork();
  expect(rivers.length).toBeGreaterThanOrEqual(4);
  expect(lakes.length).toBeGreaterThanOrEqual(2);
  const onLake = p => lakes.some(k => Math.hypot((p.x - k.x) / k.rx, (p.y - k.y) / k.ry) < 1.15);
  const onRiver = (p, self) => rivers.some((r, j) => j !== self && r.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.03));
  rivers.forEach((r, i) => {
    expect(r.length).toBeGreaterThan(15);
    const a = r[0], b = r[r.length - 1];
    // every river touches the rest of the water at one end at least
    expect(onLake(a) || onLake(b) || onRiver(a, i) || onRiver(b, i)).toBe(true);
  });
  // ...and the main one meanders
  const main = rivers[0];
  let flips = 0, prev = 0;
  for (let i = 2; i < main.length; i++) {
    const t = Math.sign(Math.sin(Math.atan2(main[i].y - main[i - 1].y, main[i].x - main[i - 1].x) - Math.atan2(main[i - 1].y - main[i - 2].y, main[i - 1].x - main[i - 2].x)));
    if (t && prev && t !== prev) flips++;
    if (t) prev = t;
  }
  expect(flips).toBeGreaterThanOrEqual(3);
});

test('mountains stand clear of the rivers and lakes; one great snow-capped cone and a pale craggy range', () => {
  const l = createLowlands(new THREE.Group());
  for (const m of l.mountains) expect(nearWater(m.position.x, m.position.z, m.userData.foot)).toBe(false);
  for (const p of l.pillars) expect(nearWater(p.position.x, p.position.z, p.userData.width + 1)).toBe(false);
  expect(l.mountains.filter(m => m.userData.kind === 'volcano').length).toBe(1);
  expect(l.mountains.filter(m => m.userData.kind === 'crag').length).toBeGreaterThanOrEqual(5);
  void SPAN;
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

import { mountainGeometry } from '../src/scene/lowlands.js';
import { mulberry32 } from '../src/core/scatter.js';

test('a mountain is a natural massif, not a straight cone: several summits, ridges and gullies', () => {
  const g = mountainGeometry(mulberry32(3), { w: 20, h: 18, peaks: 3 });
  const p = g.attributes.position;
  // the slope is not a straight line: heights along the way out vary well away from a cone's
  let off = 0, n = 0, highOffCentre = 0;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i)) / 20, y = p.getY(i) / 18;
    if (r > 0.05 && r < 0.95) { off += Math.abs(y - (1 - r)); n++; }
    if (r > 0.3 && y > 0.6) highOffCentre++;
  }
  expect(off / n).toBeGreaterThan(0.08);
  expect(highOffCentre).toBeGreaterThan(0); // more than one summit
  // colours blend up the slope: ground at the foot, forest, then rock near the top
  const bl = g.attributes.blend;
  let foot = 0, footN = 0, top = 0, topN = 0;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 18;
    if (y < 0.03) { foot += bl.getW(i); footN++; }
    if (y > 0.85) { top += bl.getY(i); topN++; }
  }
  expect(foot / footN).toBeGreaterThan(0.6);
  expect(top / topN).toBeGreaterThan(0.6);
  // its faces look up and out, so it shows from above
  const nrm = g.attributes.normal;
  let up = 0;
  for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) > 0) up++;
  expect(up / nrm.count).toBeGreaterThan(0.9);
});

test('every mountain in the world is shaped that way, with forest on its lower slopes', () => {
  const l = createLowlands(new THREE.Group());
  expect(l.mountains.length).toBeGreaterThanOrEqual(12);
  for (const m of l.mountains) {
    const mesh = m.getObjectByName('Massif');
    expect(mesh).toBeTruthy();
    expect(mesh.geometry.attributes.blend).toBeTruthy();
  }
  const snowy = m => { const b = m.getObjectByName('Massif').geometry.attributes.blend; for (let i = 0; i < b.count; i++) if (b.getZ(i) > 0.5) return true; return false; };
  expect(l.mountains.filter(snowy).length).toBeGreaterThanOrEqual(2);
});
test('far-off weather follows ours: rain veils in the storm, snow veils in winter, clear in summer', () => {
  const l = createLowlands(new THREE.Group());
  const veil = id => { l.apply(stateAt(id, 0.5)); return Math.max(...l.veils.map(v => v.visible ? v.material.opacity : 0)); };
  expect(veil('panas')).toBe(0);
  expect(veil('tumbang')).toBeGreaterThan(0.1);
  expect(veil('dingin')).toBeGreaterThan(0.1);
});

test('the rivers are tidy: smooth broad bends, no crossings, tributaries thin at their springs and wider downstream', () => {
  const { rivers } = riverNetwork();
  // smooth: no sharp kinks between neighbouring segments
  for (const r of rivers) {
    for (let i = 2; i < r.length; i++) {
      const a = Math.atan2(r[i].y - r[i - 1].y, r[i].x - r[i - 1].x), b = Math.atan2(r[i - 1].y - r[i - 2].y, r[i - 1].x - r[i - 2].x);
      expect(Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))).toBeLessThan(0.3);
    }
  }
  // no river crosses another (touching where a tributary joins is fine)
  const cross = (p, q, r, s) => {
    const d = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
    if (Math.abs(d) < 1e-12) return false;
    const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / d;
    const u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d;
    return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999;
  };
  let crossings = 0;
  for (let a = 0; a < rivers.length; a++) for (let b = a + 1; b < rivers.length; b++) {
    const A = rivers[a], B = rivers[b];
    for (let i = 1; i < A.length - 2; i++) for (let j = 1; j < B.length - 2; j++) if (cross(A[i - 1], A[i], B[j - 1], B[j])) crossings++;
  }
  expect(crossings).toBe(0);
  // widths: the main river is the widest; each tributary swells from a thin spring
  const main = rivers[0];
  for (const r of rivers.slice(1)) {
    expect(r[0].w).toBeLessThan(r[r.length - 1].w);
    expect(Math.max(...r.map(p => p.w))).toBeLessThanOrEqual(Math.max(...main.map(p => p.w)));
  }
});
