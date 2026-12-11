import './styles/main.css';
import { Group } from 'three';
import { getSceneState } from './core/sceneState.js';
import { sampleCamera } from './core/cameraPath.js';
import { getMotionConfig } from './core/motion.js';
import { createStage } from './scene/stage.js';
import { loadAssets } from './scene/assets.js';
import { createTreeController } from './scene/treeController.js';

const canvas = document.getElementById('scene');
const motion = getMotionConfig({
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  isTouch: matchMedia('(pointer: coarse)').matches,
  width: innerWidth,
});
const stage = createStage(canvas, motion);
const resize = () => stage.resize(innerWidth, innerHeight);
addEventListener('resize', resize);
resize();

let progress = 0;
let debug = null;
const controllers = [];

function frame() {
  const state = getSceneState(progress);
  stage.setPalette(state.palette);
  stage.setAtmosphere(state.atmosphere, state.shadowTint);
  stage.setLightning(state.lightning);
  stage.setSeedGlow(state.undergroundDetail, state.palette.accent);
  stage.setCamera(sampleCamera(progress));
  for (const c of controllers) c.apply(state);
  stage.render();
  debug?.update(state);
  requestAnimationFrame(frame);
}

loadAssets('/models/').then(async assets => {
  const island = new Group();
  island.name = 'Island';
  island.add(assets.terrain, assets.seed, assets.sprout, assets.tree);
  stage.scene.add(island);
  controllers.push(createTreeController(assets));

  if (new URLSearchParams(location.search).has('debug')) {
    const { createDebugPanel } = await import('./debug/panel.js');
    debug = createDebugPanel({ renderer: stage.renderer, onProgress: p => { progress = p; } });
    window.__lingkar = { setProgress: p => { progress = p; debug.setProgress(p); }, stage };
  }
  requestAnimationFrame(frame);
});
