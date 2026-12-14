import { getSceneState } from '../src/core/sceneState.js';
import { lerpHex } from '../src/core/color.js';
import skies from '../src/core/data/skies.json';
import palettes from '../src/core/data/palettes.json';
import atmosphere from '../src/core/data/atmosphere.json';
import { at, stateAt } from './helpers.js';

test('no tree growth before tumbuh, full after', () => {
  expect(getSceneState(at('tunas', 0.9)).growth).toBe(0);
  expect(getSceneState(at('tumbuh', 0.5)).growth).toBeCloseTo(0.5);
  expect(getSceneState(at('panas', 0.5)).growth).toBe(1);
});
test('season visuals', () => {
  expect(getSceneState(at('semi', 0.5)).blossomVisible).toBe(true);
  expect(getSceneState(at('panas', 0.5)).blossomVisible).toBe(false);
  expect(getSceneState(at('dingin', 0.5))).toMatchObject({ leafScale: 0, snowCover: 1 });
  expect(getSceneState(at('gugur', 0.5)).particles.type).toBe('leaf');
});
test('palette is pure chapter palette mid-chapter, blended at boundary', () => {
  // the horizon colour comes from the painted-sky data (skies.json); the rest of the palette from palettes.json
  const horizon = id => skies[id].stops[3][0];
  expect(getSceneState(at('panas', 0.5)).palette).toEqual({ ...palettes.chapters.panas, skyBottom: horizon('panas') });
  expect(getSceneState(at('panas', 0)).palette.skyTop)
    .toBe(lerpHex(palettes.chapters.semi.skyTop, palettes.chapters.panas.skyTop, 0.5));
  expect(getSceneState(at('panas', 0)).palette.skyBottom)
    .toBe(lerpHex(horizon('semi'), horizon('panas'), 0.5));
});
test('tree falls during tumbang and stays fallen', () => {
  expect(getSceneState(at('tumbang', 0.3)).fallAngle).toBe(0);
  expect(getSceneState(at('tumbang', 0.9)).fallAngle).toBeCloseTo(88 * Math.PI / 180);
  expect(getSceneState(at('rumah', 0.5))).toMatchObject({ treeVisible: false, habitatVisible: true });
});
test('text tone follows sky luminance', () => {
  expect(getSceneState(at('biji', 0.5)).textTone).toBe('paper');
  expect(getSceneState(at('panas', 0.5)).textTone).toBe('ink');
});
test('atmosphere follows table and swaps to moon in storm', () => {
  expect(getSceneState(at('panas', 0.5)).atmosphere).toEqual(atmosphere.panas);
  expect(getSceneState(at('tumbang', 0.5)).sunMoonMix).toBe(1);
  expect(getSceneState(at('panas', 0.5)).sunMoonMix).toBe(0);
  expect(getSceneState(at('rumah', 1)).atmosphere.stars).toBeCloseTo(0.6);
});
test('environment life by season', () => {
  expect(getSceneState(at('panas', 0.5))).toMatchObject({ flowerScale: 1, perchedBirds: true, butterflies: true });
  expect(getSceneState(at('dingin', 0.5))).toMatchObject({ flowerScale: 0, perchedBirds: false, flock: false });
  expect(getSceneState(at('biji', 0.5)).undergroundDetail).toBe(1);
  expect(getSceneState(at('panas', 0.5)).undergroundDetail).toBe(0);
});
test('text only fully visible inside the hold zone', () => {
  expect(getSceneState(at('semi', 0.5)).textVisible).toBe(1);
  expect(getSceneState(at('semi', 0.05)).textVisible).toBe(0);
});
test('never returns NaN for any progress', () => {
  for (let p = -0.1; p <= 1.1; p += 0.001)
    for (const v of Object.values(getSceneState(p))) if (typeof v === 'number') expect(Number.isNaN(v)).toBe(false);
});

test('lightning strike happens right before the fall', () => {
  expect(stateAt('tumbang', 0.36).strike).toBe(1);
  expect(stateAt('tumbang', 0.3).strike).toBe(0);
  expect(stateAt('tumbang', 0.37).fallAngle).toBe(0);
  expect(stateAt('tumbang', 0.5).fallAngle).toBeGreaterThan(0);
  expect(stateAt('tumbang', 0.36).lightning).toBe(1);
});
test('fallen leaves pile up in autumn and get covered by snow', () => {
  expect(stateAt('panas', 0.5).leafLitter).toBe(0);
  expect(stateAt('gugur', 0.9).leafLitter).toBeGreaterThan(stateAt('gugur', 0.5).leafLitter);
  expect(stateAt('dingin', 0.6).leafLitter).toBe(0);
});

test('epilogue fades in late in the last chapter', () => {
  expect(stateAt('rumah', 0.3).epilogue).toBe(0);
  expect(stateAt('rumah', 0.9).epilogue).toBe(1);
  expect(stateAt('dingin', 0.9).epilogue).toBe(0);
});

test('the last chapter moves from title, to a tour of its residents, to the epilogue', () => {
  const title = stateAt('rumah', 0.12);
  expect(title.textVisible).toBe(1);
  expect(title.residentLabels).toBe(0);
  const tour = stateAt('rumah', 0.65);
  expect(tour.textVisible).toBe(0);
  expect(tour.residentLabels).toBe(1);
  expect(tour.residents.length).toBe(7);
  expect(tour.residents.every(v => v === 1)).toBe(true);
  expect(tour.epilogue).toBe(0);
  // penghuni muncul berurutan, tidak serempak
  const early = stateAt('rumah', 0.33).residents;
  expect(early[0]).toBeGreaterThan(0);
  expect(early[6]).toBe(0);
  const end = stateAt('rumah', 0.95);
  expect(end.residentLabels).toBe(0);
  expect(end.epilogue).toBe(1);
  expect(stateAt('dingin', 0.5).residents.every(v => v === 0)).toBe(true);
});
