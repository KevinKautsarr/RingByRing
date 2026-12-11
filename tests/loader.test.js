// @vitest-environment jsdom
import { boot, createLoader, showStatic } from '../src/ui/loader.js';
import chapters from '../src/core/data/chapters.json';
import { renderChapters } from '../src/ui/story.js';

const fakeLoader = () => ({ fail: vi.fn(), done: vi.fn(), setProgress: vi.fn() });
beforeEach(() => { document.body.innerHTML = '<canvas id="scene"></canvas><main id="story"></main>'; });

test('falls back when assets fail', async () => {
  const loader = fakeLoader();
  const show = vi.fn();
  expect(await boot({ hasWebGL: true, load: () => Promise.reject(new Error('404')), loader, showStatic: show })).toBe('static');
  expect(loader.fail).toHaveBeenCalledWith("Couldn't load the 3D scene. Showing the illustrated version.");
  expect(show).toHaveBeenCalled();
});
test('no WebGL goes straight to static', async () => {
  const load = vi.fn();
  const show = vi.fn();
  expect(await boot({ hasWebGL: false, load, loader: fakeLoader(), showStatic: show })).toBe('static');
  expect(load).not.toHaveBeenCalled();
  expect(show).toHaveBeenCalled();
});
test('success path', async () => {
  const loader = fakeLoader();
  expect(await boot({ hasWebGL: true, load: async () => ({}), loader, showStatic: vi.fn() })).toBe('3d');
  expect(loader.done).toHaveBeenCalled();
});
test('times out after the limit', async () => {
  vi.useFakeTimers();
  const loader = fakeLoader();
  const show = vi.fn();
  const result = boot({ hasWebGL: true, load: () => new Promise(() => {}), loader, showStatic: show, timeoutMs: 20000 });
  await vi.advanceTimersByTimeAsync(20001);
  expect(await result).toBe('static');
  expect(loader.fail).toHaveBeenCalled();
  vi.useRealTimers();
});
test('loader ring follows progress and can fail', () => {
  const l = createLoader(document.body);
  const rings = document.querySelectorAll('.loader circle.loader__ring');
  const ring = rings[rings.length - 1];
  l.setProgress(0.5);
  expect(document.querySelector('.loader').getAttribute('aria-valuenow')).toBe('50');
  expect(Number(ring.style.strokeDashoffset)).toBeGreaterThan(0);
  expect(Number(rings[0].style.strokeDashoffset)).toBe(0);
  l.fail('Gagal');
  expect(document.querySelector('.loader__msg').textContent).toBe('Gagal');
});
test('static fallback adds one image per chapter and removes the canvas', () => {
  const sections = renderChapters(document.getElementById('story'), chapters);
  showStatic(sections, chapters);
  const imgs = document.querySelectorAll('.chapter img');
  expect(imgs).toHaveLength(10);
  expect(imgs[6].getAttribute('src')).toBe('/stills/gugur.webp');
  expect(imgs[6].getAttribute('alt')).toContain('Autumn');
  expect(document.getElementById('scene')).toBeNull();
  expect(document.body.classList.contains('is-static')).toBe(true);
});
test('a load that finishes after the timeout is told it was aborted', async () => {
  vi.useFakeTimers();
  const loader = fakeLoader();
  let signal;
  const load = s => { signal = s; return new Promise(r => setTimeout(r, 30000)); };
  const result = boot({ hasWebGL: true, load, loader, showStatic: vi.fn(), timeoutMs: 20000 });
  await vi.advanceTimersByTimeAsync(20001);
  expect(await result).toBe('static');
  expect(signal.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(10000);
  expect(loader.done).not.toHaveBeenCalled();
  vi.useRealTimers();
});
test('a failed load is also aborted so late work stops', async () => {
  let signal;
  await boot({ hasWebGL: true, load: s => { signal = s; return Promise.reject(new Error('404')); }, loader: fakeLoader(), showStatic: vi.fn() });
  expect(signal.aborted).toBe(true);
});
