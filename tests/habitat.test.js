import * as THREE from 'three';
import { createHabitatController } from '../src/scene/habitatController.js';
import { createParticles } from '../src/scene/particles.js';
import { snapshot } from './fakes.js';
import { stateAt } from './helpers.js';

const mesh = name => Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()), { name });

function fakeHabitat() {
  const log = new THREE.Group();
  log.add(mesh('Log'), mesh('Stump'));
  for (let i = 0; i < 10; i++) log.add(mesh(`Moss_${String(i).padStart(2, '0')}`));
  for (let i = 0; i < 7; i++) log.add(mesh(`Mushroom_${String(i).padStart(2, '0')}`));
  const critters = new THREE.Group();
  critters.add(mesh('Bird'), mesh('Beetle'), mesh('Snail'));
  const seed = new THREE.Group();
  seed.add(mesh('Seed_L'), mesh('Seed_R'));
  return { log, critters, seed };
}

test('habitat hidden outside rumah, grows inside', () => {
  const a = fakeHabitat();
  const h = createHabitatController(a);
  h.apply(stateAt('dingin', 0.5));
  expect(a.log.getObjectByName('Log').parent.visible).toBe(false);
  h.apply(stateAt('rumah', 0.9));
  expect(a.log.visible).toBe(true);
  expect(a.log.getObjectByName('Mushroom_06').scale.x).toBeCloseTo(1, 1);
  expect(a.log.getObjectByName('Moss_00').scale.x).toBeCloseTo(1, 1);
});
test('mushrooms grow staggered', () => {
  const a = fakeHabitat();
  createHabitatController(a).apply(stateAt('rumah', 0.12));
  expect(a.log.getObjectByName('Mushroom_00').scale.x).toBeGreaterThan(a.log.getObjectByName('Mushroom_06').scale.x);
});
test('a new seed drops onto the log near the end', () => {
  const a = fakeHabitat();
  const h = createHabitatController(a);
  h.apply(stateAt('rumah', 0.45));
  expect(h.newSeed.visible).toBe(false);
  h.apply(stateAt('rumah', 0.58));
  // biji baru mendarat di atas batang tumbang (nurse log), tempat bibit tumbuh
  expect(h.newSeed.visible).toBe(true);
  expect(h.newSeed.position.y).toBeCloseTo(0.39, 2);
  expect(h.newSeed.position.x).toBeCloseTo(-3.95, 1);
});
test('apply is history-independent', () => {
  const a = fakeHabitat(), b = fakeHabitat();
  createHabitatController(a).apply(stateAt('rumah', 0.3));
  const hb = createHabitatController(b);
  hb.apply(stateAt('rumah', 0.9));
  hb.apply(stateAt('rumah', 0.3));
  expect(snapshot({ log: b.log })).toEqual(snapshot({ log: a.log }));
});
test('particle count follows density and budget', () => {
  const p = createParticles(new THREE.Scene(), { max: 600 });
  p.apply(stateAt('dingin', 0.5));
  expect(p.mesh.count).toBe(600);
  p.apply(stateAt('rumah', 0.5));
  expect(p.mesh.count).toBe(240);
  p.apply(stateAt('panas', 0.5));
  expect(p.mesh.count).toBe(0);
});
test('particles take colour from the chapter', () => {
  const p = createParticles(new THREE.Scene(), { max: 100 });
  p.apply(stateAt('gugur', 0.5));
  expect('#' + p.mesh.material.color.getHexString()).toBe('#d9822b');
  p.apply(stateAt('dingin', 0.5));
  expect(p.mesh.material.color.getHexString()).toBe('f7f9fb');
});
test('particles with zero budget stay empty', () => {
  const p = createParticles(new THREE.Scene(), { max: 0 });
  p.apply(stateAt('dingin', 0.5));
  p.update(0.016, 1);
  expect(p.mesh.count).toBe(0);
});
test('log fades in as the fallen tree fades out', () => {
  const a = fakeHabitat();
  const h = createHabitatController(a);
  h.apply(stateAt('rumah', 0.05));
  const m = a.log.getObjectByName('Log').material;
  expect(a.log.visible).toBe(true);
  expect(m.transparent).toBe(true);
  expect(m.opacity).toBeGreaterThan(0);
  expect(m.opacity).toBeLessThan(1);
  h.apply(stateAt('rumah', 0.5));
  expect(a.log.getObjectByName('Log').material.opacity).toBe(1);
  expect(a.log.getObjectByName('Log').material.transparent).toBe(false);
});

