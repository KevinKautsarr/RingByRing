import * as THREE from 'three';
import { guestPhase } from '../src/core/guestTimeline.js';
import { createTreeGuests, SPOTS } from '../src/scene/treeGuests.js';
import { stateAt } from './helpers.js';

const make = () => createTreeGuests(new THREE.Group(), { motion: { reducedMotion: false } });
const at = (g, id, l) => { g.apply(stateAt(id, l)); g.update(5); };

test('each guest arrives, stays, then leaves at the right moments of the story', () => {
  expect(guestPhase('robin', 'tumbuh', 0.9).phase).toBe('away');
  expect(guestPhase('robin', 'semi', 0.05).phase).toBe('arrive');
  expect(guestPhase('robin', 'semi', 0.5).phase).toBe('here');
  expect(guestPhase('robin', 'semi', 0.95).phase).toBe('leave');
  expect(guestPhase('robin', 'panas', 0.1).phase).toBe('away');
  expect(guestPhase('squirrel', 'panas', 0.05).phase).toBe('arrive');
  expect(guestPhase('squirrel', 'gugur', 0.08).phase).toBe('drop');
  expect(guestPhase('squirrel', 'gugur', 0.95).phase).toBe('leave');
  expect(guestPhase('squirrel', 'dingin', 0.5).phase).toBe('away');
  expect(guestPhase('woodpecker', 'gugur', 0.04).phase).toBe('arrive');
  expect(guestPhase('owl', 'dingin', 0.06).phase).toBe('arrive');
  expect(guestPhase('owl', 'tumbang', 0.12).phase).toBe('leave');
  expect(guestPhase('owl', 'tumbang', 0.3).phase).toBe('away');
});

test('the robin flies in from far away and lands on its nest; later flies off', () => {
  const g = make();
  const perch = () => g.objects.robin.position.clone();
  at(g, 'semi', 0.5);
  const nest = perch();
  at(g, 'semi', 0.01);
  expect(g.objects.robin.visible).toBe(true);
  expect(perch().distanceTo(nest)).toBeGreaterThan(3);
  at(g, 'semi', 0.159);
  expect(perch().distanceTo(nest)).toBeLessThan(0.15);
  at(g, 'semi', 0.99);
  expect(perch().distanceTo(nest)).toBeGreaterThan(3);
  expect(g.visibleIds()).not.toContain('robin'); // in flight: not tappable
});

test('the squirrel drops out of the leaves onto its branch, jumps to the ground in autumn, then climbs to its drey', () => {
  const g = make();
  const y = () => g.objects.squirrel.position.y;
  at(g, 'panas', 0.01);
  expect(y()).toBeGreaterThan(SPOTS.branchSquirrel.y + 0.5); // hidden up in the crown
  at(g, 'panas', 0.5);
  expect(y()).toBeCloseTo(SPOTS.branchSquirrel.y, 1);
  at(g, 'gugur', 0.09);
  expect(y()).toBeLessThan(SPOTS.branchSquirrel.y - 0.3);
  expect(y()).toBeGreaterThan(SPOTS.ground.y + 0.3);
  at(g, 'gugur', 0.5);
  expect(y()).toBeCloseTo(SPOTS.ground.y, 1);
  at(g, 'gugur', 0.93);
  expect(y()).toBeGreaterThan(1.5); // climbing the trunk
  at(g, 'gugur', 0.999);
  expect(g.objects.squirrel.position.distanceTo(SPOTS.drey)).toBeLessThan(0.4);
});

test('the woodpecker flies in, the owl flies in to the hollow and leaves before the storm', () => {
  const g = make();
  at(g, 'gugur', 0.3);
  const cling = g.objects.woodpecker.position.clone();
  at(g, 'gugur', 0.005);
  expect(g.objects.woodpecker.position.distanceTo(cling)).toBeGreaterThan(3);
  at(g, 'dingin', 0.5);
  const roost = g.objects.owl.position.clone();
  at(g, 'dingin', 0.01);
  expect(g.objects.owl.position.distanceTo(roost)).toBeGreaterThan(3);
  at(g, 'tumbang', 0.02);
  expect(g.objects.owl.visible).toBe(true);
  expect(g.objects.owl.position.distanceTo(roost)).toBeLessThan(0.05);
  at(g, 'tumbang', 0.23);
  expect(g.objects.owl.position.distanceTo(roost)).toBeGreaterThan(3);
  at(g, 'tumbang', 0.3);
  expect(g.objects.owl.visible).toBe(false);
});
