import * as THREE from 'three';
import { scatterOnDisc } from '../src/core/scatter.js';
import { createEnvironment } from '../src/scene/environment.js';
import { createAmbient } from '../src/scene/ambient.js';
import { getMotionConfig } from '../src/core/motion.js';
import { snapshot } from './fakes.js';
import { stateAt } from './helpers.js';

const desktopMotion = getMotionConfig({ reducedMotion: false, isTouch: false, width: 1440 });
const box = name => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial()), { name });

function fakeEnvAssets() {
  const environment = new THREE.Group();
  const flower = new THREE.Group();
  flower.name = 'Flower';
  flower.add(box('Flower_1'), box('Flower_2'));
  environment.add(box('GrassTuft'), flower, box('Pebble'), box('Worm'));
  for (let i = 0; i < 6; i++) environment.add(box(`Bush_0${i}`), box(`BuriedStone_0${i}`), box(`Cloud_0${i}`));
  for (let i = 0; i < 5; i++) environment.add(box(`FloatRock_0${i}`));
  for (let i = 0; i < 4; i++) environment.add(box(`OldRoot_0${i}`));
  for (let i = 0; i < 3; i++) environment.add(box(`FarIsland_0${i}`));
  return { environment };
}

// --- scatter
test('deterministic and inside the ring', () => {
  const a = scatterOnDisc({ count: 450, radius: 3.8, minRadius: 0.4, seed: 11 });
  expect(a).toEqual(scatterOnDisc({ count: 450, radius: 3.8, minRadius: 0.4, seed: 11 }));
  for (const p of a) {
    const r = Math.hypot(p.x, p.z);
    expect(r).toBeGreaterThanOrEqual(0.4);
    expect(r).toBeLessThanOrEqual(3.8);
  }
});
test('respects avoid circle', () => {
  const pts = scatterOnDisc({ count: 450, radius: 3.8, minRadius: 0.4, seed: 11, avoid: [{ x: 0.6, z: 1.2, r: 0.5 }] });
  expect(pts.every(p => Math.hypot(p.x - 0.6, p.z - 1.2) >= 0.5)).toBe(true);
  expect(pts).toHaveLength(450);
});
test('keeps out of the cutaway wedge', () => {
  const pts = scatterOnDisc({ count: 450, radius: 3.8, minRadius: 0.4, seed: 11, excludeAngle: [45, 135] });
  for (const p of pts) {
    const deg = (Math.atan2(p.z, p.x) * 180) / Math.PI;
    expect(deg > 45 && deg < 135).toBe(false);
  }
});

// --- environment
test('instance counts', () => {
  const env = createEnvironment(new THREE.Scene(), fakeEnvAssets(), desktopMotion);
  expect([env.groups.grass.count, env.groups.flowers.count, env.groups.pebbles.count]).toEqual([380, 80, 60]);
});
test('grass tufts vary in colour and height', () => {
  const env = createEnvironment(new THREE.Scene(), fakeEnvAssets(), desktopMotion);
  const g = env.groups.grass;
  expect(g.instanceColor).toBeTruthy();
  const a = new THREE.Color(), b = new THREE.Color();
  g.getColorAt(0, a);
  g.getColorAt(1, b);
  expect(a.equals(b)).toBe(false);
  const m = new THREE.Matrix4(), s = new THREE.Vector3();
  g.getMatrixAt(0, m);
  s.setFromMatrixScale(m);
  expect(s.y).not.toBeCloseTo(s.x, 3);
});
test('flowers follow flowerScale, underground follows chapter', () => {
  const assets = fakeEnvAssets();
  const env = createEnvironment(new THREE.Scene(), assets, desktopMotion);
  env.apply(stateAt('dingin', 0.5));
  expect(env.groups.flowers.visible).toBe(false);
  env.apply(stateAt('panas', 0.5));
  expect(env.groups.flowers.visible).toBe(true);
  env.apply(stateAt('biji', 0.5));
  expect(env.worm.root.visible).toBe(true);
  expect(assets.environment.getObjectByName('Worm').visible).toBe(false); // diganti cacing prosedural
  env.apply(stateAt('semi', 0.5));
  expect(env.worm.root.visible).toBe(false);
});
test('apply is history-independent', () => {
  const a = fakeEnvAssets(), b = fakeEnvAssets();
  createEnvironment(new THREE.Scene(), a, desktopMotion).apply(stateAt('dingin', 0.5));
  const eb = createEnvironment(new THREE.Scene(), b, desktopMotion);
  eb.apply(stateAt('semi', 0.5));
  eb.apply(stateAt('dingin', 0.5));
  expect(snapshot(b)).toEqual(snapshot(a));
});

