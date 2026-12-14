import { createIdleTurns } from '../src/core/idleTurns.js';

const DUR = { frog: 3.6, mouse: 4.8, squirrel: 5.5, woodpecker: 4.6 };
const make = (seed = 7) => createIdleTurns({ ids: Object.keys(DUR), durOf: id => DUR[id], seed });

/** Jalankan dari t0 sampai t1 per 1/30 s; kumpulkan giliran yang dimulai. */
function run(turns, t0, t1, ready = () => true) {
  const started = [];
  for (let t = t0; t <= t1; t += 1 / 30) {
    const turn = turns.update(t, ready(t));
    if (turn) started.push({ ...turn, t });
  }
  return started;
}

test('the first animal only starts a moment after the home appears, not the instant it does', () => {
  const s = run(make(), 0, 20);
  expect(s.length).toBeGreaterThan(0);
  expect(s[0].t).toBeGreaterThanOrEqual(2.5 - 1e-9);
  expect(s[0].t).toBeLessThan(4);
});

test('one animal at a time, a natural pause between them, and never the same one twice in a row', () => {
  const s = run(make(), 0, 300);
  expect(s.length).toBeGreaterThan(20);
  for (let i = 1; i < s.length; i++) {
    const prevEnd = s[i - 1].t + DUR[s[i - 1].id];
    const gap = s[i].t - prevEnd;
    expect(gap).toBeGreaterThanOrEqual(3 - 1 / 30);
    expect(gap).toBeLessThanOrEqual(7 + 1 / 30);
    expect(s[i].id).not.toBe(s[i - 1].id);
  }
  for (const id of Object.keys(DUR)) expect(s.some(x => x.id === id), id).toBe(true);
  // pauses vary (not a metronome)
  const gaps = s.slice(1).map((x, i) => x.t - (s[i].t + DUR[s[i].id]));
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(1.5);
});

test('each turn gets its own route variant', () => {
  const s = run(make(), 0, 200);
  s.forEach(x => { expect(x.variant).toBeGreaterThanOrEqual(0); expect(x.variant).toBeLessThan(1); });
  expect(new Set(s.map(x => x.variant.toFixed(3))).size).toBeGreaterThan(s.length * 0.8);
});

test('a visitor touching an animal always wins: nothing automatic starts until things settle again', () => {
  const turns = make();
  run(turns, 0, 30);
  turns.userPoked(30.2, 'mouse');
  const after = run(turns, 30.3, 60);
  expect(after.length).toBeGreaterThan(0);
  // the touched mouse runs 4.8 s, then the idle pause of 8 s applies
  expect(after[0].t).toBeGreaterThanOrEqual(30.2 + DUR.mouse + 8 - 1e-9);
});

test('a touch during an automatic turn does not cut it short or start a second animal on top', () => {
  const turns = make();
  const s = run(turns, 0, 6);
  expect(s).toHaveLength(1);
  const t = s[0].t + 0.5;
  turns.userPoked(t, s[0].id === 'frog' ? 'mouse' : 'frog');
  const after = run(turns, t + 1 / 30, t + 8);
  expect(after).toHaveLength(0);
});

test('when the home scrolls out of view the turns stop, and start again calmly when it returns', () => {
  const turns = make();
  const hidden = t => t < 10 || t > 40;
  const s = run(turns, 0, 60, t => !hidden(t));
  expect(s.every(x => x.t >= 10 + 2.5 - 1e-9 && x.t <= 40)).toBe(true);
  // back in view
  const back = run(turns, 60, 80, () => true);
  expect(back[0].t).toBeGreaterThanOrEqual(60 + 2.5 - 1e-9);
});

test('the same seed gives the same story (no hidden randomness)', () => {
  expect(run(make(3), 0, 120)).toEqual(run(make(3), 0, 120));
  expect(run(make(3), 0, 120)).not.toEqual(run(make(4), 0, 120));
});

test('a brief not-ready blip (a small scroll) never lets a second animal start while one is still going', () => {
  for (const seed of [1, 7, 2718]) {
    const turns = make(seed);
    let busyUntil = -1, started = -9;
    for (let t = 0; t < 150; t += 1 / 30) {
      const blip = t - started > 0.3 && t - started < 0.7; // the visitor scrolls a touch just after a trip starts
      const turn = turns.update(t, !blip);
      if (turn) {
        expect(t, `seed ${seed}`).toBeGreaterThanOrEqual(busyUntil);
        busyUntil = t + DUR[turn.id];
        started = t;
      }
    }
  }
});

test('a blip also keeps the rest after a visitor tap', () => {
  const turns = make(3);
  turns.update(0, true);
  turns.userPoked(1, 'frog');
  for (let t = 1; t < 1 + DUR.frog + 8 - 0.05; t += 1 / 30) {
    expect(turns.update(t, !(t > 2 && t < 2.3))).toBeNull();
  }
});
