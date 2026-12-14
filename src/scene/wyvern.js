import {
  BufferGeometry, Color, DoubleSide, Euler, Float32BufferAttribute, Group, MeshStandardMaterial, MeshBasicMaterial, Mesh, BoxGeometry,
  Skeleton, SkinnedMesh, Uint16BufferAttribute, Bone, Quaternion, Vector3,
} from 'three';
import { wakeOf, restPose } from '../core/wyvernRest.js';
import { mulberry32 } from '../core/scatter.js';
import { farFog } from './lowlands.js';
import { smoothShading } from './smoothShading.js';
import { wingStroke } from './dragon.js';
import {
  sm, norm4, blend, solo, chainWeights, Mesher, V, sub, add, mul, lerp3, len, nrm, cross, tube, samplePolyline, claw, ball, sliver,
} from './skinKit.js';

// Wyvern bara: naga ketiga yang tidur di pulau tetangga lalu bisa ditunggangi. Tubuh wyvern — sayap sekaligus
// kaki depan, dua kaki belakang kuat — dengan banyak ruas (leher 16, ekor 28, jari sayap 4 sendi) supaya
// melengkung halus. Sisik arang kehitaman, cahaya bara jingga di ujung duri, celah sisik sisi, mulut, dan
// sisi bawah selaput sayap (paling terang dekat badan). Sumbu istirahat sama seperti naga: moncong +z,
// punggung +y, sayap kiri +x. Dibangun dalam satuan dunia (skala 1).

// Warna disamakan dengan anak naga (permintaan pemilik): hijau berlapis, duri magenta. Selaput sayap hijau
// zaitun senada badan (permintaan pemilik: menyatu & netral, tak bertabrakan dengan badan).
// `ember` = warna aksen (ujung duri, tepi selaput, mulut); bersinar sangat lembut.
const PALETTE = { back: '#3B5A28', flank: '#78A043', belly: '#C9C47A', ember: '#8E2F66', horn: '#E4D9BC', eye: '#F2C84A', membrane: '#4E6B33' };

/** Genome wyvern: proporsi dari seed (seed sama → wyvern sama). */
export function wyvernGenome(seed = 11) {
  const r = mulberry32(seed * 7919 + 13);
  return {
    seed,
    scale: 0.8, // sedikit lebih kecil (permintaan pemilik): bentang sayap ±11
    torso: 2.3 + r() * 0.2,
    neck: 2.0 + r() * 0.2,
    head: 0.95 + r() * 0.1,
    tail: 3.9 + r() * 0.3,
    span: 13.6 + r() * 0.6,
    bulk: 1.25,
    palette: PALETTE,
    phases: [r() * 6.3, r() * 6.3, r() * 6.3, r() * 6.3],
  };
}

