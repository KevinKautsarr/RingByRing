import * as THREE from 'three';
import { trimShadowCasters } from '../src/core/shadows.js';

const mesh = (r, s = 1) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 4), new THREE.MeshStandardMaterial());
  m.castShadow = true;
  m.scale.setScalar(s);
  return m;
};

test('tiny meshes stop casting shadows (their shadow is a few texels), bigger ones keep theirs', () => {
  const root = new THREE.Group();
  const petal = mesh(0.03), stone = mesh(0.4), trunk = mesh(2), scaledUp = mesh(0.05, 10);
  root.add(petal, stone, trunk, scaledUp);
  const n = trimShadowCasters(root, 0.1);
  expect(n).toBe(1);
  expect(petal.castShadow).toBe(false);
  expect(stone.castShadow).toBe(true);
  expect(trunk.castShadow).toBe(true);
  expect(scaledUp.castShadow).toBe(true); // judged by its size in the world, not its raw geometry
});

test('something shrunk to nothing right now (it grows later) keeps its shadow', () => {
  const root = new THREE.Group();
  const growing = mesh(1, 0);
  root.add(growing);
  trimShadowCasters(root, 0.1);
  expect(growing.castShadow).toBe(true);
});

test('a mesh whose shadow was never on stays off, and nothing else is touched', () => {
  const root = new THREE.Group();
  const m = mesh(0.02);
  m.castShadow = false;
  m.receiveShadow = true;
  root.add(m);
  expect(trimShadowCasters(root, 0.1)).toBe(0);
  expect(m.receiveShadow).toBe(true);
});

test('instanced meshes (a whole field of small blades) keep their shadows', () => {
  const root = new THREE.Group();
  const field = new THREE.InstancedMesh(new THREE.ConeGeometry(0.02, 0.1, 3), new THREE.MeshStandardMaterial(), 200);
  field.castShadow = true;
  root.add(field);
  trimShadowCasters(root, 0.1);
  expect(field.castShadow).toBe(true);
});
