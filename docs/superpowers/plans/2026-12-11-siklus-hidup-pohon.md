# Lingkar Waktu: Rencana Implementasi Scrollytelling Siklus Hidup Pohon

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Website scrollytelling 3D berisi 10 bab tentang siklus hidup sebatang pohon di satu pulau mengambang, digerakkan oleh scroll.

**Architecture:** Semua keadaan visual adalah **fungsi murni dari progres scroll** (`progress` 0–1 → `SceneState`) di `src/core/`, yang diuji dengan Vitest tanpa WebGL. Lapisan `src/scene/` hanya menerapkan `SceneState` ke objek Three.js, dan `src/ui/` mengubah scroll (GSAP ScrollTrigger) menjadi `progress`. Aset 3D dibuat oleh script Python Blender lewat CLI dan diekspor sebagai GLB (Draco). Data bersama (bab, palet, keyframe kamera) disimpan di JSON agar dipakai oleh JS dan Blender.

**Tech Stack:** Vite 6, Three.js (terbaru), GSAP 3 + ScrollTrigger, Vitest, @fontsource (Fraunces, Inter), Blender 5.2 CLI (`bpy`), terpasang di `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe`. Nama parameter exporter glTF di Blender 5.2 harus dicek dulu dengan `blender --background --python-expr "import bpy; print(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())"` sebelum menulis `common.py`.

**Spec:** `docs/superpowers/specs/2026-12-11-siklus-hidup-pohon-design.md`

## Global Constraints

- 10 bab dengan id berurutan: `intro, biji, tunas, tumbuh, semi, panas, gugur, dingin, tumbang, rumah`; bobot `1, 1, 1, 1.5, 1, 1, 1, 1, 1.5, 1.5` (total 11.5).
- Satuan 1 unit ≈ 1 m, Y ke atas di Three.js; pangkal pohon di (0,0,0), tanah di y=0. Blender Z-up dikonversi dengan (x, y, z)₃ = (x, z, −y)_blender; exporter glTF melakukan ini otomatis.
- Semua warna diambil dari `src/core/data/palettes.json` (hex dari spec §4); tidak ada hex lain di kode scene.
- Total GLB ≤ 3 MB, total segitiga file ≤ 56.000, segitiga tampil (dengan instancing) ≤ 150.000; batas per aset sesuai spec §6.
- Pulau mengambang (spec §3, §13). Nilai cahaya, fog, angin, dan bintang per bab persis tabel spec §13.2.
- Gerakan ambient (spec §13.4) berbasis **waktu**, bukan scroll, dan tidak boleh mengubah hasil `getSceneState`.
- FOV dasar 35°, 45° di bab `tumbang`. DPR dibatasi 2 (desktop) / 1.5 (mobile, lebar < 768px).
- Font self-host lewat `@fontsource`; tanpa CDN eksternal.
- Bahasa konten: Indonesia. Teks bab persis seperti tabel spec §2.
- Path Blender dibaca dari env `BLENDER_EXE`; script gagal dengan pesan jelas jika tidak ada.

## Review Focus

1. **Lompat langsung / refresh di tengah halaman / scroll cepat:** keadaan harus identik seolah-olah pengguna scroll pelan sampai titik itu, tanpa state yang terakumulasi. → test `apply is history-independent` di Task 5 dan Task 6.
2. **Progres di luar 0–1** (overscroll iOS, bounce): di-clamp, tidak NaN dan tidak extrapolasi kamera. → test `clamps out-of-range progress` di Task 2 dan Task 3.
3. **Layar potret / resize / rotasi ponsel:** diorama harus tetap muat di layar. → test `fitFov widens for portrait` di Task 3, dipakai `stage.resize` di Task 5.
4. **GLB gagal dimuat / jaringan lambat:** loading screen menampilkan pesan dan beralih ke versi statis, bukan layar kosong. → test `falls back when assets fail` di Task 9.
5. **`prefers-reduced-motion`:** tanpa scrub, partikel, parallax, dan shake. → test `reduced motion disables motion effects` di Task 2.

---

## Struktur File

```
index.html
package.json, vite.config.js
src/
  main.js                    wiring: stage + assets + controllers + scroll
  styles/main.css            tipografi, panel bab, progress bar, loading
  core/                      LOGIKA MURNI (diuji Vitest)
    data/chapters.json       id, title, body, weight
    data/palettes.json       { ui: {...}, chapters: { <id>: Palette } }
    data/cameraKeys.json     [{ at, hold, position, target, fov }]
    data/atmosphere.json     { <id>: Atmosphere }  (spec §13.2)
    color.js                 hex ↔ rgb, lerp, luminance
    chapters.js              rentang bab & getChapterState
    cameraPath.js            sampleCamera, fitFov
    motion.js                getMotionConfig
    sceneState.js            getSceneState(progress) — satu sumber kebenaran
  scene/                     THREE.JS (menerapkan SceneState)
    stage.js                 renderer, kamera, lampu, langit, fog
    assets.js                GLTF + Draco loader
    treeController.js        pertumbuhan, musim, roboh
    habitatController.js     batang tumbang, lumut, jamur, makhluk, biji baru
    particles.js             hujan/kelopak/daun/salju/kunang-kunang
    environment.js           rumput, bunga, kerikil, semak, awan, batu melayang, pulau jauh, lautan awan
    sky.js                   gradien langit, matahari/bulan, bintang
    wind.js                  patch shader angin (onBeforeCompile) untuk rumput & daun
    fauna.js                 burung hinggap, kawanan burung, kupu-kupu, cacing
    ambient.js               gerakan berbasis waktu: pulau melayang, idle kamera
  ui/
    story.js                 render bab ke DOM, ScrollTrigger → progress
    progressNav.js           titik bab + "03 / 10"
    loader.js                loading screen + fallback statis
    scrollHint.js            "Gulir untuk memulai"
    restartButton.js         "Ulangi dari awal"
  debug/panel.js             lil-gui, hanya dengan ?debug
scripts/
  run-blender.mjs            jalankan Blender CLI dengan BLENDER_EXE
  glb-inspect.mjs            baca nama node & jumlah segitiga dari GLB
  blender/common.py          util: material, vertex color, export
  blender/build_assets.py    membuat 7 GLB ke public/models/
  blender/render_stills.py   render 10 PNG fallback ke public/stills/
tests/                       *.test.js (Vitest)
public/models/, public/stills/, public/draco/
```

---

### Task 1: Scaffold proyek + data bersama + util warna

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `.gitignore`, `src/main.js` (placeholder), `src/core/data/chapters.json`, `src/core/data/palettes.json`, `src/core/data/cameraKeys.json`, `src/core/data/atmosphere.json`, `src/core/color.js`
- Test: `tests/color.test.js`, `tests/data.test.js`

