import {
  BufferGeometry, CatmullRomCurve3, Color, DataTexture, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry,
  InstancedMesh, Mesh, MeshStandardMaterial, Object3D, RepeatWrapping, ShapeUtils, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import {
  CUT, D2R, ISLAND_R, RIM_Y, SHELL_ROWS, STRATA, TIP, inCut, rowShade, shellCenter, shellRadius, strataTilt, topY,
} from '../core/islandShape.js';
import { lerpHex } from '../core/color.js';
import { mulberry32 } from '../core/scatter.js';

// Badan pulau: cangkang batu sedimen berlapis (luar), dinding potongan (tanah di atas, batu berlapis
// di bawah — lapisannya menyambung dengan cangkang), salju di bibir lapis, lumut tebal yang
// menjuntai di tepi, dan akar/sulur yang menggantung. Menggantikan Underside & Cutaway dari GLB.

const N = 96; // sampel sudut (kelipatan 8 → 45°, 90°, 135° jatuh tepat pada sampel)
const Y_TOP = 0.15, Y_BOT = TIP.y - 0.05;
const vOf = y => (y - Y_BOT) / (Y_TOP - Y_BOT);
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const ROCK = ['#A6976F', '#8C8261', '#B9AB83', '#7E7558', '#9C8E69', '#B0A27A', '#857B5C'];
/** Strata sebagai tekstur 1D: v = kedalaman. `interior`: tanah gembur di bagian atas (dinding potongan). */
function strataTexture(interior) {
  const H = 512;
  const data = new Uint8Array(H * 4);
  const c = new Color(), d = new Color();
  for (let i = 0; i < H; i++) {
    const y = Y_BOT + ((i + 0.5) / H) * (Y_TOP - Y_BOT);
    let b = STRATA.findIndex((yt, k) => y <= yt && y > (STRATA[k + 1] ?? -99));
    if (b < 0) b = y > RIM_Y ? 0 : STRATA.length - 1;
    const yt = STRATA[b], yb = STRATA[b + 1] ?? Y_BOT;
    const f = (yt - y) / Math.max(0.01, yt - yb); // 0 di atas lapis, 1 di bawah
    c.set(ROCK[b % ROCK.length]);
    // garis retak gelap di batas atas lapis, sisi bawah lapis sedikit lebih gelap
    if (f < 0.04) c.multiplyScalar(0.7);
    else c.multiplyScalar(1.06 - 0.12 * f);
    c.multiplyScalar(0.94 + 0.12 * hash(i * 0.37));
    if (interior) {
      // tanah: humus gelap → tanah cokelat → lapisan bawah kekuningan, lalu batu berlapis
      const soil = y > -0.08 ? '#3A2A1F' : y > -0.5 ? '#5A4030' : y > -0.95 ? '#7A5A3C' : null;
      if (soil) d.set(soil).multiplyScalar(0.92 + 0.14 * hash(i * 1.7));
      if (soil) c.copy(d);
      else if (y > -1.25) c.lerp(d.set('#7A5A3C'), (y + 1.25) / 0.3);
      else c.multiplyScalar(0.86);
    }
    data.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255], i * 4);
  }
  const tex = new DataTexture(data, 1, H);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Kumpulan segitiga dengan normal diarahkan ke `outward`, UV strata, dan warna (gelap-terang) per titik. */
function triBuilder() {
  const pos = [], uv = [], col = [];
  const ab = new Vector3(), ac = new Vector3();
  return {
    tri(a, b, c, outward, shade = [1, 1, 1], uvs = null) {
      ab.subVectors(b, a); ac.subVectors(c, a);
      const flip = ab.cross(ac).dot(outward) < 0;
      const vs = flip ? [a, c, b] : [a, b, c];
      const ss = flip ? [shade[0], shade[2], shade[1]] : shade;
      const us = uvs ? (flip ? [uvs[0], uvs[2], uvs[1]] : uvs) : null;
      vs.forEach((v, k) => {
        pos.push(v.x, v.y, v.z);
        const phi = Math.atan2(v.z, v.x);
        uv.push(us ? us[k][0] : phi / (2 * Math.PI) * 6, us ? us[k][1] : vOf(v.y + strataTilt(phi)));
        col.push(ss[k], ss[k], ss[k]);
      });
    },
    geometry() {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      return g;
    },
    get count() { return pos.length / 9; },
  };
}

