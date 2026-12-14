import {
  BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SphereGeometry, SRGBColorSpace,
  Raycaster, Vector3, CircleGeometry, DoubleSide,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

/**
 * Material gunung: warna lereng dibaurkan dari atribut `blend` antara warna tanah, hutan, batu & salju
 * (diatur per musim lewat `userData.colors`), kaki gunung menyatu dengan tanah yang tak berbayang, lalu kabut jauh.
 */
export function mountainMaterial(rock, { scale = 0.17, max = 0.78, min = 0.3 } = {}) {
  const mat = new MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, fog: true });
  const colors = {
    uGround: { value: new Color('#5F8A4E') }, uForest: { value: new Color('#4F7A44') },
    uRock: { value: new Color(rock) }, uSnow: { value: new Color('#EEF1F3') },
  };
  mat.userData.colors = colors;
  mat.userData.rock = rock;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, colors);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 blend;\nvarying vec4 vBlend;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlend = blend;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vBlend;\nuniform vec3 uGround, uForest, uRock, uSnow;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec3 slope = mix( uGround, uForest, vBlend.x );
        slope = mix( slope, uRock, vBlend.y );
        slope = mix( slope, uSnow, vBlend.z );
        vec4 diffuseColor = vec4( diffuse * slope, opacity );`)
      .replace('#include <fog_fragment>', `gl_FragColor.rgb = mix( gl_FragColor.rgb, uGround, vBlend.w * 0.85 );
      #ifdef USE_FOG
        float fogFactor = mix( ${min.toFixed(3)}, ${max.toFixed(3)}, smoothstep( fogNear, fogFar, vFogDepth * ${scale.toFixed(3)} ) );
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
      #endif`);
  };
  mat.customProgramCacheKey = () => `mountain${scale}${max}${min}`;
  return mat;
}

/** Satu ubin tekstur daratan menutup ±SPAN satuan dunia (berulang di luarnya). */
export const SPAN = 200; // cukup luas sampai pegunungan; di luarnya sudah larut kabut

/**
 * Jaringan sungai yang tersambung (koordinat ternormalisasi -1…1 = ±SPAN): sungai utama mengalir keluar
 * dari danau besar sambil berkelok, sungai dari danau kecil & anak-anak sungai bermuara ke sungai utama.
 */