**Interfaces:**
- Produces:
  - `type Palette = { skyTop, skyBottom, ground, foliage, accent }` (string hex `#RRGGBB`)
  - `palettes.json`: `{ ui: { ink, paper, moss, bark }, chapters: Record<ChapterId, Palette> }`, nilai dari spec §4
  - `chapters.json`: `Array<{ id, title, body, weight }>`, teks dari spec §2
  - `cameraKeys.json`: `Array<{ at: number /*0–1 global*/, position: [x,y,z], target: [x,y,z], fov: number }>`, 11 key: `intro` di `at: 0`; `biji`…`tumbang` masing-masing di **tengah** rentang babnya; `rumah` dua key, di 20% rentang bab (makro di batang) dan di `at: 1` (posisi/target sama dengan intro). Nilai posisi/target dari spec §7; `fov` 35, kecuali key `tumbang` 45. Setiap key punya `hold` = 0.4 × lebar rentang babnya (lebar progres global; spec §7 "zona tahan"), kecuali key pertama dan terakhir yang hanya menahan ke arah dalam.
  - `type Atmosphere = { sunElev, sunAzim /*derajat*/, sunColor /*hex*/, sunIntensity, hemiIntensity, fogNear, fogFar, wind /*0–1*/, celestial: 'sun'|'moon', stars /*0–1*/ }`; `atmosphere.json`: `Record<ChapterId, Atmosphere>`, nilai persis spec §13.2 (`rumah.stars` = 0.2; kenaikan ke 0.6 dihitung di Task 2).
  - `color.js`: `hexToRgb(hex) -> [r,g,b]` (0–1), `rgbToHex([r,g,b]) -> string`, `lerpHex(a, b, t) -> string`, `lerpPalette(a, b, t) -> Palette`, `luminance(hex) -> number` (WCAG relative luminance)

- [ ] **Step 1:** `git init`, `npm init -y`, install: `npm i three gsap @fontsource-variable/fraunces @fontsource-variable/inter` dan `npm i -D vite vitest`. Script npm: `dev`, `build`, `preview`, `test` (`vitest run`), `assets` (`node scripts/run-blender.mjs build_assets.py`), `stills` (`node scripts/run-blender.mjs render_stills.py`). `.gitignore`: `node_modules`, `dist`.
- [ ] **Step 2: Tulis test yang gagal**

```js
// tests/color.test.js
import { hexToRgb, rgbToHex, lerpHex, lerpPalette, luminance } from '../src/core/color.js';
test('hex roundtrip', () => expect(rgbToHex(hexToRgb('#5E7C4A'))).toBe('#5e7c4a'));
test('lerpHex midpoint', () => expect(lerpHex('#000000', '#ffffff', 0.5)).toBe('#808080'));
test('lerpHex clamps t', () => expect(lerpHex('#000000', '#ffffff', 2)).toBe('#ffffff'));
test('lerpPalette interpolates every key', () => {
  const a = { skyTop:'#000000', skyBottom:'#000000', ground:'#000000', foliage:'#000000', accent:'#000000' };
  const b = { skyTop:'#ffffff', skyBottom:'#ffffff', ground:'#ffffff', foliage:'#ffffff', accent:'#ffffff' };
  expect(Object.values(lerpPalette(a, b, 1))).toEqual(Array(5).fill('#ffffff'));
});
test('luminance', () => { expect(luminance('#ffffff')).toBeCloseTo(1); expect(luminance('#000000')).toBe(0); });

// tests/data.test.js
import chapters from '../src/core/data/chapters.json';
import palettes from '../src/core/data/palettes.json';
import keys from '../src/core/data/cameraKeys.json';
const IDS = ['intro','biji','tunas','tumbuh','semi','panas','gugur','dingin','tumbang','rumah'];
test('chapter ids & weights', () => {
  expect(chapters.map(c => c.id)).toEqual(IDS);
  expect(chapters.reduce((s, c) => s + c.weight, 0)).toBe(11.5);
});
test('every chapter has a full palette', () => {
  for (const id of IDS) expect(Object.keys(palettes.chapters[id]).sort())
    .toEqual(['accent','foliage','ground','skyBottom','skyTop']);
  expect(palettes.chapters.panas.foliage).toBe('#3F7D3A');
});
test('camera keys sorted, 11 keys, last equals intro', () => {
  expect(keys).toHaveLength(11);
  expect(keys.map(k => k.at)).toEqual([...keys.map(k => k.at)].sort((a, b) => a - b));
  expect(keys.at(-1).at).toBe(1);
  expect(keys.at(-1).position).toEqual([0, 2.5, 9]);
});
test('holds never overlap', () => {
  for (let i = 1; i < keys.length; i++)
    expect(keys[i - 1].at + keys[i - 1].hold / 2).toBeLessThan(keys[i].at - keys[i].hold / 2 + 1e-9);
});
test('atmosphere table', () => {
  for (const id of IDS) expect(atmosphere[id]).toBeDefined();
  expect(atmosphere.panas).toMatchObject({ sunElev: 65, sunAzim: 230, sunIntensity: 3.0, wind: 0.15, celestial: 'sun' });
  expect(atmosphere.tumbang).toMatchObject({ celestial: 'moon', wind: 1, fogNear: 6, fogFar: 22 });
});
```

- [ ] **Step 3:** Jalankan `npx vitest run`. Expected: FAIL (modul/JSON belum ada).
- [ ] **Step 4:** Isi keempat JSON dari spec, implementasikan `color.js`. Nilai `at` di cameraKeys dihitung dari bobot (tengah tiap bab = (awal + akhir)/2 ÷ 11.5); key pertama `intro` di `at: 0`.
- [ ] **Step 5:** `npx vitest run`. Expected: PASS. Lalu `npm run dev` dan pastikan halaman kosong terbuka tanpa error konsol.
- [ ] **Step 6:** Commit `feat: scaffold project, shared data, color utils`.

---

### Task 2: Bab, motion config, dan `getSceneState`

**Files:**
- Create: `src/core/chapters.js`, `src/core/motion.js`, `src/core/sceneState.js`
- Test: `tests/chapters.test.js`, `tests/motion.test.js`, `tests/sceneState.test.js`

**Interfaces:**
- Consumes: `chapters.json`, `palettes.json`, `atmosphere.json`, `lerpPalette`, `lerpHex` (Task 1)
- Produces:
  - `chapterRanges() -> Array<{ id, start, end }>` (0–1, berurutan, tanpa celah)
  - `getChapterState(progress) -> { index, id, local /*0–1 dalam bab*/ }`
  - `getMotionConfig({ reducedMotion, isTouch, width }) -> { reducedMotion, scrub: number|false, particles: boolean, maxParticles, shadowSize, bloom, parallax, shake, pixelRatioCap }`
  - `getSceneState(progress) -> SceneState`:
    ```
    { chapter: {index,id,local}, palette: Palette, textTone: 'ink'|'paper',
      growth, leafScale, leafColor, blossomVisible, snowCover /*0–1*/,
      fallAngle /*radian*/, treeVisible, habitatVisible, habitatGrowth,
      newSeedDrop /*0–1*/, particles: { type: 'none'|'rain'|'petal'|'leaf'|'snow'|'firefly', density /*0–1*/ },
      lightning /*0–1*/,
      atmosphere: Atmosphere /*di-blend*/, sunMoonMix /*0 = matahari, 1 = bulan*/, shadowTint /*hex*/,
      flowerScale, perchedBirds /*bool*/, flock /*bool*/, butterflies /*bool*/,
      undergroundDetail /*0–1*/, textVisible /*0–1, mengikuti zona tahan*/ }
    ```

