import * as THREE from 'three';
import { createLogDetail, LOG_AXIS } from '../src/scene/logDetail.js';

const axisDist = p => {
  const rel = p.clone().sub(LOG_AXIS.base);
  const s = rel.dot(LOG_AXIS.dir);
  return { s, d: rel.addScaledVector(LOG_AXIS.dir, -s).length() };
};

const alongOut = (end, k) => {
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
  return { minA, maxA, n };
};

test('the snapped end bristles with tall pointed shards of wood; the far end is rounded and shows its rings', () => {
  const det = createLogDetail(new THREE.Group());
  expect(det.ends.length).toBe(2);
  const snapped = alongOut(det.ends[0], 0);
  expect(snapped.n).toBeGreaterThan(60);
  expect(snapped.minA).toBeGreaterThan(-0.05);
  expect(snapped.maxA).toBeGreaterThan(0.25);
  const far = alongOut(det.ends[1], 1);
  expect(far.minA).toBeGreaterThan(-0.05);
  expect(far.maxA).toBeLessThan(0.1);
  // growth rings: light and dark bands alternate going inward
  const face = det.ends[1].children[0];
  const p = face.geometry.attributes.position, c = face.geometry.attributes.color;
  const band = Array(6).fill(0).map(() => [0, 0]);
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i)) / 0.28;
    if (r > 0.95) continue;
    const b = Math.min(5, Math.floor(r * 6));
    band[b][0] += c.getX(i) + c.getY(i) + c.getZ(i); band[b][1]++;
  }
  const l = band.filter(b => b[1]).map(b => b[0] / b[1]);
  let flips = 0;
  for (let i = 2; i < l.length; i++) if (Math.sign(l[i] - l[i - 1]) !== Math.sign(l[i - 1] - l[i - 2])) flips++;
  expect(flips).toBeGreaterThanOrEqual(1);
  // the stump answers the log's break with its own shards
  det.stumpTop.updateMatrixWorld(true);
  const sb = new THREE.Box3().setFromObject(det.stumpTop);
  expect(sb.max.y - 0.36).toBeGreaterThan(0.25);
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


test('moss creeps over the log one clump at a time, each swelling slowly from nothing', () => {
  const det = createLogDetail(new THREE.Group());
  const sizes = () => {
    const m = new THREE.Matrix4(), s = new THREE.Vector3(), out = [];
    for (let i = 0; i < det.moss.count; i++) {
      det.moss.getMatrixAt(i, m); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
      out.push(s.length());
    }
    return out;
  };
  det.apply(1);
  const full = sizes();
  det.apply(0.5);
  const half = sizes().map((v, i) => v / full[i]);
  const grown = half.filter(k => k > 0.98).length, growing = half.filter(k => k > 0.02 && k < 0.98).length;
  expect(grown).toBeGreaterThan(full.length * 0.3);
  expect(grown).toBeLessThan(full.length * 0.7);
  expect(growing).toBeGreaterThan(2); // a few are still swelling at any moment
  expect(growing).toBeLessThan(full.length * 0.3); // not all at once
});
