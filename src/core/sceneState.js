import { CHAPTERS, getChapterState, clamp01 } from './chapters.js';
import { lerpDeep, lerpHex, lerpPalette, luminance } from './color.js';
import PALETTES from './data/palettes.json';
import SKIES from './data/skies.json';
import ATMOSPHERE from './data/atmosphere.json';
import RESIDENTS from './data/residents.json';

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

// warna cakrawala langit lukisan juga menjadi skyBottom palet → kabut, latar, pulau jauh, dataran bawah,
// awan 3D & nada teks otomatis senada dengan langit. skyTop (rona cahaya ambien pulau) tetap dari palet:
// pencahayaan tidak berubah.
const skyOf = i => SKIES[CHAPTERS[i].id];
const paletteOf = i => ({ ...PALETTES.chapters[CHAPTERS[i].id], skyBottom: skyOf(i).stops[3][0] });

function atmosphereOf(i, l) {
  const base = ATMOSPHERE[CHAPTERS[i].id];
  if (CHAPTERS[i].id === 'rumah') return { ...base, stars: lerp(0.2, 0.6, clamp01((l - 0.7) / 0.3)) };
  return { ...base };
}

function growthOf(i, l) {
  if (i < IDX.tumbuh) return 0;
  if (i === IDX.tumbuh) return l;
  return 1;
}

/**
 * Skala kanopi keseluruhan. Kemunculan, gugur, dan lapuk per gugus daun diatur di treePose.js,
 * sehingga daun muncul sejak pohon masih kecil dan rontok satu per satu.
 */
function leafScaleOf(id, l) {
  switch (id) {
    case 'tumbuh':
    case 'semi':
    case 'panas':
    case 'gugur': return 1; // kerimbunan per gugus diatur oleh `summer` di treePose.js
    case 'tumbang': return lerp(0, 0.6, clamp01(l / 0.3));
    case 'rumah': return 0.6;
    default: return 0; // intro, biji, tunas, dingin
  }
}

/** Kanopi menebal: 0 = kanopi muda & jarang (tumbuh, awal semi), 1 = rimbun musim panas. */
function summerOf(id, l) {
  if (id === 'semi') return 0.45 * clamp01((l - 0.6) / 0.4);
  if (id === 'panas') return 0.45 + 0.55 * clamp01(l / 0.4);
  return ['gugur', 'dingin', 'tumbang', 'rumah'].includes(id) ? 1 : 0;
}

/** Musim gugur: 0 = semua hijau, 1 = semua gugus sudah berganti warna (bertahap per gugus). */
function autumnOf(id, l) {
  if (id === 'gugur') return clamp01(l / 0.6);
  if (id === 'dingin') return 1;
  return 0;
}

/** Rontok daun: gugus berguguran satu per satu di paruh akhir musim gugur. */
const leafDropOf = (id, l) => (id === 'gugur' ? clamp01((l - 0.4) / 0.6) : id === 'dingin' ? 1 : 0);

/** Serasah di tanah: menumpuk saat daun rontok, lalu tertimbun salju. */
function leafLitterOf(id, l) {
  if (id === 'gugur') return clamp01((l - 0.35) / 0.6);
  if (id === 'dingin') return 1 - clamp01(l / 0.3);
  return 0;
}

/** Bunga: mekar bertahap di awal semi, berguguran di awal panas. */
function blossomOf(id, l) {
  if (id === 'semi') return clamp01(l / 0.35);
  if (id === 'panas') return 1 - clamp01(l / 0.25);
  return 0;
}

/** Pohon tumbang melapuk: ranting & daun menyusut (akhir tumbang → awal rumah). */
function decayOf(id, l) {
  if (id === 'tumbang') return lerp(0, 0.6, clamp01((l - 0.85) / 0.15));
  if (id === 'rumah') return lerp(0.6, 1, clamp01(l / 0.06));
  return 0;
}

function snowOf(id, l) {
  if (id === 'dingin') return clamp01(l / 0.3);
  if (id === 'tumbang') return 1 - clamp01(l / 0.2);
  return 0;
}

// Kilat menyambar pohon tepat di STRIKE, lalu pohon mulai roboh.
const STRIKE = 0.36;
const FALL_START = 0.38;