Aturan (dari spec §4 dan §8; semua bergantung hanya pada `progress`):
- Palet: blend bab sekarang ↔ tetangga selama 25% tepi bab (`local < 0.25` blend dari bab sebelumnya, `local > 0.75` blend ke bab berikutnya, t = 0.5 tepat di batas). `textTone = luminance(skyBottom) < 0.4 ? 'paper' : 'ink'`.
- `growth`: 0 sebelum `tumbuh`, `= local` selama `tumbuh`, 1 sesudahnya.
- `leafColor = palette.foliage` (setelah blend).
- `leafScale`: 0 jika `growth < 0.8`; 1 di `semi`/`panas`; `lerp(1, 0.3, local)` di `gugur`; 0 di `dingin`; 0.6 di `tumbang`. `blossomVisible` hanya di `semi`.
- `snowCover`: naik 0→1 di 0–30% `dingin`, turun 1→0 di 0–20% `tumbang`.
- `fallAngle`: di `tumbang`, 0 sebelum local 0.4, `easeInQuad((local−0.4)/0.4) × 88°` sampai 0.8, lalu 88°. Di `rumah` tetap 88°.
- `treeVisible = id !== 'rumah' || local < 0.05`; `habitatVisible = id === 'rumah' && local >= 0.05`; `habitatGrowth = clamp((local − 0.05)/0.4)`; `newSeedDrop = clamp((local − 0.55)/0.1)`.
- Partikel: biji→rain 0.4, semi→petal 0.5, gugur→leaf 1, dingin→snow 1, tumbang→rain 1, rumah→firefly 0.4, lainnya none.
- `lightning`: di `tumbang`, pulsa segitiga lebar 0.03 berpusat di local 0.2 dan 0.35.
- `atmosphere`: blend dengan aturan tepi yang sama seperti palet (angka di-lerp, `sunColor` lewat `lerpHex`, azimut lewat jalur sudut terpendek). `sunMoonMix` = 0 kecuali: naik 0→1 di perbatasan `dingin`/`tumbang`, 1 di `tumbang`, turun 1→0 di perbatasan `tumbang`/`rumah`. Di `rumah`, `stars = lerp(0.2, 0.6, clamp((local − 0.6)/0.4))`.
- `shadowTint` = `lerpHex(palette.ground, '#2B2440', 0.5)`, kecuali `dingin` memakai `'#6F86A6'` sebagai warna campuran (spec §13.2).
- `flowerScale`: 0 sebelum `semi`; naik 0→1 di 0–40% `semi`; 1 di `panas`; turun 1→0 di 0–50% `gugur`; 0 di `dingin`/`tumbang`; naik 0→1 di 40–80% `rumah`.
- `perchedBirds = id ∈ {semi, panas}`; `flock = id ∈ {semi, panas, rumah}`; `butterflies = id ∈ {semi, panas}`.
- `undergroundDetail`: 1 di `biji` dan `tunas`, 0 di tempat lain (blend tepi).
- `textVisible`: 1 di dalam zona tahan bab (40% tengah), fade 0↔1 selama 5% di luarnya, 0 selebihnya.

- [ ] **Step 1: Tulis test yang gagal**

```js
// tests/chapters.test.js
test('ranges are contiguous and end at 1', () => {
  const r = chapterRanges();
  expect(r[0].start).toBe(0); expect(r.at(-1).end).toBeCloseTo(1);
  r.slice(1).forEach((c, i) => expect(c.start).toBeCloseTo(r[i].end));
  expect(r[3].end - r[3].start).toBeCloseTo(1.5 / 11.5);
});
test('getChapterState mid-tumbuh', () => {
  const { start, end } = chapterRanges()[3];
  expect(getChapterState((start + end) / 2)).toMatchObject({ index: 3, id: 'tumbuh', local: 0.5 });
});
test('clamps out-of-range progress', () => {
  expect(getChapterState(-0.2)).toMatchObject({ id: 'intro', local: 0 });
  expect(getChapterState(1.3)).toMatchObject({ id: 'rumah', local: 1 });
});

// tests/motion.test.js
test('reduced motion disables motion effects', () => {
  expect(getMotionConfig({ reducedMotion: true, isTouch: false, width: 1440 }))
    .toMatchObject({ scrub: false, particles: false, parallax: false, shake: false });
});
test('mobile budget', () => {
  expect(getMotionConfig({ reducedMotion: false, isTouch: true, width: 390 }))
    .toMatchObject({ maxParticles: 250, shadowSize: 1024, bloom: false, parallax: false, pixelRatioCap: 1.5 });
});
test('desktop defaults', () => {
  expect(getMotionConfig({ reducedMotion: false, isTouch: false, width: 1440 }))
    .toMatchObject({ scrub: 1, maxParticles: 600, shadowSize: 2048, bloom: true, pixelRatioCap: 2 });
});

// tests/sceneState.test.js  (helper at(id, local) → progress global)
test('no tree growth before tumbuh, full after', () => {
  expect(getSceneState(at('tunas', 0.9)).growth).toBe(0);
  expect(getSceneState(at('tumbuh', 0.5)).growth).toBeCloseTo(0.5);
  expect(getSceneState(at('panas', 0.5)).growth).toBe(1);
});
test('season visuals', () => {
  expect(getSceneState(at('semi', 0.5)).blossomVisible).toBe(true);
  expect(getSceneState(at('panas', 0.5)).blossomVisible).toBe(false);
  expect(getSceneState(at('dingin', 0.5))).toMatchObject({ leafScale: 0, snowCover: 1 });
  expect(getSceneState(at('gugur', 0.5)).particles.type).toBe('leaf');
});
test('palette is pure chapter palette mid-chapter, blended at boundary', () => {
  expect(getSceneState(at('panas', 0.5)).palette).toEqual(palettes.chapters.panas);
  expect(getSceneState(at('panas', 0)).palette.skyTop)
    .toBe(lerpHex(palettes.chapters.semi.skyTop, palettes.chapters.panas.skyTop, 0.5));
});
test('tree falls during tumbang and stays fallen', () => {
  expect(getSceneState(at('tumbang', 0.3)).fallAngle).toBe(0);
  expect(getSceneState(at('tumbang', 0.9)).fallAngle).toBeCloseTo(88 * Math.PI / 180);
  expect(getSceneState(at('rumah', 0.5))).toMatchObject({ treeVisible: false, habitatVisible: true });
});
test('text tone follows sky luminance', () => {
  expect(getSceneState(at('biji', 0.5)).textTone).toBe('paper');
  expect(getSceneState(at('panas', 0.5)).textTone).toBe('ink');
});
test('atmosphere follows table and swaps to moon in storm', () => {
  expect(getSceneState(at('panas', 0.5)).atmosphere).toEqual(atmosphere.panas);
  expect(getSceneState(at('tumbang', 0.5)).sunMoonMix).toBe(1);
  expect(getSceneState(at('panas', 0.5)).sunMoonMix).toBe(0);
  expect(getSceneState(at('rumah', 1)).atmosphere.stars).toBeCloseTo(0.6);
});
test('environment life by season', () => {
  expect(getSceneState(at('panas', 0.5))).toMatchObject({ flowerScale: 1, perchedBirds: true, butterflies: true });
  expect(getSceneState(at('dingin', 0.5))).toMatchObject({ flowerScale: 0, perchedBirds: false, flock: false });
  expect(getSceneState(at('biji', 0.5)).undergroundDetail).toBe(1);
  expect(getSceneState(at('panas', 0.5)).undergroundDetail).toBe(0);
});
test('text only fully visible inside the hold zone', () => {
  expect(getSceneState(at('semi', 0.5)).textVisible).toBe(1);
  expect(getSceneState(at('semi', 0.05)).textVisible).toBe(0);
});
test('never returns NaN for any progress', () => {
  for (let p = -0.1; p <= 1.1; p += 0.001)
    for (const v of Object.values(getSceneState(p))) if (typeof v === 'number') expect(Number.isNaN(v)).toBe(false);
});
```

