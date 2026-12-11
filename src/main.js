import './styles/main.css';
import { Group, Timer } from 'three';
import { getSceneState } from './core/sceneState.js';
import { sampleCamera } from './core/cameraPath.js';
import { getMotionConfig } from './core/motion.js';
import { createStage } from './scene/stage.js';
import { loadAssets } from './scene/assets.js';
import { createTreeController } from './scene/treeController.js';
import { createHabitatController } from './scene/habitatController.js';
import { createParticles } from './scene/particles.js';
import { createEnvironment } from './scene/environment.js';
import { createSky } from './scene/sky.js';
import { createFauna } from './scene/fauna.js';
import { createAmbient } from './scene/ambient.js';
import { applyWind, windUniforms } from './scene/wind.js';

const canvas = document.getElementById('scene');
const motion = getMotionConfig({
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  isTouch: matchMedia('(pointer: coarse)').matches,
  width: innerWidth,
});
const stage = createStage(canvas, motion);
const ambient = createAmbient(motion);
const resize = () => stage.resize(innerWidth, innerHeight);
addEventListener('resize', resize);
resize();

let progress = 0;
let debug = null;
let island = null;
let environment = null;
const controllers = [];
const animated = [];
const timer = new Timer();

function frame(now) {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();
  const state = getSceneState(progress);

  stage.setPalette(state.palette);
  stage.setAtmosphere(state.atmosphere, state.shadowTint);
  stage.setLightning(state.lightning);
  stage.setSeedGlow(state.undergroundDetail, state.palette.accent);
  stage.setCamera(sampleCamera(progress), ambient.cameraIdle(t));
  if (island) island.position.y = ambient.islandOffset(t);
  windUniforms.uWind.value = motion.reducedMotion ? 0 : state.atmosphere.wind;
  windUniforms.uTime.value = t;

  for (const c of controllers) c.apply(state);
  for (const a of animated) a.update(dt, t);
  environment?.update(dt, t, ambient.cloudSpeed(state.atmosphere.wind));
  stage.render();
  debug?.update(state);
  requestAnimationFrame(frame);
}

loadAssets('/models/').then(async assets => {
  island = new Group();
  island.name = 'Island';
  island.add(assets.terrain, assets.environment, assets.seed, assets.sprout, assets.tree);
  stage.scene.add(island);

  const sky = createSky(stage.scene);
  controllers.push(sky);
  animated.push({ update: () => sky.follow(stage.camera) });

  const tree = createTreeController(assets);
  controllers.push(tree);
  animated.push({ update: (_dt, t) => tree.update(t) });
  assets.tree.traverse(o => {
    if (o.isMesh && o.name.startsWith('Leaves_')) applyWind(o.material, { amplitude: 0.03, kind: 'leaves' });
  });

  environment = createEnvironment(stage.scene, assets, motion);
  controllers.push(environment);

  const particles = createParticles(stage.scene, { max: motion.maxParticles });
  controllers.push(particles);
  animated.push(particles);

  assets.late.then(({ log, critters }) => {
    const fauna = createFauna(stage.scene, critters, motion, { tree: assets.tree, island, flowerCenters: environment.flowerCenters });
    controllers.push(fauna);
    animated.push({ update: (_dt, t) => fauna.update(t) });
    const habitat = createHabitatController({ log, critters, seed: assets.seed });
    island.add(habitat.root);
    controllers.push(habitat);
    animated.push({ update: (_dt, t) => habitat.update(t) });
  });

  if (new URLSearchParams(location.search).has('debug')) {
    const { createDebugPanel } = await import('./debug/panel.js');
    debug = createDebugPanel({ renderer: stage.renderer, onProgress: p => { progress = p; } });
    window.__lingkar = { setProgress: p => { progress = p; debug.setProgress(p); }, stage };
  }
  requestAnimationFrame(frame);
});
