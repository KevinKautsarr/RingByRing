# Tunggang Naga Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put a new ember wyvern on the enlarged neighbour island. It sleeps there through the whole story and wakes in *A New Home*. On a laptop, "Ride the dragon" loads a third-person flight mode, with drive-style controls and invisible world bounds.

**Architecture:**
- The wyvern itself is part of the story bundle: `src/scene/wyvern.js` is built with a shared skinning kit extracted from `dragon.js`.
- Everything for flying lives under `src/ride/` and is reached only through `import('./ride/rideMode.js')` when the hotspot is pressed, so Vite emits it as a separate chunk.
- Flight, bounds, camera and session logic are pure functions or small state objects, tested in Node. `rideMode.js` wires them to the DOM, the stage and the scroll.

**Tech Stack:** Vite 8, three.js r187, GSAP ScrollTrigger, Vitest 4 (environment `node`).

**Spec:** `docs/superpowers/specs/2026-12-13-tunggang-naga-design.md`

## Global Constraints

**Commits and verification**
- Commits never include a `Co-Authored-By` line. After every commit, `git log -1 --format=%B | grep -ci "co-authored"` must print `0`.
- Every task ends with the full suite `npx vitest run` green and `npx vite build` succeeding.

**Loading and devices**
- Nothing under `src/ride/` may be statically imported from story code. The only entry is `import('./ride/rideMode.js')`.
- Laptop only. Ride is available when `matchMedia('(pointer: fine)').matches && !matchMedia('(pointer: coarse)').matches && innerWidth >= 1024`.
- On any other device the wyvern sleeps and wakes as usual, but it has no hotspot, no pick target and no message.

**Copy (English, like the rest of the site)**
- Hotspot label: "Ride the dragon".
- Land button: "Land".
- Hint panel: "W / S  speed", "A / D  turn", "Space / Shift  up / down", "Drag  look around", "Esc  land".

**Neighbour island and wyvern**
- Neighbour island (`SkyIsland_12`) size goes from 1.7 to 4, centred near (−17, −1.8, −11). Shift it only as far as needed to stay clear of the main island and the story camera.
- Wyvern build: wings are the forelimbs, plus two hind legs. Wingspan about 14, nose to tail tip about 9.
- Bones: neck ≥ 16, tail ≥ 28, and 4 joints per wing finger.
- Budget: ≤ 30 000 triangles, one SkinnedMesh, at most two materials.
- Palette:
  - back charcoal `#1E1A1A`;
  - flank copper-brown `#4A2E22`;
  - belly dull orange-brown `#7A4A2C`;
  - ember `#FF7A2A`, emissive, on spine tips, wing-membrane underside near the body, scale seams and inside the mouth.
- Sleeps from the start of the story. In `rumah` it wakes while local progress goes from 0.10 to 0.30. The hotspot window is [0.30, 1.00].

**World bounds and the end of a ride**
- Side radius 185, with the push starting 20 inside it.
- Ceiling y = 70.
- Ground: a sphere of radius 600 whose top sits at y = −30 (`createLowlands` defaults).
- Mountains are cones and islands are spheres. Pushes are soft and add together, and the wyvern never ends a frame inside any of them.
- After landing, scroll returns to exactly the progress at which the ride began.

**Motion and performance**
- `prefers-reduced-motion`: lower top speed, no camera shake, slow wingbeats.
- Performance target: median frame ≤ 16.7 ms while flying on the dev laptop, measured with the rAF-delta script used for `16278e7`.

## Review Focus

1. **Esc or Land pressed during loading or take-off.** The ride must cancel cleanly back to the story, with no locked scroll and no frozen camera. Pinned in Task 10 (`cancel during loading restores the story`).
2. **The window loses focus or the tab is hidden mid-flight.** Keys must be released (no endless turning), and returning resumes gliding. Pinned in Task 8 (`blur releases every key`).
3. **The window is resized while flying.** The camera aspect follows. Pinned in Task 10 (`resize while flying updates the camera aspect`).
4. **Holding Shift into the ground, or flying full speed into a mountain or the ceiling.** The wyvern ends no frame inside anything. Pinned in Task 6 (`a full-speed dive never ends a frame below the ground`) and Task 7 (`full speed into a mountain slides along it`).
5. **The page was scrolled away from `rumah` while the ride loaded** (possible before the scroll lock lands). The ride must refuse to start and the scroll must stay usable. Pinned in Task 10 (`refuses to start outside rumah`).

---

## File Structure

