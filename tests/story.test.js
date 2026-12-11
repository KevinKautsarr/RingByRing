// @vitest-environment jsdom
import chapters from '../src/core/data/chapters.json';
import { renderChapters, renderEpilogue, applyTextState } from '../src/ui/story.js';
import epilogue from '../src/core/data/epilogue.json';
import { createProgressNav } from '../src/ui/progressNav.js';
import { createScrollHint } from '../src/ui/scrollHint.js';
import { createRestartButton } from '../src/ui/restartButton.js';
import { stateAt } from './helpers.js';

beforeEach(() => { document.body.innerHTML = ''; });

test('renders 10 chapters with numbering and exact copy', () => {
  const els = renderChapters(document.body, chapters);
  expect(els).toHaveLength(10);
  expect(els[3].querySelector('.chapter__num').textContent).toBe('04 / 10');
  expect(els[0].querySelector('h2').textContent).toBe('Rings of Time');
  expect(els[3].style.height).toBe('180vh');
  expect(els[0].querySelector('h2').getAttribute('tabindex')).toBe('-1');
});
test('text block follows textVisible and tone', () => {
  const els = renderChapters(document.body, chapters);
  applyTextState(els, stateAt('gugur', 0.5));
  const block = els[6].querySelector('.chapter__text');
  expect(block.style.opacity).toBe('1');
  expect(els[5].querySelector('.chapter__text').style.opacity).toBe('0');
  expect(document.body.dataset.tone).toBe(stateAt('gugur', 0.5).textTone);
});
test('progress nav marks active chapter and reports clicks', () => {
  const onSelect = vi.fn();
  const nav = createProgressNav(document.body, chapters, { onSelect });
  nav.setActive(4);
  expect(document.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
  nav.setActive(4);
  expect(document.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
  document.querySelectorAll('.nav__dot')[7].click();
  expect(onSelect).toHaveBeenCalledWith(7);
  expect(document.querySelectorAll('.nav__dot')[7].getAttribute('aria-label')).toContain('Winter');
});
test('scroll hint hides after first scroll and stays hidden', () => {
  const h = createScrollHint(document.body);
  const el = document.querySelector('.scroll-hint');
  h.update(0);
  expect(el.hidden).toBe(false);
  expect(el.textContent).toContain('Scroll to begin');
  h.update(0.05);
  expect(el.hidden).toBe(true);
  h.update(0);
  expect(el.hidden).toBe(true);
});
test('restart button appears at the end and restarts', () => {
  const onRestart = vi.fn();
  const r = createRestartButton(document.body, { onRestart });
  const btn = document.querySelector('button.restart');
  r.update(0.5);
  expect(btn.hidden).toBe(true);
  r.update(0.98);
  expect(btn.hidden).toBe(false);
  expect(btn.textContent).toContain('Start again');
  btn.click();
  expect(onRestart).toHaveBeenCalled();
});

import { runRestart, createCurtain } from '../src/ui/restartButton.js';
test('restart hides the jump behind a curtain: cover → jump → reveal → focus', async () => {
  const log = [];
  const curtain = { cover: async () => log.push('cover'), reveal: async () => log.push('reveal') };
  await runRestart({ curtain, jumpToTop: () => log.push('jump'), focus: () => log.push('focus'), reducedMotion: false });
  expect(log).toEqual(['cover', 'jump', 'reveal', 'focus']);
});
test('restart under reduced motion jumps instantly without a curtain', async () => {
  const log = [];
  const curtain = { cover: async () => log.push('cover'), reveal: async () => log.push('reveal') };
  await runRestart({ curtain, jumpToTop: () => log.push('jump'), focus: () => log.push('focus'), reducedMotion: true });
  expect(log).toEqual(['jump', 'focus']);
});
test('curtain element is decorative and starts hidden', async () => {
  const c = createCurtain(document.body);
  const el = document.querySelector('.curtain');
  expect(el.getAttribute('aria-hidden')).toBe('true');
  expect(el.style.opacity).toBe('0');
  await c.cover(10);
  expect(el.style.opacity).toBe('1');
  await c.reveal(10);
  expect(el.style.opacity).toBe('0');
});

test('epilogue sums up the journey and shows only at the very end', () => {
  const els = renderChapters(document.body, chapters);
  const ep = renderEpilogue(els.at(-1), epilogue);
  expect(ep.querySelector('h2').textContent).toBe('Full Circle');
  expect(ep.querySelectorAll('.epilogue__stage').length).toBe(6);
  expect(ep.textContent).toContain('Seed');
  applyTextState(els, stateAt('rumah', 0.2), ep);
  expect(ep.style.opacity).toBe('0');
  expect(ep.getAttribute('aria-hidden')).toBe('true');
  applyTextState(els, stateAt('rumah', 0.9), ep);
  expect(ep.style.opacity).toBe('1');
  expect(ep.getAttribute('aria-hidden')).toBe('false');
  // teks "A New Home" sudah memudar saat epilog tampil
  expect(els.at(-1).querySelector('.chapter__text').style.opacity).toBe('0');
});
test('all chapter copy is English', () => {
  expect(chapters.map(c => c.title)).toEqual([
    'Rings of Time', 'The Seed', 'The Sprout', 'Growing', 'Spring', 'Summer', 'Autumn', 'Winter', 'The Fall', 'A New Home',
  ]);
});
