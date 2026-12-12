import {
  CanvasTexture, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SphereGeometry, SRGBColorSpace,
} from 'three';
import { mulberry32 } from '../core/scatter.js';
import { cloudGeometry } from './cloudShape.js';

// Daratan jauh di bawah pulau (seperti gambar acuan): sebuah dunia bulat berhutan dengan sungai berkelok,
// gunung-gunung, tiang-tiang batu bertopi hijau, dan awan rendah. Semuanya larut dalam kabut —
// hanya siluet & bayang-bayang.

/**
 * Kabut khusus kejauhan: lebih tipis (jarak diskalakan) dan tidak pernah menutup penuh,
 * jadi daratan, gunung & tiang tetap terbaca sebagai siluet sampai ke cakrawala.
 */
export function farFog(mat, scale = 0.3, max = 0.85, min = 0.3) {
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        float fogFactor = mix( ${min.toFixed(3)}, ${max.toFixed(3)}, smoothstep( fogNear, fogFar, vFogDepth * ${scale.toFixed(3)} ) );
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => `farFog${scale}${max}${min}`;
  return mat;
}

/** Jalur sungai berkelok dalam koordinat ternormalisasi (-1…1). */
export function riverPaths(seed = 77) {
  const rand = mulberry32(seed);
  const rivers = [];
  for (let k = 0; k < 5; k++) {
    const a0 = (k / 5) * Math.PI * 2 + rand() * 0.6;
    let x = Math.cos(a0) * (0.15 + rand() * 0.2), y = Math.sin(a0) * (0.15 + rand() * 0.2);
    let h = a0 + (rand() - 0.5) * 0.8; // mengalir keluar dari tengah
    const amp = 0.55 + rand() * 0.35, f = 0.32 + rand() * 0.15, ph = rand() * 6;
    const pts = [{ x, y }];
    for (let i = 0; i < 70; i++) {
      h += amp * Math.sin(i * f + ph) * 0.35; // berkelok kanan-kiri bergantian
      x += Math.cos(h) * 0.016;
      y += Math.sin(h) * 0.016;
      if (Math.hypot(x, y) > 0.98) break;
      pts.push({ x, y });
    }
    rivers.push(pts);
  }
  return rivers;
}