| File | Responsibility |
|---|---|
| `src/scene/skinKit.js` (new) | Shared low-poly skinning helpers moved out of `dragon.js`: `MeshBuilder` (pos/col/si/sw), `tube`, `samplePolyline`, `chainWeights`, `norm4`, `blend`, `solo`, `vec` ops. |
| `src/scene/dragon.js` | Imports the kit instead of defining it. No behaviour change. |
| `src/scene/archipelago.js` | Neighbour island size 4, position checked against the main island and the camera path, and an exported `NEIGHBOUR_TOP` perch point. |
| `src/scene/wyvern.js` (new) | `wyvernGenome`, `buildWyvern` (geometry + bones), `createWyvern` (story controller: sleep, wake, rest idle; `pose` hooks for flight). |
| `src/core/wyvernRest.js` (new) | Pure: `wakeOf(state)` and `restPose(awake, t)` (joint angle targets). |
| `src/core/device.js` (new) | Pure: `canRide({ fine, coarse, width })`. |
| `src/core/data/hotspots.json` | Adds the `ride` hotspot. |
| `src/core/hotspots.js` | `activeHotspots(state, { canRide })` filters `desktopOnly`. |
| `src/ride/worldBounds.js` (new) | Pure: `createWorldBounds(desc)` → `{ push(p, out), resolve(p) }`. |
| `src/ride/flightModel.js` (new) | Pure: `createFlight(start, opts)` → `{ state, step(input, dt, bounds) }`. |
| `src/ride/chaseCamera.js` (new) | Pure: `createChaseCamera(opts)` → `{ update(flight, look, dt) → { position, target, fov } }`. |
| `src/ride/input.js` (new) | `createRideInput(target)` → `{ read() → { throttle, turn, climb }, look, dispose() }`. |
| `src/ride/rideSession.js` (new) | Pure phase machine: `loading → takeoff → flying → returning → landing → done`, plus `cancelled`. |
| `src/ride/rideHud.js` (new) | DOM: hint panel, Land button, loader overlay reuse. |
| `src/ride/rideMode.js` (new) | Orchestrator: `startRide(ctx)` → `{ frame(dt, t) → shot | null, end() }`. |
| `src/main.js` | Creates the wyvern, gates the hotspot, handles the `ride` action with a dynamic import, and hands the camera to the ride while it is active. |
| `src/styles/main.css` | HUD styles (hint panel, Land button) in the existing spot-card language. |

---

### Task 1: Extract the skinning kit

**Files:**
- Create: `src/scene/skinKit.js`
- Modify: `src/scene/dragon.js` (helpers at about lines 150–270 move out)
- Test: `tests/skinKit.test.js`

**Interfaces:**
- Produces:
  - `export class MeshBuilder { pos, col, si, sw, count }` (the class currently at about dragon.js:179);
  - `tube(m, n, sides, up, ringAt, weightAt, colorAt, { capStart, capEnd })`;
  - `samplePolyline(pts, perSeg)`;
  - `chainWeights(spans, x, h)`;
  - `norm4(list)`, `blend(wa, wb, t)`, `solo(b)`;
  - `V, sub, add, mul, lerp3, len, nrm, cross`.
  - Names and signatures are unchanged.

- [ ] **Step 1: Write the failing test** `tests/skinKit.test.js`

```js
import { tube, MeshBuilder, chainWeights, norm4 } from '../src/scene/skinKit.js';
test('a tube ring is skinned to at most four bones whose weights sum to one', () => {
  const m = new MeshBuilder();
  tube(m, 6, 5, [0, 1, 0], u => ({ c: [0, 0, u * 2], r: 0.3 }), u => chainWeights([{ bone: 0, a: -Infinity, b: 0.5 }, { bone: 1, a: 0.5, b: Infinity }], u), () => [1, 1, 1]);
  expect(m.count).toBeGreaterThan(0);
  for (let v = 0; v < m.count; v++) {
    const w = m.sw.slice(v * 4, v * 4 + 4);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  }
  expect(norm4([[2, 1], [2, 1], [5, 2]]).i).toEqual([2, 5]);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/skinKit.test.js`. Expected: FAIL, cannot find module `skinKit.js`.
- [ ] **Step 3: Move the helpers verbatim** into `src/scene/skinKit.js` with `export`, and replace them in `dragon.js` with one import line. Adjust the test's ring callback to the real `ringAt` contract if it differs; the assertions stay.
- [ ] **Step 4: Run** `npx vitest run tests/skinKit.test.js tests/dragon.test.js`. Expected: all PASS, dragon tests unchanged.
- [ ] **Step 5: Commit:** `git add src/scene/skinKit.js src/scene/dragon.js tests/skinKit.test.js && git commit -m "refactor: share the dragon skinning kit"`

---

### Task 2: Enlarge the neighbour island

**Files:**
- Modify: `src/scene/archipelago.js` (`NEIGHBOUR`, the size passed at line 123, and the returned object)
- Test: `tests/archipelago.test.js`

**Interfaces:**
- Produces:
  - `createArchipelago(...).neighbour`: the `SkyIsland_12` group;
  - `createArchipelago(...).perch`: `Vector3`, the world-space point on the island's top surface where the wyvern rests (centre of the flat top).