- [ ] **Step 2:** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3:** Implementasikan ketiga modul sesuai aturan di atas.
- [ ] **Step 4:** `npx vitest run`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: pure scene state from scroll progress`.

---

### Task 3: Jalur kamera

**Files:**
- Create: `src/core/cameraPath.js`
- Test: `tests/cameraPath.test.js`

**Interfaces:**
- Consumes: `cameraKeys.json`
- Produces:
  - `sampleCamera(progress) -> { position: [x,y,z], target: [x,y,z], fov }`: interpolasi Catmull-Rom (centripetal, `THREE.CatmullRomCurve3` boleh dipakai di core karena tidak butuh WebGL) di antara key. Progres dulu di-*warp* oleh zona tahan: untuk key ke-i, di dalam `[at − hold/2, at + hold/2]` parameter kurva bergerak linear dari `i − 0.015` ke `i + 0.015` (drift total 3% segmen, di-clamp ke 0…n−1), sehingga tepat di `at` kamera berada persis di key; di antara dua zona tahan parameter bergerak dengan `smoothstep`. `fov` mengikuti parameter yang sama.
  - `warpProgress(progress) -> number` (diekspor untuk test): parameter kurva 0…(keys.length − 1).
  - `fitFov(baseFov, aspect) -> number`: jika `aspect < 1`, perbesar FOV vertikal sehingga FOV horizontal sama dengan saat aspect 1, maksimal 70°; jika tidak, kembalikan `baseFov`.

- [ ] **Step 1: Tulis test yang gagal**

```js
test('hits each key exactly', () => {
  for (const k of keys) {
    const s = sampleCamera(k.at);
    s.position.forEach((v, i) => expect(v).toBeCloseTo(k.position[i], 4));
    s.target.forEach((v, i) => expect(v).toBeCloseTo(k.target[i], 4));
  }
});
test('clamps out-of-range progress', () => {
  expect(sampleCamera(-1)).toEqual(sampleCamera(0));
  expect(sampleCamera(2)).toEqual(sampleCamera(1));
});
test('loop: end equals start framing', () =>
  expect(sampleCamera(1).position).toEqual(sampleCamera(0).position));
test('fov is 45 in tumbang', () => {
  const k = keys.find(k => k.fov === 45); expect(sampleCamera(k.at).fov).toBe(45);
});
test('fitFov widens for portrait', () => {
  expect(fitFov(35, 16 / 9)).toBe(35);
  expect(fitFov(35, 9 / 19.5)).toBeGreaterThan(35);
  expect(fitFov(35, 0.2)).toBeLessThanOrEqual(70);
});
test('camera barely moves inside a hold zone', () => {
  const k = keys[4];
  const a = sampleCamera(k.at - k.hold / 2).position, b = sampleCamera(k.at + k.hold / 2).position;
  const next = keys[5].position;
  const dist = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
  expect(dist(a, b)).toBeLessThanOrEqual(0.03 * dist(k.position, next) * 2 + 1e-6);
});
test('warp is monotonic', () => {
  let prev = -Infinity;
  for (let p = 0; p <= 1; p += 0.001) { const w = warpProgress(p); expect(w).toBeGreaterThanOrEqual(prev); prev = w; }
});
test('camera never goes below the cutaway floor', () => {
  for (let p = 0; p <= 1; p += 0.002) expect(sampleCamera(p).position[1]).toBeGreaterThan(-1.1);
});
```

- [ ] **Step 2:** `npx vitest run tests/cameraPath.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implementasikan.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** Commit `feat: scroll-driven camera path`.

---

### Task 4: Aset Blender (7 GLB)

**Files:**
- Create: `scripts/run-blender.mjs`, `scripts/glb-inspect.mjs`, `scripts/blender/common.py`, `scripts/blender/build_assets.py`
- Output: `public/models/{terrain,environment,seed,sprout,tree,log,critters}.glb`, `public/draco/*` (salin dari `node_modules/three/examples/jsm/libs/draco/gltf/`)
- Test: `tests/assets.test.js`

**Interfaces:**
- Produces:
  - `run-blender.mjs <script.py> [-- args]`: menjalankan `"$BLENDER_EXE" --background --factory-startup --python scripts/blender/<script.py> -- --out public/models`; exit ≠ 0 dengan pesan `Set BLENDER_EXE to blender.exe path` jika env kosong.
  - `glb-inspect.mjs`: `export function inspectGlb(path) -> { nodeNames: string[], triangles: number, bytes: number }` (baca chunk JSON GLB; segitiga = Σ jumlah index primitive / 3, atau vertex/3 bila non-indexed).
  - Nama objek & batas segitiga per file **persis** seperti spec §6. Pivot sesuai spec §6.
- Catatan pembuatan (`build_assets.py`):
  - `random.seed(7)` agar hasil deterministik.
  - Flat shading; warna lewat material polos Principled BSDF: bark `#6B4A33`, tanah dari `palettes.chapters.tunas.ground`, batu `#8A8378`, daun `#FFFFFF` (diwarnai ulang di Three.js lewat `material.color`), bunga `#F2B8C6`, jamur `#D96C4A`, lumut `#6F8F3A`. Palet dibaca dari `src/core/data/palettes.json`.
  - Pohon: batang = cone terpotong 8 sisi (r bawah 0.35, r atas 0.08, tinggi 6); cabang rekursif 3 level (level 1: 5 cabang di ketinggian 2.5–5; level 2: 2–3 per cabang; level 3: 2 per cabang), panjang ×0.6 per level, sudut 35–55°; `Leaves_nn` = icosphere subdiv 1 radius 0.6–1.0 di ujung cabang level 2/3, di-displace acak 0.1; `Blossom_nn` = icosphere subdiv 0 radius 0.06 tersebar di permukaan gumpalan daun.
  - Pulau (spec §6, §13.3): permukaan atas dari disc subdivisi + noise (seed 7), sisi bawah kerucut terbalik dengan vertex jitter 0.15 dan vertex color gradasi `#6E6259` → 40% lebih gelap di ujung bawah; cutaway = boolean difference wedge 90° di sisi +Z, lalu isi bidang potong dengan 3 lapisan warna (spec §6).
  - `environment.glb` (spec §13.1): setiap mesh dasar (`GrassTuft`, `Flower`, `Pebble`) diekspor **sekali** di titik asal, karena penempatan dilakukan di Three.js dengan InstancedMesh; objek lain (`Bush_*`, `FloatRock_*`, `Cloud_*`, `FarIsland_*`, `OldRoot_*`, `BuriedStone_*`, `Worm`) diekspor di posisi akhirnya sesuai tabel spec §13.1.
  - Semua aset satu material per jenis (agar draw call sedikit); hapus objek kamera/lampu default.
  - Ekspor: `bpy.ops.export_scene.gltf(export_format='GLB', export_draco_mesh_compression_enable=True, export_apply=True, export_yup=True)`.

