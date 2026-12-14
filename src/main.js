import './styles/main.css';
import { Group, Raycaster, Timer, Vector2, Vector3 } from 'three';
import { CHAPTERS } from './core/chapters.js';
import { getSceneState } from './core/sceneState.js';
import { sampleCamera } from './core/cameraPath.js';
import { getMotionConfig, smoothProgress } from './core/motion.js';
import { warmupPoints, createResolutionGovernor } from './core/smoothness.js';
import { createStage } from './scene/stage.js';
import { loadAssets } from './scene/assets.js';
import { createTreeController } from './scene/treeController.js';
import { createHabitatController } from './scene/habitatController.js';
import { createParticles } from './scene/particles.js';
import { createEnvironment } from './scene/environment.js';
import { createDragon, hatchlingGenome } from './scene/dragon.js';
import { createWyvern } from './scene/wyvern.js';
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
import { createIslandBody } from './scene/islandBody.js';
import { createIslandFlora } from './scene/islandFlora.js';
import { createTreeGuests } from './scene/treeGuests.js';
import { createFlock } from './scene/flock.js';
import { trimShadowCasters } from './core/shadows.js';
import { createHotspots } from './ui/hotspots.js';
import { createViewControls } from './ui/viewControls.js';
import { activeHotspots } from './core/hotspots.js';
import { canRide, rideAllowed } from './core/device.js';
import { edgePoint } from './core/edgeHint.js';
import { orbitPosition } from './core/orbit.js';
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
    if (ride) return; // menunggang: panah untuk terbang, bukan pindah bab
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

// ---- interaksi: titik "ketuk untuk tahu", hewan yang bisa disentuh, putar pandangan, sembunyikan teks
const scene3d = { tree: null, guests: null, habitat: null, particles: null, germination: null, seed: null };
const anchors = {}; // nama → (Vector3) => Vector3 (posisi dunia)
// tunggang naga: khusus laptop (dicek saat mulai & tiap ukuran jendela berubah)
const rideDevice = () => canRide({ fine: matchMedia('(pointer: fine)').matches, coarse: matchMedia('(pointer: coarse)').matches, width: innerWidth });
let rideOk = rideDevice();
addEventListener('resize', () => { rideOk = rideDevice(); });
// mode tunggang (kode dimuat saat diminta); `ride` aktif = scroll terkunci & kamera milik naga
let ride = null;
/** Bidikan kamera cerita terakhir yang benar-benar tampil: titik awal & akhir bauran kamera tunggang. */
const lastStoryShot = { position: [0, 0, 0], target: [0, 0, 0], fov: 50 };
let rideLoading = false;
/** Memuat & memulai mode tunggang. Esc selama memuat membatalkan; di luar bab terakhir ditolak. */
async function requestRide() {
  if (ride || rideLoading || !stage || !wyvernRef || !environment) return;
  if (!rideAllowed(getSceneState(progress), rideOk)) return;
  rideLoading = true;
  let abort = false;
  const esc = e => { if (e.key === 'Escape') abort = true; };
  addEventListener('keydown', esc);
  const rl = createLoader(document.body);
  rl.el?.classList.add('loader--overlay');
  rl.setProgress(0.3);
  wyvernRef.wakeUp();
  try {
    const { startRide } = await import('./ride/rideMode.js');
    rl.setProgress(1);
    rl.done();
    if (abort || !rideAllowed(getSceneState(progress), rideOk)) { wyvernRef.sleep(); return; }
    const at = progress;
    ride = startRide({
      stage, viewport, wyvern: wyvernRef, world: environment, motion, scroll, ui, progress: at,
      storyShot: () => lastStoryShot, // bidikan cerita persis seperti terakhir terlihat (termasuk pandangan yang diputar)
      onEnd: () => { ride = null; targetProgress = progress = at; },
    });
  } catch (err) {
    console.warn('[lingkar-waktu] mode tunggang gagal dimuat:', err);
    rl.fail("Couldn't start the ride. Try again in a moment.");
    wyvernRef.sleep();
  } finally {
    rideLoading = false;
    removeEventListener('keydown', esc);
  }
}
function runAction(action) {
  if (action === 'ride') { requestRide(); return; }
  if (action === 'shake') { scene3d.tree?.shake(); scene3d.particles?.burst(); return; }
  // tamu pohon lebih dulu; bila tamu itu masih bereaksi, ketukan diabaikan (bukan dialihkan)
  if (scene3d.guests && action in scene3d.guests.objects) { scene3d.guests.poke(action); return; }
  scene3d.habitat?.poke(action);
}
const hotspots = createHotspots(ui, { onAction: runAction });
const view = createViewControls(ui, { motion, onTap: (x, y) => pickAt(x, y) });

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
let debugShot = null; // ?debug: kamera manual untuk memeriksa sudut lain
const ambient = createAmbient(motion);