- [ ] **Step 1: Write the failing tests** (append to `tests/archipelago.test.js`):

```js
import { sampleCamera } from '../src/core/cameraPath.js';
test('the neighbour island is big enough for a resting wyvern and still tied to the main island', () => {
  const a = createArchipelago(new THREE.Group());
  expect(a.neighbour.userData.size).toBeCloseTo(4, 1);
  expect(a.perch.y).toBeGreaterThan(a.neighbour.position.y);
  const toMain = a.vines.filter(v => v.userData.from === 'main' && v.userData.to === 12);
  expect(toMain.length).toBe(2);
  // clear of the main island (radius about 4) with a gap
  expect(Math.hypot(a.neighbour.position.x, a.neighbour.position.z)).toBeGreaterThan(4 + 4 + 3);
});
test('the story camera never passes through the enlarged neighbour island', () => {
  const a = createArchipelago(new THREE.Group());
  for (let p = 0; p <= 1; p += 0.002) {
    const s = sampleCamera(p);
    expect(new THREE.Vector3(...s.position).distanceTo(a.neighbour.position)).toBeGreaterThan(4 * 1.3);
  }
});
```

- [ ] **Step 2: Run** `npx vitest run tests/archipelago.test.js`. Expected: FAIL (`neighbour` undefined).
- [ ] **Step 3: Implement.** Pass `4` instead of `1.7` for the last island. Expose `neighbour` and `perch`, where `perch = neighbour.localToWorld(top centre)`. If the clearance tests fail, move `NEIGHBOUR` outward along its own bearing in 1-unit steps until they pass. `sampleCamera(p).position` is an array; adapt if it is a `Vector3`.
- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS. Check islandFlora and environment tests; flora tests that measure neighbour trees may need their expected spread scaled by 4/1.7, and any such change gets a comment.
- [ ] **Step 5: Look** in the browser (`?debug`, `setProgress(0.35)` and `0.95`) to confirm the island reads well and does not crowd the frame. Then commit: `feat: a bigger neighbour island, room for a dragon to rest`.

---

### Task 3: Build the wyvern

**Files:**
- Create: `src/scene/wyvern.js`
- Test: `tests/wyvern.test.js`

**Interfaces:**
- Consumes: `skinKit.js` (Task 1).
- Produces:
  - `wyvernGenome(seed = 11) → { seed, scale, torso, neck, head, tail, span, palette }`, with palette `{ back:'#1E1A1A', flank:'#4A2E22', belly:'#7A4A2C', ember:'#FF7A2A', horn:'#C9B9A0', eye:'#FFB347' }`;
  - `buildWyvern(g) → { bones, hide, membrane, root, neck: Bone[], tail: Bone[], head, jaw, legs: [{ side, hip, knee, ankle, foot }], wings: [{ s, shoulder, elbow, wrist, fingers: Bone[][] }], spines: { rows, count }, feats }`;
  - a `glow` vertex attribute (0..1) on both groups, used for emissive ember.

- [ ] **Step 1: Write the failing tests** `tests/wyvern.test.js`:

