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
  expect(g.visibleIds()).toEqual(['squirrel']);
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
