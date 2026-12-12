import * as THREE from 'three';
import { createResidents, logSurfaceY } from '../src/scene/residents.js';

const groundAt = (x, z) => -0.04 - 0.01 * x - 0.02 * z;
function make(motion = { reducedMotion: false }) {
  const root = new THREE.Group();
  const log = new THREE.Group();
  const r = createResidents(root, { log, motion, groundAt });
  r.apply({ habitatVisible: true, residents: [1, 1, 1, 1, 1, 1, 1] });
  const get = id => r.list.find(x => x.id === id).object;
  return { r, get };
}
const run = (r, t0, t1, dt, fn) => {
  for (let t = t0; t < t1; t += dt) {
    r.apply({ habitatVisible: true, residents: [1, 1, 1, 1, 1, 1, 1] });
    r.update(t);
    fn(t);
  }
};

test('the frog sits on the log, not floating beside it', () => {
  const { r, get } = make();
  const fr = get('frog');
  expect(fr.position.y).toBeCloseTo(logSurfaceY(fr.position.x, fr.position.z), 2);
  run(r, 0, 30, 0.1, () => {
    expect(fr.position.y).toBeGreaterThanOrEqual(logSurfaceY(fr.position.x, fr.position.z) - 0.005);
  });
});

test('the squirrel never sinks into or drifts off the log top', () => {
  const { r, get } = make();
  const sq = get('squirrel');
  const lifts = [];
  run(r, 0, 30, 0.05, () => {
    const lift = sq.position.y - logSurfaceY(sq.position.x, sq.position.z);
    expect(lift).toBeGreaterThanOrEqual(-0.005);
    lifts.push(lift);
  });
  // sebagian besar waktu kakinya di batang; melompat hanya sesaat
  expect(lifts.filter(v => v < 0.01).length / lifts.length).toBeGreaterThan(0.6);
});

test('the mouse runs on the ground when it leaves its hollow', () => {
  const { r, get } = make();
  const ms = get('mouse');
  let outside = 0;
  run(r, 0, 40, 0.05, () => {
    if (ms.position.z > 0.42) {
      outside++;
      expect(ms.position.y).toBeGreaterThanOrEqual(groundAt(ms.position.x, ms.position.z) - 0.005);
      expect(ms.position.y).toBeLessThan(groundAt(ms.position.x, ms.position.z) + 0.06);
    }
  });
  expect(outside).toBeGreaterThan(20);
});

test('every ground-dwelling resident casts a soft contact shadow under itself', () => {
  const { r, get } = make();
  r.update(3);
  for (const id of ['squirrel', 'mouse', 'frog']) {
    const o = get(id);
    const s = r.shadows[id];
    expect(s.visible).toBe(true);
    expect(Math.hypot(s.position.x - o.position.x, s.position.z - o.position.z)).toBeLessThan(0.02);
    expect(s.position.y).toBeLessThanOrEqual(o.position.y + 0.01);
  }
});

test('behaviour does not loop identically: the next stretch of time differs', () => {
  const { r, get } = make();
  const sq = get('squirrel');
  const trace = (a) => { const xs = []; run(r, a, a + 10, 0.5, () => xs.push(+sq.position.x.toFixed(3))); return xs.join(); };
  expect(trace(0)).not.toBe(trace(11));
});

test('animals blink now and then', () => {
  const { r } = make();
  const closed = [];
  run(r, 0, 12, 0.02, () => closed.push(r.parts.eyes.frog[0].scale.y < 0.5));
  expect(closed.some(Boolean)).toBe(true);
  expect(closed.filter(Boolean).length / closed.length).toBeLessThan(0.15);
});

test('reduced motion keeps everyone grounded and still', () => {
  const { r, get } = make({ reducedMotion: true });
  const fr = get('frog');
  const y = fr.position.y;
  r.update(5);
  expect(fr.position.y).toBe(y);
  expect(y).toBeCloseTo(logSurfaceY(fr.position.x, fr.position.z), 2);
});