/** Derau nilai 3D halus (0–1): gelombang kulit & belang warna yang alami, bukan pola berulang. */
function noise3(x, y, z) {
  const h = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = t => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const L = (a, b, t) => a + (b - a) * t;
  return L(
    L(L(h(xi, yi, zi), h(xi + 1, yi, zi), u), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}
/** Benjolan lembut di sekitar x0 (lebar s). */
const bump = (x, x0, s) => Math.exp(-(((x - x0) / s) ** 2));

export const NECK = 16, TAIL = 28, FINGERS = 3, FINGER_JOINTS = 4;

/** Penumpuk segitiga + atribut `glow` (0–1, kuat cahaya bara). Warna boleh membawa `.glow`. */
class GlowMesher extends Mesher {
  constructor() { super(); this.glow = []; }
  tri(a, b, c, color) {
    super.tri(a, b, c, color);
    const gl = color.glow ?? 0;
    this.glow.push(gl, gl, gl);
  }
}
/** Warna yang membawa kuat bara; tetap terbawa saat digandakan (claw/jitter memakai clone). */
class GlowColor extends Color {
  clone() { const c = super.clone(); c.glow = this.glow; return c; }
}
const lit = (c, glow) => { const k = new GlowColor(c.r, c.g, c.b); k.glow = glow; return k; };

export function buildWyvern(g) {
  const rand = mulberry32(g.seed * 31 + 7);
  const pal = Object.fromEntries(Object.entries(g.palette).map(([k, v]) => [k, new Color(v)]));
  /** Duri & cakar membulat (7 sisi), bukan limas segi empat. */
  const clawR = (...args) => claw(...args, 7);
  const jitter = (base, amt = 0.025) => base.clone().multiplyScalar(1 + (rand() - 0.5) * 2 * amt);

  // ---- kerangka
  const bones = [];
  const world = new Map();
  const bone = (name, parent, p) => {
    const b = new Bone();
    b.name = name;
    const pp = parent ? world.get(parent) : [0, 0, 0];
    b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
    if (parent) parent.add(b);
    world.set(b, p);
    bones.push(b);
    return b;
  };
  const idx = b => bones.indexOf(b);

  const T = g.torso, zHip = -T / 2, zChest = T / 2 + 0.3, zHead = zChest + g.neck, zNose = zHead + g.head;
  const zTail = zHip - g.tail;
  const root = bone('root', null, [0, 0, 0]);
  const spine1 = bone('spine1', root, [0, 0, T / 4]);
  const spine2 = bone('spine2', spine1, [0, 0, T / 2]);
  const neck = [];
  let parent = spine2;
  for (let k = 0; k < NECK; k++) {
    parent = bone(`neck${k}`, parent, [0, 0, zChest + (k / NECK) * g.neck]);
    neck.push(parent);
  }
  const head = bone('head', parent, [0, 0, zHead]);
  const jaw = bone('jaw', head, [0, -0.05, zHead + 0.14]);
  const lumbar = bone('lumbar', root, [0, 0, -T / 4]);
  const pelvis = bone('pelvis', lumbar, [0, 0, zHip]);
  const tail = [];
  parent = pelvis;
  for (let k = 0; k < TAIL; k++) {
    const f = 1 - Math.pow(1 - k / TAIL, 1.3); // ruas makin pendek ke ujung
    parent = bone(`tail${k}`, parent, [0, 0, zHip - 0.2 - f * (g.tail - 0.2)]);
    tail.push(parent);
  }

  const axial = [];
  axial.push({ bone: idx(root), a: -T / 4, b: T / 4 });
  axial.push({ bone: idx(spine1), a: T / 4, b: T / 2 });
  axial.push({ bone: idx(spine2), a: T / 2, b: zChest });
  neck.forEach((nb, k) => axial.push({ bone: idx(nb), a: zChest + (k / NECK) * g.neck, b: zChest + ((k + 1) / NECK) * g.neck }));
  axial.push({ bone: idx(head), a: zHead, b: Infinity });
  axial.push({ bone: idx(lumbar), a: zHip, b: -T / 4 });
  const tz = tail.map(b => world.get(b)[2]);
  axial.push({ bone: idx(pelvis), a: tz[0], b: zHip });
  tail.forEach((tb, k) => axial.push({ bone: idx(tb), a: k + 1 < TAIL ? tz[k + 1] : -Infinity, b: tz[k] }));
  const axialW = z => chainWeights(axial, z, 0.16);

  // ---- penampang badan: [z, setengah lebar, setengah tinggi, pusat y] — dada dalam, pinggang ramping
  const B = g.bulk;
  const keys = [
    [zTail, 0.015, 0.015, 0.02],
    [zHip - g.tail * 0.85, 0.07, 0.07, 0.02],
    [zHip - g.tail * 0.6, 0.14, 0.15, 0.02],
    [zHip - g.tail * 0.3, 0.25, 0.27, 0.02],
    [zHip - 0.2, 0.42, 0.46, 0.03],
    [zHip + 0.2, 0.56 * B, 0.58 * B, 0.04], // pinggul kuat
    [-0.2, 0.46 * B, 0.56 * B, -0.04], // pinggang
    [T / 2 - 0.35, 0.62 * B, 0.74 * B, -0.08], // dada dalam (otot terbang)
    [T / 2 + 0.15, 0.52 * B, 0.58 * B, 0.03], // bahu
    [zChest + 0.1, 0.34, 0.38, 0.06],
    [zChest + g.neck * 0.5, 0.25, 0.28, 0.05],
    [zHead - 0.08, 0.23, 0.25, 0.06],
    [zHead + 0.2, 0.3, 0.27, 0.08], // tengkorak
    [zHead + 0.45, 0.24, 0.22, 0.09], // alis
    [zHead + g.head * 0.75, 0.15, 0.12, 0.04], // moncong panjang
    [zNose, 0.06, 0.05, 0.01],
  ];
  const profile = z => {
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1][0] < z) k++;
    const [z0, w0, h0, y0] = keys[k], [z1, w1, h1, y1] = keys[k + 1];
    const u = sm((z - z0) / (z1 - z0));
    return [w0 + (w1 - w0) * u, h0 + (h1 - h0) * u, y0 + (y1 - y0) * u];
  };

  // ruas: alur melingkar di ekor (sisik cincin) & lempeng melintang di bawah leher-perut, seperti naga sungguhan
  const RING = 0.22;
  const groove = (z, up) => {
    const g0 = Math.abs(Math.cos((Math.PI * z) / RING)) ** 8;
    if (z < zHip - 0.15) return g0 * (1 - sm((up - 0.55) / 0.3)); // ekor: sekeliling kecuali punggung (tempat sirip)
    if (z < zHead - 0.1) return g0 * sm((-up - 0.2) / 0.35); // perut & leher: hanya sisi bawah
    return 0;
  };

  const hide = new GlowMesher();
  const membrane = new GlowMesher();

  // kulit: arang di punggung → tembaga di sisi → jingga redup di perut; sisik berselang, celah sisik sisi berbara
  const skin = (z, th, scales = true) => {
    const up = Math.sin(th);
    const c = new Color();
    if (up > 0) c.copy(pal.flank).lerp(pal.back, sm(up * 1.6));
    else c.copy(pal.flank).lerp(pal.belly, sm(-up * 1.4));
    let glow = 0;
    if (scales) {
      const cell = (Math.floor(z / 0.13) + Math.floor((th + 7) / 0.36)) & 1;
      c.multiplyScalar(cell ? 0.975 : 1.025); // sisik samar; bentuk dibaca dari lekuk, bukan tambalan warna
      // celah sisik: pita tipis di sisi badan yang memancarkan bara dari dalam
      const seam = Math.floor(z / 0.1) % 6 === 0 && up > -0.45 && up < 0.35 && z > zTail * 0.8 && z < zChest + 0.3;
      if (seam) c.multiplyScalar(0.92); // celah sisik: garis sedikit lebih gelap
      if (groove(z, up) > 0.5) c.multiplyScalar(0.8); // celah antar-ruas
    }
    if (up > 0.92) c.multiplyScalar(0.85); // garis punggung
    // belang lembut: dua skala derau, gelap-terang ±10% — kulit hidup, bukan cat rata
    const mott = noise3(z * 2.2, Math.cos(th) * 1.6, Math.sin(th) * 1.6) * 0.65 + noise3(z * 7, Math.cos(th) * 4, Math.sin(th) * 4) * 0.35;
    c.multiplyScalar(0.9 + 0.2 * mott);
    return lit(jitter(c), glow);
  };

  // ---- badan: satu kulit dari ujung ekor sampai moncong
  const SIDES = 28;
  const zs = [];
  for (let z = zTail; z < zNose; z += z < zHip ? 0.04 : 0.055) zs.push(z);
  zs.push(zNose);
  tube(hide, zs.length, SIDES, [0, 1, 0],
    i => {
      const z = zs[i];
      const [w, h, yc] = profile(z);
      return {
        c: [0, yc, z], t: [0, 0, 1], rw: w, rh: h,
        shape: (x, y, th) => {
          const up = Math.sin(th);
          if (up > 0) y += h * 0.12 * Math.pow(up, 8); else y *= 0.9;
          const shoulder = Math.exp(-(((z - (T / 2)) / 0.4) ** 2)), haunch = Math.exp(-(((z - (zHip + 0.15)) / 0.45) ** 2));
          if (up > 0.15 && up < 0.95) x *= 1 + 0.12 * (shoulder + haunch);
          const k = 1 - 0.11 * groove(z, up);
          // kulit bergelombang halus (otot & lipatan), lebih kecil di kepala
          const cx = Math.cos(th), sy = Math.sin(th);
          const und = (noise3(z * 3.2, cx * 1.8, sy * 1.8) - 0.5) * 0.06 + (noise3(z * 11, cx * 5, sy * 5) - 0.5) * 0.022;
          let m = k * (1 + und * (z > zHead ? 0.35 : 1));
          if (z > zHead - 0.15) {
            // kepala: tulang pipi melebar, alis menonjol di atas mata, moncong pipih, cuping hidung
            const zz = z - zHead;
            x *= 1 + 0.14 * bump(zz, 0.28, 0.14) * bump(up, 0, 0.45);
            const brow = bump(zz, 0.44, 0.1) * bump(Math.abs(cx), 0.55, 0.22) * (up > 0 ? 1 : 0);
            y += h * 0.32 * brow;
            if (zz > 0.55 && up > 0) y *= 1 - 0.18 * sm((zz - 0.55) / 0.3);
            const nostril = bump(z, zNose - 0.14, 0.05) * bump(Math.abs(cx), 0.42, 0.18) * (up > 0 ? 1 : 0);
            y += h * 0.35 * nostril;
            // garis rahang: sedikit menyudut di bawah
            if (up < -0.2) x *= 1 + 0.06 * bump(zz, 0.35, 0.25);
          }
          return [x * m, y * m];
        },
      };
    },
    (i, p) => axialW(p[2]),
    (i, th) => skin(zs[Math.min(zs.length - 1, Math.floor(i))], th),
  );

  // ---- rahang bawah & mulut berbara
  const jw = [0, -0.07, zHead + 0.14], chin = [0, -0.16, zNose - 0.05];
  {
    const N = 16;
    tube(hide, N, 14, [0, 1, 0],
      i => {
        const u = i / (N - 1);
        return { c: lerp3(jw, chin, u), t: nrm(sub(chin, jw)), rw: 0.22 * (1 - u) + 0.05 * u, rh: 0.09 * (1 - u) + 0.03 * u };
      },
      i => (i < 1 ? blend(solo(idx(head)), solo(idx(jaw)), 0.6) : solo(idx(jaw))),
      (i, th) => skin(zHead, th - 0.3, false),
    );
    // langit-langit & lidah: tampak menyala saat mulut terbuka
    const inner = lit(pal.ember.clone().multiplyScalar(0.55), 1);
    const m0 = [0, -0.02, zHead + 0.2], m1 = [0, -0.08, zNose - 0.15];
    tube(hide, 10, 10, [0, 1, 0],
      i => ({ c: lerp3(m0, m1, i / 9), t: nrm(sub(m1, m0)), rw: 0.13 * (1 - i / 10), rh: 0.035 }),
      i => blend(solo(idx(head)), solo(idx(jaw)), 0.5),
      () => inner,
    );
  }

  // ---- kaki belakang: paha kuat, betis, telapak, jari bercakar
  const legs = [];
  const R = [[0.46, 0.52], [0.34, 0.38], [0.17, 0.18], [0.12, 0.12], [0.14, 0.07]];
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const J = [[s * 0.36, 0.05, zHip + 0.1], [s * 0.78, -0.36, zHip + 0.05], [s * 0.88, -1.02, zHip + 0.58], [s * 0.86, -1.66, zHip - 0.05], [s * 0.86, -1.9, zHip + 0.28]];
    const hip = bone(`leg${side}_hip`, pelvis, J[0]);
    const knee = bone(`leg${side}_knee`, hip, J[1]);
    const ankle = bone(`leg${side}_ankle`, knee, J[2]);
    const foot = bone(`leg${side}_foot`, ankle, J[3]);
    const toe = bone(`leg${side}_toe`, foot, J[4]);
    legs.push({ side: s, hip, knee, ankle, foot, toe });
    const { samples, arcs } = samplePolyline(J, 9);
    const spans = [
      { bone: idx(pelvis), a: -Infinity, b: arcs[0] + 0.14 },
      { bone: idx(hip), a: arcs[0] + 0.14, b: arcs[1] },
      { bone: idx(knee), a: arcs[1], b: arcs[2] },
      { bone: idx(ankle), a: arcs[2], b: arcs[3] },
      { bone: idx(foot), a: arcs[3], b: arcs[4] },
      { bone: idx(toe), a: arcs[4], b: Infinity },
    ];
    tube(hide, samples.length, 16, [0, 0, 1],
      i => {
        const { c, t, seg, u } = samples[i];
        const r0 = R[seg], r1 = R[Math.min(R.length - 1, seg + 1)];
        // paha & betis berotot (perut otot di tengah ruas), lutut & tumit menonjol
        const k = 1 + (seg === 0 ? 0.16 : seg === 1 ? 0.1 : 0) * Math.sin(Math.PI * u) + 0.12 * bump(samples[i].arc, arcs[2], 0.1) + 0.1 * bump(samples[i].arc, arcs[1], 0.12);
        return { c, t, rw: (r0[0] + (r1[0] - r0[0]) * u) * k, rh: (r0[1] + (r1[1] - r0[1]) * u) * k };
      },
      i => chainWeights(spans, samples[i].arc, 0.14),
      (i, th) => skin(zHip, s * (Math.PI / 2 - th)),
      { capStart: false },
    );
    const base = J[4];
    for (const [dx, l] of [[-0.14, 0.36], [0, 0.42], [0.14, 0.36], [0, -0.26]]) {
      const a = [base[0] + dx * s, base[1] - 0.02, base[2] + (l > 0 ? 0.02 : -0.04)];
      const b = add(a, [dx * s * 0.6, -0.04, l]);
      const w = solo(idx(toe));
      tube(hide, 5, 8, [0, 1, 0],
        i => ({ c: lerp3(a, b, i / 4), t: nrm(sub(b, a)), rw: 0.06 * (1 - i / 6), rh: 0.05 * (1 - i / 6) }),
        () => w, (i, th) => skin(zHip, th, false), { capStart: false, capEnd: false });
      clawR(hide, b, add(b, [0, -0.1, Math.sign(l) * 0.12]), 0.05, w, pal.horn);
    }
  }

  // ---- sayap = kaki depan: bahu → siku → pergelangan (bertumpu di tanah saat diam), ibu jari bercakar,
  // 3 jari panjang masing-masing 4 sendi, selaput sampai ke pangkal paha
  const S = g.span / 14;
  const wings = [];
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const sh = [s * 0.45, 0.45, T / 2];
    const el = [s * (0.45 + 1.5 * S), 0.62, T / 2 - 0.8];
    const wr = [s * (0.45 + 3.5 * S), 0.74, T / 2 - 0.05];
    const shoulder = bone(`wing${side}_shoulder`, spine2, sh);
    const elbow = bone(`wing${side}_elbow`, shoulder, el);
    const wrist = bone(`wing${side}_wrist`, elbow, wr);
    const thumb = bone(`wing${side}_thumb`, wrist, wr);
    const tips = [[3.5, 0.1, -0.9], [2.6, -0.15, -2.7], [1.1, -0.3, -3.4]];
    const fingers = tips.map((tp, f) => {
      const tip = add(wr, [s * tp[0] * S, tp[1], tp[2] * S]);
      const back = nrm(cross([0, 1, 0], sub(tip, wr)));
      const pt = u => add(lerp3(wr, tip, u), mul(back, -s * 0.24 * S * Math.sin(Math.PI * u)));
      const fr = [0, 0.3, 0.55, 0.78];
      const joints = fr.map(pt);
      const fb = [];
      for (let k = 0; k < FINGER_JOINTS; k++) {
        const b = bone(`wing${side}_finger${f + 1}_${k}`, k ? fb[k - 1] : wrist, joints[k]);
        fb.push(b);
      }
      const spans = fb.map((b, k) => ({ bone: idx(b), a: k ? fr[k] : -Infinity, b: k + 1 < FINGER_JOINTS ? fr[k + 1] : Infinity }));
      return { pt, bones: fb, w: u => chainWeights(spans, u, 0.1), tip };
    });
    wings.push({ s, shoulder, elbow, wrist, thumb, fingers: fingers.map(f => f.bones), paths: fingers });

    const arm = samplePolyline([sh, el, wr], 12);
    const armSpans = [
      { bone: idx(spine2), a: -Infinity, b: 0.18 },
      { bone: idx(shoulder), a: 0.18, b: arm.arcs[1] },
      { bone: idx(elbow), a: arm.arcs[1], b: arm.arcs[2] },
      { bone: idx(wrist), a: arm.arcs[2], b: Infinity },
    ];
    const armW = x => chainWeights(armSpans, x, 0.2);
    tube(hide, arm.samples.length, 14, [0, 0, 1],
      i => {
        const { c, t, arc } = arm.samples[i];
        const u = arc / arm.total;
        // lengan atas berotot, siku & pergelangan menonjol, lengan bawah ramping
        const A = arm.arcs;
        const k = 1 + 0.22 * bump(arc, A[1] * 0.45, A[1] * 0.3) + 0.3 * bump(arc, A[1], 0.14)
          + 0.12 * bump(arc, A[1] + (A[2] - A[1]) * 0.25, 0.3) + 0.35 * bump(arc, A[2], 0.12);
        return { c, t, rw: (0.27 - 0.15 * u) * k, rh: (0.22 - 0.11 * u) * k };
      },
      i => armW(arm.samples[i].arc),
      (i, th) => skin(T / 2, th, false),
      { capStart: false },
    );
    // tulang jari menonjol di sisi atas selaput, ujung berbara
    fingers.forEach((fg, f) => {
      const N = 22;
      tube(hide, N, 9, [0, 1, 0],
        i => {
          const u = i / (N - 1);
          const c = add(fg.pt(u), [0, 0.02, 0]), t = nrm(sub(fg.pt(Math.min(1, u + 0.05)), fg.pt(Math.max(0, u - 0.05))));
          const knuckle = 1 + 0.45 * (bump(u, 0.3, 0.035) + bump(u, 0.55, 0.03) + bump(u, 0.78, 0.028));
          const r = ((f === 0 ? 0.1 : 0.075) * (1 - u) + 0.022 * u) * knuckle;
          return { c, t, rw: r, rh: r * 0.85 };
        },
        i => fg.w(i / (N - 1)),
        (i, th) => {
          const u = i / (N - 1);
          const c = pal.back.clone().lerp(pal.flank, 0.35 + 0.25 * Math.sin(th));
          return u > 0.9 ? lit(c.lerp(pal.ember, 0.6), 0.9) : lit(jitter(c), 0);
        },
        { capStart: false },
      );
      clawR(hide, fg.tip, add(fg.tip, mul(nrm(sub(fg.tip, wr)), 0.22)), 0.035, fg.w(1), lit(pal.ember.clone().multiplyScalar(0.8), 1));
    });
    clawR(hide, wr, add(wr, [s * 0.2, -0.12, 0.45]), 0.08, solo(idx(thumb)), pal.horn);

    // ---- selaput: urat halus, tepi belakang bergerigi; bara paling kuat dekat badan (sisi bawah lebih terang lewat shader)
    const memColor = (u, v, edge, near) => {
      const c = pal.membrane.clone();
      if (Math.abs(((v * 4 + 0.5) % 1) - 0.5) < 0.05) c.multiplyScalar(0.86); // urat
      c.multiplyScalar(0.94 + 0.06 * Math.cos(Math.PI * v * 10) + 0.08 * (noise3(u * 6, v * 5, 3.1) - 0.5)); // lipatan & belang
      if (edge) c.lerp(pal.back, 0.35); // tepi sedikit lebih gelap
      const glow = 0;
      c.lerp(pal.flank, 0.3 * (1 - near) ** 2); // dekat badan menyatu dengan warna sisi badan
      return lit(jitter(c, 0.02), glow);
    };
    const panel = (A, Bp, wA, wB, U, VN, scallop, sag, nearAt) => {
      const grid = [];
      for (let i = 0; i <= U; i++) {
        const row = [];
        for (let j = 0; j <= VN; j++) {
          const v = j / VN;
          const u = Math.max(0.03, i / U) * (1 - scallop * Math.sin(Math.PI * v) * (i / U) ** 3);
          // lipatan selaput menjalar dari pergelangan ke tepi (makin dalam ke luar), tetap nol di tulang jari
          const fold = 0.035 * S * Math.sin(Math.PI * v * 5) * Math.sin(Math.PI * v) * Math.min(1, u * 1.4);
          const p = add(lerp3(A(u), Bp(u), v), [0, -sag * Math.sin(Math.PI * v) * Math.sin(Math.PI * Math.min(1, u)) + fold, 0]);
          row.push(V(p, blend(wA(u, p), wB(u, p), v)));
        }
        grid.push(row);
      }
      for (let i = 0; i < U; i++) {
        for (let j = 0; j < VN; j++) {
          const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
          const col = memColor(i / U, (j + 0.5) / VN, i === U - 1, nearAt((i + 0.5) / U, (j + 0.5) / VN));
          if (s > 0) { membrane.tri(a, c, b, col); membrane.tri(a, d, c, col); } else { membrane.tri(a, b, c, col); membrane.tri(a, c, d, col); }
        }
      }
    };
    for (let f = 0; f < FINGERS - 1; f++) {
      const A = fingers[f], Bf = fingers[f + 1];
      panel(A.pt, Bf.pt, u => A.w(u), u => Bf.w(u), 22, 11, 0.2, 0.14 * S, u => Math.min(1, 0.35 + u));
    }
    // dari jari terakhir & lengan ke sisi badan sampai pangkal paha
    const hipA = [s * 0.5, 0.15, zHip - 0.05];
    const f3 = fingers[FINGERS - 1];
    const armPt = u => {
      const x = u * arm.total;
      const k = x < arm.arcs[1] ? 0 : 1;
      const pts = [sh, el, wr];
      return lerp3(pts[k], pts[k + 1], (x - arm.arcs[k]) / (arm.arcs[k + 1] - arm.arcs[k]));
    };
    const armFromWrist = u => armPt(1 - u);
    const trail = u => lerp3(lerp3(f3.tip, hipA, u), armFromWrist(u), 0.22 * Math.sin(Math.PI * u));
    panel(armFromWrist, trail,
      u => armW((1 - u) * arm.total),
      u => blend(f3.w(1), axialW(hipA[2]), sm(u * 1.3)),
      26, 13, 0.08, 0.2 * S, (u, v) => Math.min(1, (1 - u) * 0.9 + 0.1 * v));
    const chord = u => add(lerp3(sh, wr, u), [0, 0, 0.14]);
    panel(u => armPt(u), chord, u => armW(u * arm.total), u => armW(u * arm.total), 14, 3, 0, 0.02, u => u);
  }

  // ---- kepala: mata menyala, tanduk menyapu ke belakang, duri pipi & alis
  const wh = solo(idx(head));
  const eyes = [];
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const ez = zHead + 0.4;
    const [w, , yc] = profile(ez);
    const c = [s * (w - 0.03), yc + 0.1, ez];
    const eb = bone(`eye${side}`, head, c);
    eyes.push(eb);
    ball(hide, c, 0.07, solo(idx(eb)), lit(pal.eye, 0.8));
    sliver(hide, [c[0] + s * 0.066, c[1], c[2] + 0.015], [0, 0.06, 0], [0, 0, 0.014], [s * 0.01, 0, 0], solo(idx(eb)), new Color('#140C08'));
  }
  const spikeCol = k => jitter(pal.back.clone().lerp(pal.ember, 0.35 + 0.15 * (k % 2)), 0.08);
  /** Duri dua bagian: pangkal gelap, ujung berbara. */
  const spike = (base, tip, r, w, k = 0, glowTip = true) => {
    const mid = lerp3(base, tip, 0.6);
    clawR(hide, base, mid, r, w, spikeCol(k));
    clawR(hide, mid, tip, r * 0.55, w, glowTip ? lit(pal.ember.clone().multiplyScalar(0.9), 1) : spikeCol(k + 1));
  };
  const feats = { horns: 0, cheek: 0, brow: 0, firstSpine: 0, lastSpine: 0 };
  for (const s of [1, -1]) {
    for (const [z0, up, L, r] of [[zHead + 0.18, 0.85, 1.25, 0.1], [zHead + 0.05, 0.45, 0.75, 0.07]]) {
      const [w, h, yc] = profile(z0);
      const base = [s * w * 0.6, yc + h * up, z0];
      const pts = [base, add(base, [s * 0.1 * L, 0.18 * L, -0.35 * L]), add(base, [s * 0.18 * L, 0.2 * L, -0.8 * L]), add(base, [s * 0.2 * L, 0.06 * L, -1.1 * L])];
      const { samples, total } = samplePolyline(pts, 6);
      tube(hide, samples.length, 9, [0, 1, 0],
        i => { const u = samples[i].arc / total; const rr = r * (1 - u) + 0.006; return { c: samples[i].c, t: samples[i].t, rw: rr, rh: rr }; },
        () => wh,
        i => jitter(pal.back.clone().lerp(pal.horn, 0.15 + 0.75 * (i / samples.length) ** 1.5)),
        { capStart: false },
      );
      feats.horns++;
    }
    for (let k = 0; k < 7; k++) {
      const z = zHead + 0.66 - k * 0.12;
      const [w, h, yc] = profile(z);
      const base = [s * w * 0.92, yc - h * 0.4, z];
      spike(base, add(base, mul(nrm([s * 0.75, -0.15, -1]), 0.16 + 0.04 * k)), 0.045, z > zHead + 0.2 ? solo(idx(jaw)) : wh, k, k > 2);
      feats.cheek++;
    }
    // mahkota: kipas duri menyapu ke belakang di sekeliling tengkorak, di antara dua tanduk
    for (let k = 0; k < 4; k++) {
      const a = 0.35 + k * 0.38; // dari atas ke samping
      const z0 = zHead + 0.02 - k * 0.03;
      const [w, h, yc] = profile(z0);
      const base = [s * w * 0.85 * Math.sin(a), yc + h * 0.9 * Math.cos(a), z0];
      const L = 0.5 - k * 0.07;
      spike(base, add(base, [s * Math.sin(a) * L * 0.45, Math.cos(a) * L * 0.35, -L]), 0.05, wh, k, false);
      feats.crown = (feats.crown ?? 0) + 1;
    }
    for (let k = 0; k < 3; k++) {
      const z = zHead + 0.5 - k * 0.1;
      const [w, h, yc] = profile(z);
      const base = [s * (w - 0.06), yc + h * 0.9, z];
      clawR(hide, base, add(base, mul(nrm([s * 0.4, 0.5, -0.8]), 0.12 + 0.04 * k)), 0.04, wh, spikeCol(k));
      feats.brow++;
    }
    // gigi
    for (let k = 0; k < 7; k++) {
      const z = zHead + 0.4 + k * (g.head - 0.5) / 7;
      const [ww, hh, yy] = profile(z);
      const p = [s * ww * 0.8, yy - hh * 0.7, z];
      clawR(hide, p, add(p, [0, -0.07, 0.01]), 0.018, wh, new Color('#EDE3CF'));
    }
  }

  // ---- jengger: satu baris sirip pipih bersudut dari pangkal leher sampai ujung ekor — pangkal lebar,
  // ujung runcing melengkung ke belakang (seperti sirip hiu), terbesar di bahu & pinggul, mengecil ke ekor.
  // Ditambah duri kecil berpasangan di kedua sisi ekor bagian belakang.
  /** Muka segitiga dengan normal searah `out` (bahan tidak dua sisi, jadi urutan titik penting). */
  const face = (a, b, c, out, col) => {
    const n = cross(sub(b.p, a.p), sub(c.p, a.p));
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) hide.tri(a, c, b, col); else hide.tri(a, b, c, col);
  };
  const blade = (z, H, L, k) => {
    const [, h, yc] = profile(z);
    const y0 = yc + h * 1.02, t = Math.min(0.06, L * 0.2);
    const wz = axialW(z), wt = axialW(z - L * 0.5 - H * 0.6);
    const ring = (u, sc, dz) => {
      const yy = y0 + H * u, zz = z - (H * 0.62 + L * 0.2) * u ** 1.6 + dz;
      return [[0, yy, zz + L * 0.5 * sc], [t * sc, yy, zz], [0, yy, zz - L * 0.5 * sc], [-t * sc, yy, zz]];
    };
    const lo = ring(0, 1, 0), mid = ring(0.55, 0.5, -0.02 * H);
    const tip = [0, y0 + H, z - H * 0.62 - L * 0.2];
    const W = (p, u) => V(p, blend(wz, wt, u));
    const base = jitter(pal.back.clone().lerp(pal.ember, 0.3 + 0.12 * (k % 2)), 0.06);
    const glowC = lit(pal.ember.clone().multiplyScalar(0.92), 1);
    for (let j = 0; j < 4; j++) {
      const a = lo[j], b = lo[(j + 1) % 4], c = mid[(j + 1) % 4], d = mid[j];
      const out = nrm(sub(add(a, c), [0, 2 * y0 + H * 0.55, 2 * z]));
      face(W(a, 0), W(b, 0), W(c, 0.55), out, base);
      face(W(a, 0), W(c, 0.55), W(d, 0.55), out, base);
      face(W(d, 0.55), W(c, 0.55), W(tip, 1), nrm(sub(add(d, c), [0, 2 * y0 + 1.4 * H, 2 * z])), glowC);
    }
  };
  const spines = { rows: 1, count: 0 };
  const zA = zChest + g.neck * 0.12, zB = zTail + 0.3;
  const NS = 44;
  for (let k = 0; k < NS; k++) {
    const f = k / (NS - 1);
    const z = zA + (zB - zA) * f;
    const bump = 1 + 0.3 * Math.exp(-(((z - T / 2) / 0.9) ** 2)) + 0.25 * Math.exp(-(((z - zHip) / 1) ** 2));
    const H = (0.4 - 0.27 * f) * bump * (0.9 + 0.1 * (k % 2));
    const L = (zA - zB) / NS * 1.15;
    if (k === 0) feats.firstSpine = H;
    if (k === NS - 1) feats.lastSpine = H;
    blade(z, H, L, k);
    spines.count++;
  }
  for (let k = 0; k < 12; k++) {
    const z = zHip - g.tail * (0.45 + k * 0.04);
    const [w, h, yc] = profile(z);
    const wz = axialW(z);
    for (const s of [1, -1]) {
      const base = [s * w * 0.9, yc + h * 0.1, z];
      spike(base, add(base, [s * (0.1 + 0.08 * (1 - k / 12)), 0.02, -0.12]), 0.025, wz, k);
    }
  }
  // lempeng sisik besar di bahu & pinggul
  for (const zc of [T / 2 - 0.1, T / 2 + 0.25, zHip + 0.05, zHip + 0.4]) {
    const [w, h, yc] = profile(zc);
    for (const s of [1, -1]) {
      const wz = axialW(zc);
      const c = [s * w * 0.55, yc + h * 0.82, zc];
      const F = V(add(c, [0, 0, 0.22]), wz), Bk = V(add(c, [0, 0, -0.22]), wz), O = V(add(c, [s * 0.2, -0.08, 0]), wz), Tp = V(add(c, [0, 0.07, 0]), wz);
      const col = jitter(pal.back.clone().lerp(pal.flank, 0.2));
      if (s > 0) { hide.tri(F, O, Tp, col); hide.tri(O, Bk, Tp, col); } else { hide.tri(F, Tp, O, col); hide.tri(O, Tp, Bk, col); }
    }
  }
  {
    const tipZ = zTail + 0.05;
    const w = solo(idx(tail[TAIL - 1]));
    for (let k = 0; k < 7; k++) {
      const a = -1.1 + (k / 6) * 2.2;
      const base = [0, 0.02, tipZ + 0.25 + Math.abs(a) * 0.08];
      spike(base, add(base, [Math.sin(a) * 0.42, 0.06, -Math.cos(a) * 0.32 - 0.1]), 0.035, w, k);
    }
  }

  return { bones, hide, membrane, profile, root, spine1, spine2, neck, head, jaw, eyes, lumbar, pelvis, tail, legs, wings, spines, feats, zHead, zHip, T, rest: world };
}