const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
if (motion.parallax) {
  addEventListener('pointermove', e => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  });
}

let debug = null;
let dragonRef = null;
let hatchlingRef = null;
let wyvernRef = null;
let island = null;
let environment = null;
const controllers = [];
const animated = [];
const timer = new Timer();
let running = false;
let governor = null; // resolusi adaptif (dibuat setelah stage ada)

function frame(now) {
  if (document.hidden) { running = false; return; }
  timer.update(now);
  const rawDt = timer.getDelta();
  const dt = Math.min(rawDt, 0.1);
  const ratio = governor?.sample(rawDt * 1000);
  if (ratio) stage.setPixelRatio(ratio);
  const t = timer.getElapsed();
  // menunggang: cerita berhenti di tempatnya (scroll terkunci)
  if (!ride) progress = motion.reducedMotion ? targetProgress : smoothProgress(progress, targetProgress, dt);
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
  let rideShot = null;
  if (ride) {
    try { rideShot = ride.frame(dt, t); } catch (err) {
      // galat di tengah terbang: jangan pernah meninggalkan halaman terkunci
      console.warn('[lingkar-waktu] mode tunggang berhenti:', err);
      try { ride.end(); } catch { /* tetap lanjut */ }
      ride = null;
      document.documentElement.style.overflow = '';
      document.body.classList.remove('is-riding');
    }
  }
  if (rideShot) stage.setCamera(rideShot);
  else {
    const scrolling = Math.abs(targetProgress - progress) > 2e-4;
    const yaw = view.update(dt, state, scrolling);
    const shot = sampleCamera(progress);
    if (debugShot) Object.assign(shot, debugShot);
    if (yaw || view.pitch) shot.position = orbitPosition(shot.position, shot.target, yaw, view.pitch);
    const off = [
      idle[0] + pointer.sx * 0.15 + (Math.random() - 0.5) * shake,
      idle[1] - pointer.sy * 0.15 + (Math.random() - 0.5) * shake,
      idle[2],
    ];
    stage.setCamera(shot, off);
    for (let i = 0; i < 3; i++) {
      lastStoryShot.position[i] = shot.position[i] + off[i];
      lastStoryShot.target[i] = shot.target[i];
    }
    if (shot.fov) lastStoryShot.fov = shot.fov;
  }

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
  if (!ride) hotspots.update(activeHotspots(state, { canRide: rideOk }), h => {
    const f = anchors[h.anchor];
    if (!f) return null;
    const world = f(projVec2);
    const p = projectPoint(projVec3.copy(world), stage.camera);
    if (p.onScreen || !h.edge) return p;
    // di luar layar: tempel di tepi ke arah benda (arah dalam ruang kamera)
    world.applyMatrix4(stage.camera.matrixWorldInverse);
    return { ...edgePoint(world, viewport.w, viewport.h), onScreen: true, edge: true };
  });
  debug?.update(state);
  requestAnimationFrame(frame);
}
const projVec = new Vector3();
const projVec2 = new Vector3();
const projVec3 = new Vector3();
// Ukuran kanvas (CSS 100vh: tinggi viewport besar yang stabil). Di HP, innerHeight berubah tiap bilah
// alamat muncul/hilang; kanvas tidak, jadi proyeksi & sentuhan memakai ukuran kanvas.
const viewport = { w: innerWidth, h: innerHeight };
function projectPoint(v, camera) {
  v.project(camera);
  const x = (v.x + 1) / 2 * viewport.w;
  const y = (1 - v.y) / 2 * viewport.h;
  return { x, y, onScreen: v.z < 1 && x > 24 && x < innerWidth - 24 && y > 24 && y < innerHeight - 24 };
}
// sentuhan langsung pada benda di adegan
const raycaster = new Raycaster();
const ndc = new Vector2();
const HOTSPOT_FOR = { robin: 'robin', squirrel: 'squirrel', owl: 'owl', woodpecker: 'woodpecker' };
function pickAt(x, y) {
  if (!stage || !island || ride || rideLoading) return;
  ndc.set((x / viewport.w) * 2 - 1, -(y / viewport.h) * 2 + 1);
  raycaster.setFromCamera(ndc, stage.camera);
  const targets = [];
  const add = (obj, run) => { if (obj?.visible) targets.push({ obj, run }); };
  const g = scene3d.guests;
  if (g) for (const id of g.visibleIds()) add(g.objects[id], () => { g.poke(id); hotspots.show(HOTSPOT_FOR[id]); });
  const hb = scene3d.habitat;
  if (hb) for (const r of hb.residents) add(r.object, () => hb.poke(r.id));
  const state = getSceneState(progress);
  if (state.chapter.id === 'biji' && scene3d.seed) add(scene3d.seed, () => hotspots.show('seed'));
  if (rideOk && wyvernRef && activeHotspots(state, { canRide: true }).some(h => h.id === 'ride')) add(wyvernRef.pick, () => { hotspots.show('ride'); runAction('ride'); });
  if (state.chapter.id === 'gugur' && scene3d.treeRoot) add(scene3d.treeRoot, () => { runAction('shake'); hotspots.show('colour'); });
  let best = null;
  for (const tgt of targets) {
    const hit = raycaster.intersectObject(tgt.obj, true)[0];
    if (hit && (!best || hit.distance < best.d)) best = { d: hit.distance, run: tgt.run };
  }
  best?.run();
}
function projectToScreen(obj, camera) {
  obj.getWorldPosition(projVec).project(camera);
  const x = (projVec.x + 1) / 2 * viewport.w;
  const y = (1 - projVec.y) / 2 * viewport.h;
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

  const sky = createSky(stage.scene, { mobile: motion.mobile, reducedMotion: motion.reducedMotion });
  controllers.push(sky);
  animated.push({ update: (_dt, t) => { sky.update(t); sky.follow(stage.camera); } });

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
  scene3d.tree = tree;
  scene3d.treeRoot = assets.tree;
  scene3d.seed = assets.seed;
  // biji & kecambah prosedural (setelah treeController & burung, agar pose tahapnya yang berlaku)
  const germination = createGermination({ seed: assets.seed, sprout: assets.sprout, tree: assets.tree, motion });
  controllers.push(germination);
  animated.push({ update: (_dt, t) => germination.update(t) });
  scene3d.germination = germination;
  const V = () => new Vector3();
  const islandPoint = (x, y, z) => v => island.localToWorld(v.set(x, y, z));
  anchors.seed = v => assets.seed.getWorldPosition(v).add(V().set(0, 0.08, 0));
  anchors.rootTip = v => germination.rootTipWorld(v);
  anchors.sproutHead = v => germination.headWorld(v).add(V().set(0, 0.05, 0));
  anchors.trunkMid = islandPoint(0.05, 1.9, 0.55);
  anchors.canopy = islandPoint(0.2, 4.6, 0.9);
  anchors.log = islandPoint(-2.6, 1.15, 0.35);
  anchors.mouseHole = islandPoint(-2.045, 0.5, 0.32); // lubang pelatuk di batang tumbang
  assets.tree.traverse(o => {
    if (o.isMesh && o.name.startsWith('Leaves_')) applyWind(o.material, { amplitude: 0.03, kind: 'leaves' });
  });

  environment = createEnvironment(stage.scene, assets, motion);
  controllers.push(environment);
  // irisan tanah: tertutup saat burung datang, terbelah untuk biji, menutup lagi saat tunas menjadi pohon
  // badan pulau: batu sedimen berlapis, lumut di tepi, akar & sulur menggantung
  const islandBody = createIslandBody(assets.terrain);
  controllers.push(islandBody);
  // pakis, batu berlumut, dua pohon tetangga — semuanya mengikuti musim
  controllers.push(createIslandFlora(island));
  const soilPlug = createSoilPlug(assets.terrain, {
    motion, grass: environment.groups.grass, mossColor: () => islandBody.materials.moss.color,
  });
  island.add(soilPlug.root);
  controllers.push(soilPlug);

  const particles = createParticles(stage.scene, { max: motion.maxParticles, camera: stage.camera });
  scene3d.particles = particles;
  const guests = createTreeGuests(island, { motion, trunk: assets.tree.getObjectByName('Trunk') });
  controllers.push(guests);
  animated.push({ update: (_dt, t) => guests.update(t) });
  // kawanan burung berputar tinggi di atas pulau pada bab terakhir
  const flock = createFlock(island, { count: 9, reducedMotion: motion.reducedMotion });
  controllers.push(flock);
  animated.push({ update: (_dt, t) => flock.update(t) });
  // kawanan kedua: melingkar rendah di atas dunia bawah, mengitari pegunungan, sepanjang musim yang cerah
  const lowFlock = createFlock(stage.scene, {
    count: 11, reducedMotion: motion.reducedMotion, radius: 46, height: -15, period: 120, dir: -1, phase: 0,
    scale: 2.4, opacity: 0.55, name: 'LowFlock',
    visibleIn: st => ['tumbuh', 'semi', 'panas', 'gugur', 'rumah'].includes(st.chapter.id), arriveIn: () => 1,
  });
  controllers.push(lowFlock);
  animated.push({ update: (_dt, t) => lowFlock.update(t) });
  // naga yang menjelajah langit: mengitari pulau, melintasi pegunungan & pulau-pulau jauh
  const dragon = createDragon(stage.scene, { seed: 7, reducedMotion: motion.reducedMotion });
  controllers.push(dragon);
  animated.push({ update: (dt, t) => dragon.update(dt, t) });
  dragonRef = dragon;
  // anak naga: generasi berikutnya, terbang di sisi induknya hanya di bab terakhir (A New Home)
  const hatchling = createDragon(stage.scene, {
    genome: hatchlingGenome(3), reducedMotion: motion.reducedMotion, shownIn: ['rumah'], follow: dragon,
  });
  controllers.push(hatchling);
  animated.push({ update: (dt, t) => hatchling.update(dt, t) });
  hatchlingRef = hatchling;
  // wyvern bara: tidur di pulau tetangga sepanjang cerita, bangun di bab terakhir (bisa ditunggangi di laptop)
  const perch = environment.archipelago.perch;
  // menghadap pulau utama, sedikit menyamping supaya siluetnya terbaca dari kamera cerita
  const wyvern = createWyvern(stage.scene, { perch, facing: Math.atan2(-perch.x, -perch.z) - 0.5, reducedMotion: motion.reducedMotion });
  controllers.push(wyvern);
  animated.push(wyvern);
  wyvernRef = wyvern;
  anchors.wyvern = v => wyvern.group.localToWorld(v.set(0, 1.4, 1.2));
  // kawanan-kawanan kecil nun jauh yang berputar mengitari gunung api, tebing batu & perbukitan
  const peaks = environment.lowlands.mountains;
  const around = kind => peaks.filter(m => m.userData.kind === kind);
  const picks = [...around('volcano'), around('crag')[3], around('hill')[1], around('hill')[7]].filter(Boolean);
  picks.forEach((m, k) => {
    const top = m.position.y + (m.userData.kind === 'volcano' ? 30 : 16);
    const f = createFlock(stage.scene, {
      count: 5 + (k % 3) * 2, reducedMotion: motion.reducedMotion, radius: m.userData.foot * 0.9 + 6, height: top,
      period: 70 + k * 17, dir: k % 2 ? 1 : -1, phase: k * 23, centre: [m.position.x, m.position.z],
      scale: 2.6, opacity: 0.5, name: `PeakFlock_${k}`,
      visibleIn: st => !['dingin', 'tumbang', 'biji'].includes(st.chapter.id), arriveIn: () => 1,
    });
    controllers.push(f);
    animated.push({ update: (_dt, t) => f.update(t) });
  });
  scene3d.guests = guests;
  for (const k of ['robin', 'squirrel', 'squirrelGround', 'owl', 'woodpecker']) anchors[k] = v => island.localToWorld(v.copy(guests.anchors[k]));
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
    trimShadowCasters(habitat.root);
    precompile(habitat.root);
    scene3d.habitat = habitat;
    try {
      const fauna = createFauna(stage.scene, critters, motion, { tree: assets.tree, island, flowerCenters: environment.flowerCenters });
      controllers.push(fauna);
      animated.push({ update: (_dt, t) => fauna.update(t) });
      trimShadowCasters(stage.scene);
      precompile(stage.scene, { fades: false });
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
    window.__lingkar = { setProgress: p => { jump(p); debug.setProgress(p); }, stage, pick: pickAt, scene3d, shot: s => { debugShot = s; }, get dragon() { return dragonRef; }, get hatchling() { return hatchlingRef; }, get wyvern() { return wyvernRef; }, get ride() { return ride; } };
  }

  // objek mungil tak perlu digambar ulang ke peta bayangan tiap frame
  trimShadowCasters(stage.scene);
  await warmUp(signal);
  scroll.refresh();
  targetProgress = progress = scroll.progress;
  ready = true;
  start();
}

