import { getMotionConfig } from '../src/core/motion.js';

test('reduced motion disables motion effects', () => {
  expect(getMotionConfig({ reducedMotion: true, isTouch: false, width: 1440 }))
    .toMatchObject({ reducedMotion: true, scrub: false, particles: false, parallax: false, shake: false });
});
test('mobile budget', () => {
  expect(getMotionConfig({ reducedMotion: false, isTouch: true, width: 390 }))
    .toMatchObject({ maxParticles: 250, shadowSize: 1024, bloom: false, parallax: false, pixelRatioCap: 1.5 });
});
test('desktop defaults', () => {
  expect(getMotionConfig({ reducedMotion: false, isTouch: false, width: 1440 }))
    .toMatchObject({ scrub: 1, maxParticles: 600, shadowSize: 2048, bloom: true, parallax: true, pixelRatioCap: 2 });
});

import { smoothProgress } from '../src/core/motion.js';
test('smoothProgress eases toward the target (scrub inertia ~1 s)', () => {
  const after1s = Array.from({ length: 60 }).reduce(p => smoothProgress(p, 1, 1 / 60), 0);
  expect(after1s).toBeGreaterThan(0.9);
  expect(after1s).toBeLessThan(1);
  expect(smoothProgress(0, 1, 1 / 60)).toBeLessThan(0.1);
});
test('smoothProgress snaps when close and never overshoots', () => {
  expect(smoothProgress(0.99995, 1, 0.016)).toBe(1);
  expect(smoothProgress(0.5, 0.2, 10)).toBe(0.2);
  expect(smoothProgress(0.3, 0.3, 0.016)).toBe(0.3);
});
