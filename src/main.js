import './styles/main.css';
import { Group, Timer, Vector3 } from 'three';
import { CHAPTERS } from './core/chapters.js';
import { getSceneState } from './core/sceneState.js';
import { sampleCamera } from './core/cameraPath.js';
import { getMotionConfig, smoothProgress } from './core/motion.js';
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
import { renderChapters, renderEpilogue, applyTextState } from './ui/story.js';
import EPILOGUE from './core/data/epilogue.json';
import RESIDENTS from './core/data/residents.json';
import { createResidentLabels } from './ui/residentLabels.js';
import { initScroll } from './ui/scroll.js';
import { createProgressNav, bindChapterKeys } from './ui/progressNav.js';
import { createScrollHint } from './ui/scrollHint.js';
import { createCurtain, createRestartButton, runRestart } from './ui/restartButton.js';
import { createLightningBolt } from './scene/lightningBolt.js';
import { createSeedCarrier } from './scene/seedCarrier.js';
import { createGermination } from './scene/germination.js';
import { createSoilPlug } from './scene/soilPlug.js';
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
const epilogue = renderEpilogue(sections.at(-1), EPILOGUE);
const residentLabels = createResidentLabels(document.body, RESIDENTS);
let residentAnchors = []; // diisi saat habitat (aset susulan) siap
const ui = document.body;
const hint = createScrollHint(ui);
let scroll = null;
const nav = createProgressNav(ui, CHAPTERS, { onSelect: i => scroll?.scrollToChapter(i) });
let activeChapter = 0;
let keyTarget = null;
let keyTimer = 0;
bindChapterKeys(window, {
  count: CHAPTERS.length,
  current: () => keyTarget ?? activeChapter,
  // setelah bab terakhir: lanjut ke tur penghuni lalu epilog (akhir cerita)
  go: i => {
    keyTarget = Math.min(i, CHAPTERS.length - 1);
    clearTimeout(keyTimer);
    keyTimer = setTimeout(() => { keyTarget = null; }, 1200); // scroll manual setelahnya kembali dihormati
    if (i >= CHAPTERS.length) scroll?.scrollToProgress(1);
    else scroll?.scrollToChapter(i);
  },
});
const curtain = createCurtain(ui);
const restart = createRestartButton(ui, {
  onRestart: origin => runRestart({
    curtain,
    origin,
    reducedMotion: motion.reducedMotion,
    jumpToTop() {
      window.scrollTo({ top: 0, behavior: 'instant' });
      // tanpa inersia: jangan "memutar balik" seluruh cerita di belakang tirai
      targetProgress = progress = scroll.progress;
    },
    focus: () => sections[0].querySelector('h2').focus({ preventScroll: true }),
  }),
});

// targetProgress = posisi scroll; progress = yang ditampilkan (mengejar target dengan inersia, spec §8).
let targetProgress = 0;
let progress = 0;
let isStatic = false;
const canvas = document.getElementById('scene');

/** Reduced motion: crossfade 400 ms (200 keluar + 200 masuk) alih-alih kamera terbang melintasi bab. */
function crossfade(swap) {
  if (isStatic || !canvas.isConnected || !canvas.animate) return swap();
  canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).finished.then(() => {
    swap();
    canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: 'forwards' });
  });
}

scroll = initScroll({
  trigger: storyEl,
  motion,
  fade: crossfade,
  onProgress: p => {
    targetProgress = p;
    if (motion.reducedMotion) progress = p;
    if (!isStatic) return;
    progress = p;
    // Mode gambar statis: tidak ada loop render, jadi UI diperbarui langsung dari scroll.
    const s = getSceneState(p);
    nav.setActive(s.chapter.index, s.chapter.local);
    activeChapter = s.chapter.index;
    applyTextState([], s, epilogue);
    hint.update(p);
    restart.update(p);
  },
});