function fallOf(id, l) {
  if (id === 'rumah') return FALL_MAX;
  if (id !== 'tumbang' || l < FALL_START) return 0;
  if (l > 0.8) return FALL_MAX;
  return easeInQuad((l - FALL_START) / (0.8 - FALL_START)) * FALL_MAX;
}

function flowerOf(id, l) {
  switch (id) {
    case 'semi': return clamp01(l / 0.4);
    case 'panas': return 1;
    case 'gugur': return 1 - clamp01(l / 0.5);
    case 'rumah': return clamp01((l - 0.25) / 0.25);
    default: return 0;
  }
}

function particlesOf(id, l) {
  switch (id) {
    case 'biji': return { type: 'rain', density: 0.4 };
    case 'semi': return { type: 'petal', density: 0.35 + 0.15 * clamp01(l / 0.5) };
    case 'panas': return l < 0.3 ? { type: 'petal', density: 0.5 * (1 - l / 0.3) } : { type: 'none', density: 0 };
    case 'gugur': return { type: 'leaf', density: 0.3 + 0.7 * clamp01((l - 0.2) / 0.5) };
    case 'dingin': return { type: 'snow', density: 1 };
    case 'tumbang': return { type: 'rain', density: 1 };
    case 'rumah': return { type: 'firefly', density: 0.4 };
    default: return { type: 'none', density: 0 };
  }
}

const pulse = (l, c, width = 0.03) => Math.max(0, 1 - Math.abs(l - c) / (width / 2));

/** Zona teks per bab (spec §7 zona tahan; ledger pre-flight ruling). */
function textVisibleOf(id, l) {
  const [a, b] = id === 'intro' ? [0, 0.4] : id === 'rumah' ? [0, 0.24] : [0.3, 0.7];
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
  const blossom = blossomOf(id, l);
  const logBlend = id === 'rumah' ? clamp01(l / 0.07) : 0;

  return {
    chapter,
    palette,
    sky: blendEdges(i, l, skyOf, lerpDeep),
    textTone: luminance(palette.skyBottom) < 0.4 ? 'paper' : 'ink',
    growth,
    leafScale: leafScaleOf(id, l),
    leafColor: palette.foliage,
    autumn: autumnOf(id, l),
    summer: summerOf(id, l),
    leafDrop: leafDropOf(id, l),
    leafLitter: leafLitterOf(id, l),
    blossom,
    blossomVisible: blossom > 0,
    snowCover: snowOf(id, l),
    fallAngle: fallOf(id, l),
    treeVisible: id !== 'rumah' || l < 0.07,
    decay: decayOf(id, l),
    logBlend,
    habitatVisible: id === 'rumah',
    habitatGrowth: id === 'rumah' ? clamp01((l - 0.05) / 0.22) : 0,
    // biji baru jatuh ke atas batang (nurse log) tepat sebelum bibit muncul
    newSeedDrop: id === 'rumah' ? clamp01((l - 0.5) / 0.06) : 0,
    // tur penghuni batang tumbang: muncul berurutan, label tampil selama tur
    residents: RESIDENTS.map((_, k) => (id === 'rumah' ? clamp01((l - (0.26 + k * 0.05)) / 0.06) : 0)),
    residentLabels: id === 'rumah' ? Math.min(clamp01((l - 0.26) / 0.04), 1 - clamp01((l - 0.7) / 0.04)) : 0,
    particles: particlesOf(id, l),
    lightning: id === 'tumbang' ? Math.max(0.6 * pulse(l, 0.2), pulse(l, STRIKE, 0.04)) : 0,
    strike: id === 'tumbang' ? pulse(l, STRIKE, 0.07) : 0,
    atmosphere,
    sunMoonMix,
    shadowTint: lerpHex(palette.ground, shadowMix, 0.5),
    flowerScale: flowerOf(id, l),
    perchedBirds: id === 'semi' || id === 'panas',
    flock: id === 'semi' || id === 'panas' || id === 'rumah',
    butterflies: id === 'semi' || id === 'panas',
    undergroundDetail,
    textVisible: textVisibleOf(id, l),
    // epilog "Full Circle": muncul setelah teks bab terakhir memudar, bertahan sampai akhir
    epilogue: id === 'rumah' ? clamp01((l - 0.76) / 0.08) : 0,
  };
}
