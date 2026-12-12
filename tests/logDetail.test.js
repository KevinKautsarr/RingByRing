import * as THREE from 'three';
import { createLogDetail, LOG_AXIS } from '../src/scene/logDetail.js';

const axisDist = p => {
  const rel = p.clone().sub(LOG_AXIS.base);
  const s = rel.dot(LOG_AXIS.dir);
  return { s, d: rel.addScaledVector(LOG_AXIS.dir, -s).length() };
};

test('both log ends are broken: a jagged, splintered face instead of a flat cut', () => {
  const det = createLogDetail(new THREE.Group());
  expect(det.ends.length).toBe(2);
  det.ends.forEach((end, k) => {
    end.updateMatrixWorld(true);
    const out = k === 0 ? LOG_AXIS.dir.clone().negate() : LOG_AXIS.dir.clone();
    const tip = k === 0 ? LOG_AXIS.base : LOG_AXIS.base.clone().addScaledVector(LOG_AXIS.dir, LOG_AXIS.length);
    let minA = Infinity, maxA = -Infinity, n = 0;
    end.traverse(o => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        const a = v.sub(tip).dot(out);
        minA = Math.min(minA, a); maxA = Math.max(maxA, a); n++;
      }
    });
    expect(n).toBeGreaterThan(60);
    expect(minA).toBeGreaterThan(-0.05); // starts at the old cut face
    expect(maxA).toBeGreaterThan(0.15); // splinters stick out well beyond it
  });
});

test('moss hugs the log, mostly on top, some down the sides and at the ends, and spreads as the habitat grows', () => {
  const det = createLogDetail(new THREE.Group());
  det.apply(1);
  const m = det.moss, e = new THREE.Matrix4(), p = new THREE.Vector3();
  expect(m.count).toBeGreaterThan(80);
  let top = 0, side = 0, nearEnd = 0;
  for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, e); p.setFromMatrixPosition(e);
    const { s, d } = axisDist(p);
    const r = LOG_AXIS.radius(s);
    expect(d).toBeGreaterThan(r - 0.06);
    expect(d).toBeLessThan(r + 0.04);
    const rel = p.clone().sub(LOG_AXIS.base).addScaledVector(LOG_AXIS.dir, -s);
    if (rel.y > r * 0.5) top++;
    else side++;
    if (s < 0.35 || s > LOG_AXIS.length - 0.35) nearEnd++;
  }
  expect(top).toBeGreaterThan(m.count * 0.5);
  expect(side).toBeGreaterThan(m.count * 0.15);
  expect(nearEnd).toBeGreaterThan(4);
  expect(det.tufts.count).toBeGreaterThan(10);
  det.apply(0);
  expect(det.moss.count).toBe(0);
  expect(det.tufts.count).toBe(0);
  det.apply(0.5);
  expect(det.moss.count).toBeGreaterThan(0);
});