export function riverNetwork(seed = 77) {
  const rand = mulberry32(seed);
  const lakes = [
    { x: 0.08, y: -0.06, rx: 0.1, ry: 0.065, rot: 0.4 },
    { x: -0.3, y: 0.24, rx: 0.06, ry: 0.042, rot: -0.3 },
    { x: 0.32, y: 0.3, rx: 0.045, ry: 0.032, rot: 0.9 },
  ];
  const edge = (k, a) => ({ x: k.x + Math.cos(a) * k.rx * 0.95, y: k.y + Math.sin(a) * k.ry * 0.95 });
  /** Kurva Catmull-Rom halus melalui titik kendali; lebar `w0 → w1` mengikuti panjang aliran. */
  const spline = (ctrl, w0, w1, per = 14) => {
    const P = [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]];
    const out = [];
    for (let k = 1; k < P.length - 2; k++) {
      const [p0, p1, p2, p3] = [P[k - 1], P[k], P[k + 1], P[k + 2]];
      for (let i = 0; i < per; i++) {
        const t = i / per, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
      }
    }
    out.push({ ...ctrl[ctrl.length - 1] });
    out.forEach((q, i) => { const u = i / (out.length - 1); q.w = w0 + (w1 - w0) * u * u * (3 - 2 * u); });
    return out;
  };
  // sungai utama: keluar dari danau besar, berkelok lebar & tenang sampai ke tepi dunia
  const ctrl = [edge(lakes[0], -2.6)];
  let h = -2.6;
  const ph = rand() * 6;
  for (let k = 0; ctrl.length < 60; k++) {
    const q = ctrl[ctrl.length - 1];
    if (Math.hypot(q.x, q.y) > 1.02) break;
    // dua gelombang kelokan bertumpuk: kelok besar yang tenang + kelok kecil, jadi tak ada bagian lurus kaku
    const dir = h + 0.55 * Math.sin(k * 1.15 + ph) + 0.22 * Math.sin(k * 2.7 + ph * 1.7);
    ctrl.push({ x: q.x + Math.cos(dir) * 0.075, y: q.y + Math.sin(dir) * 0.075 });
  }
  const main = spline(ctrl, 1, 1.45);
  const rivers = [main];
  // anak sungai: dari mata air (tipis) melengkung sekali lalu menyatu searah arus sungai utama
  const join = (start, w0, w1, bend) => {
    let best = 0, bd = Infinity;
    main.forEach((q, i) => { const d = Math.hypot(q.x - start.x, q.y - start.y); if (i > 8 && d < bd) { bd = d; best = i; } });
    const j = Math.min(main.length - 3, best + 10);
    const J = main[j], tx = main[j + 1].x - main[j - 1].x, ty = main[j + 1].y - main[j - 1].y, tl = Math.hypot(tx, ty);
    const pre = { x: J.x - (tx / tl) * 0.06 + (start.x - J.x) * 0.12, y: J.y - (ty / tl) * 0.06 + (start.y - J.y) * 0.12 };
    const nx = -(pre.y - start.y), ny = pre.x - start.x, nl = Math.hypot(nx, ny) || 1;
    const mid = (u, o) => ({ x: start.x + (pre.x - start.x) * u + (nx / nl) * o, y: start.y + (pre.y - start.y) * u + (ny / nl) * o });
    // beberapa kelokan bergantian yang makin landai ke arah muara
    return spline([start, mid(0.2, bend * 0.45), mid(0.4, -bend * 0.6), mid(0.6, bend * 0.5), mid(0.8, -bend * 0.3), pre, { x: J.x, y: J.y }], w0, w1, 26);
  };
  rivers.push(join(edge(lakes[1], -1.2), 0.5, 0.75, 0.07)); // keluar dari danau kecil
  { // danau ke danau, berkelok beberapa kali
    const A = edge(lakes[2], -2.5), B = edge(lakes[0], 0.75);
    const nx = -(B.y - A.y), ny = B.x - A.x, nl = Math.hypot(nx, ny);
    const at = (u, o) => ({ x: A.x + (B.x - A.x) * u + (nx / nl) * o, y: A.y + (B.y - A.y) * u + (ny / nl) * o });
    rivers.push(spline([A, at(0.22, 0.022), at(0.45, -0.026), at(0.68, 0.022), at(0.86, -0.01), B], 0.4, 0.55, 26));
  }
  for (const [a, bend] of [[1.75, 0.11], [-0.9, -0.11], [2.7, 0.1]]) {
    rivers.push(join({ x: Math.cos(a) * 0.66, y: Math.sin(a) * 0.66 }, 0.22, 0.7, bend)); // dari kaki pegunungan
  }
  return { rivers, lakes };
}
/** Kompatibel: daftar jalur sungai saja. */
export const riverPaths = () => riverNetwork().rivers;

const wrap = n => ((((n + 1) % 2) + 2) % 2) - 1;
/** Apakah titik dunia (x, z) berada dalam jarak `clear` satuan dari sungai/danau (memperhitungkan ubin berulang)? */
export function nearWater(x, z, clear = 6) {
  const nx = wrap(x / SPAN), ny = wrap(z / SPAN), c = clear / SPAN;
  const { rivers, lakes } = network();
  if (lakes.some(k => Math.hypot((nx - k.x) / (k.rx + c), (ny - k.y) / (k.ry + c)) < 1)) return true;
  return rivers.some(r => r.some(p => Math.hypot(p.x - nx, p.y - ny) < c));
}
let cached = null;
const network = () => (cached ??= riverNetwork());