- [ ] **Step 1: Tulis test yang gagal**

```js
// tests/assets.test.js
const SPEC = {
  terrain: { names: ['Terrain', 'Underside', 'Cutaway', 'Rocks', 'HangingRoot_00'], maxTris: 6000 },
  environment: { names: ['GrassTuft', 'Flower', 'Pebble', 'Bush_00', 'FloatRock_00', 'Cloud_00', 'FarIsland_00', 'Worm', 'OldRoot_00', 'BuriedStone_00'], maxTris: 6000 },
  seed: { names: ['Seed_L', 'Seed_R'], maxTris: 400 },
  sprout: { names: ['Sprout_Stem', 'Sprout_Leaf_0', 'Sprout_Leaf_1', 'Sprout_Root'], maxTris: 800 },
  tree: { names: ['Trunk', 'Roots', 'Leaves_00', 'Blossom_00', 'Branch_1_00'], maxTris: 25000 },
  log: { names: ['Log', 'Stump', 'Moss_00', 'Mushroom_00'], maxTris: 8000 },
  critters: { names: ['Bird', 'Beetle', 'Snail'], maxTris: 2000 },
};
for (const [file, s] of Object.entries(SPEC)) test(`${file}.glb matches spec`, () => {
  const g = inspectGlb(`public/models/${file}.glb`);
  for (const n of s.names) expect(g.nodeNames).toContain(n);
  expect(g.triangles).toBeLessThanOrEqual(s.maxTris);
});
test('tree has 24 leaf clusters and 60 blossoms', () => {
  const n = inspectGlb('public/models/tree.glb').nodeNames;
  expect(n.filter(x => x.startsWith('Leaves_'))).toHaveLength(24);
  expect(n.filter(x => x.startsWith('Blossom_'))).toHaveLength(60);
});
test('log has 7 mushrooms', () =>
  expect(inspectGlb('public/models/log.glb').nodeNames.filter(x => x.startsWith('Mushroom_'))).toHaveLength(7));
test('total budget', () => {
  const all = Object.keys(SPEC).map(f => inspectGlb(`public/models/${f}.glb`));
  expect(all.reduce((s, g) => s + g.bytes, 0)).toBeLessThanOrEqual(3 * 1024 * 1024);
  expect(all.reduce((s, g) => s + g.triangles, 0)).toBeLessThanOrEqual(56000);
});
test('environment counts match spec §13.1', () => {
  const n = inspectGlb('public/models/environment.glb').nodeNames;
  const count = p => n.filter(x => x.startsWith(p)).length;
  expect([count('Bush_'), count('FloatRock_'), count('Cloud_'), count('FarIsland_'), count('OldRoot_'), count('BuriedStone_')])
    .toEqual([6, 5, 6, 3, 4, 6]);
  expect(count('HangingRoot_')).toBe(0);
  expect(inspectGlb('public/models/terrain.glb').nodeNames.filter(x => x.startsWith('HangingRoot_'))).toHaveLength(8);
});
```

- [ ] **Step 2:** `npx vitest run tests/assets.test.js`. Expected: FAIL (file belum ada).
- [ ] **Step 3:** Tulis `run-blender.mjs`, `glb-inspect.mjs`, `common.py`, `build_assets.py`.
- [ ] **Step 4:** Jalankan `npm run assets`. Expected: 7 file `.glb` muncul di `public/models/`, log Blender tanpa `Traceback`.
- [ ] **Step 5:** Render cek cepat: tambahkan flag `--preview` di `build_assets.py` yang me-render `public/models/_preview.png` (512×512, Eevee, kamera intro). Buka gambar itu dan pastikan siluet pohon/bukit masuk akal.
- [ ] **Step 6:** `npx vitest run`. Expected: semua PASS.
- [ ] **Step 7:** Commit `feat: procedural Blender assets` (GLB ikut di-commit; `_preview.png` di-gitignore).

---

### Task 5: Stage Three.js + kontrol pohon

**Files:**
- Create: `src/scene/stage.js`, `src/scene/assets.js`, `src/scene/treeController.js`
- Test: `tests/treeController.test.js`

**Interfaces:**
- Consumes: `SceneState` (Task 2), `sampleCamera`, `fitFov` (Task 3), `getMotionConfig` (Task 2), GLB (Task 4)
- Produces:
  - `createStage(canvas, motion) -> { scene, camera, renderer, setPalette(palette), setAtmosphere(atmosphere, shadowTint), setCamera({position,target,fov}), setLightning(v), resize(w, h), render() }`: renderer antialias, `outputColorSpace = SRGB`, `toneMapping = ACESFilmic`; DPR `min(devicePixelRatio, motion.pixelRatioCap)`; DirectionalLight (shadow `motion.shadowSize`, frustum ±8) yang posisi/warna/intensitasnya dari `setAtmosphere` (rumus posisi spec §13.2); HemisphereLight (sky = `skyTop`, ground = `shadowTint`, intensitas `hemiIntensity`); `scene.fog = Fog(skyBottom, fogNear, fogFar)`. Langit/matahari/bintang ada di Task 7 (`sky.js`); di task ini cukup `scene.background = skyBottom`. `resize` memakai `fitFov`.
  - `loadAssets(baseUrl, onProgress(0–1)) -> Promise<{ terrain, environment, seed, sprout, tree, log, critters }>` (setiap nilai = `THREE.Group`), DRACOLoader path `/draco/`.
  - `createTreeController({ tree, seed, sprout, terrain }) -> { apply(state) }`: batang `scale.y = lerp(0.05, 1, growth)`; `Branch_<L>_*` scale = `backOut(clamp((growth − L×0.25)/0.25))`; `Leaves_*` scale = `leafScale`, warna = `state.leafColor` dengan variasi lightness ±8% per indeks (hash deterministik dari indeks, spec §13.3); di `gugur` gumpalan dengan `index % 3 === 0` memakai `palette.accent`; tiap gumpalan butuh material sendiri (clone) atau atribut instance color; `Blossom_*` visible = `blossomVisible`; grup pohon `rotation.z = fallAngle`; `visible = treeVisible`. Biji terlihat sebelum `tunas` local 0.3 lalu dua belahan bergeser ±0.03; tunas scale 0→1 di `tunas`, disembunyikan saat `growth > 0.15`. Material `Terrain` di-lerp ke putih `#F7F9FB` sebesar `snowCover`.

- [ ] **Step 1: Tulis test yang gagal** (Three.js jalan di Node tanpa renderer; buat grup sintetis dengan nama yang sama seperti GLB)