test('residents appear one by one with an anchor for their label', () => {
  const a = fakeHabitat();
  const h = createHabitatController(a);
  expect(h.residents.map(r => r.id)).toEqual(['fungi', 'beetle', 'mouse', 'frog', 'woodpecker', 'squirrel', 'seedling']);
  h.apply(stateAt('rumah', 0.36));
  const vis = h.residents.map(r => r.object.visible);
  expect(vis[0]).toBe(true);
  expect(vis[6]).toBe(false);
  h.apply(stateAt('rumah', 0.65));
  for (const r of h.residents) {
    expect(r.object.visible).toBe(true);
    expect(r.anchor.isObject3D).toBe(true);
  }
  h.apply(stateAt('panas', 0.5));
  expect(h.residents.find(r => r.id === 'squirrel').object.visible).toBe(false);
});
test('residents hold still under reduced motion', () => {
  const a = fakeHabitat();
  const h = createHabitatController({ ...a, motion: { reducedMotion: true } });
  h.apply(stateAt('rumah', 0.65));
  const sq = h.residents.find(r => r.id === 'squirrel').object;
  const before = snapshot({ sq });
  h.update(3.7);
  expect(snapshot({ sq })).toEqual(before);
});
test('residents go about their day: squirrel hops along the log, mouse forages, frog catches a fly', () => {
  const a = fakeHabitat();
  const h = createHabitatController({ ...a, motion: { reducedMotion: false } });
  h.apply(stateAt('rumah', 0.9)); // juga saat epilog: hewan tetap hidup
  const get = id => h.residents.find(r => r.id === id).object;
  const sq = get('squirrel'), ms = get('mouse');
  const xs = [], ms_z = [];
  for (let t = 0; t < 12; t += 0.25) {
    h.apply(stateAt('rumah', 0.9));
    h.update(t);
    xs.push(sq.position.x);
    ms_z.push(ms.position.z);
  }
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.4); // melompat menyusuri batang
  expect(Math.max(...ms_z)).toBeGreaterThan(0.5); // keluar dari lubang
  expect(Math.min(...ms_z)).toBeLessThan(0.35); // kembali ke lubang
  const caught = [];
  for (let t = 0; t < 9; t += 0.05) { h.apply(stateAt('rumah', 0.9)); h.update(t); caught.push(h.critterParts.tongue.visible); }
  expect(caught.some(Boolean)).toBe(true);
  expect(caught.every(Boolean)).toBe(false);
});
test('a tapped resident hops and lands back in place, also with reduced motion', () => {
  for (const reducedMotion of [false, true]) {
    const a = fakeHabitat();
    const h = createHabitatController({ ...a, motion: { reducedMotion } });
    const s = stateAt('rumah', 0.6);
    const sq = h.residents.find(r => r.id === 'squirrel').object;
    h.apply(s); h.update(20);
    const rest = sq.position.clone();
    expect(h.poke('squirrel')).toBe(true);
    h.apply(s); h.update(20.3);
    // reduced motion: a small hop in place; otherwise the squirrel sets off on its trip to the rock
    if (reducedMotion) expect(sq.position.y).toBeGreaterThan(rest.y + 0.05);
    else expect(sq.position.distanceTo(rest)).toBeGreaterThan(0.05);
    h.apply(s); h.update(reducedMotion ? 22 : 26);
    if (reducedMotion) expect(sq.position.distanceTo(rest)).toBeLessThan(1e-9);
    else expect(Math.abs(sq.position.z)).toBeLessThan(0.2); // home again on the log (its everyday hopping carries on)
  }
});

test('a tapped frog leaps down to the ground and back onto the log', () => {
  const a = fakeHabitat();
  const h = createHabitatController({ ...a, motion: { reducedMotion: false } });
  const s = stateAt('rumah', 0.6);
  const frog = h.residents.find(r => r.id === 'frog').object;
  h.apply(s); h.update(20);
  const rest = frog.position.clone();
  h.poke('frog');
  let lowest = 9;
  for (let t = 20.05; t < 23.5; t += 0.05) { h.apply(s); h.update(t); lowest = Math.min(lowest, frog.position.y); }
  expect(lowest).toBeLessThan(rest.y - 0.35);
  h.apply(s); h.update(24);
  expect(frog.position.distanceTo(rest)).toBeLessThan(0.05);
});