/** Bahan dengan cahaya bara per titik: emisif dikali atribut `glow`; selaput: sisi bawah lebih terang; salju di bidang yang menghadap ke atas. */
function emberMaterial(opts, { underside = 1, snow = { value: 0 } } = {}) {
  const mat = farFog(new MeshStandardMaterial({ vertexColors: true, flatShading: false, metalness: 0, fog: true, emissive: new Color(PALETTE.ember), emissiveIntensity: 0.3, ...opts }), 0.26, 0.72, 0.12);
  const fog = mat.onBeforeCompile;
  mat.onBeforeCompile = shader => {
    fog(shader);
    shader.uniforms.uSnow = snow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvUp = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;\nvarying float vUp;\nuniform float uSnow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.87, 0.9), uSnow * smoothstep(0.15, 0.7, vUp));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGlow * (gl_FrontFacing ? ${(1 / underside).toFixed(3)} : 1.0);`);
  };
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => `${key}ember${underside}`;
  return mat;
}

// ---- pose istirahat: titik tujuan sendi (kerangka wyvern, sisi kiri; kanan dicerminkan x).
// Rotasi tulang dihitung sekali dari titik-titik ini ("bidik"), lalu dibaur antara berbaring & berdiri.
export const REST = {
  stand: 1.92, lie: 0.88, // tinggi badan di atas tempat hinggap
  // sayap terlipat: siku di atas sisi badan, pergelangan bertumpu di tanah di samping dada,
  // jari-jari terlipat ke belakang-atas menyusuri sisi badan
  // jari menyusur miring ke belakang-atas lalu rebah di punggung → selaput menyelimuti sisi badan seperti jubah
  // siku rendah di atas bahu, pergelangan bertumpu di tanah samping dada, jari menyusur naik-mundur ke punggung
  wingLie: { elbow: [0.62, 0.95, 0.25], wrist: [1.0, -0.42, 1.55], fingers: [[-0.22, 0.42, -0.88], [-0.14, 0.34, -0.93], [-0.06, 0.26, -0.96]] },
  wingStand: { elbow: [1.0, 0.95, 0.75], wrist: [1.3, -1.82, 2.05], fingers: [[-0.1, 0.62, -1], [-0.03, 0.48, -1], [0.05, 0.32, -1]] },
  // kaki belakang terlipat di bawah badan saat berbaring
  legLie: (zHip) => [[0.95, -0.45, zHip + 0.6], [1.0, -0.8, zHip - 0.2], [1.0, -0.74, zHip + 0.42], [1.0, -0.7, zHip + 0.78]], // cakar di atas tanah, tidak menembus
};

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/**
 * Meringkuk saat tidur (seperti kucing/naga tidur): dada & pinggul menekuk ke sisi +x, leher melingkar
 * ke belakang sehingga kepala rebah di samping dada, ekor melingkari badan ke arah yang sama. Total
 * putaran (radian) dibagi ke ruas-ruasnya; angguk tiap ruas dicari sekali supaya rebah di tanah.
 */
export const CURL = { chest: 0.12, hips: -0.55, neck: 2.5, tail: -3.7, headYaw: 0.4, headRoll: 0.32 };

// ---- pose terbang
export const FLY = {
  // kaki terlipat ke belakang, rapat di bawah pangkal ekor
  legTuck: (zHip) => [[0.7, -0.45, zHip - 0.55], [0.72, -0.5, zHip - 1.35], [0.74, -0.45, zHip - 1.8], [0.75, -0.4, zHip - 2.1]],
};

/**
 * Wyvern di adegan: tidur di pulau tetangga sepanjang cerita, bangun di bab terakhir.
 * `perch`: titik dunia tempat ia berbaring; `facing`: arah moncong (radian, sumbu y).
 */
export function createWyvern(parent, { genome: given, perch = null, facing = 2.3, reducedMotion = false } = {}) {
  const genome = given ?? wyvernGenome();
  const d = buildWyvern(genome);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([...d.hide.pos, ...d.membrane.pos], 3));
  geo.setAttribute('color', new Float32BufferAttribute([...d.hide.col, ...d.membrane.col], 3));
  geo.setAttribute('glow', new Float32BufferAttribute([...d.hide.glow, ...d.membrane.glow], 1));
  geo.setAttribute('skinIndex', new Uint16BufferAttribute([...d.hide.si, ...d.membrane.si], 4));
  geo.setAttribute('skinWeight', new Float32BufferAttribute([...d.hide.sw, ...d.membrane.sw], 4));
  geo.addGroup(0, d.hide.count, 0);
  geo.addGroup(d.hide.count, d.membrane.count, 1);
  // bayangan halus bersudut lipat: badan membulat, duri & tepi sirip tetap tajam; warna digradasi
  const sm2 = smoothShading(geo, { crease: 50, blend: ['color', 'glow'], ranges: [[0, d.hide.count], [d.hide.count, d.membrane.count]] });
  geo.setAttribute('normal', new Float32BufferAttribute(sm2.normal, 3));
  geo.setAttribute('color', new Float32BufferAttribute(sm2.blended.color, 3));
  geo.setAttribute('glow', new Float32BufferAttribute(sm2.blended.glow, 1));

  const snow = { value: 0 };
  const hideMat = emberMaterial({ roughness: 0.8 }, { snow });
  const memMat = emberMaterial({ roughness: 0.9, side: DoubleSide }, { underside: 6, snow });
  const mesh = new SkinnedMesh(geo, [hideMat, memMat]);
  mesh.name = 'Wyvern';
  mesh.add(d.root);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(d.bones));
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius *= 1.2;

  const group = new Group();
  group.name = 'WyvernRest';
  group.add(mesh);
  group.scale.setScalar(genome.scale);
  group.rotation.y = facing;
  parent.add(group);
  if (perch) group.position.copy(perch);

  // sasaran sentuh: kotak sederhana di sekitar badan (raycast pada mesh berkulit mahal & tidak stabil)
  const pick = new Mesh(new BoxGeometry(3.2, 2.4, 6), new MeshBasicMaterial({ visible: false }));
  pick.name = 'WyvernPick';
  pick.position.set(0, 0.2, 0.6);
  group.add(pick);

  let wake = 0, target = 0, called = false, mode = 'rest';
  const P = REST;

  // ---- bidik: quaternion lokal yang memutar arah istirahat tiap ruas ke arah tujuan
  const W = d.rest; // posisi istirahat dunia (kerangka) per tulang
  const vv = (a) => new Vector3(a[0], a[1], a[2]);
  const restDir = (b, child) => vv(W.get(child)).sub(vv(W.get(b))).normalize();
  /** chain: [{ bone, child, to: Vector3 arah tujuan }] urut induk → anak; parentQ: rotasi dunia induk pertama. */
  const aim = (chain, parentQ = new Quaternion()) => {
    const out = [];
    let pq = parentQ.clone();
    for (const { bone, child, to } of chain) {
      const qw = new Quaternion().setFromUnitVectors(restDir(bone, child), to.clone().normalize());
      out.push({ bone, q: pq.clone().invert().multiply(qw) });
      pq = qw;
    }
    return out;
  };
  const mir = (a, s) => [a[0] * s, a[1], a[2]];
  /** `bend`: jari ikut belokan pinggul yang meringkuk, supaya tetap rebah di atas badan, bukan mencuat. */
  const wingSet = (cfg, bend = 0) => d.wings.flatMap(w => {
    const s = w.s;
    const sh = vv(W.get(w.shoulder)), E = vv(mir(cfg.elbow, s)), Wr = vv(mir(cfg.wrist, s));
    const base = aim([
      { bone: w.shoulder, child: w.elbow, to: E.clone().sub(sh) },
      { bone: w.elbow, child: w.wrist, to: Wr.clone().sub(E) },
    ]);
    const elbowQ = new Quaternion().setFromUnitVectors(restDir(w.shoulder, w.elbow), E.clone().sub(sh).normalize());
    const wristQ = new Quaternion().setFromUnitVectors(restDir(w.elbow, w.wrist), Wr.clone().sub(E).normalize());
    void elbowQ;
    // pergelangan ikut lengan bawah (tanpa putaran sendiri); tiap jari dibidik ke arah lipatannya
    const wristLocal = { bone: w.wrist, q: new Quaternion() };
    const fingers = w.fingers.map((fb, f) => {
      const child = fb[1];
      const to = vv(mir(cfg.fingers[f], s)).applyAxisAngle(new Vector3(0, 1, 0), bend).normalize();
      const qw = new Quaternion().setFromUnitVectors(restDir(fb[0], child), to);
      return { bone: fb[0], q: wristQ.clone().invert().multiply(qw) };
    });
    return [...base, wristLocal, ...fingers];
  });
  const legSet = (cfg) => d.legs.flatMap(L => {
    const pts = cfg(d.zHip).map(p => vv(mir(p, L.side)));
    const J0 = vv(W.get(L.hip));
    const seq = [J0, ...pts];
    const bonesSeq = [[L.hip, L.knee], [L.knee, L.ankle], [L.ankle, L.foot], [L.foot, L.toe]];
    return aim(bonesSeq.map(([bone, child], k) => ({ bone, child, to: seq[k + 1].clone().sub(seq[k]) })));
  });
  const WING_LIE = wingSet(P.wingLie, CURL.hips * 0.7), WING_STAND = wingSet(P.wingStand);
  const LEG_LIE = legSet(P.legLie);
  const LEG_TUCK = legSet(FLY.legTuck); // terbang: kaki terlipat ke belakang di bawah ekor
  const ID = new Quaternion();

  // ---- pose tidur meringkuk. Jalur leher & ekor dibangun di ruang badan: arah tiap ruas = belokan kumulatif
  // (yaw) + sudut naik-turun yang membawa sambungannya turun bertahap ke tanah. Rotasi dunia tiap ruas
  // disusun yaw-lalu-angguk (tanpa puntiran), lalu dijadikan lokal terhadap induknya. Kepala dimiringkan dan
  // dianggukkan sampai titik terendahnya (tanduk, duri pipi atau dagu) tepat bertumpu di tanah.
  const SLEEP = (() => {
    const ground = -P.lie;
    const keep = d.bones.map(b => b.quaternion.clone());
    d.bones.forEach(b => b.quaternion.identity());
    d.spine2.rotation.set(0, CURL.chest, 0);
    d.lumbar.rotation.set(0, CURL.hips, 0);
    mesh.updateMatrixWorld(true);
    const meshInv = mesh.getWorldQuaternion(new Quaternion()).invert();
    const relQ = b => meshInv.clone().multiply(b.getWorldQuaternion(new Quaternion()));
    const relP = b => mesh.worldToLocal(b.getWorldPosition(new Vector3()));
    const above = z => { const [, h, yc] = d.profile(z); return 0.9 * h - yc + 0.015; }; // tinggi sumbu di atas tanah
    const e = new Euler(0, 0, 0, 'YXZ');
    /** Rotasi dunia ruas yang beristirahat searah ±z, dibelokkan ke `yaw` lalu naik `elev` radian. */
    const worldQ = (sgn, yaw, elev) => new Quaternion().setFromEuler(e.set(sgn > 0 ? -elev : elev, yaw, 0));
    // kepala miring: titik-titik kulit kepala & rahang (relatif terhadap tulang kepala) untuk mencari titik terendah
    const hz = W.get(d.head)[2];
    const hi = new Set([d.bones.indexOf(d.head), d.bones.indexOf(d.jaw), ...d.eyes.map(x => d.bones.indexOf(x))]);
    const headPts = [];
    for (let i = 0; i < d.hide.si.length / 4; i += 2) {
      if (!hi.has(d.hide.si[i * 4]) || d.hide.sw[i * 4] < 0.6) continue;
      headPts.push(new Vector3(d.hide.pos[i * 3], d.hide.pos[i * 3 + 1], d.hide.pos[i * 3 + 2] - hz));
    }
    const lowest = (pos, q) => Math.min(...headPts.map(v => v.clone().applyQuaternion(q).add(pos).y));
    const headDrop = pos => pos.y - lowest(pos, worldQ(1, CURL.headYaw, 0).multiply(new Quaternion().setFromEuler(new Euler(0, 0, CURL.headRoll))));

    const chain = (list, total, weight, endZ, reach, liftAt = () => 0) => {
      const sgn = Math.sign(W.get(list[1])[2] - W.get(list[0])[2]);
      const ws = list.map((_, k) => weight(k / (list.length - 1)));
      const sum = ws.reduce((x, y) => x + y);
      let pq = relQ(list[0].parent), p = relP(list[0]);
      const v0 = new Vector3(0, 0, sgn).applyQuaternion(pq);
      let yaw = Math.atan2(v0.x, v0.z) - (sgn > 0 ? 0 : Math.PI);
      const out = [];
      list.forEach((b, k) => {
        const child = list[k + 1];
        const L = Math.abs((child ? W.get(child)[2] : endZ) - W.get(b)[2]);
        yaw += (total * ws[k]) / sum;
        const rest = above(child ? W.get(child)[2] : endZ), f = (k + 1) / list.length;
        const goal = ground + Math.max(rest + (P.lie - rest) * (1 - sm(f / reach)), liftAt(k));
        const elev = Math.asin(clamp((goal - p.y) / L, -0.85, 0.85));
        const q = worldQ(sgn, yaw, elev);
        out.push(pq.clone().invert().multiply(q));
        p = p.clone().add(new Vector3(0, 0, sgn * L).applyQuaternion(q));
        pq = q;
      });
      return { local: out, endQ: pq, endP: p, yaw };
    };
    const n = d.neck.length;
    const drop = headDrop(new Vector3()) + 0.02;
    const neck = chain(d.neck, CURL.neck, f => 0.45 + Math.sin(Math.PI * f), d.zHead, 0.6, k => drop * sm((k - (n - 6)) / 5));
    // kepala: belok & miring tetap, angguk dicari (bagi dua) sampai titik terendahnya di tanah
    const roll = new Quaternion().setFromEuler(new Euler(0, 0, CURL.headRoll));
    const headQ = x => new Quaternion().setFromEuler(e.set(x, neck.yaw + CURL.headYaw, 0)).multiply(roll);
    let lo = -0.9, hi2 = 0.9;
    for (let i = 0; i < 24; i++) { const m = (lo + hi2) / 2; if (lowest(neck.endP, headQ(m)) > ground + 0.01) lo = m; else hi2 = m; }
    const head = neck.endQ.clone().invert().multiply(headQ(lo));
    const tail = chain(d.tail, CURL.tail, f => 0.8 + 0.5 * f, d.zHip - genome.tail, 0.4);
    d.bones.forEach((b, i) => b.quaternion.copy(keep[i]));
    return { neck: neck.local, head, tail: tail.local };
  })();
  const eAwake = new Euler(), qAwake = new Quaternion(), qWave = new Quaternion(), UP = new Vector3(0, 1, 0);

  function applyRest(t) {
    const pose = restPose(wake, reducedMotion ? 0 : t);
    const lie = pose.lie;
    if (perch) group.position.copy(perch);
    group.rotation.set(0, facing, 0);
    group.position.y += (mix(P.stand, P.lie, lie) + pose.breathe * 0.6) * genome.scale;
    d.root.rotation.x = -0.1 * (1 - lie);
    d.spine1.rotation.x = -pose.breathe;
    // badan menekuk saat meringkuk, lurus saat bangun
    d.spine2.rotation.set(0, CURL.chest * lie, 0);
    d.lumbar.rotation.set(0, CURL.hips * lie, 0);
    // leher: tidur → melingkar ke belakang, kepala rebah di samping dada; bangun → huruf S, kepala tegak
    const n = d.neck.length, lift = pose.neckLift;
    d.neck.forEach((b, k) => {
      const f = k / (n - 1);
      const awakeX = f < 0.5 ? -0.13 : 0.1;
      qAwake.setFromEuler(eAwake.set(awakeX, pose.headYaw / n, 0));
      b.quaternion.slerpQuaternions(SLEEP.neck[k], qAwake, lift);
    });
    qAwake.setFromEuler(eAwake.set(-0.05, pose.headYaw * 0.35, 0));
    d.head.quaternion.slerpQuaternions(SLEEP.head, qAwake, lift);
    d.jaw.rotation.x = 0;
    // ekor: melingkari badan saat tidur, bergoyang seperti gelombang
    d.tail.forEach((b, k) => {
      const f = k / (d.tail.length - 1);
      qAwake.setFromEuler(eAwake.set(0.01, 0.015, 0));
      b.quaternion.slerpQuaternions(SLEEP.tail[k], qAwake, 1 - lie);
      b.quaternion.multiply(qWave.setFromAxisAngle(UP, pose.tailWave(k) * (0.3 + 0.7 * f)));
    });
    // kaki: terlipat saat berbaring, lurus saat berdiri
    LEG_LIE.forEach(({ bone, q }) => bone.quaternion.slerpQuaternions(ID, q, lie));
    // sayap terlipat, bertumpu di pergelangan
    WING_LIE.forEach(({ bone, q }, i) => bone.quaternion.slerpQuaternions(WING_STAND[i].q, q, lie));
  }

  // ---- terbang: riwayat arah (cincin) untuk leher & ekor yang menyusul, fase kepak
  const HIST = 128;
  const hT = new Float32Array(HIST), hH = new Float64Array(HIST), hP = new Float32Array(HIST);
  let hHead = -1, hCount = 0, clock = 0, phase = 0, lastHeading = null, yawRate = 0;
  const record = (heading, pitch) => {
    hHead = (hHead + 1) % HIST; hCount = Math.min(HIST, hCount + 1);
    hT[hHead] = clock; hH[hHead] = heading; hP[hHead] = pitch;
  };
  const sampled = { h: 0, p: 0 };
  /** Arah & angguk naga `lag` detik yang lalu (interpolasi), atau yang tertua bila riwayat belum cukup. */
  const past = (lag) => {
    const want = clock - lag;
    let i = hHead;
    for (let n = 0; n < hCount - 1; n++) {
      const j = (i - 1 + HIST) % HIST;
      if (hT[j] <= want) {
        const span = hT[i] - hT[j] || 1, u = (want - hT[j]) / span;
        sampled.h = hH[j] + (hH[i] - hH[j]) * u; sampled.p = hP[j] + (hP[i] - hP[j]) * u;
        return sampled;
      }
      i = j;
    }
    sampled.h = hH[i]; sampled.p = hP[i];
    return sampled;
  };
  const qa = new Quaternion(), qb = new Quaternion(), ax = new Vector3();
  const Z = new Vector3(0, 0, 1), Yax = new Vector3(0, 1, 0);
  const snapshot = d.bones.map(() => new Quaternion());
  const acc = new Quaternion(), inv = new Quaternion(), bodyUp = new Vector3();
  const LEG_CHAIN = ['hip', 'knee', 'ankle'];
  const LEG_LAG = [0.08, 0.17, 0.28]; // detik: makin ke ujung makin terlambat (seperti ruas ekor)
  const LEG_GAIN = 1.4; // rantai kaki pendek: sedikit dikuatkan supaya ayunannya terbaca
  const flapAmp = reducedMotion ? 0.5 : 1;

  /** Tubuh, sayap, leher, ekor & kaki untuk satu keadaan terbang. Tanpa alokasi per frame. */
  function applyFly(s, dt) {
    clock += dt;
    if (lastHeading !== null && dt > 0) yawRate += ((s.heading - lastHeading) / dt - yawRate) * Math.min(1, dt * 6);
    lastHeading = s.heading;
    record(s.heading, s.pitch);
    group.position.copy(s.position);
    group.rotation.set(-s.pitch, s.heading, -s.bank, 'YXZ');
    d.root.rotation.set(0, 0, 0);
    d.spine1.rotation.set(0, 0, 0);
    d.spine2.rotation.set(0, 0, 0);
    d.lumbar.rotation.set(0, 0, 0);
    // kepak: turun cepat, naik lambat dengan pergelangan terlipat (seperti anak naga); meluncur = diam
    const f = Math.max(0, Math.min(1, s.flap));
    phase += dt * (0.75 + 0.55 * f);
    const st = wingStroke(phase);
    const amp = f * flapAmp;
    const glide = 0.12; // sedikit dihedral saat meluncur
    for (const w of d.wings) {
      const lift = glide * (1 - f) + st.lift * 0.75 * amp;
      w.shoulder.quaternion.setFromAxisAngle(Z, w.s * lift);
      w.elbow.quaternion.setFromAxisAngle(Z, w.s * -0.15 * st.lift * amp);
      const fold = st.fold * amp;
      w.wrist.quaternion.setFromAxisAngle(Yax, w.s * 0.95 * fold);
      w.fingers.forEach((fb, k) => {
        fb[0].quaternion.setFromAxisAngle(Yax, w.s * 0.25 * fold * (1 + k * 0.3));
        for (let j = 1; j < fb.length; j++) fb[j].quaternion.setFromAxisAngle(Z, w.s * 0.06 * st.lift * amp);
      });
      if (w.thumb) w.thumb.quaternion.identity();
    }
    // tubuh naik-turun sedikit melawan kepakan
    group.position.y -= st.lift * 0.12 * amp * genome.scale;
    // leher: menoleh ke arah belokan, kepala menahan diri tetap datar
    const n = d.neck.length;
    const turnLook = Math.max(-0.5, Math.min(0.5, yawRate * 0.35));
    d.neck.forEach((b, k) => b.rotation.set(s.pitch * 0.25 / n + (k < n / 2 ? -0.015 : 0.02), turnLook / n, 0));
    d.head.rotation.set(-s.pitch * 0.5 + 0.05, turnLook * 0.3, s.bank * 0.6);
    d.jaw.rotation.x = 0;
    // ekor: tiap ruas mengikuti arah naga k·0,03 dtk yang lalu → menyusul seperti cambuk, plus riak kecil
    let prevH = s.heading, prevP = s.pitch;
    d.tail.forEach((b, k) => {
      const ps = past((k + 1) * 0.03);
      const dy = ps.h - prevH, dp = ps.p - prevP;
      prevH = ps.h; prevP = ps.p;
      const ripple = Math.sin(phase * Math.PI * 2 - k * 0.35) * 0.012 * f;
      b.rotation.set(-dp, dy + ripple, 0);
    });
    LEG_TUCK.forEach(({ bone, q }) => bone.quaternion.copy(q));
    // kaki: seperti ekor — pinggul, lutut & pergelangan menyusul arah naga sedikit lebih lambat, jadi saat
    // belok kedua kaki terayun ke samping seperti cambuk lalu kembali terlipat. Hanya ayunan menyamping
    // (sumbu atas tubuh, dinyatakan di ruang induk tiap tulang); telapak & jari tidak diputar sendiri —
    // tetap searah dengan kakinya.
    d.pelvis.updateWorldMatrix(true, false);
    bodyUp.set(0, 1, 0).applyQuaternion(group.quaternion);
    for (const L of d.legs) {
      d.pelvis.getWorldQuaternion(acc);
      let pH = s.heading;
      LEG_CHAIN.forEach((key, k) => {
        const b = L[key];
        const ps = past(LEG_LAG[k]);
        const dy = (ps.h - pH) * LEG_GAIN;
        pH = ps.h;
        inv.copy(acc).invert();
        qa.setFromAxisAngle(ax.copy(bodyUp).applyQuaternion(inv), dy);
        b.quaternion.premultiply(qa);
        acc.multiply(b.quaternion);
      });
    }
  }

  /** Lepas landas: dari berdiri bersayap terlipat (u=0) ke pose terbang penuh (u=1); jongkok sebentar di awal. */
  function takeoffPose(u, s, dt, t) {
    u = Math.max(0, Math.min(1, u));
    const k = u * u * (3 - 2 * u);
    const keepWake = wake;
    wake = 1;
    applyRest(t);
    wake = keepWake;
    d.bones.forEach((b, i) => snapshot[i].copy(b.quaternion));
    const rest = { x: group.position.x, y: group.position.y, z: group.position.z, ry: group.rotation.y };
    applyFly(s, dt);
    // (slerpQuaternions menyalin argumen pertama ke target dulu — target tidak boleh jadi argumen kedua)
    d.bones.forEach((b, i) => { qa.copy(b.quaternion); b.quaternion.slerpQuaternions(snapshot[i], qa, k); });
    // jongkok lalu melompat: badan turun sedikit di awal
    const crouch = Math.sin(Math.min(1, u / 0.35) * Math.PI) * 0.35 * genome.scale * (1 - k);
    group.position.set(mix(rest.x, s.position.x, k), mix(rest.y, s.position.y, k) - crouch, mix(rest.z, s.position.z, k));
    qa.setFromEuler(group.rotation);
    qb.setFromAxisAngle(ax.set(0, 1, 0), rest.ry);
    group.quaternion.slerpQuaternions(qb, qa, k);
  }

  return {
    group, mesh, genome, d, bones: d.bones, pick, snow, materials: [hideMat, memMat], sleepPose: SLEEP,
    /** Pose terbang (mode 'fly'): `s` = { position, heading, pitch, bank, flap }. */
    pose(s, dt, t) { void t; applyFly(s, dt); },
    takeoffPose,
    /** Mendarat = lepas landas terbalik: u=0 masih terbang, u=1 berdiri di tempat hinggap. */
    landPose(u, s, dt, t) { takeoffPose(1 - u, s, dt, t); },
    get wake() { return wake; },
    get mode() { return mode; },
    setMode(m) { mode = m; },
    /** Ada yang datang untuk menunggang: bangun. */
    wakeUp() { called = true; },
    /** Kembali tidur (setelah mendarat). */
    sleep() { called = false; },
    apply(state) {
      target = wakeOf(state);
      snow.value = Math.min(1, (state.snowCover ?? 0)) * 0.75;
    },
    update(dt, t) {
      // bangun mengikuti scroll, tetapi dihaluskan supaya lompatan bab tidak membuatnya tersentak
      const goal = called ? 1 : target;
      wake += (goal - wake) * Math.min(1, dt * (called ? 2.2 : 1.2));
      if (Math.abs(goal - wake) < 1e-3) wake = goal;
      if (mode === 'rest') applyRest(t);
    },
  };
}

void norm4; void len;
