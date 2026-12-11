import { chapterRanges, getChapterState } from '../src/core/chapters.js';

test('ranges are contiguous and end at 1', () => {
  const r = chapterRanges();
  expect(r[0].start).toBe(0);
  expect(r.at(-1).end).toBeCloseTo(1);
  r.slice(1).forEach((c, i) => expect(c.start).toBeCloseTo(r[i].end));
  expect(r[3].end - r[3].start).toBeCloseTo(1.5 / 12.5);
});
test('getChapterState mid-tumbuh', () => {
  const { start, end } = chapterRanges()[3];
  expect(getChapterState((start + end) / 2)).toMatchObject({ index: 3, id: 'tumbuh', local: 0.5 });
});
test('clamps out-of-range progress', () => {
  expect(getChapterState(-0.2)).toMatchObject({ id: 'intro', local: 0 });
  expect(getChapterState(1.3)).toMatchObject({ id: 'rumah', local: 1 });
});
