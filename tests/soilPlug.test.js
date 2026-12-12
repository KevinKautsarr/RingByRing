import * as THREE from 'three';
import { soilOpen } from '../src/core/soilPlug.js';
import { createSoilPlug } from '../src/scene/soilPlug.js';
import { sampleCamera } from '../src/core/cameraPath.js';
import { getSceneState } from '../src/core/sceneState.js';
import { at, stateAt } from './helpers.js';

const open = (id, l) => soilOpen(stateAt(id, l).chapter);

test('the island is whole while the bird brings the seed', () => {
  for (let l = 0; l <= 0.85; l += 0.05) expect(open('intro', l)).toBe(0); // biji mendarat di l 0.75
});

test('the soil is fully open while the seed and sprout are shown underground', () => {
  for (let l = 0.35; l <= 1; l += 0.1) expect(open('biji', l)).toBe(1);
  for (let l = 0; l <= 1; l += 0.1) expect(open('tunas', l)).toBe(1);
});

test('it closes again while the sprout becomes a tree and stays closed for the rest of the story', () => {
  expect(open('tumbuh', 0.6)).toBe(0);
  for (const id of ['semi', 'panas', 'gugur', 'dingin', 'tumbang', 'rumah']) expect(open(id, 0.5)).toBe(0);
});

test('the soil has parted before the camera dives below the surface', () => {
  for (let p = 0; p < 0.2; p += 0.001) {
    const c = sampleCamera(p).position;
    const belowGround = c[1] < -0.05 && Math.hypot(c[0], c[2]) < 4 && c[2] > Math.abs(c[0]);
    if (belowGround) expect(soilOpen(getSceneState(p).chapter)).toBeGreaterThan(0.12);
  }
});

test('the plug halves sit flush when closed and move apart and fade when open', () => {
  const plug = createSoilPlug(fakeTerrain(), { motion: { reducedMotion: false } });
  plug.apply(stateAt('intro', 0.5));
  for (const h of plug.halves) {
    expect(h.position.length()).toBe(0);
    expect(h.visible).toBe(true);
  }
  expect(plug.opacity).toBe(1);
  plug.apply(stateAt('biji', 0.12));
  const [l, r] = plug.halves;
  expect(l.position.x).toBeLessThan(-0.05);
  expect(r.position.x).toBeGreaterThan(0.05);
  plug.apply(stateAt('tunas', 0.5));
  expect(plug.halves.every(h => !h.visible)).toBe(true);
});

test('under reduced motion the soil only fades, it does not slide', () => {
  const plug = createSoilPlug(fakeTerrain(), { motion: { reducedMotion: true } });
  plug.apply(getSceneState((at('intro', 0.86) + at('biji', 0.25)) / 2));
  for (const h of plug.halves) expect(h.position.length()).toBe(0);
  expect(plug.opacity).toBeLessThan(1);
});

test('the plug top is level with the island surface along its edges', () => {
  const plug = createSoilPlug(fakeTerrain(), { motion: { reducedMotion: false } });
  const top = plug.topHeightAt(2, 2.01); // tepat di dalam irisan, dekat dinding potongan
  expect(Math.abs(top - -0.3 * (8.04 / 16))).toBeLessThan(0.05);
});

function fakeTerrain() {
  const terrain = new THREE.Group();
  const mat = name => Object.assign(new THREE.MeshStandardMaterial(), { name });
  const ground = new THREE.Mesh(new THREE.BufferGeometry(), mat('Ground'));
  ground.name = 'Terrain';
  const cut = new THREE.Mesh(new THREE.BufferGeometry(), [mat('Soil1'), mat('Soil2'), mat('Soil3')]);
  cut.name = 'Cutaway';
  const under = new THREE.Mesh(new THREE.BufferGeometry(), [mat('RockUpper'), mat('RockLower')]);
  under.name = 'Underside';
  terrain.add(ground, cut, under);
  return terrain;
}

test('grass on the wedge is as sparse and short as on the rest of the island', () => {
  const grass = { geometry: new THREE.BoxGeometry(0.1, 0.3, 0.1), material: new THREE.MeshBasicMaterial() };
  const plug = createSoilPlug(fakeTerrain(), { motion: { reducedMotion: false }, grass });
  const ims = [];
  plug.root.traverse(o => { if (o.name === "SoilPlugGrass") ims.push(o); });
  expect(ims.length).toBe(2);
  const m = new THREE.Matrix4(), s = new THREE.Vector3();
  for (const im of ims) {
    expect(im.count).toBeLessThanOrEqual(45);
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, m); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
      expect(s.x).toBeLessThan(0.85);
    }
  }
});