```js
import { wyvernGenome, buildWyvern, createWyvern } from '../src/scene/wyvern.js';
const g = wyvernGenome();
const d = buildWyvern(g);
test('a wyvern: wings are its forelimbs, two hind legs, no separate front legs', () => {
  expect(d.legs.length).toBe(2);
  expect(d.wings.length).toBe(2);
  d.wings.forEach(w => expect(w.fingers.length).toBeGreaterThanOrEqual(3));
});
test('many joints so neck, tail and wings bend smoothly', () => {
  expect(d.neck.length).toBeGreaterThanOrEqual(16);
  expect(d.tail.length).toBeGreaterThanOrEqual(28);
  d.wings.forEach(w => w.fingers.forEach(f => expect(f.length).toBe(4)));
});
test('bigger than the red dragon: about 14 across the wings and 9 from nose to tail', () => {
  const w = createWyvern(new THREE.Group());
  w.mesh.geometry.computeBoundingBox();
  const b = w.mesh.geometry.boundingBox, s = g.scale;
  expect((b.max.x - b.min.x) * s).toBeGreaterThan(12.5); expect((b.max.x - b.min.x) * s).toBeLessThan(15.5);
  expect((b.max.z - b.min.z) * s).toBeGreaterThan(8);    expect((b.max.z - b.min.z) * s).toBeLessThan(10.5);
});
test('within budget and properly skinned', () => {
  const w = createWyvern(new THREE.Group());
  const geo = w.mesh.geometry;
  expect(geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3).toBeLessThanOrEqual(30000);
  expect(w.mesh.material.length ?? 1).toBeLessThanOrEqual(2);
  const sw = geo.attributes.skinWeight;
  for (let i = 0; i < sw.count; i += 97) expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1, 4);
});
test('charcoal above, ember glow on the spines and under the wings', () => {
  const w = createWyvern(new THREE.Group());
  const { position: P, color: C, glow: G } = w.mesh.geometry.attributes;
  let topLum = 0, topN = 0, glowN = 0;
  for (let i = 0; i < P.count; i++) {
    if (G.getX(i) > 0.5) glowN++;
    else if (P.getY(i) > 0.3 && Math.abs(P.getX(i)) < 0.4) { topLum += 0.2126 * C.getX(i) + 0.7152 * C.getY(i) + 0.0722 * C.getZ(i); topN++; }
  }
  expect(topLum / topN).toBeLessThan(0.08);
  expect(glowN).toBeGreaterThan(P.count * 0.05);
});
test('two rows of back spines run from the neck to the tail tip, shrinking toward the tail', () => {
  expect(d.spines.rows).toBe(2);
  expect(d.spines.count).toBeGreaterThanOrEqual(2 * 30);
  expect(d.feats.firstSpine).toBeGreaterThan(d.feats.lastSpine * 2);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/wyvern.test.js`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement `buildWyvern` and a minimal `createWyvern(parent, opts)`** (mesh, group and scale only; behaviour comes in Task 4).
  - Follow `buildDragon`'s structure: bones with world-rest map, axial spans, `tube` for the body, neck and tail, and membranes stretched between finger bones and the body side.
  - Wing arm chain: shoulder → elbow → wrist, then 3 fingers × 4 joints. The membrane runs from the last finger to the flank, as far back as the hip.
  - Spines: two rows offset ±0.12·r from the dorsal line. Height `0.35 → 0.06` from neck to tail tip. Each spine carries `glow = 1` at its tip half.
  - Tail tip fan: 5–7 spines spread sideways.
  - Glow placement:
    - membrane underside `glow = 1 − u_along_finger` (bright near the body);
    - scale seams: a checker pattern like dragon.js, with dark cells at `glow 0` and seams at `0.6` on the flank only;
    - mouth interior `glow = 1`.
  - Per-scale colour variation ±6 %, seeded.
  - Materials:
    - hide: `MeshStandardMaterial`, flat shaded, vertex colours, emissive `#FF7A2A`. Multiply the emissive by the `glow` attribute via `onBeforeCompile`, and wrap the material in `farFog`.
    - membrane: double-sided, the same glow treatment.
- [ ] **Step 4: Run** `npx vitest run tests/wyvern.test.js`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat: an ember wyvern, built with many joints`.

---

### Task 4: Sleep, wake and rest on the island

**Files:**
- Create: `src/core/wyvernRest.js`
- Modify: `src/scene/wyvern.js` (`createWyvern` behaviour), `src/main.js` (create it, push to controllers/animated, expose `wyvernRef` on `window.__lingkar`)
- Test: `tests/wyvern.test.js`

**Interfaces:**
- Consumes: `createArchipelago(...).perch` and `.neighbour` (Task 2).
- Produces:
  - `wakeOf(state) → number` in [0, 1]: 0 before `rumah`; in `rumah`, `smoothstep((local − 0.10) / 0.20)`.
  - `restPose(awake, t) → { neckLift, headYaw, wingFold, breathe, tailWave(k), lie }`, pure.
  - `createWyvern(parent, { perch, island, reducedMotion }) → { group, mesh, genome, bones, apply(state), update(dt, t), pick: Object3D, pose(flightPose), setMode('rest'|'fly') }`. `island` is the neighbour group; the wyvern follows its bobbing.

- [ ] **Step 1: Write the failing tests** (append):

```js
import { wakeOf, restPose } from '../src/core/wyvernRest.js';
import { getSceneState } from '../src/core/sceneState.js';
import { chapterRestProgress } from '../src/ui/scroll.js';
const at = (id, l) => { /* use the chapter table the same way flock.test.js's stateAt does */ };
test('it sleeps through the story and wakes early in the last chapter', () => {
  expect(wakeOf(at('semi', 0.5))).toBe(0);
  expect(wakeOf(at('dingin', 0.5))).toBe(0);
  expect(wakeOf(at('rumah', 0.05))).toBe(0);
  expect(wakeOf(at('rumah', 0.2))).toBeGreaterThan(0.2);
  expect(wakeOf(at('rumah', 0.3))).toBe(1);
});
test('asleep it lies curled and breathes; awake its head is up and turns', () => {
  const s = [0, 1, 2, 3].map(t => restPose(0, t)), a = [0, 3, 6, 9].map(t => restPose(1, t));
  expect(s[0].lie).toBe(1); expect(a[0].lie).toBe(0);
  expect(Math.max(...s.map(p => p.breathe)) - Math.min(...s.map(p => p.breathe))).toBeGreaterThan(0.02);
  expect(a[0].neckLift).toBeGreaterThan(s[0].neckLift + 0.5);
  expect(Math.max(...a.map(p => p.headYaw)) - Math.min(...a.map(p => p.headYaw))).toBeGreaterThan(0.3);
});
test('the tail wave travels from the base to the tip', () => {
  const p = restPose(1, 1.3), q = restPose(1, 1.3 + 0.25);
  // phase at a later joint matches an earlier joint a moment before
  expect(p.tailWave(20)).toBeCloseTo(restPose(1, 1.3 - 0.4).tailWave(4), 1);
});
test('it rests on the neighbour island in every chapter, on top of it', () => {
  const parent = new THREE.Group(), perch = new THREE.Vector3(-17, 2, -11);
  const w = createWyvern(parent, { perch });
  for (const id of ['tumbuh', 'dingin', 'tumbang', 'rumah']) {
    w.apply(at(id, 0.5)); w.update(0.016, 5);
    expect(w.group.visible).toBe(true);
    expect(w.group.position.distanceTo(perch)).toBeLessThan(0.5);
  }
});
```

- [ ] **Step 2: Run** the file. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement.**
  - `wakeOf` and `restPose` as specified. Breathing period ≈ 4 s asleep and 3 s awake; the tail wave phase lag is 0.025 s per joint.
  - `createWyvern` applies the pose to the bones in `update`:
    - asleep: neck curled back along the flank, head resting on the forearm, tail wrapped round;
    - waking: blend to the awake pose, with a one-off wing stretch around `awake ≈ 0.6`;
    - awake: neck raised, head turning slowly, wings folded.
  - Snow: lerp the hide colour toward `#E8ECEF` by `state.snowCover * 0.6` through a material uniform, not per vertex.
  - `pick` is an invisible low-poly proxy mesh (box around the body) used for raycasting.