```js
// tests/treeController.test.js
test('growth scales trunk and staggers branch levels', () => {
  const c = createTreeController(fakeAssets());
  c.apply(stateAt('tumbuh', 0.3));  // growth 0.3
  expect(get('Trunk').scale.y).toBeCloseTo(0.335, 2);
  expect(get('Branch_1_00').scale.x).toBeGreaterThan(0);
  expect(get('Branch_2_00').scale.x).toBe(0);
});
test('blossoms only in spring', () => {
  const c = createTreeController(fakeAssets());
  c.apply(stateAt('semi', 0.5)); expect(get('Blossom_00').visible).toBe(true);
  c.apply(stateAt('panas', 0.5)); expect(get('Blossom_00').visible).toBe(false);
});
test('apply is history-independent', () => {
  const a = fakeAssets(), b = fakeAssets();
  createTreeController(a).apply(stateAt('tumbang', 0.9));
  const cb = createTreeController(b); cb.apply(stateAt('tumbang', 0.9)); cb.apply(stateAt('biji', 0.5)); cb.apply(stateAt('tumbang', 0.9));
  expect(snapshot(b)).toEqual(snapshot(a));   // snapshot = scale/rotation/visible/color tiap node bernama
});
```

- [ ] **Step 2:** Test FAIL.
- [ ] **Step 3:** Implementasikan `treeController.js`, lalu `stage.js` dan `assets.js`. `loadAssets` memuat `terrain, environment, seed, sprout, tree` dulu (resolve), lalu `log, critters` di latar belakang lewat `assets.late: Promise<{ log, critters }>` (spec §14.2). Buat `src/debug/panel.js` (`npm i -D lil-gui`), dimuat lewat `import()` hanya bila URL berisi `?debug`: slider progres, dropdown bab, tampilan `SceneState`, fps, `renderer.info.render.calls`. Slider debug ini memanggil `getSceneState`, `treeController.apply`, `stage.setPalette`, `stage.setCamera(sampleCamera(p))`, `render`.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** `npm run dev`, geser slider debug dari 0 ke 1 di browser. Expected: biji → tunas → pohon tumbuh → warna musim → roboh, langit berubah warna, tanpa error konsol.
- [ ] **Step 6:** Commit `feat: stage and tree controller`.

---

### Task 6: Habitat (rumah baru) + partikel

**Files:**
- Create: `src/scene/habitatController.js`, `src/scene/particles.js`
- Test: `tests/habitatController.test.js`, `tests/particles.test.js`

**Interfaces:**
- Consumes: `SceneState`, aset `log`, `critters`, `seed` (klon) dari Task 5
- Produces:
  - `createHabitatController({ log, critters, seed }) -> { apply(state), update(dt) }`: grup `log` diposisikan sejajar pohon roboh (rebah ke −X, pangkal di (0,0,0)); `visible = habitatVisible`; `Moss_*` dan `Mushroom_*` item ke-i dari n: scale = `backOut(clamp((habitatGrowth − (i/n) × 0.5) / 0.5))` (staggered); klon biji jatuh dari (−2.5, 0.9, 0) ke (−2.5, 0.05, 0) sebesar `newSeedDrop`. `update(dt)` hanya menggerakkan makhluk di jalur lingkaran kecil (posisi = fungsi waktu, tidak mempengaruhi `apply`).
  - `createParticles(scene, { max }) -> { apply(state), update(dt), dispose() }`: satu `InstancedMesh` (plane 1×1) dengan `count` aktif = `round(density × max)`; tiap tipe punya ukuran, warna (dari palet: rain `#A9B6C8`, petal `accent` semi, leaf `foliage` gugur, snow `#F7F9FB`, firefly `#F2D38A`), kecepatan jatuh, dan goyangan. Area spawn: silinder r 5, y 0–9. Tipe `none` → `count = 0`.

- [ ] **Step 1: Tulis test yang gagal**

```js
test('habitat hidden outside rumah, grows inside', () => {
  const h = createHabitatController(fakeHabitat());
  h.apply(stateAt('dingin', 0.5)); expect(getH('Log').parent.visible).toBe(false);
  h.apply(stateAt('rumah', 0.9)); expect(getH('Mushroom_06').scale.x).toBeCloseTo(1, 1);
});
test('apply is history-independent', () => { /* pola sama seperti Task 5, dengan rumah 0.3 vs rumah 0.9 → rumah 0.3 */ });
test('particle count follows density and budget', () => {
  const p = createParticles(new THREE.Scene(), { max: 600 });
  p.apply(stateAt('dingin', 0.5)); expect(p.mesh.count).toBe(600);
  p.apply(stateAt('rumah', 0.5)); expect(p.mesh.count).toBe(240);
  p.apply(stateAt('panas', 0.5)); expect(p.mesh.count).toBe(0);
});
```

(`createParticles` juga mengekspos `mesh` untuk test.)

- [ ] **Step 2:** Test FAIL.
- [ ] **Step 3:** Implementasikan; sambungkan ke slider debug di `main.js`.
- [ ] **Step 4:** Test PASS. Cek visual dengan slider: bab rumah menampilkan lumut, jamur, makhluk, dan biji jatuh; salju/daun/hujan muncul di bab yang benar.
- [ ] **Step 5:** Commit `feat: habitat and particle systems`.

---

### Task 7: Lingkungan, langit, angin, dan fauna (pulau mengambang)

**Files:**
- Create: `src/scene/environment.js`, `src/scene/sky.js`, `src/scene/wind.js`, `src/scene/fauna.js`, `src/scene/ambient.js`, `src/core/scatter.js`
- Modify: `src/main.js` (sambungkan ke slider debug), `src/scene/treeController.js` (pasang `wind` ke material daun)
- Test: `tests/scatter.test.js`, `tests/environment.test.js`, `tests/ambient.test.js`

**Interfaces:**
- Consumes: `SceneState` (Task 2: `atmosphere`, `sunMoonMix`, `flowerScale`, `perchedBirds`, `flock`, `butterflies`, `undergroundDetail`, `snowCover`, `palette`), aset `environment`, `terrain`, `critters` (Task 4/5), `createStage` (Task 5)
- Produces:
  - `scatterOnDisc({ count, radius, minRadius, seed, avoid? }) -> Array<{ x, z, rotY, scale }>` di `src/core/scatter.js`: PRNG mulberry32 dari `seed`; titik tersebar merata (r = √u × radius); `avoid` = lingkaran yang dilarang (mis. jalur kamera makro di sekitar (0.6, 1.2) radius 0.5 untuk bab tunas).
  - `createEnvironment(scene, assets, motion) -> { apply(state), update(t, wind), groups }`: InstancedMesh rumput (450, seed 11, minRadius 0.4), bunga (80 dalam 16 kelompok, seed 12), kerikil (60 di radius 3.3–3.9, seed 13); y instance = tinggi permukaan pulau (raycast ke `Terrain` **sekali** saat inisialisasi). Lautan awan = `PlaneGeometry` r 40 di y = −6. Warna sesuai spec §13.1 dan §13.3. `undergroundDetail` → visibilitas `OldRoot_*`, `BuriedStone_*`, `Worm`. Rumput dan semak dicampur ke putih sebesar `snowCover`.
  - `createSky(scene) -> { apply(state), update(t) }`: sphere r 60 `BackSide` + ShaderMaterial gradien `skyTop→skyBottom`; matahari & bulan = sprite di arah lampu (jarak 50), opasitas `1 − sunMoonMix` / `sunMoonMix`; bintang = `Points` 300 (seed 21) di kubah atas, opasitas `atmosphere.stars`.
  - `applyWind(material, { amplitude, kind: 'grass'|'leaves' }) -> { setStrength(wind), setTime(t) }` di `wind.js`: `onBeforeCompile` menambah uniform `uWind`, `uTime`; rumput: ujung bilah (posisi y lokal > 0) bergeser `0.08 × uWind × sin(uTime·2 + worldX·0.8)`; daun: offset `0.03 × uWind` dengan fase dari posisi dunia.
  - `createFauna(scene, critters, motion) -> { apply(state), update(t) }`: 2 burung hinggap di ujung `Branch_2_00` dan `Branch_2_03` (dicari dari grup pohon); kawanan 5 burung pada busur Catmull-Rom tertutup radius 9, y 6–8, satu putaran per 25 detik; 3 kupu-kupu (2 segitiga, kepak sin 12 Hz) mengitari kelompok bunga; cacing bergerak bolak-balik 0.2 unit di cutaway.
  - `createAmbient(motion) -> { islandOffset(t) -> number, cameraIdle(t) -> [dx,dy,dz], cloudSpeed(wind) -> number }` di `ambient.js`: pulau ±0.05 periode 6 s; idle kamera ±0.08 periode 8 s; awan `0.2 + 0.8 × wind`. Bila `motion.reducedMotion`: `islandOffset` dan `cameraIdle` = 0, `cloudSpeed` dibagi 4.
