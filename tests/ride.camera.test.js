import { createChaseCamera } from '../src/ride/chaseCamera.js';
import { createRideInput } from '../src/ride/input.js';

const st = (o = {}) => ({ position: { x: 0, y: 20, z: 0 }, heading: 0, pitch: 0, bank: 0, speed: 12, flap: 0.35, ...o });
const still = { yaw: 0, pitch: 0 };
const bearing = (cam, s) => Math.atan2(s.position.x - cam.position[0], s.position.z - cam.position[2]);
const settle = (c, s, look = still, secs = 5) => { let r; for (let t = 0; t < secs; t += 1 / 60) r = c.update(s, look, 1 / 60); return r; };

test('the camera sits behind and above the dragon and lags a little on turns', () => {
  const c = createChaseCamera();
  const s = st();
  const r = settle(c, s);
  expect(r.position[0]).toBeCloseTo(0, 1);
  expect(Math.abs(r.position[1] - (20 + 4.5))).toBeLessThan(0.5);
  expect(Math.abs(r.position[2] - -14)).toBeLessThan(0.5);
  expect(r.target[2]).toBeGreaterThan(0); // looks a little ahead
  s.heading = 0.5;
  const a = c.update(s, still, 1 / 60);
  expect(Math.abs(bearing(a, s) - 0.5)).toBeGreaterThan(0.1);
  const b = settle(c, s, still, 3);
  expect(Math.abs(bearing(b, s) - 0.5)).toBeLessThan(0.02);
});

test('following a moving dragon does not fall behind', () => {
  const c = createChaseCamera();
  const s = st({ speed: 26 });
  let r;
  for (let t = 0; t < 5; t += 1 / 60) { s.position.z += 26 / 60; r = c.update(s, still, 1 / 60); }
  expect(Math.abs(s.position.z - r.position[2] - 14)).toBeLessThan(0.5);
});

test('dragging swings the camera round the dragon and it drifts back when released', () => {
  const t = new EventTarget();
  const inp = createRideInput(t);
  const c = createChaseCamera();
  const s = st();
  settle(c, s);
  const down = new Event('pointerdown'); down.button = 0; down.clientX = 100; down.clientY = 100; t.dispatchEvent(down);
  const move = new Event('pointermove'); move.clientX = 400; move.clientY = 100; t.dispatchEvent(move);
  expect(Math.abs(inp.look.yaw)).toBeGreaterThan(0.5);
  const r = settle(c, s, inp.look, 2);
  expect(Math.abs(bearing(r, s))).toBeGreaterThan(0.5);
  t.dispatchEvent(new Event('pointerup'));
  for (let k = 0; k < 120; k++) inp.update(1 / 60);
  expect(Math.abs(inp.look.yaw)).toBeLessThan(0.05);
  inp.dispose();
});

test('the view widens at speed', () => {
  const slow = settle(createChaseCamera(), st({ speed: 12 }));
  const fast = settle(createChaseCamera(), st({ speed: 26 }));
  expect(fast.fov).toBeGreaterThan(slow.fov + 6);
});

const key = (t, type, code) => { const e = new Event(type, { cancelable: true }); e.code = code; t.dispatchEvent(e); return e; };

test('keys map to throttle, turn and climb; Esc asks to land', () => {
  const t = new EventTarget();
  let landed = 0;
  const inp = createRideInput(t, { onLand: () => landed++ });
  expect(inp.read()).toEqual({ throttle: 0, turn: 0, climb: 0 });
  key(t, 'keydown', 'KeyW'); expect(inp.read().throttle).toBe(1);
  key(t, 'keyup', 'KeyW'); key(t, 'keydown', 'ArrowDown'); expect(inp.read().throttle).toBe(-1);
  key(t, 'keyup', 'ArrowDown');
  // heading 0 faces +z, so the screen's right is −x: D turns right = heading goes down
  key(t, 'keydown', 'KeyD'); expect(inp.read().turn).toBe(-1); key(t, 'keyup', 'KeyD');
  key(t, 'keydown', 'ArrowLeft'); expect(inp.read().turn).toBe(1); key(t, 'keyup', 'ArrowLeft');
  const sp = key(t, 'keydown', 'Space'); expect(inp.read().climb).toBe(1); expect(sp.defaultPrevented).toBe(true);
  key(t, 'keyup', 'Space'); key(t, 'keydown', 'ShiftRight'); expect(inp.read().climb).toBe(-1); key(t, 'keyup', 'ShiftRight');
  key(t, 'keydown', 'Escape'); expect(landed).toBe(1);
  inp.dispose();
  key(t, 'keydown', 'KeyW'); expect(inp.read().throttle).toBe(0); // disposed: no longer listening
});

test('blur releases every key', () => {
  const t = new EventTarget();
  const inp = createRideInput(t);
  key(t, 'keydown', 'KeyW'); key(t, 'keydown', 'KeyA');
  t.dispatchEvent(new Event('blur'));
  expect(inp.read()).toEqual({ throttle: 0, turn: 0, climb: 0 });
  inp.dispose();
});
