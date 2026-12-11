import { hexToRgb, rgbToHex, lerpHex, lerpPalette, luminance } from '../src/core/color.js';

test('hex roundtrip', () => expect(rgbToHex(hexToRgb('#5E7C4A'))).toBe('#5e7c4a'));
test('lerpHex midpoint', () => expect(lerpHex('#000000', '#ffffff', 0.5)).toBe('#808080'));
test('lerpHex clamps t', () => expect(lerpHex('#000000', '#ffffff', 2)).toBe('#ffffff'));
test('lerpPalette interpolates every key', () => {
  const a = { skyTop: '#000000', skyBottom: '#000000', ground: '#000000', foliage: '#000000', accent: '#000000' };
  const b = { skyTop: '#ffffff', skyBottom: '#ffffff', ground: '#ffffff', foliage: '#ffffff', accent: '#ffffff' };
  expect(Object.values(lerpPalette(a, b, 1))).toEqual(Array(5).fill('#ffffff'));
});
test('luminance', () => {
  expect(luminance('#ffffff')).toBeCloseTo(1);
  expect(luminance('#000000')).toBe(0);
});