- Batu melayang mengorbit (1 putaran / 90 s) dan awan bergerak lalu muncul ulang di sisi berlawanan, keduanya di `environment.update`.

- [ ] **Step 1: Tulis test yang gagal**

```js
// tests/scatter.test.js
test('deterministic and inside the ring', () => {
  const a = scatterOnDisc({ count: 450, radius: 3.8, minRadius: 0.4, seed: 11 });
  expect(a).toEqual(scatterOnDisc({ count: 450, radius: 3.8, minRadius: 0.4, seed: 11 }));
  for (const p of a) { const r = Math.hypot(p.x, p.z); expect(r).toBeGreaterThanOrEqual(0.4); expect(r).toBeLessThanOrEqual(3.8); }
});
test('respects avoid circle', () => {
  const pts = scatterOnDisc({ count: 450, radius: 3.8, minRadius: 0.4, seed: 11, avoid: [{ x: 0.6, z: 1.2, r: 0.5 }] });
  expect(pts.every(p => Math.hypot(p.x - 0.6, p.z - 1.2) >= 0.5)).toBe(true);
  expect(pts).toHaveLength(450);
});

// tests/environment.test.js  (aset sintetis bernama sama seperti GLB)
test('instance counts', () => {
  const env = createEnvironment(new THREE.Scene(), fakeEnvAssets(), desktopMotion);
  expect([env.groups.grass.count, env.groups.flowers.count, env.groups.pebbles.count]).toEqual([450, 80, 60]);
});
test('flowers follow flowerScale, underground follows chapter', () => {
  const env = createEnvironment(new THREE.Scene(), fakeEnvAssets(), desktopMotion);
  env.apply(stateAt('dingin', 0.5)); expect(env.groups.flowers.visible).toBe(false);
  env.apply(stateAt('panas', 0.5)); expect(env.groups.flowers.visible).toBe(true);
  env.apply(stateAt('biji', 0.5)); expect(getE('Worm').visible).toBe(true);
  env.apply(stateAt('semi', 0.5)); expect(getE('Worm').visible).toBe(false);
});
test('apply is history-independent', () => { /* pola Task 5: dingin 0.5 vs semi 0.5 → dingin 0.5 */ });

// tests/ambient.test.js
test('reduced motion freezes island and camera idle', () => {
  const a = createAmbient({ reducedMotion: true });
  expect(a.islandOffset(1.7)).toBe(0); expect(a.cameraIdle(3.2)).toEqual([0, 0, 0]);
  expect(a.cloudSpeed(1)).toBeCloseTo(0.25);
});
test('island bob amplitude and period', () => {
  const a = createAmbient({ reducedMotion: false });
  expect(a.islandOffset(1.5)).toBeCloseTo(0.05, 3);   // seperempat periode 6 s
  expect(a.islandOffset(6)).toBeCloseTo(a.islandOffset(0), 6);
});
```

- [ ] **Step 2:** `npx vitest run`. Expected: test baru FAIL.
- [ ] **Step 3:** Implementasikan `scatter.js`, `ambient.js`, `wind.js`, `sky.js`, `environment.js`, `fauna.js`; ganti `scene.background` sementara dari Task 5 dengan `createSky`; terapkan `islandOffset` ke grup pulau (pulau + pohon + habitat + lingkungan bergerak bersama).
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** Cek visual dengan slider debug: matahari terbit di intro, bayangan keunguan, backlight di panas, angin kencang dan bulan saat tumbang, bintang muncul di akhir rumah; rumput bergoyang; burung hinggap di semi/panas.
- [ ] **Step 6:** Commit `feat: floating island environment, sky, wind and fauna`.

---

### Task 8: Lapisan cerita, ScrollTrigger, dan tipografi

**Files:**
- Create: `src/ui/story.js`, `src/ui/progressNav.js`, `src/ui/scrollHint.js`, `src/ui/restartButton.js`, `src/styles/main.css`
- Modify: `index.html`, `src/main.js` (hapus slider debug, ganti dengan scroll)
- Test: `tests/story.test.js` (environment `jsdom`; `npm i -D jsdom`)

**Interfaces:**
- Consumes: `CHAPTERS`, `chapterRanges`, `getSceneState`, `getMotionConfig`, semua controller
- Produces:
  - `renderChapters(container, chapters) -> HTMLElement[]`: tiap bab `<section class="chapter" data-id>` berisi `<p class="chapter__num">03 / 10</p><h2>`title`</h2><p>`body`</p>`; tinggi section = `weight × 120vh`.
  - `initScroll({ trigger, motion, onProgress(p) }) -> { scrollToChapter(index), refresh() }`: satu `ScrollTrigger` (`start: 'top top'`, `end: 'bottom bottom'`, `scrub: motion.scrub`); bila `scrub === false`, `onProgress` dipanggil dengan progress yang di-snap ke tengah bab dan kamera ditween 400ms.
  - `createProgressNav(root, chapters, { onSelect(index) }) -> { setActive(index) }`
  - `createScrollHint(root) -> { update(progress) }`: teks "Gulir untuk memulai" + panah (spec §14.1); disembunyikan permanen sekali `progress > 0.02`.
  - `createRestartButton(root, { onRestart }) -> { update(progress) }`: tombol "Ulangi dari awal", terlihat bila `progress >= 0.97`; `onRestart` men-scroll ke atas dalam 2.5 s (instan saat reduced-motion) lalu memfokuskan `h2` bab intro (`tabindex="-1"`).
  - `history.scrollRestoration = 'auto'`; setelah aset termuat: `ScrollTrigger.refresh()` lalu render sekali di progres saat ini.
  - Body memakai `data-tone="ink|paper"` dari `state.textTone`; CSS memakai warna `palettes.ui`. Opasitas dan translateY blok teks bab aktif mengikuti `state.textVisible` (bukan IntersectionObserver), agar teks selalu sinkron dengan zona tahan kamera.
