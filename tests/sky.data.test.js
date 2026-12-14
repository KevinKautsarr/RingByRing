import CHAPTERS from '../src/core/data/chapters.json';
import SKIES from '../src/core/data/skies.json';
import PALETTES from '../src/core/data/palettes.json';
import { getSceneState } from '../src/core/sceneState.js';
import { lerpDeep, hexToRgb } from '../src/core/color.js';
import { stateAt } from './helpers.js';

test('every chapter has a complete sky', () => {
  for (const { id } of CHAPTERS) {
    const s = SKIES[id];
    expect(s, id).toBeTruthy();
    expect(s.stops).toHaveLength(4);
    expect(s.stops[0][1]).toBe(1);
    expect(s.stops[3][1]).toBe(0);
    for (let k = 1; k < 4; k++) expect(s.stops[k][1]).toBeLessThan(s.stops[k - 1][1]);
    for (const k of ['cover', 'stretch', 'soft', 'height', 'lit', 'shade', 'rim']) expect(s.clouds[k], `${id}.${k}`).toBeDefined();
    for (const k of ['rays', 'milky']) expect(typeof s[k]).toBe('number');
    for (const k of ['size', 'azim', 'elev']) expect(typeof s.moon[k]).toBe('number');
    for (const k of ['gap', 'azim', 'elev']) expect(typeof s.storm[k]).toBe('number');
  }
});

const flat = (o, out = []) => {
  if (typeof o === 'number') out.push(o);
  else if (typeof o === 'string') out.push(...hexToRgb(o));
  else for (const v of Object.values(o)) flat(v, out);
  return out;
};

test('the sky blends continuously along the whole scroll, no gaps or NaN', () => {
  let prev = null;
  for (let p = 0; p <= 1.0000001; p += 0.001) {
    const v = flat(getSceneState(Math.min(1, p)).sky);
    v.forEach(x => expect(Number.isFinite(x)).toBe(true));
    if (prev) {
      // (moon & storm directions are the same in every chapter, so they never jump either)
      v.forEach((x, k) => expect(Math.abs(x - prev[k])).toBeLessThan(0.05));
    }
    prev = v;
  }
});

test('the horizon colour feeds fog and haze', () => {
  for (let p = 0; p < 1; p += 0.05) {
    const st = getSceneState(p);
    expect(st.palette.skyBottom).toBe(st.sky.stops[3][0]);
  }
});

test('the island lighting is unchanged: the ambient sky light keeps each chapter\'s own tint', () => {
  for (const { id } of CHAPTERS) expect(stateAt(id, 0.5).palette.skyTop, id).toBe(PALETTES.chapters[id].skyTop);
});

test('story text stays readable: light text on the dark skies, dark text on the bright ones', () => {
  for (const { id } of CHAPTERS) {
    expect(stateAt(id, 0.5).textTone, id).toBe(['intro', 'biji', 'tumbang'].includes(id) ? 'paper' : 'ink');
  }
});

test('lerpDeep blends colours, numbers and nested objects', () => {
  const r = lerpDeep({ a: '#000000', b: [0, { c: 2 }] }, { a: '#ffffff', b: [1, { c: 4 }] }, 0.5);
  hexToRgb(r.a).forEach(c => expect(Math.abs(c - 0.5)).toBeLessThan(1 / 255 + 1e-9));
  expect(r.b[0]).toBe(0.5);
  expect(r.b[1].c).toBe(3);
});

test('compass angles blend the short way round (350° → 10° passes 0°, not 180°)', () => {
  const r = lerpDeep({ moon: { azim: 350, elev: 30 } }, { moon: { azim: 10, elev: 50 } }, 0.5);
  expect(((r.moon.azim % 360) + 360) % 360).toBeCloseTo(0, 6);
  expect(r.moon.elev).toBe(40); // elevation is not a compass angle: plain blend
  expect(lerpDeep({ azim: 10 }, { azim: 350 }, 0.25).azim).toBeCloseTo(5, 6);
});