/**
 * Di balik layar muat: render adegan sekali di tiap titik penting cerita, agar setiap varian shader,
 * geometri, dan tekstur sudah ada di GPU sebelum scroll pertama (tanpa ini, tiap hal yang tampil
 * pertama kali, mis. musim panas atau badai, membuat satu frame tersendat ±200 ms). Dibatasi waktu:
 * sisanya disiapkan seperti biasa saat tampil.
 */
async function warmUp(signal, budgetMs = 2500) {
  const t0 = performance.now();
  for (const p of warmupPoints()) {
    if (signal.aborted || performance.now() - t0 > budgetMs) break;
    const state = getSceneState(p);
    stage.setPalette(state.palette);
    stage.setAtmosphere(state.atmosphere, state.shadowTint);
    for (const c of controllers) c.apply(state);
    stage.setCamera(sampleCamera(p));
    stage.render();
    await new Promise(r => setTimeout(r, 0)); // biarkan cincin loader tetap bergerak
  }
  // yang luput karena sedang di luar layar saat dirender (mis. naga yang terbang berkeliling)
  if (!signal.aborted) precompile(stage.scene, { fades: false });
}

/**
 * Siapkan shader sebuah subtree (termasuk bagian yang masih tersembunyi atau di luar layar), lalu
 * kembalikan visibilitasnya. `fades`: siapkan juga varian memudar untuk objek yang muncul dengan fade.
 */
