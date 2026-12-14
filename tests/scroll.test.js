// @vitest-environment jsdom
vi.hoisted(() => {
  window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
});
import { initScroll, snapProgress } from '../src/ui/scroll.js';

const reduced = { scrub: false, reducedMotion: true };
function setup(motion) {
  document.body.innerHTML = '<main id="story" style="height:5000px"></main>';
  const seen = [];
  const fades = [];
  const s = initScroll({
    trigger: document.getElementById('story'),
    motion,
    onProgress: p => seen.push(p),
    fade: swap => { fades.push(1); swap(); },
  });
  return { s, seen, fades };
}

test('reduced motion: progress getter returns the snapped rest point, not raw scroll', () => {
  const { s, seen } = setup(reduced);
  expect(s.progress).toBeCloseTo(snapProgress(0), 9);
  expect(seen.at(-1)).toBeCloseTo(snapProgress(0), 9);
});
test('reduced motion: a chapter change jumps straight to the rest point through a crossfade', () => {
  const { s, seen, fades } = setup(reduced);
  seen.length = 0;
  s.setRaw(0.62);
  expect(fades).toHaveLength(1);
  expect(seen).toEqual([snapProgress(0.62)]);
  s.setRaw(0.63); // same chapter: no new fade
  expect(fades).toHaveLength(1);
});
test('normal motion passes raw progress through', () => {
  const { s, seen } = setup({ scrub: 1, reducedMotion: false });
  s.setRaw(0.4);
  expect(seen.at(-1)).toBe(0.4);
  expect(s.progress).toBe(0.4);
});

test('reduced motion has a second rest point in the last chapter that shows the epilogue', async () => {
  const { getSceneState } = await import('../src/core/sceneState.js');
  expect(getSceneState(snapProgress(0.9)).epilogue).toBe(0);
  expect(getSceneState(snapProgress(0.99)).epilogue).toBe(1);
});
test('reduced motion also rests on the resident tour', async () => {
  const { getSceneState } = await import('../src/core/sceneState.js');
  const s = getSceneState(snapProgress(0.9));
  expect(s.residentLabels).toBe(1);
});

test('jumping to the last chapter lands on its title, not the epilogue', async () => {
  const { chapterRestProgress } = await import('../src/ui/scroll.js');
  const { getSceneState } = await import('../src/core/sceneState.js');
  const s = getSceneState(chapterRestProgress(9));
  expect(s.chapter.id).toBe('rumah');
  expect(s.textVisible).toBe(1);
  expect(s.epilogue).toBe(0);
});
