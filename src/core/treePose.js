// Pose pohon per gugus (cabang, daun, bunga) sebagai fungsi murni dari SceneState.
// Dipakai treeController (Three.js) dan render gambar statis (Blender), jadi keduanya identik.
import { backOut, clamp01, hash01 } from './easing.js';
import { lerpHex } from './color.js';
import PALETTES from './data/palettes.json';

const smooth = t => t * t * (3 - 2 * t);
const ramp = (v, start, dur) => smooth(clamp01((v - start) / dur));

// Cabang tumbuh bertumpuk (bukan bergiliran), jadi pohon muda sudah punya ranting & daun.
const GROW = { 1: [0.06, 0.4], 2: [0.14, 0.42], 3: [0.22, 0.45] };
// Saat melapuk, ranting kecil hilang lebih dulu.
const DECAY = { 1: [0.65, 0.35], 2: [0.45, 0.35], 3: [0.3, 0.35] };

const GREEN = PALETTES.chapters.panas.foliage;
const SPRING = PALETTES.chapters.semi.foliage;
const YOUNG = '#A8CF6A';
const AUTUMN = ['#D9822B', '#C4432B', '#E0B13A', '#B5462E'];

const lerp = (a, b, t) => a + (b - a) * t;
/** Seberapa jauh gugus ke-i sudah menebal ke kanopi musim panas (0–1), bergiliran. */
const fill = (i, state) => ramp(state.summer ?? 0, hash01(i + 41) * 0.55, 0.45);

export function branchScale(level, growth, decay = 0) {
  const [s, d] = GROW[level];
  const [ds, dd] = DECAY[level];
  return backOut(clamp01((growth - s) / d)) * (1 - ramp(decay, ds, dd));
}

/** Skala gugus daun ke-i: muncul bertahap saat tumbuh, rontok satu per satu, menyusut saat lapuk. */
export function leafScaleFor(i, state) {
  const h = hash01(i + 11);
  const appear = ramp(state.growth, 0.1 + h * 0.25, 0.25);
  const drop = 1 - ramp(state.leafDrop, h * 0.8, 0.2);
  const decay = 1 - ramp(state.decay, h * 0.3, 0.3);
  // muda & jarang (0.6–0.88) → rimbun musim panas (1.12), menebal bergiliran per gugus
  const young = 0.6 + 0.28 * hash01(i + 5);
  const full = lerp(young, 1.12, backOut(fill(i, state)));
  return state.leafScale * appear * drop * decay * full;
}

/** Warna gugus daun ke-i (hex): hijau muda saat pohon muda; berganti warna bergiliran di musim gugur. */
export function leafColorFor(i, state) {
  const { id, local } = state.chapter;
  let c;
  if (id === 'gugur' || (id === 'panas' && local > 0.75)) {
    const turn = ramp(state.autumn, hash01(i + 31) * 0.55, 0.45);
    c = lerpHex(GREEN, AUTUMN[Math.floor(hash01(i + 77) * AUTUMN.length)], turn);
  } else if (id === 'tumbuh' || id === 'semi' || id === 'panas') {
    // hijau muda musim semi → hijau tua musim panas, mengikuti gelombang menebalnya gugus
    const young = id === 'tumbuh' ? lerpHex(SPRING, YOUNG, (1 - state.growth) * 0.5) : SPRING;
    c = lerpHex(young, GREEN, fill(i, state));
  } else {
    c = state.leafColor;
  }
  const j = (hash01(i) - 0.5) * 0.16;
  return j > 0 ? lerpHex(c, '#ffffff', j) : lerpHex(c, '#000000', -j);
}

/** Skala bunga ke-j: mekar dan gugur tidak serempak. */
export function blossomScaleFor(j, state) {
  return ramp(state.blossom, hash01(j + 200) * 0.6, 0.4);
}

/** Opasitas pohon: memudar menjadi batang tumbang (rumah baru). */
export const treeOpacity = state => (state.treeVisible ? 1 - state.logBlend : 0);
