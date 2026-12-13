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

// ---- owner request: smoother, more winding rivers; rolling hills; karst towers; a waterfall
const turns = r => {
  let flips = 0, prev = 0, sharpest = 0;
  for (let i = 2; i < r.length; i++) {
    const a1 = Math.atan2(r[i - 1].y - r[i - 2].y, r[i - 1].x - r[i - 2].x), a2 = Math.atan2(r[i].y - r[i - 1].y, r[i].x - r[i - 1].x);
    const d = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));
    sharpest = Math.max(sharpest, Math.abs(d));
    const t = Math.abs(d) > 1e-4 ? Math.sign(d) : 0;
    if (t && prev && t !== prev) flips++;
    if (t) prev = t;
  }
  return { flips, sharpest };
};

test('every river winds through several bends, smoothly, with no straight stiff runs or sharp corners', () => {
  const { rivers } = riverNetwork();
  rivers.forEach(r => {
    const { flips, sharpest } = turns(r);
    expect(flips).toBeGreaterThanOrEqual(3);
    expect(sharpest).toBeLessThan(0.3); // no kinks between samples
  });
  expect(turns(rivers[0]).flips).toBeGreaterThanOrEqual(6);
});

test('rolling grassy hills scattered over the land, clear of water, mountains, pillars and each other', () => {
  const l = createLowlands(new THREE.Group());
  const hills = l.hills.filter(h => h.kind === 'roll');
  expect(hills.length).toBeGreaterThanOrEqual(30);
  const others = [
    ...l.mountains.map(m => ({ x: m.position.x, z: m.position.z, foot: m.userData.foot })),
    ...l.pillars.map(p => ({ x: p.position.x, z: p.position.z, foot: p.userData.width + 1 })),
  ];
  l.hills.forEach((h, i) => {
    expect(nearWater(h.x, h.z, h.foot * 0.9)).toBe(false);
    for (const o of others) expect(Math.hypot(h.x - o.x, h.z - o.z)).toBeGreaterThan((h.foot + o.foot) * 0.8);
    for (let j = 0; j < i; j++) expect(Math.hypot(h.x - l.hills[j].x, h.z - l.hills[j].z)).toBeGreaterThan((h.foot + l.hills[j].foot) * 0.6); // neighbours may touch at the feet, like real rolling hills
    const r = Math.hypot(h.x, h.z), surface = -30 - 600 + Math.sqrt(600 * 600 - r * r);
    expect(Math.abs(h.baseY - surface)).toBeLessThan(1.5); // rooted on the curved ground
  });
  for (const h of hills) expect(h.height / (h.foot * 2)).toBeLessThan(0.45); // low and wide, rounded
  // cheap: all hills are drawn in a couple of meshes
  expect(l.group.children.filter(o => o.name.startsWith('Hills')).length).toBeLessThanOrEqual(2);
});

test('hill feet melt into the ground colour, like the mountains', () => {
  const l = createLowlands(new THREE.Group());
  const mesh = l.group.getObjectByName('HillsRolling');
  const p = mesh.geometry.attributes.position, b = mesh.geometry.attributes.blend;
  let foot = 0, n = 0;
  for (let i = 0; i < p.count; i++) if (b.getW(i) > 0.9) foot++; else n++;
  expect(foot).toBeGreaterThan(0);
  expect(n).toBeGreaterThan(foot); // most of the hill is grass, only the rim blends
});

test('a few clusters of tall karst towers, like the hills of Guilin: steep rock faces, green crowns', () => {
  const l = createLowlands(new THREE.Group());
  const towers = l.hills.filter(h => h.kind === 'karst');
  expect(towers.length).toBeGreaterThanOrEqual(10);
  for (const t of towers) expect(t.height / (t.foot * 2)).toBeGreaterThan(0.8);
  const mesh = l.group.getObjectByName('HillsKarst');
  const g = mesh.geometry, p = g.attributes.position, b = g.attributes.blend;
  let steepRock = 0, steep = 0, flatRock = 0, flat = 0;
  const a = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); c.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a);
    const ny = Math.abs(c.cross(d).normalize().y), rock = b.getY(i);
    if (ny < 0.5) { steep++; steepRock += rock; } else if (ny > 0.85) { flat++; flatRock += rock; }
  }
  expect(steepRock / steep).toBeGreaterThan(0.5);
  expect(flatRock / flat).toBeLessThan(0.3);
});

test('a waterfall pours down a mountain face from halfway up to a pool at its foot', () => {
  const l = createLowlands(new THREE.Group());
  expect(l.waterfalls.length).toBeGreaterThanOrEqual(1);
  for (const w of l.waterfalls) {
    const { top, bottom, mountain } = w.userData;
    // starts about halfway up the mountain (owner asked: the first one was too tall)
    expect(top.y - mountain.position.y).toBeGreaterThan(mountain.userData.height * 0.4);
    expect(top.y - mountain.position.y).toBeLessThan(mountain.userData.height * 0.56);
    expect(top.y - bottom.y).toBeGreaterThan(mountain.userData.height * 0.3);
    expect(Math.abs(bottom.y - mountain.position.y)).toBeLessThan(mountain.userData.height * 0.2);
  }
});

test('the rock pillars are natural towers like the karst: cliff walls, a rounded green crown, feet melting into the ground', () => {
  const l = createLowlands(new THREE.Group());
  const a = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (const pl of l.pillars) {
    const mesh = pl.children.find(o => o.isMesh);
    const g = mesh.geometry, p = g.attributes.position, b = g.attributes.blend;
    expect(b).toBeTruthy();
    expect(pl.children.filter(o => o.isMesh).length).toBe(1); // one natural shape, no separate cap stuck on top
    let steepRock = 0, steep = 0, crown = 0, crownN = 0, foot = 0;
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); c.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a);
      const ny = Math.abs(c.cross(d).normalize().y);
      if (ny < 0.5) { steep++; steepRock += b.getY(i); }
      if (a.y > pl.userData.height * 0.85) { crownN++; crown += b.getY(i); }
      if (b.getW(i) > 0.9) foot++;
    }
    expect(steepRock / steep).toBeGreaterThan(0.5);
    expect(crown / crownN).toBeLessThan(0.35);
    expect(foot).toBeGreaterThan(0);
  }
});
