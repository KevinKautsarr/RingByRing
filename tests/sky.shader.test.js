import * as THREE from 'three';
import { createSky } from '../src/scene/sky.js';
import { stateAt } from './helpers.js';

const uniformsOf = sky => sky.dome.material.uniforms;

test('the dome paints what the scene state says', () => {
  const sky = createSky(new THREE.Group());
  const st = stateAt('panas', 0.5);
  sky.apply(st);
  const u = uniformsOf(sky);
  expect(u.cloudCover.value).toBe(st.sky.clouds.cover);
  expect(u.cloudStretch.value).toBe(st.sky.clouds.stretch);
  expect('#' + u.stops.value[3].getHexString()).toBe(st.sky.stops[3][0].toLowerCase());
  expect('#' + u.stops.value[0].getHexString()).toBe(st.sky.stops[0][0].toLowerCase());
  expect(u.stopH.value).toEqual(st.sky.stops.map(s => s[1]));
  expect(u.rays.value).toBe(st.sky.rays);
  expect('#' + u.cloudLit.value.getHexString()).toBe(st.sky.clouds.lit.toLowerCase());
});

test('clouds drift with the wind, and stand still for reduced motion', () => {
  const moving = createSky(new THREE.Group());
  moving.apply(stateAt('gugur', 0.5));
  moving.update(0);
  const a = uniformsOf(moving).drift.value.clone();
  for (let t = 0; t <= 10; t += 1 / 60) moving.update(t); // frame by frame (a long jump is capped on purpose)
  expect(uniformsOf(moving).drift.value.distanceTo(a)).toBeGreaterThan(0.01);

  const still = createSky(new THREE.Group(), { reducedMotion: true });
  still.apply(stateAt('gugur', 0.5));
  still.update(0);
  const b = uniformsOf(still).drift.value.clone();
  for (let t = 0; t <= 10; t += 1 / 60) still.update(t);
  expect(uniformsOf(still).drift.value.distanceTo(b)).toBe(0);
});

test('phones get a lighter sky shader', () => {
  expect(createSky(new THREE.Group(), { mobile: true }).dome.material.defines.OCTAVES).toBe(3);
  expect(createSky(new THREE.Group()).dome.material.defines.OCTAVES).toBe(4);
});

test('the dome follows the camera anywhere, so the horizon never shows a seam while riding', () => {
  const sky = createSky(new THREE.Group());
  sky.apply(stateAt('rumah', 0.5));
  const cam = { position: new THREE.Vector3(120, 40, -90) };
  sky.follow(cam);
  expect(sky.dome.position.distanceTo(cam.position)).toBe(0);
});

test('a crescent moon only on the starry night chapters, a storm break only in the storm', () => {
  const sky = createSky(new THREE.Group());
  sky.apply(stateAt('intro', 0.5));
  expect(uniformsOf(sky).moonSize.value).toBeGreaterThan(0);
  expect(uniformsOf(sky).milky.value).toBeGreaterThan(0);
  sky.apply(stateAt('panas', 0.5));
  expect(uniformsOf(sky).moonSize.value).toBe(0);
  expect(uniformsOf(sky).stormGap.value).toBe(0);
  sky.apply(stateAt('tumbang', 0.5));
  expect(uniformsOf(sky).stormGap.value).toBeGreaterThan(0);
  // directions are unit vectors
  expect(uniformsOf(sky).moonDir.value.length()).toBeCloseTo(1, 5);
  expect(uniformsOf(sky).stormDir.value.length()).toBeCloseTo(1, 5);
});

test('coming back to a hidden tab does not make the clouds jump', () => {
  const sky = createSky(new THREE.Group());
  sky.apply(stateAt('gugur', 0.5));
  sky.update(0);
  const a = uniformsOf(sky).drift.value.clone();
  sky.update(600); // ten minutes in the background
  expect(uniformsOf(sky).drift.value.distanceTo(a)).toBeLessThan(0.01);
});