test('a second tap while a resident is still acting is ignored, so the animation never restarts midway', () => {
  const a = fakeHabitat();
  const h = createHabitatController({ ...a, motion: { reducedMotion: false } });
  const s = stateAt('rumah', 0.6);
  h.apply(s); h.update(20);
  expect(h.poke('frog')).toBe(true);
  h.apply(s); h.update(21);
  expect(h.poke('frog')).toBe(false);      // masih melompat-lompat
  expect(h.poke('squirrel')).toBe(true);   // hewan lain tetap bisa disentuh
  h.apply(s); h.update(20 + 3.7);          // aksi katak (3.6 s) selesai
  expect(h.poke('frog')).toBe(true);
});

// ---------------------------------------------------------------- taking turns when left alone
/** Which residents are clearly away on a big trip (not their small everyday moves)? */
function away(h) {
  const o = id => h.residents.find(r => r.id === id).object.position;
  const out = [];
  if (o('frog').y < 0.2) out.push('frog');                        // down in the grass
  if (o('mouse').z > 1.05) out.push('mouse');                     // far out on the lawn
  if (o('squirrel').z > 1.0) out.push('squirrel');                // off towards the rock
  if (Math.hypot(o('woodpecker').x, o('woodpecker').z) > 0.9) out.push('woodpecker'); // flying its loop
  return out;
}
function live(h, s, t0, t1, each) {
  for (let t = t0; t < t1; t += 0.1) { h.apply(s); h.update(t); each?.(t); }
}

test('left alone, the animals take turns going on their trips — one at a time, every one of them', () => {
  const a = fakeHabitat();
  const h = createHabitatController({ ...a, motion: { reducedMotion: false } });
  const s = stateAt('rumah', 0.9);
  const seen = new Set();
  let most = 0, firstAt = null;
  live(h, s, 0, 150, t => {
    const now = away(h);
    now.forEach(id => seen.add(id));
    most = Math.max(most, now.length);
    if (now.length && firstAt === null) firstAt = t;
  });
  expect([...seen].sort()).toEqual(['frog', 'mouse', 'squirrel', 'woodpecker']);
  expect(most).toBe(1);
  expect(firstAt).toBeGreaterThanOrEqual(2.5);
});

test('under reduced motion nobody sets off on their own', () => {
  const a = fakeHabitat();
  const h = createHabitatController({ ...a, motion: { reducedMotion: true } });
  const s = stateAt('rumah', 0.9);
  live(h, s, 0, 60, () => expect(away(h)).toEqual([]));
});

test('no trips while the animals are still appearing one by one', () => {
  const a = fakeHabitat();
  const h = createHabitatController({ ...a, motion: { reducedMotion: false } });
  const s = stateAt('rumah', 0.05);
  live(h, s, 0, 40, () => expect(away(h)).toEqual([]));
});

test('after a visitor taps an animal, the others wait instead of joining in', () => {
  const a = fakeHabitat();
  const h = createHabitatController({ ...a, motion: { reducedMotion: false } });
  const s = stateAt('rumah', 0.9);
  live(h, s, 0, 1);
  expect(h.poke('frog')).toBe(true);
  live(h, s, 1, 1 + 3.6 + 8 - 0.2, () => expect(away(h).filter(id => id !== 'frog')).toEqual([]));
});

test('the two mushrooms at the far left of the log are gone', () => {
  const a = fakeHabitat();
  createHabitatController(a).apply(stateAt('rumah', 0.9));
  for (const n of ['Mushroom_02', 'Mushroom_03']) expect(a.log.getObjectByName(n).visible).toBe(false);
  expect(a.log.getObjectByName('Mushroom_00').visible).toBe(true);
});

test('the moss on the log spreads slowly through New Home rather than all at once', () => {
  const a = fakeHabitat();
  const c = createHabitatController(a);
  const m = a.log.getObjectByName('LogMoss');
  c.apply(stateAt('rumah', 0.2));
  const early = m.count;
  c.apply(stateAt('rumah', 0.6));
  expect(early).toBeLessThan(m.count * 0.6);
  expect(m.count).toBeGreaterThan(0);
});