// Cincin cangkang (termasuk penyempitan ke ujung bawah)
const RINGS = (() => {
  const last = SHELL_ROWS[SHELL_ROWS.length - 1];
  const extra = [0.62, 0.34, 0.14].map((k, i) => ({
    y: last.y + (TIP.y - last.y) * ((i + 1) / 4), kind: 'tipring',
    radius: phi => shellRadius(last, phi) * k * (1 + 0.12 * Math.sin(phi * 3 + i)),
  }));
  return [
    ...SHELL_ROWS.map(r => ({ y: r.y, kind: r.kind, radius: phi => shellRadius(r, phi), shadeAt: phi => rowShade(r, phi) })),
    ...extra.map(r => ({ ...r, shadeAt: () => 0.88 })),
  ];
})();
// Pulau sedikit berat sebelah ke arah ujung bawahnya: radius membesar di sisi itu makin dalam.
// (Sumbu cincin tetap di pusat agar sampel 45°/90°/135° tepat berada di bidang potong.)
const TIP_PHI = Math.atan2(TIP.z, TIP.x);
const ringPoint = (ring, j) => {
  const phi = (j / N) * Math.PI * 2;
  const lop = shellCenter(ring.y);
  const k = Math.hypot(lop.x, lop.z) * 0.9;
  const r = ring.kind === 'rim' ? ISLAND_R : ring.radius(phi) * (1 + k * Math.cos(phi - TIP_PHI));
  // muka lapis tidak rata: sedikit naik-turun per sampel (bukan di bibir, agar garis lapisan tetap terbaca)
  const dy = ring.kind === 'face' || ring.kind === 'tipring' ? (hash(j * 13.7 + ring.y * 91) - 0.5) * 0.14 : 0;
  return new Vector3(Math.cos(phi) * r, ring.y + dy, Math.sin(phi) * r);
};

/** Cangkang batu untuk sektor sudut yang lolos `keep(midDeg)`. */
export function shellGeometry(keep) {
  const t = triBuilder();
  const tip = new Vector3(TIP.x, TIP.y, TIP.z);
  const pts = RINGS.map(r => Array.from({ length: N + 1 }, (_, j) => ringPoint(r, j % N)));
  for (let j = 0; j < N; j++) {
    const mid = ((j + 0.5) / N) * 360;
    if (!keep(mid)) continue;
    for (let i = 0; i < RINGS.length - 1; i++) {
      const a = pts[i][j], b = pts[i][j + 1], c = pts[i + 1][j], d = pts[i + 1][j + 1];
      const out = new Vector3((a.x + d.x) / 2, -0.15, (a.z + d.z) / 2);
      const p0 = (j / N) * Math.PI * 2, p1 = ((j + 1) / N) * Math.PI * 2;
      const sa = RINGS[i].shadeAt(p0), sb = RINGS[i].shadeAt(p1), sc = RINGS[i + 1].shadeAt(p0), sd = RINGS[i + 1].shadeAt(p1);
      t.tri(a, c, d, out, [sa, sc, sd]);
      t.tri(a, d, b, out, [sa, sd, sb]);
    }
    const L = RINGS.length - 1;
    t.tri(pts[L][j], tip, pts[L][j + 1], new Vector3(0, -1, 0), [0.75, 0.6, 0.75]);
  }
  return t.geometry();
}

/** Profil cangkang pada bidang potong bersudut phi: [{ r, y }] dari bibir ke bawah. */
function profileAt(phiDeg) {
  const phi = phiDeg * D2R;
  const j = Math.round((phiDeg / 360) * N) % N;
  const dir = new Vector2(Math.cos(phi), Math.sin(phi));
  return RINGS.map(r => {
    const p = ringPoint(r, j);
    return { r: Math.max(0, p.x * dir.x + p.z * dir.y), y: r.y };
  });
}

