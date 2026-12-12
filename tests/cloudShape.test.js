import { cloudGeometry } from '../src/scene/cloudShape.js';

test('a cloud is a soft heap of puffs: flat underside, bright top, shaded belly', () => {
  const g = cloudGeometry(3);
  const p = g.attributes.position, c = g.attributes.color;
  expect(p.count).toBeGreaterThan(800); // many rounded puffs, not a few facets
  let minY = Infinity, maxY = -Infinity, topL = 0, botL = 0, nt = 0, nb = 0;
  for (let i = 0; i < p.count; i++) { minY = Math.min(minY, p.getY(i)); maxY = Math.max(maxY, p.getY(i)); }
  for (let i = 0; i < p.count; i++) {
    const y = (p.getY(i) - minY) / (maxY - minY);
    const l = c.getX(i) + c.getY(i) + c.getZ(i);
    if (y > 0.8) { topL += l; nt++; }
    if (y < 0.1) { botL += l; nb++; }
  }
  expect(topL / nt).toBeGreaterThan(botL / nb + 0.25);
  expect(-minY).toBeLessThan(0.15 * maxY); // underside flattened
  expect(g.attributes.normal).toBeTruthy();
});

test('every cloud has its own shape', () => {
  const a = cloudGeometry(1), b = cloudGeometry(2);
  expect(a.attributes.position.count === b.attributes.position.count && a.attributes.position.getX(5) === b.attributes.position.getX(5)).toBe(false);
});