- [ ] **Step 4: Wire it in `main.js`.**
  - Create after the archipelago exists: `createWyvern(stage.scene, { perch: environment.archipelago.perch, island: environment.archipelago.neighbour, reducedMotion: motion.reducedMotion })`.
  - Push it to `controllers` and `animated`, and expose `get wyvern()` on `window.__lingkar`.
- [ ] **Step 5: Run** `npx vitest run`, then look in the browser at `semi`, `dingin`, the storm and `rumah` 0.05 / 0.2 / 0.5. Check that it sleeps, wakes and rests, and that it is snow-tinted in winter. Measure frame time once across the whole scroll (same script as `16278e7`).
- [ ] **Step 6: Commit:** `feat: an ember wyvern sleeps on the neighbour island and wakes in the last chapter`.

---

### Task 5: Laptop-only "Ride the dragon" hotspot

**Files:**
- Create: `src/core/device.js`
- Modify: `src/core/data/hotspots.json`, `src/core/hotspots.js`, `src/main.js` (`activeHotspots` call, `anchors.wyvern`, `pickAt`)
- Test: `tests/interaction.test.js` (or a new `tests/ride.hotspot.test.js`)

**Interfaces:**
- Produces:
  - `canRide({ fine, coarse, width }) → boolean`;
  - `activeHotspots(state, { canRide = false } = {})`;
  - hotspot `{ "id": "ride", "chapter": "rumah", "anchor": "wyvern", "window": [0.3, 1.0], "desktopOnly": true, "action": "ride", "label": "Ride the dragon", "title": "Ride the dragon", "body": "Climb on and fly. W and S set your speed, A and D turn, Space and Shift go up and down. Drag to look around, Esc to land." }`.
- `main.js` handles `runAction('ride')` (Task 10 fills in the body; here it only records the call). `HotspotView.AGAIN.ride = 'Take off'`.

- [ ] **Step 1: Write the failing tests:**

```js
import { canRide } from '../src/core/device.js';
import { activeHotspots } from '../src/core/hotspots.js';
test('riding is for laptops: a fine pointer, no touch-first screen, at least 1024 px wide', () => {
  expect(canRide({ fine: true, coarse: false, width: 1280 })).toBe(true);
  expect(canRide({ fine: true, coarse: false, width: 900 })).toBe(false);
  expect(canRide({ fine: false, coarse: true, width: 1280 })).toBe(false);
  expect(canRide({ fine: true, coarse: true, width: 1366 })).toBe(false);
});
test('the ride hotspot shows only on laptops, once the dragon is awake', () => {
  const s = at('rumah', 0.5);
  expect(activeHotspots(s, { canRide: true }).some(h => h.id === 'ride')).toBe(true);
  expect(activeHotspots(s, { canRide: false }).some(h => h.id === 'ride')).toBe(false);
  expect(activeHotspots(at('rumah', 0.2), { canRide: true }).some(h => h.id === 'ride')).toBe(false);
});
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `canRide`, the filter and the JSON entry.
  - `data.test.js` may enforce a hotspot schema; extend it for `desktopOnly`.
  - In `main.js`, compute `const rideOk = canRide({ fine: matchMedia('(pointer: fine)').matches, coarse: matchMedia('(pointer: coarse)').matches, width: innerWidth })` at boot and again on resize.
  - The anchor is `anchors.wyvern = v => wyvern.group.localToWorld(v.set(0, 1.2, 0.5))`.
  - In `pickAt`, add `wyvern.pick → hotspots.show('ride')` only when `rideOk` and the hotspot is active.
- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat: a laptop-only "Ride the dragon" hotspot`.

