import GUI from 'lil-gui';
import { CHAPTERS, chapterRanges } from '../core/chapters.js';

/**
 * Panel debug (hanya dengan ?debug): slider progres, lompat ke bab, nilai SceneState, fps, draw call.
 * `onProgress(p)` dipanggil saat slider/bab berubah.
 */
export function createDebugPanel({ onProgress, renderer }) {
  const gui = new GUI({ title: 'Rings of Time — debug' });
  const ranges = chapterRanges();
  const params = { progres: 0, bab: CHAPTERS[0].id, fps: 0, drawCalls: 0, bab_aktif: '', growth: 0, leafScale: 0, fallDeg: 0, wind: 0 };

  gui.add(params, 'progres', 0, 1, 0.001).onChange(p => onProgress(p)).listen();
  gui.add(params, 'bab', CHAPTERS.map(c => c.id)).onChange(id => {
    const r = ranges.find(x => x.id === id);
    params.progres = (r.start + r.end) / 2;
    onProgress(params.progres);
  });
  const info = gui.addFolder('Keadaan');
  for (const k of ['bab_aktif', 'growth', 'leafScale', 'fallDeg', 'wind', 'fps', 'drawCalls']) info.add(params, k).listen().disable();

  let frames = 0, last = performance.now();
  return {
    setProgress(p) { params.progres = p; },
    update(state) {
      frames++;
      const now = performance.now();
      if (now - last > 500) {
        params.fps = Math.round((frames * 1000) / (now - last));
        frames = 0;
        last = now;
      }
      params.drawCalls = renderer.info.render.calls;
      params.bab_aktif = `${state.chapter.id} ${state.chapter.local.toFixed(2)}`;
      params.growth = +state.growth.toFixed(2);
      params.leafScale = +state.leafScale.toFixed(2);
      params.fallDeg = +((state.fallAngle * 180) / Math.PI).toFixed(1);
      params.wind = +state.atmosphere.wind.toFixed(2);
    },
  };
}
