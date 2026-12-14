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
  expect(a.islands.filter(i => i.userData.trees.length >= 8).length).toBeGreaterThanOrEqual(3);
  expect(count('Waterfall')).toBe(0);
  expect(a.islands.filter(i => i.userData.kind === 'pillar').length).toBeGreaterThanOrEqual(2);
  expect(new Set(a.islands.map(i => i.userData.kind)).size).toBeGreaterThanOrEqual(4);
});

test('their undersides are lumpy lifted earth, not cones: stacked uneven layers with chunks hanging below', () => {
  const a = createArchipelago(new THREE.Group());
  for (const isl of a.islands) {
    expect(isl.getObjectByName('Rock')).toBeTruthy();
    expect(isl.userData.layers).toBeGreaterThanOrEqual(3);
  }
  expect(a.islands.filter(i => i.userData.drips > 0).length).toBeGreaterThanOrEqual(6);
});

test('some islands float close together, joined by sagging mossy roots; one root reaches our island', () => {
  const a = createArchipelago(new THREE.Group());
  let pairs = 0;
  for (let i = 0; i < a.islands.length; i++) for (let j = i + 1; j < a.islands.length; j++) {
    if (a.islands[i].position.distanceTo(a.islands[j].position) < 10) pairs++;
  }
  expect(pairs).toBeGreaterThanOrEqual(2);
  expect(a.vines.length).toBeGreaterThanOrEqual(4);
  expect(a.vines.some(v => v.userData.from === 'main')).toBe(true);
  for (const v of a.vines) {
    const { start, end, mid } = v.userData;
    expect(mid.y).toBeLessThan(Math.min(start.y, end.y) - 0.3); // hangs down between its ends
  }
  expect(a.vines.filter(v => v.getObjectByName('Moss')).length).toBeGreaterThanOrEqual(2);
});

import { stateAt } from './helpers.js';

const trees = a => a.islands.flatMap(i => i.userData.trees);

test('trees on the other islands grow up alongside ours: saplings early on, grown through Growing, full after', () => {
  const a = createArchipelago(new THREE.Group());
  const avg = (id, l) => { a.apply(stateAt(id, l)); const t = trees(a); return t.reduce((s, x) => s + x.grow, 0) / t.length; };
  const early = avg('tunas', 0.5), mid = avg('tumbuh', 0.5), late = avg('panas', 0.5);
  expect(early).toBeLessThan(0.3);
  expect(mid).toBeGreaterThan(early + 0.2);
  expect(mid).toBeLessThan(late - 0.1);
  expect(late).toBeCloseTo(1, 2);
});

test('the other islands share our seasons: autumn colours, snow in winter', () => {
  const a = createArchipelago(new THREE.Group());
  const look = id => { a.apply(stateAt(id, 0.6)); const isl = a.islands[0]; return { top: isl.getObjectByName('Top').material.color.clone(), tree: isl.userData.mats.tree.color.clone() }; };
  const summer = look('panas'), autumn = look('gugur'), winter = look('dingin');
  expect(autumn.tree.r).toBeGreaterThan(summer.tree.r + 0.1);
  const sum = c => c.r + c.g + c.b;
  expect(sum(winter.top)).toBeGreaterThan(sum(summer.top) + 0.4);
});

test('a second, far tier of islands: scattered, some clustered, high and low, near the mountains, fading to silhouettes', () => {
  const a = createArchipelago(new THREE.Group());
  const d = a.distant;
  expect(d.length).toBeGreaterThanOrEqual(12);
  const rs = d.map(i => Math.hypot(i.position.x, i.position.z));
  expect(Math.min(...rs)).toBeGreaterThan(60);
  expect(Math.max(...rs)).toBeGreaterThan(140);
  const ys = d.map(i => i.position.y);
  expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(25);
  for (const i of d) expect(i.userData.haze).toBeGreaterThan(0.6);
  const close = d.filter((i, k) => d.some((j, m) => m !== k && i.position.distanceTo(j.position) < 14));
  expect(close.length).toBeGreaterThanOrEqual(4);
  const sizes = d.map(i => i.userData.size);
  expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(3);
});