---

### Task 6: Invisible world bounds

**Files:**
- Create: `src/ride/worldBounds.js`
- Test: `tests/ride.bounds.test.js`

**Interfaces:**
- Produces:
  - `createWorldBounds({ side = 185, margin = 20, ceiling = 70, ground = { radius: 600, top: -30 }, clearance = 3, mountains = [{ x, z, baseY, foot, height }], islands = [{ x, y, z, r }] }) → { push(p, out): out, resolve(p): p }`;
  - `push` returns a soft acceleration (units/s²) that grows smoothly as `p` nears any limit;
  - `resolve` moves a point that ended up inside a limit back onto its surface (the hard floor under the soft push);
  - `boundsFromWorld(environment, island, neighbour) → desc`: builds the descriptor from `lowlands.mountains` (`position`, `userData.foot`, height from the bounding box), archipelago islands (`position`, `userData.size × 1.2`) and the main island.

- [ ] **Step 1: Write the failing tests:**

```js
import { createWorldBounds } from '../src/ride/worldBounds.js';
const B = createWorldBounds({ mountains: [{ x: 100, z: 0, baseY: -40, foot: 30, height: 60 }], islands: [{ x: 0, y: 0, z: 0, r: 6 }] });
const v = (x, y, z) => ({ x, y, z });
test('open sky pushes nothing', () => {
  expect(Math.hypot(...Object.values(B.push(v(40, 20, -40), v(0, 0, 0))))).toBeLessThan(1e-6);
});
test('near the side edge it is turned back inward, harder the closer it gets', () => {
  const a = B.push(v(170, 20, 0), v(0, 0, 0)), b = B.push(v(182, 20, 0), v(0, 0, 0));
  expect(a.x).toBeLessThan(0); expect(b.x).toBeLessThan(a.x);
});
test('the ceiling and the ground push back', () => {
  expect(B.push(v(0, 68, 40), v(0, 0, 0)).y).toBeLessThan(0);
  expect(B.push(v(40, -28, 40), v(0, 0, 0)).y).toBeGreaterThan(0);
});
test('a full-speed dive never ends a frame below the ground', () => {
  const p = v(40, 10, 40);
  for (let i = 0; i < 200; i++) { p.y -= 40 / 60; B.resolve(p); }
  expect(p.y).toBeGreaterThanOrEqual(-30 + 3 - 1e-6);
});
test('mountains and islands are solid', () => {
  const m = B.resolve(v(100, -10, 0)); expect(Math.hypot(m.x - 100, m.z)).toBeGreaterThan(1); // pushed off the cone
  const i = B.resolve(v(1, 0, 1)); expect(Math.hypot(i.x, i.y, i.z)).toBeGreaterThanOrEqual(6 - 1e-6);
  expect(Math.hypot(...Object.values(B.resolve(v(200, 20, 0))).filter((_, k) => k !== 1))).toBeLessThanOrEqual(185 + 1e-6);
});
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Each limit contributes `k · smoothstep(1 − d / range)` along its outward normal: side, ceiling, ground, each cone and each sphere.
  - `range` is 20 for side, ceiling and ground, and 6 for cones and spheres.
  - Ground height at `(x, z)` is `top − R + sqrt(R² − r²)`.
  - A cone at height `y` has radius `foot · (1 − (y − baseY) / height)`.
  - `resolve` clamps to each surface plus `clearance`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(ride): invisible world bounds`.

---

### Task 7: Flight model

**Files:**
- Create: `src/ride/flightModel.js`
- Test: `tests/ride.flight.test.js`

**Interfaces:**
- Consumes: `createWorldBounds` (Task 6).
- Produces:
  - `createFlight({ position, heading = 0 }, { minSpeed = 6, cruise = 12, maxSpeed = 26, turnRate = 1.1, climbRate = 9, reducedMotion = false })`, where `reducedMotion` sets `maxSpeed = 16`;
  - `flight.state = { position, heading, pitch, bank, speed, flap }`, with heading in radians around +y (0 → +z);
  - `flight.step({ throttle: −1..1, turn: −1..1, climb: −1..1 }, dt, bounds)`.

- [ ] **Step 1: Write the failing tests:**