- Tipografi & layout dari spec §5: Fraunces 300 untuk `h2` (`clamp(56px, 7vw, 88px)`), Inter 18px/1.6, maks 32ch; panel `rgba(244,239,230,.7)` + `backdrop-filter: blur(8px)` bila `data-tone="ink"`; teks masuk fade + translateY 24px; desktop teks di kiri, mobile (< 768px) di bawah. Canvas `position: fixed`, `aria-hidden="true"`.
- `main.js` loop: `requestAnimationFrame` hanya saat progress berubah, partikel/makhluk aktif, atau parallax bergerak; berhenti saat `document.hidden`. Parallax mouse ±0.15 unit bila `motion.parallax`. Shake 0.03 dikali `state.lightning` bila `motion.shake`.

- [ ] **Step 1: Tulis test yang gagal**

```js
test('renders 10 chapters with numbering and exact copy', () => {
  const els = renderChapters(document.body, chapters);
  expect(els).toHaveLength(10);
  expect(els[3].querySelector('.chapter__num').textContent).toBe('04 / 10');
  expect(els[0].querySelector('h2').textContent).toBe('Lingkar Waktu');
});
test('progress nav marks active chapter and reports clicks', () => {
  const onSelect = vi.fn(); const nav = createProgressNav(document.body, chapters, { onSelect });
  nav.setActive(4); expect(document.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
  document.querySelectorAll('.nav__dot')[7].click(); expect(onSelect).toHaveBeenCalledWith(7);
});
test('scroll hint hides after first scroll and stays hidden', () => {
  const h = createScrollHint(document.body); const el = document.querySelector('.scroll-hint');
  h.update(0); expect(el.hidden).toBe(false);
  h.update(0.05); expect(el.hidden).toBe(true);
  h.update(0); expect(el.hidden).toBe(true);
});
test('restart button appears at the end and restarts', () => {
  const onRestart = vi.fn(); const r = createRestartButton(document.body, { onRestart });
  const btn = document.querySelector('button.restart');
  r.update(0.5); expect(btn.hidden).toBe(true);
  r.update(0.98); expect(btn.hidden).toBe(false); expect(btn.textContent).toContain('Ulangi dari awal');
  btn.click(); expect(onRestart).toHaveBeenCalled();
});
```

- [ ] **Step 2:** Test FAIL.
- [ ] **Step 3:** Implementasikan dan wiring di `main.js`.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** Verifikasi di browser (`npm run dev`): scroll penuh dari atas ke bawah; klik titik bab 9 lalu 2; refresh saat di bab gugur (tampilan harus sama dengan sebelum refresh); ubah ukuran jendela ke 390×844.
- [ ] **Step 6:** Commit `feat: scroll story layer and typography`.

---

### Task 9: Loading screen, fallback statis, reduced motion

**Files:**
- Create: `src/ui/loader.js`, `scripts/blender/render_stills.py`
- Modify: `src/main.js`, `index.html`, `src/styles/main.css`
- Output: `public/stills/<id>.webp` (10 file, 1600×1000)
- Test: `tests/loader.test.js`

**Interfaces:**
- Consumes: `loadAssets` (Task 5), `cameraKeys.json`, `palettes.json`, `build_assets.py` output
- Produces:
  - `createLoader(root) -> { setProgress(0–1), fail(message), done() }`: SVG lingkaran lingkar-tahun (5 cincin konsentris) yang `stroke-dashoffset`-nya mengikuti progres.
  - `boot({ hasWebGL, load, loader, showStatic }) -> Promise<'3d'|'static'>`: `hasWebGL` (= WebGL2 tersedia, spec §14.2) false → `showStatic()`; `load()` reject atau melebihi timeout 20 detik → `loader.fail('Gagal memuat adegan 3D. Menampilkan versi gambar.')` lalu `showStatic()`.
  - `showStatic()`: tiap section bab diberi `<img src="/stills/<id>.webp" alt="...">`, canvas dihapus.
  - `render_stills.py`: impor semua GLB, set kamera Blender dari `cameraKeys.json` (konversi Y-up → Z-up), set warna dunia & daun dari palet bab, terapkan pose (pertumbuhan, musim, roboh) sesuai bab, render Eevee 1600×1000 ke PNG, lalu `npm run stills` mengonversi ke WebP (pakai `sharp` sebagai devDependency).

- [ ] **Step 1: Tulis test yang gagal**

```js
test('falls back when assets fail', async () => {
  const loader = { fail: vi.fn(), done: vi.fn(), setProgress: vi.fn() }; const showStatic = vi.fn();
  expect(await boot({ hasWebGL: true, load: () => Promise.reject(new Error('404')), loader, showStatic })).toBe('static');
  expect(loader.fail).toHaveBeenCalled(); expect(showStatic).toHaveBeenCalled();
});
test('no WebGL goes straight to static', async () => {
  const showStatic = vi.fn();
  expect(await boot({ hasWebGL: false, load: vi.fn(), loader: { fail: vi.fn(), done: vi.fn(), setProgress: vi.fn() }, showStatic })).toBe('static');
});
test('success path', async () => {
  const loader = { fail: vi.fn(), done: vi.fn(), setProgress: vi.fn() };
  expect(await boot({ hasWebGL: true, load: async () => ({}), loader, showStatic: vi.fn() })).toBe('3d');
  expect(loader.done).toHaveBeenCalled();
});
```

- [ ] **Step 2:** Test FAIL.
- [ ] **Step 3:** Implementasikan `loader.js` + `boot`, sambungkan `prefers-reduced-motion` (lewat `matchMedia`) ke `getMotionConfig` di `main.js`.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** `npm run stills`. Expected: 10 file WebP di `public/stills/`; buka beberapa untuk dicek.
- [ ] **Step 6:** Verifikasi di browser: (a) DevTools → Rendering → emulate `prefers-reduced-motion: reduce`, tanpa partikel/scrub; (b) Network → blok `*.glb`, tampil pesan + gambar statis.
- [ ] **Step 7:** Commit `feat: loader, static fallback, reduced motion`.

---

### Task 10: Verifikasi akhir & build produksi

**Files:** tidak ada file baru (perbaikan seperlunya)

- [ ] **Step 1:** `npx vitest run`. Expected: semua PASS.
- [ ] **Step 2:** `npm run build && npm run preview`. Expected: build sukses; ukuran `dist/` (tanpa stills) ≤ 3,5 MB.
- [ ] **Step 3:** Di browser preview: scroll seluruh cerita di 1440×900 dan 390×844; catat fps dari panel Performance (target ≥ 60 desktop). Cek kontras teks panel ≥ 4.5:1 di bab `semi` dan `tumbang`.
- [ ] **Step 4:** Cek checklist spec: 10 bab + teks persis, palet per bab, kamera per bab sesuai tabel spec §7, loop kembali ke framing intro, fallback & reduced motion berjalan.
- [ ] **Step 5:** Tambahkan `vercel.json` (`{ "buildCommand": "npm run build", "outputDirectory": "dist", "headers": [{ "source": "/models/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] }] }`), `<title>`, `lang="id"`, dan `meta description` (spec §14.2). Deploy ke Vercel dilakukan oleh pemilik proyek (butuh login akunnya).
- [ ] **Step 6:** Commit `chore: final verification and Vercel config`.
