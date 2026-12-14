import * as THREE from 'three';
import { createTreeGuests } from '../src/scene/treeGuests.js';
import { stateAt } from './helpers.js';

const make = () => createTreeGuests(new THREE.Group(), { motion: { reducedMotion: false } });

test('each season brings its own guest to the tree', () => {
  const g = make();
  g.apply(stateAt('semi', 0.5));
  expect(g.visibleIds()).toEqual(['robin']);
  g.apply(stateAt('panas', 0.5));
  expect(g.visibleIds()).toEqual(['squirrel']);
  g.apply(stateAt('gugur', 0.5));
  expect(g.visibleIds()).toEqual(['squirrel', 'woodpecker']);
  g.apply(stateAt('dingin', 0.5));
  expect(g.visibleIds()).toEqual(['owl']);
  g.apply(stateAt('tumbuh', 0.5));
  expect(g.visibleIds()).toEqual([]);
  g.apply(stateAt('rumah', 0.5));
  expect(g.visibleIds()).toEqual([]);
});

test('a poked guest jumps and settles back on its perch', () => {
  const g = make();
  g.apply(stateAt('panas', 0.5));
  g.update(10);
  const rest = g.objects.squirrel.position.clone();
  g.poke('squirrel');
  g.update(10.3);
  expect(g.objects.squirrel.position.y).toBeGreaterThan(rest.y + 0.05);
  g.update(13);
  expect(g.objects.squirrel.position.distanceTo(rest)).toBeLessThan(1e-9);
});

test('the squirrel moves from the branch down to the roots in autumn', () => {
  const g = make();
  g.apply(stateAt('panas', 0.5));
  const summerY = g.objects.squirrel.position.y;
  g.apply(stateAt('gugur', 0.5));
  expect(g.objects.squirrel.position.y).toBeLessThan(summerY - 2);
});

test('a woodpecker carves the hollow in autumn, then flies off once it is done', () => {
  const g = make();
  g.apply(stateAt('gugur', 0.3));
  expect(g.visibleIds()).toContain('woodpecker');
  g.apply(stateAt('gugur', 0.95));
  expect(g.visibleIds()).not.toContain('woodpecker');
  g.apply(stateAt('semi', 0.5));
  expect(g.visibleIds()).not.toContain('woodpecker');
});

test('the hollow does not exist before autumn and grows while it is carved', () => {
  const g = make();
  g.apply(stateAt('panas', 0.9));
  expect(g.hollow.visible).toBe(false);
  g.apply(stateAt('gugur', 0.15));
  const early = g.hollow.scale.x;
  g.apply(stateAt('gugur', 0.6));
  expect(g.hollow.visible).toBe(true);
  expect(g.hollow.scale.x).toBeGreaterThan(early * 1.8);
  g.apply(stateAt('dingin', 0.5));
  expect(g.hollow.visible).toBe(true);
});

test('the hollow falls with the tree and ends where the mouse lives in the log', () => {
  const g = make();
  g.apply(stateAt('dingin', 0.5));
  const standing = g.hollow.position.clone();
  g.apply(stateAt('tumbang', 0.9));
  expect(g.hollow.visible).toBe(true);
  expect(g.hollow.position.distanceTo(standing)).toBeGreaterThan(2);
  // lubang batang tumbang, tempat tikus bersarang (residents.js HOLE)
  expect(g.hollow.position.distanceTo(new THREE.Vector3(-2.05, 0.1, 0.27))).toBeLessThan(0.15);
});

test('a guest ignores taps until its reaction has finished', () => {
  const g = make();
  g.apply(stateAt('dingin', 0.5));
  g.update(10);
  expect(g.poke('owl')).toBe(true);
  g.update(10.5);
  expect(g.poke('owl')).toBe(false);
  g.update(12);
  expect(g.poke('owl')).toBe(true);
});

test('the hollow is already dark bark-brown while the woodpecker is still carving it, same as in winter', () => {
  const g = createTreeGuests(new THREE.Group(), {});
  g.apply(stateAt('gugur', 0.4));
  const autumn = g.hollow.userData.rimMat.color.clone();
  g.apply(stateAt('dingin', 0.5));
  expect(autumn.getHexString()).toBe(g.hollow.userData.rimMat.color.getHexString());
  expect(autumn.r + autumn.g + autumn.b).toBeLessThan(1);
});

test('on a faceted trunk the hollow sits flat in the middle of one face, never across a crease', () => {
  const island = new THREE.Group();
  // 8-sided trunk whose edge points straight at +z, exactly where the hollow is first aimed
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 5, 8).translate(0, 2.5, 0), new THREE.MeshBasicMaterial());
  island.add(trunk);
  island.updateMatrixWorld(true);
  const g = createTreeGuests(island, { trunk });
  g.apply(stateAt('gugur', 0.8));
  const h = g.hollow;
  const ang = Math.atan2(h.position.x, h.position.z);
  // face centres sit halfway between the 45° edges: π/8 + k·π/4
  const step = Math.PI / 4;
  const rel = ang - Math.PI / 8;
  expect(Math.abs(rel - Math.round(rel / step) * step)).toBeLessThan(0.03);
  const r = Math.hypot(h.position.x, h.position.z);
  const faceWidth = 2 * r * Math.tan(Math.PI / 8);
  const holeWidth = 2 * 0.15 * 0.85 * h.scale.x * h.children[0].scale.x;
  expect(holeWidth).toBeLessThan(faceWidth * 0.9);
});

test('the woodpecker clings below the hollow and its beak lands on the lip of the hole it is carving', () => {
  const island = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 5, 8).translate(0, 2.5, 0), new THREE.MeshBasicMaterial());
  island.add(trunk);
  island.updateMatrixWorld(true);
  const g = createTreeGuests(island, { trunk });
  g.apply(stateAt('gugur', 0.3));
  g.update(0.5);
  const wp = g.objects.woodpecker;
  wp.updateMatrixWorld(true);
  const head = wp.userData.head.getWorldPosition(new THREE.Vector3());
  const beakTip = head.clone().add(new THREE.Vector3(0, 0, 0.1 * 1.7).applyQuaternion(wp.quaternion));
  const h = g.hollow;
  const lipY = h.position.y - 0.15 * 1.15 * 1.5 * 0.85;
  expect(Math.abs(beakTip.y - lipY)).toBeLessThan(0.08);
  expect(Math.hypot(beakTip.x - h.position.x, beakTip.z - h.position.z)).toBeLessThan(0.12);
});

test('the woodpecker carves the front of the trunk, so after the fall its hollow is the mouse door on the front of the log', () => {
  const island = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 5, 8).translate(0, 2.5, 0), new THREE.MeshBasicMaterial());
  island.add(trunk);
  island.updateMatrixWorld(true);
  const g = createTreeGuests(island, { trunk });
  g.apply(stateAt('gugur', 0.8));
  expect(g.hollow.position.z).toBeGreaterThan(0.25); // faces the viewer
  g.apply(stateAt('rumah', 0.5));
  expect(g.hollow.visible).toBe(true);
  const p = g.hollow.position;
  expect(p.x).toBeCloseTo(-2.05, 1);
  // sits on the log's surface (log axis y = 0.3 + 0.06·(x + 0.45), radius ≈ 0.29), on the camera side
  const axisY = 0.3 + 0.06 * (p.x + 0.45);
  expect(Math.hypot(p.y - axisY, p.z)).toBeCloseTo(0.29, 1);
  expect(p.z).toBeGreaterThan(0.2);
});