```js
test('W speeds up and S slows down, within limits; it never hovers', () => {...});      // 10 s of throttle ±1 → speed reaches maxSpeed / minSpeed and stays there
test('A/D turn it and it banks into the turn, then levels out when released', () => {...}); // sign: turn +1 → heading increases and bank > 0.3; 3 s after release |bank| < 0.05
test('Space climbs with the nose up, Shift dives with the nose down', () => {...});
test('flap is strong when speeding up or climbing and near zero when gliding down', () => {...});
test('with reduced motion the top speed is lower', () => {...});                        // maxSpeed 16
test('full speed into a mountain slides along it instead of stopping dead', () => {...});  // speed after contact > minSpeed and never inside the cone (bounds.resolve applied)
```

Every assertion is numeric against the state and uses the defaults above.

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Arcade integration, with all rates smoothed exponentially:
    - speed is driven by throttle;
    - heading rate is `turn · turnRate`;
    - bank target is `clamp(turnRate · turn · speed / 20, ±0.6)`;
    - vertical speed target is `climb · climbRate`, and pitch follows `atan2(vy, speed)`.
  - Velocity combines the forward and vertical parts, plus `bounds.push(p) · dt`. Position integrates, then `bounds.resolve`.
  - On contact, remove the velocity component along the push normal so the wyvern slides.
  - `flap = clamp(0.35 + 0.5·max(0, throttle) + 0.5·max(0, climb) − 0.4·max(0, −climb), 0, 1)`, smoothed.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(ride): drive-style flight model`.

---

### Task 8: Chase camera and input

**Files:**
- Create: `src/ride/chaseCamera.js`, `src/ride/input.js`
- Test: `tests/ride.camera.test.js`

**Interfaces:**
- Consumes: `flight.state` (Task 7).
- Produces:
  - `createChaseCamera({ distance = 14, height = 4.5, stiffness = 4, baseFov = 50, fastFov = 62 })` → `update(state, look: { yaw, pitch }, dt) → { position: [x,y,z], target: [x,y,z], fov }`;
  - `createRideInput(target = window)` → `{ read(), look: { yaw, pitch }, update(dt), dispose() }`;
  - Keys: `KeyW`/`ArrowUp`, `KeyS`/`ArrowDown`, `KeyA`/`ArrowLeft`, `KeyD`/`ArrowRight`, `Space`, `ShiftLeft`/`ShiftRight`. `Escape` fires `onLand`.
  - Pointer drag changes `look`. When released, `look` eases back to 0 in about 1.5 s (`update(dt)`).

- [ ] **Step 1: Write the failing tests:**

```js
test('the camera sits behind and above the dragon and lags a little on turns', () => {...});   // steady: position ≈ p − forward·14 + up·4.5 (±0.5); right after a heading change of 0.5 rad, the camera's bearing differs from the new one by > 0.1, and by < 0.02 after 3 s
test('dragging swings the camera round the dragon and it drifts back when released', () => {...});
test('the view widens at speed', () => {...});                                             // fov at speed 26 > fov at 12 + 6
test('keys map to throttle, turn and climb; Esc asks to land', () => {...});                 // fake target: an EventTarget dispatching KeyboardEvent-like objects { code, type }
test('blur releases every key', () => {...});                                              // keydown W then 'blur' → read().throttle === 0
```

  - In Node, use `new EventTarget()` and `new Event('keydown')` with `code` assigned.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Camera: critically damped spring toward the desired point; the target looks a little ahead of the dragon.
  - Input: listens for `keydown`, `keyup`, `blur`, `visibilitychange`, `pointerdown/move/up`. `preventDefault` on Space and the arrow keys only while riding.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(ride): chase camera and keyboard controls`.

---

### Task 9: The wyvern in flight

**Files:**
- Modify: `src/scene/wyvern.js` (`pose(flightPose)`, `setMode`)
- Test: `tests/wyvern.test.js`

**Interfaces:**
- Consumes: `flight.state` (Task 7).
- Produces:
  - `wyvern.setMode('fly' | 'rest')`;
  - `wyvern.pose({ position, heading, pitch, bank, flap }, dt, t)`: places the group and animates the wings by `flap`, with the downstroke quicker than the upstroke, as in `wingStroke`;
  - the wrist folds on the upstroke;
  - neck and tail joints follow a heading/pitch history (ring buffer), so joint k lags `k · 0.03 s`;
  - extra methods `takeoffPose(u)` and `landPose(u)` for u in 0..1, standing up, spreading the wings and crouching.

- [ ] **Step 1: Write the failing tests:**

```js
test('in a turn the tail lags behind the body, joint by joint', () => {...});   // after 1 s of steady heading change, tail[27] world yaw differs from tail[0] by > 0.25, and more than tail[10] does
test('flapping moves the wing tips; gliding holds them still', () => {...});
test('the wrist folds on the upstroke', () => {...});
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** as described. No allocation per frame.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat: the wyvern flies with a supple neck and whip-like tail`.

---

### Task 10: Ride session, HUD and wiring