// --- ambient
test('reduced motion freezes island and camera idle', () => {
  const a = createAmbient({ reducedMotion: true });
  expect(a.islandOffset(1.7)).toBe(0);
  expect(a.cameraIdle(3.2)).toEqual([0, 0, 0]);
  expect(a.cloudSpeed(1)).toBeCloseTo(0.25);
});
test('island bob amplitude and period', () => {
  const a = createAmbient({ reducedMotion: false });
  expect(a.islandOffset(1.5)).toBeCloseTo(0.05, 3);
  expect(a.islandOffset(6)).toBeCloseTo(a.islandOffset(0), 6);
});
test('fallen leaves on the ground follow leafLitter', () => {
  const env = createEnvironment(new THREE.Scene(), fakeEnvAssets(), desktopMotion);
  env.apply(stateAt('panas', 0.5));
  expect(env.groups.litter.count).toBe(0);
  env.apply(stateAt('gugur', 0.6));
  const mid = env.groups.litter.count;
  env.apply(stateAt('gugur', 0.95));
  expect(env.groups.litter.count).toBeGreaterThan(mid);
  expect(mid).toBeGreaterThan(0);
  env.apply(stateAt('dingin', 0.6));
  expect(env.groups.litter.count).toBe(0);
});

// --- awan tidak menghalangi kamera
function cloudyAssets() {
  const a = fakeEnvAssets();
  [-10, 30, 75, 120, 165, 215].forEach((deg, i) => {
    const c = a.environment.getObjectByName(`Cloud_0${i}`);
    const r = 8 + i;
    c.position.set(r * Math.cos(deg * Math.PI / 180), 2 + i * 0.8, -r * Math.sin(deg * Math.PI / 180));
  });
  return a;
}
test('clouds orbit beyond the camera path, so they never sweep through it', () => {
  const a = cloudyAssets();
  const env = createEnvironment(new THREE.Scene(), a, desktopMotion);
  env.apply(stateAt('panas', 0.5));
  for (let t = 0; t < 60; t += 0.5) {
    env.update(0.5, t, 1);
    for (let i = 0; i < 6; i++) {
      const c = a.environment.getObjectByName(`Cloud_0${i}`);
      expect(Math.hypot(c.position.x, c.position.z)).toBeGreaterThan(14);
    }
  }
});
test('a cloud that drifts close to the camera fades out instead of covering the view', () => {
  const a = cloudyAssets();
  const env = createEnvironment(new THREE.Scene(), a, desktopMotion);
  env.apply(stateAt('panas', 0.5));
  const cam = new THREE.PerspectiveCamera();
  const c = a.environment.getObjectByName('Cloud_00');
  env.update(0.016, 0, 1, cam);
  cam.position.copy(c.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 0, 1.5));
  cam.updateMatrixWorld();
  env.update(0.016, 0.016, 0, cam);
  expect(c.material.opacity).toBeLessThan(0.3);
  const far = a.environment.getObjectByName('Cloud_03');
  expect(far.material.opacity).toBeGreaterThan(0.9);
});

test('no small rocks float around the island', () => {
  const assets = fakeEnvAssets();
  createEnvironment(new THREE.Scene(), assets, desktopMotion);
  for (let i = 0; i < 5; i++) expect(assets.environment.getObjectByName(`FloatRock_0${i}`)?.visible ?? false).toBe(false);
});

test('far below lies a round green world: its surface curves away, so the horizon bends', () => {
  const scene = new THREE.Scene();
  createEnvironment(scene, fakeEnvAssets(), desktopMotion);
  const ground = scene.getObjectByName('Lowlands');
  ground.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(ground);
  expect(box.max.y).toBeLessThan(-20); // far below the island
  expect(box.max.y).toBeGreaterThan(-45);
  expect(box.min.y).toBeLessThan(-40); // far out it has dropped away: the surface curves
});

test('the few clouds are spread out: some far off by other islands, some low by the mountains, none crowding our island', () => {
  const scene = new THREE.Scene();
  const assets = fakeEnvAssets();
  const env = createEnvironment(scene, assets, desktopMotion);
  const cs = [];
  assets.environment.traverse(o => { if (/^Cloud_/.test(o.name) && o.visible) cs.push(o); });
  expect(cs.length).toBeLessThanOrEqual(6);
  const r = cs.map(o => Math.hypot(o.position.x, o.position.z));
  expect(Math.min(...r)).toBeGreaterThan(14);
  expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(15);
  expect(cs.some(o => o.position.y < -2)).toBe(true);
  expect(cs.some(o => o.position.y > 3)).toBe(true);
  void env;
});
