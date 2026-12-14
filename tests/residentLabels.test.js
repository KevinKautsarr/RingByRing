// @vitest-environment jsdom
import residents from '../src/core/data/residents.json';
import { createResidentLabels } from '../src/ui/residentLabels.js';
import { stateAt } from './helpers.js';

beforeEach(() => { document.body.innerHTML = ''; });
const pts = n => Array.from({ length: n }, (_, i) => ({ x: 100 + i * 50, y: 300, onScreen: true }));

test('one labelled pin per resident with its benefit', () => {
  const l = createResidentLabels(document.body, residents);
  const pins = document.querySelectorAll('.resident');
  expect(pins.length).toBe(7);
  expect(pins[5].textContent).toContain('Squirrel');
  expect(pins[5].textContent).toContain('stash food');
  expect(document.querySelector('.residents').getAttribute('aria-label')).toBe('Who lives in the fallen log');
  l.update(stateAt('rumah', 0.12), pts(7));
  expect(document.querySelector('.residents').hidden).toBe(true);
});
test('pins follow their anchors and appear in order during the tour', () => {
  const l = createResidentLabels(document.body, residents);
  l.update(stateAt('rumah', 0.36), pts(7));
  const pins = [...document.querySelectorAll('.resident')];
  expect(document.querySelector('.residents').hidden).toBe(false);
  expect(pins[1].style.transform).toContain('150px');
  expect(pins[0].classList.contains('is-in')).toBe(true);
  expect(pins[6].classList.contains('is-in')).toBe(false);
});
test('tapping a pin opens its card (touch layouts show only the name until tapped)', () => {
  createResidentLabels(document.body, residents);
  const btn = document.querySelectorAll('.resident button')[2];
  expect(btn.getAttribute('aria-expanded')).toBe('false');
  btn.click();
  expect(btn.getAttribute('aria-expanded')).toBe('true');
  expect(btn.closest('.resident').classList.contains('is-open')).toBe(true);
});