test('under the crescent moon there is no second glowing sun in the night sky', () => {
  const scene = new THREE.Group();
  const sky = createSky(scene);
  const sunSprite = () => scene.children.filter(o => o.isSprite)[0];
  sky.apply(stateAt('intro', 0.5));
  expect(sunSprite().material.opacity).toBe(0);
  expect(uniformsOf(sky).sunGlow.value).toBe(0);
  sky.apply(stateAt('tunas', 0.5));
  expect(sunSprite().material.opacity).toBeGreaterThan(0.3);
  expect(uniformsOf(sky).sunGlow.value).toBeGreaterThan(0.3);
});

test('cloud noise comes from a small texture made in code (cheap to sample, nothing downloaded) that tiles without seams', () => {
  const tex = uniformsOf(createSky(new THREE.Group())).noiseTex.value;
  expect(tex.isDataTexture).toBe(true);
  expect(tex.wrapS).toBe(THREE.RepeatWrapping);
  expect(tex.wrapT).toBe(THREE.RepeatWrapping);
  expect(tex.image.width).toBeLessThanOrEqual(256);
  // the same texture is reused, not rebuilt for every sky
  expect(uniformsOf(createSky(new THREE.Group())).noiseTex.value).toBe(tex);
});

test('every pow() in the sky shader has a base that can never be negative (undefined on Apple/Metal and some phone GPUs)', () => {
  const src = createSky(new THREE.Group()).dome.material.fragmentShader;
  const bases = [...src.matchAll(/pow\(\s*([^,]+),/g)].map(m => m[1].trim());
  expect(bases.length).toBeGreaterThan(0);
  for (const b of bases) expect(['sunD'], `pow(${b}, …)`).toContain(b); // sunD = max(dot, 0)
});

test('sun direction can be written into an existing vector (no new vector every frame)', async () => {
  const { sunDirection } = await import('../src/scene/stage.js');
  const out = new THREE.Vector3(9, 9, 9);
  expect(sunDirection(30, 90, out)).toBe(out);
  expect(out.x).toBeCloseTo(Math.cos(Math.PI / 6), 6);
  expect(out.y).toBeCloseTo(0.5, 6);
  expect(out.z).toBeCloseTo(0, 6);
  expect(sunDirection(0, 0).z).toBeCloseTo(1, 6); // without a target it still returns a fresh vector
});

test('applying the sky keeps writing into the same direction vectors', () => {
  const sky = createSky(new THREE.Group());
  const u = uniformsOf(sky);
  const [moon, storm, sun] = [u.moonDir.value, u.stormDir.value, u.sunDir.value];
  sky.apply(stateAt('intro', 0.5));
  sky.apply(stateAt('tumbang', 0.5));
  expect(u.moonDir.value).toBe(moon);
  expect(u.stormDir.value).toBe(storm);
  expect(u.sunDir.value).toBe(sun);
});

test('the crescent stays well-formed wherever the moon is tuned, even straight overhead', () => {
  const sky = createSky(new THREE.Group());
  for (const elev of [0, 35, 85, 90]) {
    const st = stateAt('intro', 0.5);
    sky.apply({ ...st, sky: { ...st.sky, moon: { ...st.sky.moon, elev } } });
    const bite = uniformsOf(sky).moonBite.value;
    for (const c of bite.toArray()) expect(Number.isFinite(c), `elev ${elev}`).toBe(true);
    expect(bite.length()).toBeCloseTo(1, 5);
    const gap = bite.angleTo(uniformsOf(sky).moonDir.value);
    expect(gap).toBeGreaterThan(0.01);   // the bite is offset from the disc…
    expect(gap).toBeLessThan(0.06);      // …by about the moon's radius
  }
});

test('the sun rays never ask atan for the angle of a zero vector (sun centre)', () => {
  const src = createSky(new THREE.Group()).dome.material.fragmentShader;
  for (const m of src.matchAll(/atan\(([^;]+)\);/g)) expect(m[1], 'atan args').toMatch(/1e-/);
});
