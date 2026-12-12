import {
  BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Vector3,
} from 'three';
import { soilOpen } from '../core/soilPlug.js';
import { mulberry32 } from '../core/scatter.js';

// "Sumbat" tanah: irisan 90° di depan pulau yang selama ini terpotong. Dibangun dari rumus yang sama
// dengan build_terrain di Blender (grid 48 sektor × 10 cincin), jadi tepinya menyatu tanpa celah.
// Dua belahan (kiri/kanan garis tengah) bergeser memisah saat tanah terbelah, lalu kembali menutup.
// Koordinat Blender (x, y, z) → three (x, z, -y).

const ISLAND_R = 4, RIM_Z = -0.3, APEX_Z = -3;
const S = 48, K = 10;
const D2R = Math.PI / 180;
const BANDS = [[-0.5, 10], [-1.2, -0.5], [-10, -1.2]]; // lapisan tanah atas, tengah, dalam

function islandNoise(x, y) {
  const r = Math.hypot(x, y);
  const envelope = 4 * (r / ISLAND_R) * (1 - r / ISLAND_R);
  return 0.035 * envelope * (Math.sin(1.7 * x + 0.3) * Math.cos(1.3 * y - 0.7) + 0.5 * Math.sin(2.9 * y + 1.1));
}
/** Tinggi permukaan atas (Blender z) di titik Blender (x, y). */
const topZ = (x, y) => RIM_Z * (Math.min(Math.hypot(x, y), ISLAND_R) / ISLAND_R) ** 2 + islandNoise(x, y);
const underZ = r => APEX_Z + (RIM_Z - APEX_Z) * (Math.min(r, ISLAND_R) / ISLAND_R) ** 0.7;
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Membangun satu belahan sebagai benda tertutup: atas (rumput), bawah (batu), dua sisi (lapisan tanah). */
function buildHalf(deg0, deg1, soilColors) {
  const sectors = Math.round((deg1 - deg0) / (360 / S));
  const pos = [], col = [];
  const groups = []; // [start, count, materialIndex]
  let start = 0;
  const center = new Vector3();
  const push = (a, b, c, outward, color) => {
    // tukar urutan bila normal tidak searah `outward`
    const ab = new Vector3().subVectors(b, a), ac = new Vector3().subVectors(c, a);
    const n = ab.cross(ac);
    const tri = n.dot(outward) >= 0 ? [a, b, c] : [a, c, b];
    for (const v of tri) { pos.push(v.x, v.y, v.z); col.push(color.r, color.g, color.b); }
  };
  const close = mi => { const n = pos.length / 3 - start; if (n) groups.push([start, n, mi]); start = pos.length / 3; };
  const P = (x, y, z) => new Vector3(x, z, -y);
  const angle = j => (deg0 + j * (deg1 - deg0) / sectors) * D2R;
  const radius = k => (ISLAND_R * k) / K;
  const top = (k, j) => { const r = radius(k), a = angle(j); const x = r * Math.cos(a), y = r * Math.sin(a); return P(x, y, topZ(x, y)); };
  const under = (k, j) => {
    const r = radius(k), a = angle(j);
    const x = r * Math.cos(a), y = r * Math.sin(a);
    if (k === 0) return P(0, 0, APEX_Z);
    if (k === K) return P(x, y, topZ(x, y));
    const edge = j === 0 || j === sectors;
    const jit = edge ? 0 : (hash(k * 31 + j * 7 + deg0) - 0.5) * 0.3;
    return P(x, y, underZ(r) + jit);
  };
  const shade = new Color();
  const UP = new Vector3(0, 1, 0);

  // --- atas: rumput-tanah, warna per-vertex lembut seperti ground_patch di Blender
  for (let j = 0; j < sectors; j++) {
    for (let k = 0; k < K; k++) {
      const a0 = top(k, j), a1 = top(k, j + 1), b0 = top(k + 1, j), b1 = top(k + 1, j + 1);
      const c = a0.clone().add(b1).multiplyScalar(0.5);
      const wave = Math.sin(1.9 * c.x + 0.4) * Math.cos(1.6 * -c.z - 1.1) + 0.6 * Math.sin(3.1 * -c.z + 2.0 * c.x);
      const rim = Math.max(0, Math.hypot(c.x, c.z) / ISLAND_R - 0.75) * 0.35;
      const v = 0.88 + 0.07 * wave + 0.06 * hash(j * 13 + k) - rim;
      shade.setRGB(v, v, v);
      if (k === 0) push(a0, b0, b1, UP, shade);
      else { push(a0, b0, b1, UP, shade); push(a0, b1, a1, UP, shade); }
    }
  }
  close(0);

  // --- bawah: kerucut batu terbalik (atas = batu terang, ujung = batu gelap)
  const white = new Color(1, 1, 1);
  for (const lower of [false, true]) {
    for (let j = 0; j < sectors; j++) {
      for (let k = 0; k < K; k++) {
        if ((k >= K / 2) === lower) continue;
        const a0 = under(k, j), a1 = under(k, j + 1), b0 = under(k + 1, j), b1 = under(k + 1, j + 1);
        center.copy(b0).add(b1).multiplyScalar(0.5);
        const out = new Vector3(center.x, 0, center.z).normalize().add(new Vector3(0, -1, 0));
        if (k === 0) push(a0, b0, b1, out, white);
        else { push(a0, b0, b1, out, white); push(a0, b1, a1, out, white); }
      }
    }
    close(lower ? 2 : 1);
  }

  // --- sisi: lapisan tanah persis seperti bidang potong pulau
  for (const j of [0, sectors]) {
    const a = angle(j);
    const ux = Math.cos(a), uy = Math.sin(a);
    // keluar dari belahan: tegak lurus dinding, menjauhi sektor lain
    const mid = angle(sectors / 2);
    const out3 = P(ux - Math.cos(mid), uy - Math.sin(mid), 0).normalize();
    const colAt = (r, lo, hi) => {
      const x = r * ux, y = r * uy;
      const t = Math.min(topZ(x, y), hi);
      const b = Math.max(r > 0 ? underZ(r) : APEX_Z, lo);
      return t > b + 1e-4 ? [P(x, y, t), P(x, y, b)] : null;
    };
    BANDS.forEach(([lo, hi], bi) => {
      for (let k = 0; k < K; k++) {
        const r0 = radius(k), r1 = radius(k + 1);
        const c0 = colAt(r0, lo, hi), c1 = colAt(r1, lo, hi);
        if (c0 && c1) { push(c0[0], c0[1], c1[1], out3, soilColors[bi]); push(c0[0], c1[1], c1[0], out3, soilColors[bi]); }
        else if (c0 || c1) {
          const c = c0 || c1;
          const other = c0 ? r1 : r0;
          const x = other * ux, y = other * uy;
          const z = c0 ? Math.min(topZ(x, y), hi) : Math.max(underZ(other), lo);
          push(c[0], c[1], P(x, y, z), out3, soilColors[bi]);
        }
      }
    });
  }
  close(3);

  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  for (const [s, n, mi] of groups) g.addGroup(s, n, mi);
  g.computeVertexNormals();
  return g;
}