/** Dinding potongan pada sudut phi; `side` = +1 bila menghadap ke arah phi bertambah. */
export function cutFaceGeometry(phiDeg, side) {
  const phi = phiDeg * D2R;
  const cx = Math.cos(phi), cz = Math.sin(phi);
  const contour = [];
  // tepi atas: permukaan tanah dari sumbu ke bibir
  for (let k = 0; k <= 10; k++) {
    const r = (ISLAND_R * k) / 10;
    contour.push(new Vector2(r, topY(r * cx, r * cz)));
  }
  // turun mengikuti profil cangkang, lalu kembali naik sepanjang sumbu
  for (const p of profileAt(phiDeg).slice(1)) contour.push(new Vector2(p.r, p.y));
  contour.push(new Vector2(0, TIP.y + 0.2));
  const tris = ShapeUtils.triangulateShape(contour, []);
  const t = triBuilder();
  const out = new Vector3(-Math.sin(phi) * side, 0, Math.cos(phi) * side);
  const P = q => new Vector3(q.x * cx, q.y, q.x * cz);
  for (const [a, b, c] of tris) {
    const qa = contour[a], qb = contour[b], qc = contour[c];
    const tilt = strataTilt(phi); // sama dengan cangkang di sudut ini → garis lapisan menyambung
    t.tri(P(qa), P(qb), P(qc), out, [1, 1, 1], [[qa.x / 2, vOf(qa.y + tilt)], [qb.x / 2, vOf(qb.y + tilt)], [qc.x / 2, vOf(qc.y + tilt)]]);
  }
  return t.geometry();
}

/** Lapisan salju di permukaan cangkang yang menghadap ke atas (bibir lapis). */
export function snowCapGeometry(shell) {
  const p = shell.attributes.position, n = shell.attributes.normal;
  const out = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), nn = new Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    nn.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    if (nn.y < 0.35) continue;
    for (const v of [a, b, c]) out.push(v.x + nn.x * 0.006, v.y + 0.008, v.z + nn.z * 0.006);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

