import { tube, Mesher, chainWeights, norm4 } from '../src/scene/skinKit.js';

test('a tube is skinned to at most four bones whose weights sum to one', () => {
  const m = new Mesher();
  const spans = [{ bone: 0, a: -Infinity, b: 1 }, { bone: 1, a: 1, b: Infinity }];
  tube(m, 6, 5, [0, 1, 0], i => ({ c: [0, 0, i * 0.4], t: [0, 0, 1], rw: 0.3, rh: 0.3 }), (i, p) => chainWeights(spans, p[2]), () => ({ r: 1, g: 1, b: 1 }));
  expect(m.count).toBeGreaterThan(0);
  for (let v = 0; v < m.count; v++) {
    const w = m.sw.slice(v * 4, v * 4 + 4);
    expect(w.length).toBe(4);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  }
  expect(norm4([[2, 1], [2, 1], [5, 2]]).i.slice(0, 2).sort()).toEqual([2, 5]);
});