// ---- pulau tetangga yang lebih besar: tempat wyvern beristirahat
import { sampleCamera } from '../src/core/cameraPath.js';
test('the neighbour island is big enough for a resting wyvern and still tied to the main island', () => {
  const a = createArchipelago(new THREE.Group());
  expect(a.neighbour.userData.size).toBeCloseTo(4, 1);
  expect(a.perch.y).toBeGreaterThan(a.neighbour.position.y);
  expect(a.vines.filter(v => v.userData.from === 'main' && v.userData.to === 12).length).toBe(2);
  // clear of the main island (radius about 4) with a gap
  expect(Math.hypot(a.neighbour.position.x, a.neighbour.position.z)).toBeGreaterThan(4 + 4 + 3);
});
test('the middle of the neighbour island is left open for the wyvern to lie on', () => {
  const a = createArchipelago(new THREE.Group());
  const trees = a.neighbour.userData.trees;
  expect(trees.length).toBeGreaterThan(0);
  trees.forEach(t => expect(Math.hypot(t.x, t.z)).toBeGreaterThan(4 * 0.6));
});
test('the story camera never passes through the enlarged neighbour island', () => {
  const a = createArchipelago(new THREE.Group());
  for (let p = 0; p <= 1; p += 0.002) {
    const s = sampleCamera(p);
    expect(new THREE.Vector3(...s.position).distanceTo(a.neighbour.position)).toBeGreaterThan(4 * 1.3);
  }
});

test('the dragon island gets a few details like the main island: grass, boulders, ferns, flowers — all round the rim, cheaply', () => {
  const a = createArchipelago(new THREE.Group());
  const det = a.neighbour.children.filter(o => o.name.startsWith('Detail'));
  const names = new Set(det.map(o => o.name));
  for (const n of ['DetailGrass', 'DetailBoulder', 'DetailFern', 'DetailFlowers']) expect(names.has(n)).toBe(true);
  expect(det.find(o => o.name === 'DetailBoulder').geometry.attributes.position.count).toBeGreaterThanOrEqual(3 * 60); // at least three boulders, merged into one mesh
  expect(det.length).toBeLessThanOrEqual(10); // few draw calls
  const size = a.neighbour.userData.size;
  const p = new THREE.Vector3();
  for (const o of det) {
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 7) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.matrix);
      expect(Math.hypot(p.x, p.z)).toBeGreaterThan(size * 0.58);
      expect(Math.hypot(p.x, p.z)).toBeLessThan(size * 1.02);
    }
  }
  // only the dragon island is dressed
  expect(a.islands[3].children.some(o => o.name.startsWith('Detail'))).toBe(false);
});

test('no floating island crashes into a mountain, hill or rock tower of the land below', async () => {
  const { createLowlands } = await import('../src/scene/lowlands.js');
  const scene = new THREE.Group();
  const arch = createArchipelago(scene);
  const low = createLowlands(scene);
  arch.clearOf(low);
  const solids = [
    ...low.mountains.map(m => ({ x: m.position.x, z: m.position.z, foot: m.userData.foot, top: m.position.y + m.userData.height })),
    ...low.hills.map(h => ({ x: h.x, z: h.z, foot: h.foot, top: h.baseY + h.height })),
    ...low.pillars.map(p => ({ x: p.position.x, z: p.position.z, foot: p.userData.width + 1, top: p.position.y + p.userData.height })),
  ];
  const box = new THREE.Box3();
  for (const isl of [...arch.islands, ...arch.distant]) {
    box.setFromObject(isl);
    const rad = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
    for (const s of solids) {
      const apart = Math.hypot(cx - s.x, cz - s.z) > s.foot + rad;
      const above = box.min.y > s.top + 1;
      expect(apart || above, `${isl.name} hits a solid at ${s.x.toFixed(0)},${s.z.toFixed(0)}`).toBe(true);
    }
  }
});

test('cheap to draw: each floating island is only a handful of meshes (parts merged, trees instanced)', () => {
  const a = createArchipelago(new THREE.Group());
  for (const isl of [...a.islands, ...a.distant]) {
    let n = 0;
    isl.traverse(o => { if (o.isMesh) n++; });
    expect(n, isl.name).toBeLessThanOrEqual(isl === a.neighbour ? 9 : 5);
  }
});

test('the instanced trees grow in place: at full size they stand on the island top, saplings are smaller', () => {
  const a = createArchipelago(new THREE.Group());
  const isl = a.islands.find(i => i.userData.trees.length >= 8);
  const mesh = isl.getObjectByName('Trees');
  expect(mesh.isInstancedMesh).toBe(true);
  expect(mesh.count).toBe(isl.userData.trees.length);
  const height = () => { const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); mesh.getMatrixAt(0, m); m.decompose(p, q, sc); return sc.y; };
  a.apply(stateAt('panas', 0.5));
  const full = height();
  expect(full).toBeCloseTo(isl.userData.trees[0].h, 5);
  a.apply(stateAt('tunas', 0.5));
  expect(height()).toBeLessThan(full * 0.3);
});