/** Garis tepi danau yang sedikit berlekuk, `grow` = melebar/menyempit (satuan ternormalisasi). */
function lakeShape(g, k, grow) {
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const wob = 1 + 0.08 * Math.sin(a * 3 + k.rot * 5) + 0.05 * Math.sin(a * 5 + 1);
    const ex = Math.cos(a) * (k.rx * wob + grow), ey = Math.sin(a) * (k.ry * wob + grow);
    const p = { x: k.x + ex * Math.cos(k.rot) - ey * Math.sin(k.rot), y: k.y + ex * Math.sin(k.rot) + ey * Math.cos(k.rot) };
    const [X, Y] = px(p);
    if (i) g.lineTo(X, Y); else g.moveTo(X, Y);
  }
  g.closePath();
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
const SIZE = 2048;
const px = p => [((p.x + 1) / 2) * SIZE, ((p.y + 1) / 2) * SIZE];
/** Garis sungai dengan lebar berubah (tipis di mata air, lebar ke hilir); `base` = lebar piksel pada w = 1. */
const stroke = (g, r, base) => {
  g.lineCap = g.lineJoin = 'round';
  for (let i = 1; i < r.length; i++) {
    g.lineWidth = base * (r[i].w ?? 1);
    g.beginPath();
    g.moveTo(...px(r[i - 1]));
    g.lineTo(...px(r[i]));
    g.stroke();
  }
};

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
  for (let i = 0; i < 280; i++) {
    g.globalAlpha = 0.22;
    g.fillStyle = rand() < 0.5 ? '#D6D6D6' : '#C4C4C4';
    g.beginPath();
    g.ellipse(rand() * SIZE, rand() * SIZE, 25 + rand() * 70, 12 + rand() * 40, rand() * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 360; i++) {
    g.globalAlpha = 0.25;
    g.fillStyle = '#6E6E6E';
    g.beginPath();
    g.ellipse(rand() * SIZE, rand() * SIZE, 15 + rand() * 45, 10 + rand() * 30, rand() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // tajuk pohon berbintik
  for (let i = 0; i < 36000; i++) {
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
  network().rivers.forEach(r => stroke(g, r, 30));
  // tepi danau juga berhutan lebat
  g.fillStyle = '#5E5E5E';
  for (const k of network().lakes) { lakeShape(g, k, 0.035); g.fill(); }
  g.globalAlpha = 1;
  return toTexture(c);
}

/** Sungai berkelok di lapisan tersendiri (tidak ikut warna musim): tepi pasir, air, kilau. */
function riverTexture() {
  const cv = canvas2d(SIZE);
  if (!cv) return null;
  const { c, g } = cv;
  g.lineCap = g.lineJoin = 'round';
  for (const [w, col] of [[16, '#CDBF98'], [11, '#4F98BC'], [4, '#CFE6EE']]) {
    g.strokeStyle = col;
    network().rivers.forEach(r => stroke(g, r, w));
  }
  // danau: pantai pasir tipis, air biru tua di tengah, lebih terang di tepi (seperti foto acuan)
  for (const k of network().lakes) {
    lakeShape(g, k, 0.012); g.fillStyle = '#CDBF98'; g.fill();
    lakeShape(g, k, 0); g.fillStyle = '#4F98BC'; g.fill();
    lakeShape(g, k, -0.018); g.fillStyle = '#2C6797'; g.fill();
  }
  return toTexture(c);
}

/** Tekstur air terjun: garis-garis putih memanjang di atas biru muda, berulang (digulir turun). */
function fallTexture() {
  const cv = canvas2d(128);
  if (!cv) return null;
  const { c, g } = cv;
  const rand = mulberry32(31);
  g.fillStyle = '#9CCBE0';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) {
    g.globalAlpha = 0.35 + rand() * 0.55;
    g.fillStyle = rand() < 0.7 ? '#FFFFFF' : '#D8EEF6';
    g.fillRect(rand() * 128, rand() * 128, 2 + rand() * 5, 18 + rand() * 50);
  }
  const tex = new CanvasTexture(c);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  return tex;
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

/**
 * Gunung alami dari medan ketinggian melingkar: beberapa puncak (lereng melengkung, bukan garis lurus),
 * pelana di antaranya, alur-alur lembah yang memotong lereng, dan sedikit kekasaran. Segitiga dikelompokkan
 * Atribut `blend` (hutan, batu, salju, tanah) membaurkan warna lereng secara halus — lihat `mountainMaterial`.
 */
export function mountainGeometry(rand, { w, h, peaks = 3, sharp = 2, spread = 0.42, gully = 0.28, forestTop = 0.45, snowFrom = 2, rings = 16, seg = 36, rockBy = 'height' } = {}) {
  const tops = [{ x: (rand() - 0.5) * w * 0.15, z: (rand() - 0.5) * w * 0.15, h, s: w * spread }];
  for (let k = 1; k < peaks; k++) {
    const a = rand() * Math.PI * 2, d = w * (0.3 + rand() * 0.3);
    tops.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, h: h * (0.55 + rand() * 0.3), s: w * spread * (0.6 + rand() * 0.3) });
  }
  const gPh = rand() * 6, gK = 5 + Math.floor(rand() * 4);
  const height = (x, z) => {
    let y = 0;
    for (const t of tops) y = Math.max(y, t.h * Math.exp(-((Math.hypot(x - t.x, z - t.z) / t.s) ** sharp)));
    const r = Math.hypot(x, z) / w, th = Math.atan2(z, x);
    // alur lembah: lekukan sempit yang makin dalam ke arah kaki
    const groove = Math.max(0, Math.sin(th * gK + gPh + Math.sin(th * 3) * 1.5)) ** 4;
    y *= 1 - gully * groove * Math.min(1, r * 1.6);
    y *= Math.max(0, 1 - r ** 3); // kaki menyatu dengan tanah
    return y * (0.97 + rand() * 0.06);
  };
  const RINGS = rings, SEG = seg;
  const ring = [];
  for (let i = 0; i <= RINGS; i++) {
    const row = [];
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2 + (i % 2) * (Math.PI / SEG);
      const r = (i / RINGS) * w * (i ? 0.94 + rand() * 0.1 : 0);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      row.push([x, i === RINGS ? -0.5 : height(x, z), z]);
    }
    ring.push(row);
  }
  // warna berbaur dari kaki ke puncak: tanah → hutan → batu → salju, tepinya bergerigi alami (noise)
  const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const noise = (x, z) => 0.5 * Math.sin(x * 0.9 + z * 0.4) * Math.sin(z * 1.1 - x * 0.3) + 0.5 * Math.sin(x * 2.3 + z * 1.7);
  const pos = [], blend = [];
  const vert = v => {
    pos.push(...v);
    const t = v[1] / h + noise(v[0], v[2]) * 0.07;
    blend.push(
      sm(0.0, 0.14, t), // hutan menutup kaki gunung
      sm(forestTop - 0.1, forestTop + 0.1, t), // batu di atas batas pohon
      sm(snowFrom - 0.05, snowFrom + 0.06, t), // salju di puncak
      1 - sm(0.0, 0.1, t), // paling bawah menyatu dengan warna tanah
    );
  };
  // rockBy 'slope' (bukit menara karst): batu di muka curam, hijau di muka landai — tebing kapur bermahkota hutan
  const tri = (a, b, c) => {
    [a, b, c].forEach(vert);
    if (rockBy !== 'slope') return;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const up = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
    // hanya dinding paling curam yang batu, berselang-seling dengan semak (noise), puncak & lereng landai hijau
    const n = noise(a[0] * 1.7, a[2] * 1.7);
    const crown = sm(0.8, 0.92, (a[1] + b[1] + c[1]) / (3 * h)); // mahkota: hutan menutup puncak
    const rock = (1 - sm(0.4, 0.7, up)) * (0.75 + 0.25 * n) * (1 - crown * sm(0.15, 0.4, up)); // tebing tegak tetap batu sampai atas
    for (let k = blend.length - 12; k < blend.length; k += 4) blend[k + 1] = rock * (1 - blend[k + 3]);
  };
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SEG; j++) {
      const a = ring[i][j], b = ring[i][(j + 1) % SEG], c = ring[i + 1][(j + 1) % SEG], d = ring[i + 1][j];
      // urutan berlawanan jarum jam dilihat dari atas: muka menghadap ke atas/luar
      tri(a, c, d);
      if (i) tri(a, b, c);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('blend', new Float32BufferAttribute(blend, 4));
  geo.computeVertexNormals();
  return geo;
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
  for (let i = 0; i < pos.count; i++) uv.push(0.5 + pos.getX(i) / (2 * SPAN), 0.5 - pos.getZ(i) / (2 * SPAN));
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
  const mountMat = mountainMaterial('#6F675D', { max: 0.7 });
  const volcanoMat = mountainMaterial('#454B6A', { max: 0.62 });
  const cragMat = mountainMaterial('#968E84', { max: 0.66 });
  const snowMat = farFog(new MeshStandardMaterial({ color: '#EEF1F3', roughness: 1, flatShading: true, fog: true }), 0.17, 0.78);
  const mountains = [];
  /** Cari letak di sekitar sudut/jarak yang diminta yang tidak menutupi sungai atau danau. */
  const place = (a0, r0, foot, spreadA = 0.25, spreadR = 15) => {
    for (let k = 0; k < 60; k++) {
      const a = a0 + (rand() - 0.5) * spreadA * (1 + k / 10), r = r0 + (rand() - 0.5) * spreadR;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!nearWater(x, z, foot)) return [x, z, r];
    }
    return null;
  };
  const addMountain = (m, xzr, foot, kind) => {
    const [x, z, r] = xzr;
    m.position.set(x, surfaceY(r) - 1, z);
    m.userData = { kind, foot, height: m.userData.h ?? 0 };
    group.add(m);
    mountains.push(m);
  };

  const massif = (geoOpts, mats) => {
    const m = new Group();
    const mesh = new Mesh(mountainGeometry(rand, geoOpts), mats);
    mesh.name = 'Massif';
    m.add(mesh);
    m.rotation.y = rand() * Math.PI * 2;
    m.userData.h = geoOpts.h;
    return m;
  };

  // (1) perbukitan hijau yang tinggi & membulat (seperti bukit-bukit karst di foto), berbarisan
  for (let range = 0; range < 4; range++) {
    const a0 = (range / 4) * Math.PI * 2 + 0.6 + rand() * 0.4;
    for (let i = 0; i < 3; i++) {
      const h = 9 + rand() * 11, w = h * (0.8 + rand() * 0.35);
      const at = place(a0 + (i - 1) * 0.1, 100 + rand() * 30, w + 3);
      if (!at) continue;
      const m = massif({ w, h, peaks: 2 + Math.floor(rand() * 2), sharp: 2.6, spread: 0.34, gully: 0.22, forestTop: 0.82, snowFrom: h > 17 ? 0.93 : 2 }, mountMat);
      addMountain(m, at, w + 3, 'hill');
    }
  }

  // (2) gunung api besar berpuncak salju, lereng cekung yang melandai panjang (seperti acuan pertama)
  {
    const h = 46, w = 70;
    const at = place(Math.PI + 0.25, 165, 30, 0.6, 20);
    if (at) addMountain(massif({ w, h, peaks: 2, sharp: 1.15, spread: 0.5, gully: 0.18, forestTop: 0.3, snowFrom: 0.7 }, volcanoMat), at, 30, 'volcano');
  }

  // (3) deretan tebing batu pucat bergerigi berlatar hutan (seperti acuan kedua)
  {
    const a0 = Math.PI * 1.3;
    for (let i = 0; i < 7; i++) {
      const h = 16 + rand() * 16, w = h * (0.7 + rand() * 0.3);
      const at = place(a0 + (i - 3) * 0.08, 135 + rand() * 12, w * 0.6, 0.08, 8);
      if (!at) continue;
      const m = massif({ w, h, peaks: 3 + Math.floor(rand() * 2), sharp: 1.35, spread: 0.3, gully: 0.45, forestTop: 0.28, snowFrom: 0.9 }, cragMat);
      addMountain(m, at, w * 0.6, 'crag');
    }
  }

  // ---- tiang batu bermahkota hutan (seperti di acuan): bentuk alami seperti menara karst — dinding tebing
  // batu pasir, mahkota hijau membulat, kaki menyatu dengan tanah
  const pillarMat = mountainMaterial('#9C8668', { scale: 0.22, max: 0.85 });
  const pillars = [];
  for (let i = 0; i < 9; i++) {
    const width = 0.9 + rand() * 1.4, height = width * (2.2 + rand() * 1.8);
    let a = 0, r = 0;
    for (let k = 0; k < 40; k++) {
      a = rand() * Math.PI * 2; r = 20 + rand() * 60;
      if (!nearWater(Math.cos(a) * r, Math.sin(a) * r, width + 1)) break;
    }
    const pl = new Group();
    const geo = mountainGeometry(rand, { w: width * 1.15, h: height, peaks: 1, sharp: 5 + rand() * 1.5, spread: 0.8, gully: 0.1, forestTop: 2, snowFrom: 2, rings: 14, seg: 16, rockBy: 'slope' });
    geo.rotateY(rand() * Math.PI * 2);
    const tower = new Mesh(geo, pillarMat);
    tower.name = 'RockPillar';
    pl.add(tower);
    pl.position.set(Math.cos(a) * r, surfaceY(r), Math.sin(a) * r);
    pl.userData = { width, height };
    group.add(pl);
    pillars.push(pl);
  }

  // ---- perbukitan: bukit-bukit rumput bergelombang (seperti padang sabana berbukit) & menara karst
  // bertebaran acak, tak menimpa air, gunung, tiang batu, atau bukit lain. Digabung per jenis: 2 draw call.
  const taken = [
    ...mountains.map(m => ({ x: m.position.x, z: m.position.z, foot: m.userData.foot })),
    ...pillars.map(p => ({ x: p.position.x, z: p.position.z, foot: p.userData.width + 1 })),
  ];
  const hills = [];
  const free = (x, z, foot, gapOthers = 0.9, gapHills = 0.8) =>
    !nearWater(x, z, foot + 2) &&
    taken.every(o => Math.hypot(x - o.x, z - o.z) > (foot + o.foot) * gapOthers) &&
    hills.every(o => Math.hypot(x - o.x, z - o.z) > (foot + o.foot) * gapHills);
  const placeHill = (geo, x, z, foot, height, kind, list) => {
    const r = Math.hypot(x, z), y = surfaceY(r) - 0.6;
    geo.rotateY(rand() * Math.PI * 2);
    geo.translate(x, y, z);
    list.push(geo);
    hills.push({ kind, x, z, baseY: y, foot, height });
  };
  const rollGeos = [];
  // bergugus seperti padang berbukit: tiap gugus 3–8 bukit yang kakinya bersambung, gugus tersebar acak
  for (let tries = 0; tries < 400 && rollGeos.length < 100; tries++) {
    const a = rand() * Math.PI * 2, r = 20 + Math.sqrt(rand()) * 145;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (nearWater(cx, cz, 6)) continue;
    const want = 3 + Math.floor(rand() * 6);
    for (let i = 0, n = 0; i < 30 && n < want; i++) {
      const ta = rand() * Math.PI * 2, td = Math.sqrt(rand()) * 24;
      const x = cx + Math.cos(ta) * td, z = cz + Math.sin(ta) * td;
      const w = 6 + rand() * 11;
      if (!free(x, z, w, 0.9, 0.62)) continue;
      const h = w * (0.35 + rand() * 0.42);
      const geo = mountainGeometry(rand, { w, h, peaks: 1 + Math.floor(rand() * 3), sharp: 1.7 + rand() * 0.5, spread: 0.5, gully: 0.14, forestTop: 2, snowFrom: 2, rings: 9, seg: 22 });
      placeHill(geo, x, z, w, h, 'roll', rollGeos);
      n++;
    }
  }
  const hillMat = mountainMaterial('#6F675D', { max: 0.72 });
  const hillMesh = new Mesh(mergeGeometries(rollGeos), hillMat);
  hillMesh.name = 'HillsRolling';
  group.add(hillMesh);
  // menara karst (seperti bukit-bukit Guilin): tebing kapur curam bermahkota hutan, berkelompok
  const karstGeos = [];
  for (let cluster = 0, tries = 0; cluster < 3 && tries < 200; tries++) {
    const a = rand() * Math.PI * 2, r = 55 + rand() * 75;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (!free(cx, cz, 10, 0.8, 0.7)) continue;
    cluster++;
    for (let i = 0, n = 0; i < 40 && n < 6; i++) {
      const ta = rand() * Math.PI * 2, td = rand() * 16;
      const x = cx + Math.cos(ta) * td, z = cz + Math.sin(ta) * td;
      const w = 2.6 + rand() * 2.6;
      if (!free(x, z, w, 0.9, 0.75)) continue;
      const h = w * (2.1 + rand() * 1.3);
      const geo = mountainGeometry(rand, { w, h, peaks: 1, sharp: 4.5 + rand() * 1.5, spread: 0.78, gully: 0.1, forestTop: 2, snowFrom: 2, rings: 16, seg: 20, rockBy: 'slope' });
      placeHill(geo, x, z, w, h, 'karst', karstGeos);
      n++;
    }
  }
  const karstMat = mountainMaterial('#7E7A72', { max: 0.7 });
  const karstMesh = new Mesh(mergeGeometries(karstGeos), karstMat);
  karstMesh.name = 'HillsKarst';
  group.add(karstMesh);

  // ---- air terjun: dari tebing tinggi gunung batu pucat, menuruni lerengnya ke kolam di kaki gunung
  const waterfalls = [];
  const fallTex = fallTexture();
  const fallMat = farFog(new MeshBasicMaterial({ color: '#EAF4F8', map: fallTex, transparent: true, opacity: 0.92, depthWrite: false, side: DoubleSide, fog: true }), 0.2, 0.8);
  const poolMat = farFog(new MeshBasicMaterial({ color: '#5FA3C4', fog: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 0.2, 0.85);
  const mistMat = farFog(new MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.55, fog: true, depthWrite: false }), 0.22, 0.85);
  const cliffs = mountains.filter(m => m.userData.kind === 'crag').sort((a, b) => b.userData.height - a.userData.height);
  group.updateMatrixWorld(true);
  const ray = new Raycaster(), down = new Vector3(0, -1, 0);
  for (const m of cliffs.slice(0, 1)) {
    const mesh = m.children[0], H = m.userData.height, W = m.userData.foot / 0.6;
    // jalur: dari dekat puncak lurus ke arah pusat dunia (terlihat dari pulau), mengikuti permukaan lereng
    const toC = new Vector3(-m.position.x, 0, -m.position.z).normalize();
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const d = W * (0.12 + 0.95 * (i / 24));
      const o = new Vector3(m.position.x + toC.x * d, m.position.y + H * 3, m.position.z + toC.z * d);
      ray.set(o, down);
      const hit = ray.intersectObject(mesh, false)[0];
      if (hit) pts.push(hit.point.clone().addScaledVector(hit.face ? hit.face.normal.clone().transformDirection(mesh.matrixWorld) : down.clone().negate(), 0.3));
    }
    // mulai dari setengah tinggi gunung (bibir tebing di pinggang gunung)
    const lipY = m.position.y + H * 0.52;
    const start = pts.findIndex(p => p.y < lipY);
    const path = pts.slice(Math.max(0, start)).filter(p => p.y > m.position.y + 0.2);
    if (path.length < 4) continue;
    const pos = [], uv = [];
    const side = new Vector3(), t = new Vector3(), up = new Vector3(0, 1, 0);
    let along = 0;
    path.forEach((p, i) => {
      const q = path[Math.min(path.length - 1, i + 1)], b = path[Math.max(0, i - 1)];
      t.subVectors(q, b).normalize();
      side.crossVectors(t, up).normalize();
      const half = 0.5 + 0.6 * (i / (path.length - 1)); // melebar ke bawah
      if (i) along += p.distanceTo(path[i - 1]);
      pos.push(p.x - side.x * half, p.y, p.z - side.z * half, p.x + side.x * half, p.y, p.z + side.z * half);
      uv.push(0, along / 4, 1, along / 4);
    });
    const idx = [];
    for (let i = 0; i < path.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const fall = new Mesh(g, fallMat);
    fall.name = 'Waterfall';
    fall.renderOrder = 2;
    const top = path[0].clone(), bottom = path[path.length - 1].clone();
    // kolam & kabut percikan di kaki
    const pool = new Mesh(new CircleGeometry(2.6, 18).rotateX(-Math.PI / 2), poolMat);
    pool.position.set(bottom.x + toC.x * 1.5, surfaceY(Math.hypot(bottom.x, bottom.z)) + 0.05, bottom.z + toC.z * 1.5);
    pool.scale.set(1, 1, 0.75);
    const mist = new Mesh(cloudGeometry(777), mistMat);
    mist.scale.set(1.4, 0.7, 1.4);
    mist.position.copy(bottom).add(new Vector3(0, 0.6, 0));
    fall.add(pool, mist);
    fall.userData = { top, bottom, mountain: m, mist };
    group.add(fall);
    waterfalls.push(fall);
  }

  // ---- awan rendah yang mengapung di atas daratan
  const cloudMat = farFog(new MeshStandardMaterial({ color: '#ffffff', roughness: 1, vertexColors: true, fog: true, transparent: true, opacity: 0.9 }), 0.22, 0.85);
  const clouds = [];
  for (let i = 0; i < 12; i++) {
    const a = rand() * Math.PI * 2, r = 22 + rand() * 70;
    const cl = new Mesh(cloudGeometry(300 + i), cloudMat);
    cl.scale.setScalar(2.5 + rand() * 2.5);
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
    group, ground, rivers, mountains, pillars, clouds, veils, hills, waterfalls,
    /** Dunia bawah mengikuti musim pulau: warna hutan = warna dedaunan, salju di musim dingin. */
    /** Tirai cuaca bergerak: hujan turun cepat, salju melayang pelan. */
    update(t) {
      if (fallTex) fallTex.offset.y = -t * 0.9; // air mengalir turun
      for (const w of waterfalls) { const k = 1 + 0.08 * Math.sin(t * 2.3); w.userData.mist.scale.set(1.4 * k, 0.7 * k, 1.4 * k); }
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
      snowMat.color.copy(snow).multiplyScalar(light);
      // gunung: kaki = warna tanah rata-rata (tekstur ±0.62), hutan & batu ikut musim, salju di musim dingin
      // bukit rumput: lereng hijau-kekuningan terang seperti padang sabana, kaki menyatu dengan tanah
      {
        const u = hillMat.userData.colors;
        u.uGround.value.copy(groundMat.color).multiplyScalar(0.62);
        u.uForest.value.copy(groundMat.color).multiplyScalar(0.6).lerp(c.set('#8FA334').multiplyScalar(0.8 * light), 0.42 * (1 - s));
        u.uRock.value.copy(u.uForest.value);
        u.uSnow.value.copy(snow).multiplyScalar(light);
      }
      // menara karst: hutan lebih pekat & batu kapur lebih gelap dari gunung, supaya tebing & mahkotanya terbaca
      {
        const u = karstMat.userData.colors;
        u.uGround.value.copy(groundMat.color).multiplyScalar(0.62);
        u.uForest.value.copy(forestMat.color).lerp(c.set('#3E6A33').multiplyScalar(light), 0.55 * (1 - s)).lerp(snow, s * 0.7);
        u.uRock.value.copy(c.set('#6E6A62').lerp(sky, 0.12).lerp(snow, s * 0.4)).multiplyScalar(light);
        u.uSnow.value.copy(snow).multiplyScalar(light);
      }
      fallMat.color.copy(c.set('#EAF4F8').lerp(snow, s * 0.5)).multiplyScalar(0.7 + 0.3 * light);
      poolMat.color.copy(c.set('#5FA3C4').lerp(snow, s * 0.7)).multiplyScalar(light);
      for (const [m, k] of [[mountMat, 0.8], [volcanoMat, 0.7], [cragMat, 0.6]]) {
        const u = m.userData.colors;
        u.uGround.value.copy(groundMat.color).multiplyScalar(0.62);
        u.uForest.value.copy(forestMat.color);
        u.uRock.value.copy(c.set(m.userData.rock).lerp(sky, 0.25).lerp(snow, s * k)).multiplyScalar(light);
        u.uSnow.value.copy(snow).multiplyScalar(light);
      }
      {
        const u = pillarMat.userData.colors;
        u.uGround.value.copy(groundMat.color).multiplyScalar(0.62);
        u.uForest.value.copy(forestMat.color).lerp(c.set('#4A7A3A').multiplyScalar(light), 0.45 * (1 - s)).lerp(snow, s * 0.7);
        u.uRock.value.copy(c.set('#8A6E50').lerp(sky, 0.06).lerp(snow, s * 0.4)).multiplyScalar(0.9 * light);
        u.uSnow.value.copy(snow).multiplyScalar(light);
      }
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
