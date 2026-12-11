import { CHAPTERS, getChapterState, clamp01 } from './chapters.js';
import { lerpHex, lerpPalette, luminance } from './color.js';
import PALETTES from './data/palettes.json';
import ATMOSPHERE from './data/atmosphere.json';

const N = CHAPTERS.length;
const IDX = Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i]));
const EDGE = 0.25;
const DEG = Math.PI / 180;
const FALL_MAX = 88 * DEG;

const lerp = (a, b, t) => a + (b - a) * t;
const easeInQuad = t => t * t;

/**
 * Nilai per-bab `f(index, local)` yang di-blend dengan bab tetangga selama 25% tepi bab
 * (t = 0.5 tepat di batas bab).
 */
function blendEdges(i, l, f, mix) {
  const cur = f(i, l);
  if (l < EDGE && i > 0) return mix(f(i - 1, 1), cur, 0.5 + 0.5 * (l / EDGE));
  if (l > 1 - EDGE && i < N - 1) return mix(cur, f(i + 1, 0), 0.5 * ((l - (1 - EDGE)) / EDGE));
  return cur;
}

function lerpAngle(a, b, t) {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return (a + d * t + 360) % 360;
}

function lerpAtmosphere(a, b, t) {
  return {
    sunElev: lerp(a.sunElev, b.sunElev, t),
    sunAzim: lerpAngle(a.sunAzim, b.sunAzim, t),
    sunColor: lerpHex(a.sunColor, b.sunColor, t),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, t),
    fogNear: lerp(a.fogNear, b.fogNear, t),
    fogFar: lerp(a.fogFar, b.fogFar, t),
    wind: lerp(a.wind, b.wind, t),
    celestial: t < 0.5 ? a.celestial : b.celestial,
    stars: lerp(a.stars, b.stars, t),
  };
}

const paletteOf = i => PALETTES.chapters[CHAPTERS[i].id];

function atmosphereOf(i, l) {
  const base = ATMOSPHERE[CHAPTERS[i].id];
  if (CHAPTERS[i].id === 'rumah') return { ...base, stars: lerp(0.2, 0.6, clamp01((l - 0.6) / 0.4)) };
  return { ...base };
}

function growthOf(i, l) {
  if (i < IDX.tumbuh) return 0;
  if (i === IDX.tumbuh) return l;
  return 1;
}

function leafScaleOf(id, l, growth) {
  if (growth < 0.8) return 0;
  switch (id) {
    case 'tumbuh': return clamp01((growth - 0.8) / 0.2);
    case 'semi':
    case 'panas': return 1;
    case 'gugur': return lerp(1, 0.3, l);
    case 'dingin': return lerp(0.3, 0, clamp01(l / 0.2));
    case 'tumbang': return lerp(0, 0.6, clamp01(l / 0.3));
    case 'rumah': return 0.6;
    default: return 0;
  }
}

function snowOf(id, l) {
  if (id === 'dingin') return clamp01(l / 0.3);
  if (id === 'tumbang') return 1 - clamp01(l / 0.2);
  return 0;
}

function fallOf(id, l) {
  if (id === 'rumah') return FALL_MAX;
  if (id !== 'tumbang' || l < 0.4) return 0;
  if (l > 0.8) return FALL_MAX;
  return easeInQuad((l - 0.4) / 0.4) * FALL_MAX;
}

function flowerOf(id, l) {
  switch (id) {
    case 'semi': return clamp01(l / 0.4);
    case 'panas': return 1;
    case 'gugur': return 1 - clamp01(l / 0.5);
    case 'rumah': return clamp01((l - 0.4) / 0.4);
    default: return 0;
  }
}

const PARTICLES = {
  biji: { type: 'rain', density: 0.4 },
  semi: { type: 'petal', density: 0.5 },
  gugur: { type: 'leaf', density: 1 },
  dingin: { type: 'snow', density: 1 },
  tumbang: { type: 'rain', density: 1 },
  rumah: { type: 'firefly', density: 0.4 },
};

const pulse = (l, c, width = 0.03) => Math.max(0, 1 - Math.abs(l - c) / (width / 2));

/** Zona teks per bab (spec §7 zona tahan; ledger pre-flight ruling). */
function textVisibleOf(id, l) {
  const [a, b] = id === 'intro' || id === 'rumah' ? [0, 0.4] : [0.3, 0.7];
  const FADE = 0.05;
  if (l >= a && l <= b) return 1;
  if (l < a) return clamp01((l - (a - FADE)) / FADE);
  return clamp01(1 - (l - b) / FADE);
}

/** Satu sumber kebenaran: seluruh keadaan visual sebagai fungsi murni dari progres scroll. */
export function getSceneState(progress) {
  const chapter = getChapterState(progress);
  const { index: i, id, local: l } = chapter;

  const palette = blendEdges(i, l, idx => ({ ...paletteOf(idx) }), lerpPalette);
  const atmosphere = blendEdges(i, l, atmosphereOf, lerpAtmosphere);
  const sunMoonMix = blendEdges(i, l, idx => (ATMOSPHERE[CHAPTERS[idx].id].celestial === 'moon' ? 1 : 0), lerp);
  const shadowMix = blendEdges(i, l, idx => (CHAPTERS[idx].id === 'dingin' ? '#6F86A6' : '#2B2440'), lerpHex);
  const undergroundDetail = blendEdges(i, l, idx => (['biji', 'tunas'].includes(CHAPTERS[idx].id) ? 1 : 0), lerp);
  const growth = growthOf(i, l);

  return {
    chapter,
    palette,
    textTone: luminance(palette.skyBottom) < 0.4 ? 'paper' : 'ink',
    growth,
    leafScale: leafScaleOf(id, l, growth),
    leafColor: palette.foliage,
    blossomVisible: id === 'semi',
    snowCover: snowOf(id, l),
    fallAngle: fallOf(id, l),
    treeVisible: id !== 'rumah' || l < 0.05,
    habitatVisible: id === 'rumah' && l >= 0.05,
    habitatGrowth: id === 'rumah' ? clamp01((l - 0.05) / 0.4) : 0,
    newSeedDrop: id === 'rumah' ? clamp01((l - 0.55) / 0.1) : 0,
    particles: { ...(PARTICLES[id] ?? { type: 'none', density: 0 }) },
    lightning: id === 'tumbang' ? Math.max(pulse(l, 0.2), pulse(l, 0.35)) : 0,
    atmosphere,
    sunMoonMix,
    shadowTint: lerpHex(palette.ground, shadowMix, 0.5),
    flowerScale: flowerOf(id, l),
    perchedBirds: id === 'semi' || id === 'panas',
    flock: id === 'semi' || id === 'panas' || id === 'rumah',
    butterflies: id === 'semi' || id === 'panas',
    undergroundDetail,
    textVisible: textVisibleOf(id, l),
  };
}