function precompile(root, { fades = true } = {}) {
  const hidden = [];
  root.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  // varian buram & memudar: objek-objek ini muncul dengan fade, yang mengganti shader-nya
  const mats = new Set();
  root.traverse(o => { if (o.material) [].concat(o.material).forEach(m => mats.add(m)); });
  const original = new Map([...mats].map(m => [m, m.transparent]));
  try {
    stage.renderer.compile(root, stage.camera, stage.scene);
    if (fades) {
      for (const m of mats) m.transparent = !original.get(m);
      stage.renderer.compile(root, stage.camera, stage.scene);
    }
  } catch { /* opsional */ }
  if (fades) for (const [m, t] of original) { m.transparent = t; m.needsUpdate = true; } // kembali; shader dari cache
  // render pancingan satu piksel (scissor) tanpa culling: geometri & tekstur ikut terunggah ke GPU,
  // jadi tidak diunggah di tengah scroll saat pertama tampil
  const culled = [];
  root.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  const r = stage.renderer;
  try {
    r.setScissorTest(true);
    r.setScissor(0, 0, 1, 1);
    r.render(stage.scene, stage.camera);
  } catch { /* opsional */ } finally {
    r.setScissorTest(false);
  }
  for (const o of culled) o.frustumCulled = true;
  for (const o of hidden) o.visible = false;
}

// Hanya bila ukuran kanvas benar-benar berubah: bilah alamat HP yang muncul/hilang saat scroll tidak
// lagi memicu alokasi ulang framebuffer & gambar yang meregang di tengah gerakan.
const resize = () => {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  if (!stage || (w === viewport.w && h === viewport.h && stage.sized)) return;
  viewport.w = w; viewport.h = h;
  stage.sized = true;
  stage.resize(w, h);
  ride?.resize();
};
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
    governor = createResolutionGovernor({ cap: stage.maxPixelRatio, floor: Math.min(stage.maxPixelRatio, Math.max(0.75, stage.maxPixelRatio * 0.5)) });
    addEventListener('resize', resize);
    resize();
    const assets = await loadAssets('/models/', p => loader.setProgress(p * 0.95));
    await setup3d(assets, signal);
  },
}).then(mode => {
  document.body.dataset.mode = mode;
  if (mode === 'static') document.body.dataset.tone = 'paper';
});