function canvas2d(size) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext?.('2d');
  return g ? { c, g } : null;
}
function toTexture(c) {
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const SIZE = 1024;
const px = p => [((p.x + 1) / 2) * SIZE, ((p.y + 1) / 2) * SIZE];
const stroke = (g, r) => { g.beginPath(); r.forEach((p, i) => (i ? g.lineTo(...px(p)) : g.moveTo(...px(p)))); g.stroke(); };

/**
 * Corak hutan dalam abu-abu (diwarnai material sesuai musim): tajuk berbintik, petak padang terang,
 * jalur hutan lebat di sepanjang sungai, dan punggung bukit bergaris.
 */
function forestTexture(seed) {
  const cv = canvas2d(SIZE);
  if (!cv) return null;
  const { c, g } = cv;
  const rand = mulberry32(seed);
  g.fillStyle = '#A8A8A8';
  g.fillRect(0, 0, SIZE, SIZE);
  // padang & lereng terbuka (lebih terang), lalu hutan gelap bergerombol
  for (let i = 0; i < 70; i++) {
    g.globalAlpha = 0.22;
    g.fillStyle = rand() < 0.5 ? '#D6D6D6' : '#C4C4C4';
    g.beginPath();
    g.ellipse(rand() * SIZE, rand() * SIZE, 25 + rand() * 70, 12 + rand() * 40, rand() * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 90; i++) {
    g.globalAlpha = 0.25;
    g.fillStyle = '#6E6E6E';
    g.beginPath();
    g.ellipse(rand() * SIZE, rand() * SIZE, 15 + rand() * 45, 10 + rand() * 30, rand() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // tajuk pohon berbintik
  for (let i = 0; i < 9000; i++) {
    const v = Math.floor(95 + rand() * 120);
    g.globalAlpha = 0.3 + rand() * 0.3;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath();
    g.arc(rand() * SIZE, rand() * SIZE, 1.5 + rand() * 5, 0, Math.PI * 2);
    g.fill();
  }
  // hutan rapat & gelap menyusuri tepi sungai
  g.lineCap = g.lineJoin = 'round';
  g.globalAlpha = 0.45;
  g.strokeStyle = '#5E5E5E';
  g.lineWidth = 34;
  riverPaths().forEach(r => stroke(g, r));
  g.globalAlpha = 1;
  return toTexture(c);
}

/** Sungai berkelok di lapisan tersendiri (tidak ikut warna musim): tepi pasir, air, kilau. */
function riverTexture() {
  const cv = canvas2d(SIZE);
  if (!cv) return null;
  const { c, g } = cv;
  g.lineCap = g.lineJoin = 'round';
  for (const [w, col] of [[16, '#CDBF98'], [11, '#6FB0C8'], [4, '#DCEEF2']]) {
    g.strokeStyle = col;
    g.lineWidth = w;
    riverPaths().forEach(r => stroke(g, r));
  }
  return toTexture(c);
}

/** Tekstur tirai hujan/salju: garis-garis tipis (hujan) atau bintik lembut (salju), berulang. */
function veilTexture(kind) {
  const cv = canvas2d(256);
  if (!cv) return null;
  const { c, g } = cv;
  const rand = mulberry32(kind === 'rain' ? 9 : 10);
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < (kind === 'rain' ? 260 : 180); i++) {
    g.globalAlpha = 0.25 + rand() * 0.5;
    const x = rand() * 256, y = rand() * 256;
    if (kind === 'rain') g.fillRect(x, y, 1, 10 + rand() * 18);
    else { g.beginPath(); g.arc(x, y, 1 + rand() * 1.6, 0, Math.PI * 2); g.fill(); }
  }
  const tex = new CanvasTexture(c);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

export function createLowlands(parent, { radius = 600, top = -30, seed = 515 } = {}) {
  const rand = mulberry32(seed);
  const group = new Group();
  group.name = 'LowlandsWorld';
  parent.add(group);
  const surfaceY = r => top - radius + Math.sqrt(Math.max(0, radius * radius - r * r));

  // ---- permukaan bola: tekstur dipetakan datar dari atas (x, z) supaya sungai tidak meregang di kutub
  const geo = new SphereGeometry(radius, 200, 40, 0, Math.PI * 2, 0, Math.PI / 4);
  const pos = geo.attributes.position, uv = [];
  const span = 90; // tekstur menutup bagian yang terlihat; di luarnya sudah larut kabut
  for (let i = 0; i < pos.count; i++) uv.push(0.5 + pos.getX(i) / (2 * span), 0.5 - pos.getZ(i) / (2 * span));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  const groundMat = farFog(new MeshBasicMaterial({ color: '#ffffff', map: forestTexture(seed), fog: true }), 0.2, 0.88);
  if (groundMat.map) groundMat.map.wrapS = groundMat.map.wrapT = RepeatWrapping; // corak hutan berulang sampai cakrawala
  const ground = new Mesh(geo, groundMat);
  ground.name = 'Lowlands';
  ground.position.y = top - radius;
  group.add(ground);
  const riverMat = farFog(new MeshBasicMaterial({
    color: '#ffffff', map: riverTexture(), transparent: true, depthWrite: false, fog: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }), 0.2, 0.88);
  const rivers = new Mesh(geo, riverMat);
  rivers.name = 'Rivers';
  rivers.position.y = top - radius;
  rivers.renderOrder = 1;
  group.add(rivers);

  // ---- pegunungan di kejauhan, berlapis: lereng berhutan, batu di atasnya, salju di puncak tertinggi
  const forestMat = farFog(new MeshStandardMaterial({ color: '#4F7A44', roughness: 1, flatShading: true, fog: true }), 0.17, 0.78);
  const mountMat = farFog(new MeshStandardMaterial({ color: '#857D72', roughness: 1, flatShading: true, fog: true }), 0.17, 0.78);
  const snowMat = farFog(new MeshStandardMaterial({ color: '#EEF1F3', roughness: 1, flatShading: true, fog: true }), 0.17, 0.78);
  const cone = (w, h, seg, jitter) => {
    const geo = new ConeGeometry(w, h, seg, 3);
    const p = geo.attributes.position;
    for (let j = 0; j < p.count; j++) {
      if (p.getY(j) > h / 2 - 0.01) continue;
      const k = 1 + (rand() - 0.5) * jitter;
      p.setX(j, p.getX(j) * k); p.setZ(j, p.getZ(j) * k);
    }
    geo.computeVertexNormals();
    return geo.translate(0, h / 2, 0);
  };
  const mountains = [];
  // beberapa barisan pegunungan, tiap barisan 3–4 puncak
  for (let range = 0; range < 5; range++) {
    const a0 = (range / 5) * Math.PI * 2 + rand() * 0.5;
    const peaks = 3 + Math.floor(rand() * 2);
    for (let i = 0; i < peaks; i++) {
      const a = a0 + (i - peaks / 2) * 0.09 + (rand() - 0.5) * 0.04;
      const r = 70 + rand() * 50;
      const h = 8 + rand() * 10, w = h * (0.8 + rand() * 0.5);
      const m = new Group();
      const rock = new Mesh(cone(w, h, 7, 0.35), mountMat);
      rock.name = 'Rock';
      const forest = new Mesh(cone(w * 1.08, h * 0.5, 9, 0.25), forestMat);
      forest.name = 'Forest';
      m.add(rock, forest);
      if (h > 14) {
        const snow = new Mesh(cone(w * 0.3, h * 0.3, 7, 0.2).translate(0, h * 0.7 + 0.05, 0), snowMat);
        snow.name = 'Snow';
        m.add(snow);
      }
      m.position.set(Math.cos(a) * r, surfaceY(r) - 1, Math.sin(a) * r);
      m.rotation.y = rand() * 3;
      group.add(m);
      mountains.push(m);
    }
  }

  // ---- tiang batu bertopi hutan (seperti di acuan)
  const rockMat = farFog(new MeshStandardMaterial({ color: '#8A7A68', roughness: 1, flatShading: true, fog: true }), 0.22, 0.85);
  const capMat = farFog(new MeshStandardMaterial({ color: '#4F7A44', roughness: 1, flatShading: true, fog: true }), 0.22, 0.85);
  const pillars = [];
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2, r = 20 + rand() * 60;
    const width = 0.9 + rand() * 1.4, height = width * (2.2 + rand() * 1.8);
    const pl = new Group();
    const col = new CylinderGeometry(width * 0.75, width, height, 7, 4);
    const p = col.attributes.position;
    for (let j = 0; j < p.count; j++) { const k = 1 + (rand() - 0.5) * 0.25; p.setX(j, p.getX(j) * k); p.setZ(j, p.getZ(j) * k); }
    col.computeVertexNormals();
    pl.add(new Mesh(col.translate(0, height / 2, 0), rockMat));
    pl.add(new Mesh(new IcosahedronGeometry(width * 0.85, 0).scale(1, 0.45, 1).translate(0, height, 0), capMat));
    pl.position.set(Math.cos(a) * r, surfaceY(r), Math.sin(a) * r);
    pl.userData = { width, height };
    group.add(pl);
    pillars.push(pl);
  }

  // ---- awan rendah yang mengapung di atas daratan
  const cloudMat = farFog(new MeshStandardMaterial({ color: '#ffffff', roughness: 1, vertexColors: true, fog: true, transparent: true, opacity: 0.9 }), 0.22, 0.85);
  const clouds = [];
  for (let i = 0; i < 12; i++) {
    const a = rand() * Math.PI * 2, r = 12 + rand() * 70;
    const cl = new Mesh(cloudGeometry(300 + i), cloudMat);
    cl.scale.setScalar(4 + rand() * 5);
    cl.scale.y *= 0.6;
    cl.position.set(Math.cos(a) * r, surfaceY(r) + 2 + rand() * 5, Math.sin(a) * r);
    group.add(cl);
    clouds.push(cl);
  }

  // ---- tirai hujan / salju di kejauhan: cuaca dunia mengikuti cuaca pulau utama
  const veilTex = { rain: veilTexture('rain'), snow: veilTexture('snow') };
  const veils = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.4, r = 25 + rand() * 60;
    const rad = 6 + rand() * 8, h = 45;
    const mat = farFog(new MeshBasicMaterial({
      color: '#DDE3EA', transparent: true, opacity: 0, depthWrite: false, side: 2, fog: true, map: veilTex.rain,
    }), 0.2, 0.7, 0.1);
    const v = new Mesh(new CylinderGeometry(rad, rad * 1.1, h, 16, 1, true), mat);
    v.position.set(Math.cos(a) * r, surfaceY(r) + h / 2 - 2, Math.sin(a) * r);
    v.visible = false;
    v.name = 'WeatherVeil';
    group.add(v);
    veils.push(v);
  }
  let veilKind = 'none';

  const c = new Color(), sky = new Color(), snow = new Color('#EEF2F4'), leaf = new Color();
  const tint = (m, base, haze, s) => m.color.copy(c.set(base).lerp(sky, haze).lerp(snow, s));
  return {
    group, ground, rivers, mountains, pillars, clouds, veils,
    /** Dunia bawah mengikuti musim pulau: warna hutan = warna dedaunan, salju di musim dingin. */
    /** Tirai cuaca bergerak: hujan turun cepat, salju melayang pelan. */
    update(t) {
      const tex = veilTex[veilKind];
      if (tex) tex.offset.y = veilKind === 'rain' ? t * 1.6 : t * 0.12;
    },
    apply(state) {
      const { palette } = state;
      sky.set(palette.skyBottom);
      const s = 0.85 * (state.snowCover ?? 0);
      // gelap di senja/badai, terang di siang
      const light = 0.55 + 0.45 * Math.min(1, (sky.r + sky.g + sky.b) / 2.4);
      leaf.set(palette.foliage).lerp(sky, 0.18);
      groundMat.color.copy(leaf).multiplyScalar(1.45 * light).lerp(snow, s);
      riverMat.color.copy(c.set('#ffffff').lerp(snow, s * 0.6)).multiplyScalar(light);
      forestMat.color.copy(leaf).multiplyScalar(0.95 * light).lerp(snow, s);
      tint(mountMat, '#857D72', 0.3, s * 0.8);
      mountMat.color.multiplyScalar(light);
      snowMat.color.copy(snow).multiplyScalar(light);
      tint(rockMat, '#8A7A68', 0.3, s * 0.5);
      rockMat.color.multiplyScalar(light);
      capMat.color.copy(leaf).multiplyScalar(0.9 * light).lerp(snow, s);
      // hujan (biji, badai) & salju (musim dingin) di seluruh dunia, tidak hanya di pulau
      const p = state.particles ?? { type: 'none', density: 0 };
      veilKind = p.type === 'rain' || p.type === 'snow' ? p.type : 'none';
      const op = veilKind === 'rain' ? 0.32 * Math.min(1, p.density * 1.2) : veilKind === 'snow' ? 0.26 * p.density : 0;
      for (const v of veils) {
        v.visible = op > 0.01;
        v.material.opacity = op;
        const tex = veilTex[veilKind];
        if (tex && v.material.map !== tex) { v.material.map = tex; v.material.needsUpdate = true; }
      }
      cloudMat.color.copy(c.set('#ffffff').lerp(sky, 0.15));
    },
  };
}