// ---- 3D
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
  progress = motion.reducedMotion ? targetProgress : smoothProgress(progress, targetProgress, dt);
  const state = getSceneState(progress);

  applyTextState(sections, state, epilogue);
  nav.setActive(state.chapter.index, state.chapter.local);
  activeChapter = state.chapter.index;
  hint.update(progress);
  restart.update(progress);

  stage.setPalette(state.palette);
  stage.setAtmosphere(state.atmosphere, state.shadowTint);
  // Reduced motion: tanpa kilatan petir (spec §9).
  stage.setLightning(motion.reducedMotion ? 0 : state.lightning);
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
  environment?.update(dt, t, ambient.cloudSpeed(state.atmosphere.wind), stage.camera);
  stage.render();
  if (state.residentLabels > 0 && residentAnchors.length) {
    residentLabels.update(state, residentAnchors.map(a => projectToScreen(a, stage.camera)));
  } else residentLabels.update(state, []);
  debug?.update(state);
  requestAnimationFrame(frame);
}
const projVec = new Vector3();
function projectToScreen(obj, camera) {
  obj.getWorldPosition(projVec).project(camera);
  const x = (projVec.x + 1) / 2 * innerWidth;
  const y = (1 - projVec.y) / 2 * innerHeight;
  return { x, y, onScreen: projVec.z < 1 && x > 8 && x < innerWidth - 8 && y > 8 && y < innerHeight - 8 };
}
let ready = false; // true setelah adegan 3D siap; tetap false di mode gambar statis
function start() {
  if (!ready || isStatic || running || document.hidden) return;
  running = true;
  timer.reset?.();
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', start);

async function setup3d(assets, signal) {
  if (signal.aborted) return; // waktu habis / gagal: versi statis sudah tampil, jangan ambil alih
  island = new Group();
  island.name = 'Island';
  island.add(assets.terrain, assets.environment, assets.seed, assets.sprout, assets.tree);
  stage.scene.add(island);

  const sky = createSky(stage.scene);
  controllers.push(sky);
  animated.push({ update: () => sky.follow(stage.camera) });

  const tree = createTreeController(assets);
  controllers.push(tree);
  controllers.push(createLightningBolt(stage.scene, assets.tree));
  const birdTpl = assets.critters.getObjectByName('Bird');
  if (birdTpl) {
    const carrier = createSeedCarrier(island, birdTpl, assets.seed, motion);
    controllers.push(carrier);
    animated.push({ update: (_dt, t) => carrier.update(t) });
  }
  animated.push({ update: (_dt, t) => tree.update(t) });
  // biji & kecambah prosedural (setelah treeController & burung, agar pose tahapnya yang berlaku)
  const germination = createGermination({ seed: assets.seed, sprout: assets.sprout, tree: assets.tree, motion });
  controllers.push(germination);
  animated.push({ update: (_dt, t) => germination.update(t) });
  assets.tree.traverse(o => {
    if (o.isMesh && o.name.startsWith('Leaves_')) applyWind(o.material, { amplitude: 0.03, kind: 'leaves' });
  });

  environment = createEnvironment(stage.scene, assets, motion);
  controllers.push(environment);
  // irisan tanah: tertutup saat burung datang, terbelah untuk biji, menutup lagi saat tunas menjadi pohon
  const soilPlug = createSoilPlug(assets.terrain, { motion, grass: environment.groups.grass });
  island.add(soilPlug.root);
  controllers.push(soilPlug);

  const particles = createParticles(stage.scene, { max: motion.maxParticles, camera: stage.camera });
  controllers.push(particles);
  animated.push(particles);

  // Aset susulan: habitat lebih penting dari fauna, jadi dibuat lebih dulu; kegagalan salah satu
  // tidak menghentikan yang lain dan tidak menjadi unhandled rejection.
  const critters = assets.critters;
  assets.late.then(({ log }) => {
    const habitat = createHabitatController({ log, critters, seed: assets.seed, motion, terrain: assets.terrain });
    island.add(habitat.root);
    controllers.push(habitat);
    animated.push({ update: (_dt, t) => habitat.update(t) });
    residentAnchors = habitat.residents.map(r => r.anchor);
    try {
      const fauna = createFauna(stage.scene, critters, motion, { tree: assets.tree, island, flowerCenters: environment.flowerCenters });
      controllers.push(fauna);
      animated.push({ update: (_dt, t) => fauna.update(t) });
    } catch (err) {
      console.warn('[lingkar-waktu] fauna dilewati:', err);
    }
  }).catch(err => console.warn('[lingkar-waktu] aset susulan gagal dimuat:', err));

  if (new URLSearchParams(location.search).has('debug')) {
    const { createDebugPanel } = await import('./debug/panel.js');
    const jump = p => {
      const max = document.documentElement.scrollHeight - innerHeight;
      window.scrollTo(0, p * max);
      targetProgress = progress = p;
    };
    debug = createDebugPanel({ renderer: stage.renderer, onProgress: jump });
    window.__lingkar = { setProgress: p => { jump(p); debug.setProgress(p); }, stage };
  }

  scroll.refresh();
  targetProgress = progress = scroll.progress;
  ready = true;
  start();
}

const resize = () => stage?.resize(innerWidth, innerHeight);
const loader = createLoader(document.body);
boot({
  hasWebGL,
  loader,
  showStatic: () => {
    isStatic = true;
    running = false;
    removeEventListener('resize', resize);
    stage?.renderer.dispose();
    showStatic(sections, CHAPTERS);
    // Tata letak bisa berubah (gambar, panel): hitung ulang batas scroll lalu perbarui UI.
    scroll.refresh();
    scroll.setRaw(scroll.progress);
  },
  async load(signal) {
    stage = createStage(canvas, motion);
    addEventListener('resize', resize);
    resize();
    const assets = await loadAssets('/models/', p => loader.setProgress(p * 0.95));
    await setup3d(assets, signal);
  },
}).then(mode => {
  document.body.dataset.mode = mode;
  if (mode === 'static') document.body.dataset.tone = 'paper';
});
