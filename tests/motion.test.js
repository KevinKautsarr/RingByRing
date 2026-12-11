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
