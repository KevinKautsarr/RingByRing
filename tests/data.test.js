import chapters from '../src/core/data/chapters.json';
import palettes from '../src/core/data/palettes.json';
import keys from '../src/core/data/cameraKeys.json';
import atmosphere from '../src/core/data/atmosphere.json';

const IDS = ['intro', 'biji', 'tunas', 'tumbuh', 'semi', 'panas', 'gugur', 'dingin', 'tumbang', 'rumah'];

test('chapter ids & weights', () => {
  expect(chapters.map(c => c.id)).toEqual(IDS);
  expect(chapters.reduce((s, c) => s + c.weight, 0)).toBe(12.5); // rumah 2.5: judul, tur penghuni, epilog
});
test('every chapter has a full palette', () => {
  for (const id of IDS) expect(Object.keys(palettes.chapters[id]).sort())
    .toEqual(['accent', 'foliage', 'ground', 'skyBottom', 'skyTop']);
  expect(palettes.chapters.panas.foliage).toBe('#3F7D3A');
});
test('camera keys sorted, 14 keys (incl. sprout, sapling and resident tour), last is the closing shot', () => {
  expect(keys).toHaveLength(14);
  expect(keys.map(k => k.at)).toEqual([...keys.map(k => k.at)].sort((a, b) => a - b));
  expect(keys.at(-1).at).toBe(1);
  expect(keys.at(-1).id).toBe('akhir');
});
test('holds never overlap', () => {
  for (let i = 1; i < keys.length; i++)
    expect(keys[i - 1].at + keys[i - 1].hold / 2).toBeLessThan(keys[i].at - keys[i].hold / 2 + 1e-9);
});
test('atmosphere table', () => {
  for (const id of IDS) expect(atmosphere[id]).toBeDefined();
  expect(atmosphere.panas).toMatchObject({ sunElev: 65, sunAzim: 230, sunIntensity: 3.0, wind: 0.15, celestial: 'sun' });
  expect(atmosphere.tumbang).toMatchObject({ celestial: 'moon', wind: 1, fogNear: 6, fogFar: 22 });
});