**Files:**
- Create: `src/ride/rideSession.js`, `src/ride/rideHud.js`, `src/ride/rideMode.js`
- Modify: `src/main.js`, `src/styles/main.css`
- Test: `tests/ride.session.test.js`, `tests/ride.split.test.js`

**Interfaces:**
- Consumes: Tasks 5–9.
- Produces:
  - `createRideSession({ takeoff = 2.2, blend = 1.5, landing = 2.5 })` → `{ phase, t, start(), loaded(), land(), cancel(), step(dt, { home: boolean }) }`;
  - phases: `'idle' → 'loading' → 'takeoff' → 'flying' → 'returning' → 'landing' → 'done'`, and `'cancelled'`;
  - `startRide({ stage, wyvern, bounds, motion, scroll, ui, progress, onEnd })` → `{ frame(dt, t) → { position, target, fov } | null, resize(), end() }`:
    - **lock:** `documentElement.style.overflow = 'hidden'`, `body.is-riding` (CSS hides story text, nav, view dock and hotspots);
    - **unlock:** restores those, then `scroll.scrollToProgress(progress)` with behaviour `auto`;
  - `main.js`:
    - `runAction('ride')` checks `state.chapter.id === 'rumah'` and `rideOk`;
    - shows the loader overlay (`createLoader(ui)`, progress 0.3 → 1), then `const { startRide } = await import('./ride/rideMode.js')`;
    - while `ride` is set, `frame` keeps `progress` fixed, skips `sampleCamera`, `view` and pointer parallax, and uses `ride.frame(dt, t)` for `stage.setCamera` (also setting `stage.camera.fov`).

- [ ] **Step 1: Write the failing tests:**

```js
// ride.session.test.js
test('a ride goes loading → takeoff → flying, and landing brings it home', () => {...});   // phase sequence with step() and land(); 'returning' lasts until step(dt, { home: true })
test('cancel during loading restores the story', () => {...});                              // start(); cancel() → phase 'cancelled', and startRide's end() calls unlock once
test('refuses to start outside rumah', () => {...});                                         // via an exported pure guard `rideAllowed(state, rideOk)`
test('resize while flying updates the camera aspect', () => {...});                          // fake stage { camera: PerspectiveCamera, viewport } → resize() sets aspect and calls updateProjectionMatrix
// ride.split.test.js
test('story code never imports the ride modules directly', () => {
  const src = readFileSync('src/main.js', 'utf8');
  expect(src).not.toMatch(/from ['"]\.\/ride\//);
  expect(src).toMatch(/import\(['"]\.\/ride\/rideMode\.js['"]\)/);
});
```

  - Put `rideAllowed` in `src/core/device.js`, so it can be imported without loading the chunk.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement the session, HUD, orchestrator and wiring.**
  - **HUD:**
    - hint panel bottom-left, fading after 6 s or on the first control input;
    - "Land" button top-right, 44 px tall;
    - both in the spot-card style;
    - `aria-live` announces "Flying. Press Esc to land.".
  - **Take-off:** `wyvern.takeoffPose(u)` while the camera blends from the story shot to the chase shot over 1.5 s (ease-in-out).
  - **Returning:**
    - autopilot steers the flight model toward `perch + (0, 8, 0)`, with the bounds still applied;
    - `home` becomes true within 3 units;
    - then `landPose`, set onto the perch;
    - then the camera blends back to `sampleCamera(progress)` and the ride unlocks.
  - Reduced motion: the camera blends become 0.4 s and the shake stays 0.
- [ ] **Step 4: Run** `npx vitest run` and `npx vite build`. Expected: PASS. The build output lists a separate `rideMode-*.js` chunk; note its size.
- [ ] **Step 5: Verify in the browser at 1280×800** (`?debug`, `setProgress` to `rumah` 0.5).
  - Click the wyvern; the loader appears, then take-off.
  - Fly 60 s through the lowlands, round the volcano, up to the ceiling and down to the ground.
  - Fly to the side edge, and check it is a soft turn rather than a wall.
  - Press Esc; it flies home and lands, and the page is back at the same scroll position with the text visible.
  - Repeat at 375×812: no hotspot, and clicking the wyvern does nothing.
  - Measure frame time while flying (median ≤ 16.7 ms).
- [ ] **Step 6: Commit:** `feat: ride the dragon at the end of the story (laptop)`. Then push.

---

## Self-review notes
- **Spec coverage:**
  - §5.1 Place → T2. Visibility/wake → T4/T5. Form/detail/colour/joints → T3/T9. Budget → T3.
  - §5.2 Enter → T10. §5.3 Fly → T7/T8/T9. §5.4 Bounds → T6. §5.5 Exit → T10. §5.6 Performance → T4/T10.
  - §3 Laptop gate → T5. Dynamic import → T10. Reduced motion → T7/T10.
- **Not in any task, by the spec's own rule:** the red dragon and hatchling keep their flights untouched, and collisions with them are ignored.