/** Titik rumput di dalam irisan (pulau lain sudah berumput, kecuali irisan ini). */
function plugGrass(sideSign, count, seed) {
  const rand = mulberry32(seed);
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 50) {
    const r = Math.sqrt(rand() * (3.85 ** 2 - 0.45 ** 2) + 0.45 ** 2);
    const a = (45 + rand() * 90) * D2R; // three atan2(z, x)
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.sign(x) !== sideSign) continue;
    if (Math.abs(x) < 0.03 || z - Math.abs(x) < 0.03) continue; // jangan menembus belahan sebelah / dinding
    out.push({ x, z, rotY: rand() * Math.PI * 2, scale: 0.8 + rand() * 0.5, h: 0.7 + rand() * 0.7, tint: rand() });
  }
  return out;
}

export function createSoilPlug(terrain, { motion = {}, grass = null } = {}) {
  const byName = {};
  terrain.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [o.material].flat()) if (m?.name) byName[m.name] = m;
  });
  const ground = terrain.getObjectByName('Terrain');
  const soilColors = ['Soil1', 'Soil2', 'Soil3'].map(n => byName[n]?.color?.clone() ?? new Color('#5A4030'));

  const mk = (src, extra) => {
    const m = src ? src.clone() : new MeshStandardMaterial();
    Object.assign(m, { flatShading: true, ...extra });
    return m;
  };
  const topMat = mk(byName.Ground, { vertexColors: true });
  const rockUp = mk(byName.RockUpper, { vertexColors: false });
  const rockLow = mk(byName.RockLower, { vertexColors: false });
  const soilMat = mk(null, { vertexColors: true, roughness: 0.95, color: new Color(1, 1, 1) });
  const mats = [topMat, rockUp, rockLow, soilMat];

  const grassMats = [];
  const root = new Group();
  root.name = 'SoilPlug';
  // Blender: irisan -135°…-45°, garis tengah -90° (three +z, menghadap kamera)
  const halves = [[-135, -90, -1], [-90, -45, 1]].map(([d0, d1, side], hi) => {
    const half = new Group();
    half.name = `SoilPlug_${side < 0 ? 'L' : 'R'}`;
    const mesh = new Mesh(buildHalf(d0, d1, soilColors), mats);
    mesh.castShadow = mesh.receiveShadow = true;
    half.add(mesh);
    if (grass) {
      const pts = plugGrass(side, 150, 71 + hi);
      const im = new InstancedMesh(grass.geometry, grass.material, pts.length);
      const d = new Object3D();
      const c = new Color();
      pts.forEach((p, i) => {
        d.position.set(p.x, -0.3 * Math.min(1, (p.x * p.x + p.z * p.z) / 16) - 0.02, p.z);
        d.rotation.set(0, p.rotY, 0);
        d.scale.set(p.scale, p.scale * p.h, p.scale);
        d.updateMatrix();
        im.setMatrixAt(i, d.matrix);
        const l = 0.86 + p.tint * 0.28;
        im.setColorAt(i, c.setRGB(l, l, l));
      });
      im.receiveShadow = true;
      im.name = 'SoilPlugGrass';
      half.add(im);
      grassMats.push(im);
    }
    root.add(half);
    return { half, side };
  });

  let opacity = 1;
  const setOpacity = v => {
    const t = v < 0.999;
    for (const m of mats) {
      if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
      m.opacity = v;
    }
    for (const im of grassMats) im.visible = v > 0.6; // rumput tidak ikut transparan: hilang lebih dulu
    opacity = v;
  };

  return {
    root,
    halves: halves.map(h => h.half),
    get opacity() { return opacity; },
    /** Tinggi permukaan atas sumbat (three y) di (x, z). */
    topHeightAt: (x, z) => topZ(x, -z),
    apply(state) {
      const e = soilOpen(state.chapter);
      // warna permukaan mengikuti tanah pulau (musim, salju)
      const groundMat = ground?.material;
      if (groundMat?.color) topMat.color.copy(groundMat.color);

      const still = motion.reducedMotion;
      // bergeser memisah ke samping, lalu turun perlahan sambil memudar
      const slide = still ? 0 : 1.7 * e;
      const drop = still ? 0 : 1.3 * e * e;
      for (const { half, side } of halves) {
        half.position.set(side * slide, -drop, 0.2 * slide);
        half.rotation.set(0, -side * (still ? 0 : 0.12) * e, 0);
        half.visible = e < 0.999;
      }
      setOpacity(still ? 1 - Math.min(1, e / 0.25) : 1 - Math.max(0, Math.min(1, (e - 0.3) / 0.6)));
    },
  };
}
