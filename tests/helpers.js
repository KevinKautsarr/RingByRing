import { chapterRanges } from '../src/core/chapters.js';
import { getSceneState } from '../src/core/sceneState.js';

/** Progres global untuk posisi `local` (0–1) di dalam bab `id`. */
export function at(id, local) {
  const r = chapterRanges().find(c => c.id === id);
  return r.start + local * (r.end - r.start);
}

export const stateAt = (id, local) => getSceneState(at(id, local));
