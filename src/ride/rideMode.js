// Mode tunggang naga (dimuat hanya saat diminta, lewat import dinamis). Menyatukan sesi, model terbang,
// batas dunia, kamera pengikut, kendali, HUD, dan pose wyvern. Per frame mengembalikan bidikan kamera
// { position, target, fov } untuk stage — atau null bila sudah selesai.

import { createRideSession, createScrollLock, fitRideCamera, createCameraBlend } from './rideSession.js';
import { flyHome } from './autopilot.js';
import { createFlight } from './flightModel.js';
import { createWorldBounds, boundsFromWorld } from './worldBounds.js';
import { createChaseCamera } from './chaseCamera.js';
import { createRideInput } from './input.js';
import { createRideHud } from './rideHud.js';

const ease = u => u * u * (3 - 2 * u);
const mix3 = (a, b, k, out) => { for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; };

/**
 * @param {object} o
 * @param o.stage       stage (camera)
 * @param o.viewport    { w, h } ukuran kanvas
 * @param o.wyvern      wyvern dari createWyvern
 * @param o.world       { lowlands, archipelago } untuk batas dunia
 * @param o.motion      { reducedMotion }
 * @param o.scroll      { scrollToProgress(p, behavior) }
 * @param o.ui          elemen akar HUD
 * @param o.progress    posisi cerita saat mulai (dikembalikan setelah mendarat)
 * @param o.storyShot   () → { position, target, fov } bidikan cerita di posisi itu
 * @param o.session     sesi yang sudah dimulai (fase 'loading')
 * @param o.onEnd       dipanggil sekali saat selesai/batal
 */
export function startRide({ stage, viewport = null, wyvern, world, motion = {}, scroll, ui = document.body, progress, storyShot, session = createRideSession(), onEnd = () => {} }) {
  const reduced = Boolean(motion.reducedMotion);
  const blend = reduced ? 0.4 : session.blend;
  const bounds = createWorldBounds(boundsFromWorld(world));
  const g = wyvern.group;
  // naga berdiri di tempat hinggap: lepas landas dari sana, menghadap ke arah moncongnya
  g.updateMatrixWorld(true);
  const facing = g.rotation.y;
  const home = { x: g.position.x, y: g.position.y, z: g.position.z };
  const flight = createFlight({ position: { ...home }, heading: facing }, { reducedMotion: reduced });
  const camera = createChaseCamera();
  const camBlend = createCameraBlend();
  let hud = null, input = null;
  const lock = createScrollLock(document, scroll);
  try {
    hud = createRideHud(ui, { onLand: () => session.land() });
    input = createRideInput(window, { onLand: () => session.land() });
    wyvern.wakeUp();
    session.start(); // (sesi baru dari 'idle'; sesi yang sudah 'loading' tidak berubah)
    session.loaded();
    wyvern.setMode('fly');
    hud.show();
    lock.lock(progress); // terakhir: bila ada yang gagal di atas, halaman tidak pernah terkunci
  } catch (err) {
    input?.dispose(); hud?.dispose();
    try { wyvern.setMode('rest'); wyvern.sleep(); } catch { /* sudah gagal */ }
    lock.unlock();
    throw err;
  }
  let ended = false, flyT = 0, homeState = null;
  const shot = { position: [0, 0, 0], target: [0, 0, 0], fov: 50 };
  const still = { throttle: 0, turn: 0, climb: 0 };
  const land = { x: home.x, y: home.y + 8, z: home.z };

  function end() {
    if (ended) return;
    ended = true;
    input.dispose();
    hud.dispose();
    wyvern.setMode('rest');
    wyvern.sleep();
    lock.unlock();
    onEnd();
  }

  function frame(dt, t) {
    if (ended) return null;
    let isHome = false;
    const phase = session.phase;
    const s = flight.state;
    if (phase === 'takeoff') {
      // naik pelan dari tempat hinggap, lalu makin cepat
      const u = session.u;
      flight.step({ throttle: 0, turn: 0, climb: 1 }, dt * ease(u), null);
      wyvern.takeoffPose(u, s, dt, t);
    } else if (phase === 'flying') {
      const cmd = input.read();
      hud.update(cmd);
      flight.step(cmd, dt, bounds);
      wyvern.pose(s, dt, t);
      flyT += dt;
    } else if (phase === 'returning') {
      isHome = flyHome(flight, land, dt, bounds);
      wyvern.pose(s, dt, t);
      if (isHome) homeState = { position: { ...s.position }, heading: s.heading, pitch: 0, bank: 0, flap: 0.6 };
    } else if (phase === 'landing') {
      const st = homeState ?? { position: { ...s.position }, heading: s.heading, pitch: 0, bank: 0, flap: 0.6 };
      homeState = st;
      wyvern.landPose(session.u, st, dt, t);
    }
    session.step(dt, { home: isHome });
    hud.setPhase(session.phase);
    input.update(dt);
    if (session.over) { end(); return null; }

    // kamera: dari bidikan cerita ke kamera pengikut saat lepas landas, sebaliknya saat mendarat
    const follow = { position: g.position, heading: s.heading, pitch: s.pitch, speed: s.speed };
    const chase = camera.update(follow, input.look, dt);
    const story = storyShot();
    const k = camBlend.update(session, dt, blend);
    mix3(story.position, chase.position, k, shot.position);
    mix3(story.target, chase.target, k, shot.target);
    shot.fov = story.fov + (chase.fov - story.fov) * k;
    return shot;
  }

  return {
    frame,
    resize() { fitRideCamera(stage.camera, viewport ?? { w: innerWidth, h: innerHeight }); },
    end,
    land: () => session.land(),
    session,
    flight,
    get flyTime() { return flyT; },
  };
}
