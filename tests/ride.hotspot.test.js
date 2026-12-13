import { canRide } from '../src/core/device.js';
import { activeHotspots } from '../src/core/hotspots.js';
import { stateAt } from './helpers.js';

test('riding is for laptops: a fine pointer, no touch-first screen, at least 1024 px wide', () => {
  expect(canRide({ fine: true, coarse: false, width: 1280 })).toBe(true);
  expect(canRide({ fine: true, coarse: false, width: 900 })).toBe(false);
  expect(canRide({ fine: false, coarse: true, width: 1280 })).toBe(false);
  expect(canRide({ fine: true, coarse: true, width: 1366 })).toBe(false);
});

test('the ride hotspot shows only on laptops, once the dragon is awake', () => {
  const has = (s, ok) => activeHotspots(s, { canRide: ok }).some(h => h.id === 'ride');
  expect(has(stateAt('rumah', 0.5), true)).toBe(true);
  expect(has(stateAt('rumah', 0.95), true)).toBe(true);
  expect(has(stateAt('rumah', 0.5), false)).toBe(false);
  expect(has(stateAt('rumah', 0.2), true)).toBe(false);
  expect(has(stateAt('gugur', 0.5), true)).toBe(false);
});

test('without the laptop flag the other hotspots are unchanged', () => {
  const ids = s => activeHotspots(s).map(h => h.id);
  expect(ids(stateAt('rumah', 0.5))).not.toContain('ride');
  expect(ids(stateAt('rumah', 0.5))).toContain('log');
});