/** Gumpalan lumut di bibir pulau dan yang menjuntai sedikit di bawahnya. */
export function mossInstances(keep, count, seed, material) {
  const rand = mulberry32(seed);
  const geo = new IcosahedronGeometry(1, 1);
  const mesh = new InstancedMesh(geo, material, count);
  const d = new Object3D();
  const c = new Color();
  let n = 0, guard = 0;
  while (n < count && guard++ < count * 20) {
    const deg = rand() * 360;
    if (!keep(deg)) continue;
    const phi = deg * D2R;
    const drape = rand() < 0.35; // sebagian menggantung di muka tebing
    const r = drape ? ISLAND_R * (1.02 + rand() * 0.03) : ISLAND_R * (0.97 + rand() * 0.05);
    const y = drape ? RIM_Y - 0.08 - rand() * 0.16 : RIM_Y + 0.01 - rand() * 0.05;
    d.position.set(Math.cos(phi) * r, y, Math.sin(phi) * r);
    d.rotation.set(rand() * 0.5, -phi, (drape ? 1.2 : 0.2) * (rand() - 0.5));
    const s = drape ? 0.035 + rand() * 0.06 : 0.05 + rand() * 0.08;
    d.scale.set(s * (1.2 + rand() * 0.8), drape ? s * (1 + rand() * 1.4) : s * (0.35 + rand() * 0.25), s * 0.7);
    d.updateMatrix();
    mesh.setMatrixAt(n, d.matrix);
    mesh.setColorAt(n, c.setScalar(0.78 + rand() * 0.34));
    n++;
  }
  mesh.count = n;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/**
 * Bongkah batu yang menonjol dari tebing (memecah keteraturan lapisan), ditambah `spurs` taji batu
 * yang menggantung di bawah ceruk lapis — satu InstancedMesh, jadi tetap satu draw call.
 */
function boulderInstances(keep, count, seed, spurs = 0) {
  const rand = mulberry32(seed);
  const mat = new MeshStandardMaterial({ color: '#D8D0BC', emissive: '#2E2A22', roughness: 0.95, flatShading: true });
  const mesh = new InstancedMesh(new IcosahedronGeometry(1, 0), mat, count + spurs);
  const d = new Object3D();
  const c = new Color();
  let n = 0, guard = 0;
  const rows = RINGS.filter(r => r.kind === 'face');
  while (n < count && guard++ < count * 20) {
    const deg = rand() * 360;
    if (!keep(deg)) continue;
    const ring = rows[Math.floor(rand() * rows.length)];
    const j = Math.round((deg / 360) * N) % N;
    const p = ringPoint(ring, j);
    const s = 0.12 + rand() * 0.22 * (Math.hypot(p.x, p.z) / ISLAND_R + 0.3);
    d.position.copy(p).multiplyScalar(0.97).setY(p.y);
    d.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    d.scale.set(s * (1 + rand() * 0.8), s * (0.6 + rand() * 0.5), s);
    d.updateMatrix();
    mesh.setMatrixAt(n, d.matrix);
    mesh.setColorAt(n, c.set(ROCK[Math.floor(rand() * ROCK.length)]));
    n++;
  }
  // taji: memanjang ke bawah dari langit-langit ceruk, pangkalnya tertanam di batu
  const ceilings = RINGS.filter(r => r.kind === 'under' && r.y < -0.8);
  let k = 0;
  guard = 0;
  while (k < spurs && guard++ < spurs * 30) {
    const deg = rand() * 360;
    if (!keep(deg)) continue;
    const ring = ceilings[Math.floor(rand() * ceilings.length)];
    const p = ringPoint(ring, Math.round((deg / 360) * N) % N);
    const w = 0.06 + rand() * 0.08 * (Math.hypot(p.x, p.z) / ISLAND_R + 0.4);
    const len = w * (2.6 + rand() * 1.8);
    d.position.set(p.x * 0.95, p.y - len * 0.55, p.z * 0.95);
    d.rotation.set((rand() - 0.5) * 0.25, rand() * 6.28, (rand() - 0.5) * 0.25);
    d.scale.set(w, len, w * (0.8 + rand() * 0.4));
    d.updateMatrix();
    mesh.setMatrixAt(n, d.matrix);
    mesh.setColorAt(n, c.set(ROCK[Math.floor(rand() * ROCK.length)]).multiplyScalar(0.9));
    n++; k++;
  }
  mesh.count = n;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Akar & sulur yang menggantung dari bibir pulau: tabung meruncing, digabung menjadi satu mesh. */
function hangingGeometry(keep, count, seed) {
  const rand = mulberry32(seed);
  const pos = [], col = [];
  const root = new Color('#4A3A2A'), vine = new Color('#3F5A2E');
  const tmp = new Vector3(), side = new Vector3(), up = new Vector3();
  let made = 0, guard = 0;
  while (made < count && guard++ < count * 20) {
    const deg = rand() * 360;
    if (!keep(deg)) continue;
    const phi = deg * D2R;
    const dir = new Vector3(Math.cos(phi), 0, Math.sin(phi));
    const len = 0.3 + rand() * rand() * 2.2;
    const start = dir.clone().multiplyScalar(ISLAND_R * (0.99 + rand() * 0.04)).setY(RIM_Y - 0.03 - rand() * 0.1);
    const pts = [start];
    for (let k = 1; k <= 5; k++) {
      const f = k / 5;
      pts.push(start.clone().addScaledVector(dir, 0.05 * Math.sin(f * 3) + 0.04 * f).add(new Vector3((rand() - 0.5) * 0.06, -len * f, (rand() - 0.5) * 0.06)));
    }
    const curve = new CatmullRomCurve3(pts);
    const isVine = rand() < 0.4;
    const c = isVine ? vine : root;
    const r0 = isVine ? 0.008 : 0.014 + rand() * 0.01;
    const SEG = 10, SIDES = 4;
    const ring = s => {
      const p = curve.getPoint(s), tg = curve.getTangent(s);
      side.crossVectors(tg, dir).normalize();
      up.crossVectors(side, tg).normalize();
      const r = r0 * (1 - s * 0.85);
      return Array.from({ length: SIDES }, (_, k) => {
        const a = (k / SIDES) * Math.PI * 2;
        return p.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
      });
    };
    let prev = ring(0);
    for (let s = 1; s <= SEG; s++) {
      const cur = ring(s / SEG);
      for (let k = 0; k < SIDES; k++) {
        const k2 = (k + 1) % SIDES;
        for (const v of [prev[k], cur[k], cur[k2], prev[k], cur[k2], prev[k2]]) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
      }
      prev = cur;
    }
    made++;
  }
  void tmp;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// Warna lumut per bab (musim); salju menutupinya di musim dingin.
const MOSS = {
  intro: '#4E6B34', biji: '#4E6B34', tunas: '#5A7A38', tumbuh: '#5F8A3A', semi: '#7FA04A', panas: '#4F7F36',
  gugur: '#7D7B3C', dingin: '#5C6A4E', tumbang: '#45583A', rumah: '#53703A',
};

export const rockTexture = { exterior: null, interior: null };
export function bodyMaterials() {
  rockTexture.exterior ??= strataTexture(false);
  rockTexture.interior ??= strataTexture(true);
  return {
    // sisi bawah jarang kena cahaya langsung: sebagian warna strata dipancarkan agar batu tetap terbaca terang
    shell: new MeshStandardMaterial({
      map: rockTexture.exterior, emissiveMap: rockTexture.exterior, emissive: '#8F8774',
      vertexColors: true, roughness: 0.95, flatShading: true,
    }),
    cut: new MeshStandardMaterial({
      map: rockTexture.interior, emissiveMap: rockTexture.interior, emissive: '#3A3730',
      vertexColors: true, roughness: 1, flatShading: true,
    }),
    snow: new MeshStandardMaterial({ color: '#F4F7FA', roughness: 0.8, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    moss: new MeshStandardMaterial({ color: MOSS.intro, roughness: 1, flatShading: true }),
  };
}

const outsideCut = deg => !inCut(deg);

export function createIslandBody(terrain) {
  for (const name of ['Underside', 'Cutaway']) {
    const o = terrain.getObjectByName(name);
    if (o) o.visible = false;
  }
  const mats = bodyMaterials();
  const root = new Group();
  root.name = 'IslandBody';
  const shellGeo = shellGeometry(outsideCut);
  const shell = new Mesh(shellGeo, mats.shell);
  shell.name = 'StrataShell';
  shell.castShadow = shell.receiveShadow = true;
  // dinding potongan menghadap ke dalam irisan: di 45° ke arah phi bertambah, di 135° sebaliknya
  const walls = [new Mesh(cutFaceGeometry(CUT[0], 1), mats.cut), new Mesh(cutFaceGeometry(CUT[1], -1), mats.cut)];
  walls.forEach((w, i) => { w.name = `CutWall_${i}`; w.receiveShadow = true; });
  const snow = new Mesh(snowCapGeometry(shellGeo), mats.snow);
  snow.name = 'LedgeSnow';
  const moss = mossInstances(outsideCut, 520, 5, mats.moss);
  moss.name = 'RimMoss';
  const hanging = new Mesh(hangingGeometry(outsideCut, 60, 9), new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, side: DoubleSide }));
  hanging.name = 'HangingRoots';
  const boulders = boulderInstances(deg => outsideCut(deg) && !inCut(deg - 6) && !inCut(deg + 6), 70, 13, 26);
  boulders.name = 'CliffBoulders';
  root.add(shell, ...walls, snow, moss, hanging, boulders);
  terrain.add(root);

  return {
    root,
    materials: mats,
    apply(state) {
      const id = state.chapter.id;
      const snowCover = state.snowCover ?? 0;
      mats.moss.color.set(lerpHex(MOSS[id] ?? MOSS.intro, '#EEF2F6', snowCover * 0.75));
      mats.snow.opacity = snowCover;
      snow.visible = snowCover > 0.01;
    },
  };
}

export { MOSS };
