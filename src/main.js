import './styles/main.css';
import { Group, Timer } from 'three';
import { CHAPTERS } from './core/chapters.js';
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
import { renderChapters, applyTextState } from './ui/story.js';
import { initScroll } from './ui/scroll.js';
import { createProgressNav } from './ui/progressNav.js';
import { createScrollHint } from './ui/scrollHint.js';
import { createRestartButton } from './ui/restartButton.js';
import { boot, createLoader, showStatic } from './ui/loader.js';

history.scrollRestoration = 'auto';

const motion = getMotionConfig({
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  isTouch: matchMedia('(pointer: coarse)').matches,
  width: innerWidth,
});

// ---- lapisan cerita (DOM) dulu: teks tetap terbaca walau 3D gagal
const storyEl = document.getElementById('story');
const sections = renderChapters(storyEl, CHAPTERS);
const ui = document.body;
const hint = createScrollHint(ui);
let scroll = null;
const nav = createProgressNav(ui, CHAPTERS, { onSelect: i => scroll?.scrollToChapter(i) });
const restart = createRestartButton(ui, {
  async onRestart() {
    await scroll.scrollToTop(motion.reducedMotion ? 0 : 2.5);
    sections[0].querySelector('h2').focus({ preventScroll: true });
  },
});

let progress = 0;
let isStatic = false;
scroll = initScroll({
  trigger: storyEl,
  motion,
  onProgress: p => {
    progress = p;
    if (!isStatic) return;
    // Mode gambar statis: tidak ada loop render, jadi UI diperbarui langsung dari scroll.
    nav.setActive(getSceneState(p).chapter.index);
    hint.update(p);
    restart.update(p);
  },
});

// ---- 3D
const canvas = document.getElementById('scene');
const hasWebGL = !new URLSearchParams(location.search).has('static') && (() => {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
})();
let stage = null;
const ambient = createAmbient(motion);

const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
if (motion.parallax) {
  addEventListener('pointermove', e => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  });
}

let debug = null;
let island = null;
let environment = null;
const controllers = [];
const animated = [];
const timer = new Timer();
let running = false;

function frame(now) {
  if (document.hidden) { running = false; return; }
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();
  const state = getSceneState(progress);

  applyTextState(sections, state);
  nav.setActive(state.chapter.index);
  hint.update(progress);
  restart.update(progress);

  stage.setPalette(state.palette);
  stage.setAtmosphere(state.atmosphere, state.shadowTint);
  stage.setLightning(state.lightning);
  stage.setSeedGlow(state.undergroundDetail, state.palette.accent);

  // kamera: jalur + ayunan idle + parallax mouse (±0.15) + guncangan petir (0.03)
  const idle = ambient.cameraIdle(t);
  pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 4);
  pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 4);
  const shake = motion.shake ? 0.03 * state.lightning : 0;
  stage.setCamera(sampleCamera(progress), [
    idle[0] + pointer.sx * 0.15 + (Math.random() - 0.5) * shake,
    idle[1] - pointer.sy * 0.15 + (Math.random() - 0.5) * shake,
    idle[2],
  ]);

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
let ready = false; // true setelah adegan 3D siap; tetap false di mode gambar statis
function start() {
  if (!ready || running || document.hidden) return;
  running = true;
  timer.reset?.();
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', start);

async function setup3d(assets) {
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
    const jump = p => {
      const max = document.documentElement.scrollHeight - innerHeight;
      window.scrollTo(0, p * max);
      progress = p;
    };
    debug = createDebugPanel({ renderer: stage.renderer, onProgress: jump });
    window.__lingkar = { setProgress: p => { jump(p); debug.setProgress(p); }, stage };
  }

  scroll.refresh();
  progress = scroll.progress;
  ready = true;
  start();
}

const loader = createLoader(document.body);
boot({
  hasWebGL,
  loader,
  showStatic: () => {
    isStatic = true;
    showStatic(sections, CHAPTERS);
  },
  async load() {
    stage = createStage(canvas, motion);
    const resize = () => stage.resize(innerWidth, innerHeight);
    addEventListener('resize', resize);
    resize();
    const assets = await loadAssets('/models/', p => loader.setProgress(p * 0.95));
    await setup3d(assets);
  },
}).then(mode => {
  document.body.dataset.mode = mode;
  if (mode === 'static') document.body.dataset.tone = 'paper';
});
