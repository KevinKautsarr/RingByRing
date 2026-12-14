import { PerspectiveCamera } from 'three';
import { createRideSession, createScrollLock, fitRideCamera } from '../src/ride/rideSession.js';
import { rideAllowed } from '../src/core/device.js';

const run = (s, secs, ctx = { home: false }) => { for (let t = 0; t < secs; t += 1 / 60) s.step(1 / 60, ctx); };

test('a ride goes loading → takeoff → flying, and landing brings it home', () => {
  const s = createRideSession();
  expect(s.phase).toBe('idle');
  s.start(); expect(s.phase).toBe('loading');
  run(s, 1); expect(s.phase).toBe('loading'); // waits for the code
  s.loaded(); expect(s.phase).toBe('takeoff');
  run(s, 1); expect(s.phase).toBe('takeoff'); expect(s.u).toBeGreaterThan(0.3);
  run(s, 1.3); expect(s.phase).toBe('flying');
  run(s, 30); expect(s.phase).toBe('flying');
  s.land(); expect(s.phase).toBe('returning');
  run(s, 20); expect(s.phase).toBe('returning'); // until it is home
  s.step(1 / 60, { home: true }); expect(s.phase).toBe('landing');
  run(s, 2.6); expect(s.phase).toBe('done');
});

test('cancel during loading restores the story', () => {
  const s = createRideSession();
  s.start(); s.cancel();
  expect(s.phase).toBe('cancelled');
  expect(s.over).toBe(true);
  // Esc while loading cancels too
  const s2 = createRideSession(); s2.start(); s2.land(); expect(s2.phase).toBe('cancelled');
});

test('Esc during take-off turns it straight back into a landing', () => {
  const s = createRideSession();
  s.start(); s.loaded(); run(s, 1);
  const u = s.u;
  s.land();
  expect(s.phase).toBe('landing');
  expect(s.u).toBeCloseTo(1 - u, 1); // lands from where it got to, not from the top
});

const fakeDoc = () => {
  const cls = new Set();
  return {
    documentElement: { style: { overflow: 'auto' } },
    body: { classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) } },
  };
};

test('locking the page hides the story and stops scrolling; unlocking restores it exactly once', () => {
  const doc = fakeDoc();
  const calls = [];
  const lock = createScrollLock(doc, { scrollToProgress: (p, b) => calls.push([p, b]) });
  lock.lock(0.97);
  expect(doc.documentElement.style.overflow).toBe('hidden');
  expect(doc.body.classList.contains('is-riding')).toBe(true);
  lock.unlock(); lock.unlock();
  expect(doc.documentElement.style.overflow).toBe('auto');
  expect(doc.body.classList.contains('is-riding')).toBe(false);
  expect(calls).toEqual([[0.97, 'auto']]);
});

test('refuses to start outside rumah', () => {
  expect(rideAllowed({ chapter: { id: 'rumah', local: 0.5 } }, true)).toBe(true);
  expect(rideAllowed({ chapter: { id: 'rumah', local: 0.5 } }, false)).toBe(false);
  expect(rideAllowed({ chapter: { id: 'dingin', local: 0.9 } }, true)).toBe(false);
  expect(rideAllowed(null, true)).toBe(false);
});

test('resize while flying updates the camera aspect', () => {
  const camera = new PerspectiveCamera(50, 1, 0.1, 1000);
  let n = 0;
  const orig = camera.updateProjectionMatrix.bind(camera);
  camera.updateProjectionMatrix = () => { n++; orig(); };
  fitRideCamera(camera, { w: 1600, h: 800 });
  expect(camera.aspect).toBeCloseTo(2, 5);
  expect(n).toBe(1);
});
