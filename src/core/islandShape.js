// Bentuk badan pulau melayang (ruang three: y = atas, irisan potong menghadap +z).
// Permukaan atas sama dengan build_terrain di Blender; sisi bawahnya batuan sedimen berlapis:
// tiap lapis punya bibir yang menonjol dan ceruk di bawahnya, mengecil ke ujung bawah yang
// meruncing dan sedikit miring, seperti tebing pulau yang terangkat dari tanah.

export const ISLAND_R = 4;
export const RIM_Y = -0.3;
export const APEX_Y = -3.7;
/** Irisan potong (derajat atan2(z, x)): 45°…135°. */
export const CUT = [45, 135];
export const D2R = Math.PI / 180;

const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Noise kecil permukaan atas (identik dengan island_noise di Blender; x, z ruang three). */
export function islandNoise(x, z) {
  const bx = x, by = -z;
  const r = Math.hypot(bx, by);
  const envelope = 4 * (r / ISLAND_R) * (1 - r / ISLAND_R);
  return 0.035 * envelope * (Math.sin(1.7 * bx + 0.3) * Math.cos(1.3 * by - 0.7) + 0.5 * Math.sin(2.9 * by + 1.1));
}
/** Tinggi permukaan atas pulau. */
export const topY = (x, z) => RIM_Y * (Math.min(Math.hypot(x, z), ISLAND_R) / ISLAND_R) ** 2 + islandNoise(x, z);

/** Radius dasar (tanpa lapisan) pada kedalaman y: kebalikan profil kerucut lama under_z. */
export function baseRadius(y) {
  const f = (y - APEX_Y) / (RIM_Y - APEX_Y);
  return f <= 0 ? 0 : ISLAND_R * Math.min(1, f) ** (1 / 0.7);
}

/** Batas-batas lapisan batuan (y atas tiap lapis), dari bibir pulau ke bawah. */
export const STRATA = (() => {
  const out = [];
  let y = RIM_Y;
  let k = 0;
  while (y > APEX_Y + 0.25) {
    out.push(y);
    y -= 0.2 + hash(k * 3.1 + 2) * 0.2 + (y < -1.6 ? 0.08 : 0);
    k++;
  }
  return out;
})();

/** Gelombang tak beraturan di sekeliling satu lapis: bongkah menonjol, bagian yang runtuh. */
function bandWobble(band, phi) {
  const a = hash(band * 7.7 + 1) * 6.28, b = hash(band * 5.3 + 2) * 6.28, c = hash(band * 2.9 + 3) * 6.28;
  return 0.07 * Math.sin(phi * 2 + a) + 0.06 * Math.sin(phi * 5 + b) + 0.035 * Math.sin(phi * 11 + c)
    + 0.02 * Math.sin(phi * 23 + a * 2);
}

/**
 * Massa batu besar yang menembus semua lapis: 2–3 lobus berfase yang bergeser pelan menurut kedalaman,
 * ditambah punggungan & celah tegak. Membuat sisi bawah tampak seperti bongkah batu, bukan cincin
 * bertumpuk. Nol di bibir pulau (menyambung rapi dengan rumput), penuh mulai ±0.9 di bawahnya.
 */
export function rockMass(y, phi) {
  const d = Math.max(0, Math.min(1, (RIM_Y - y) / 0.9));
  const ramp = d * d * (3 - 2 * d);
  const lobes = 0.17 * Math.sin(phi * 2 + 0.9 + y * 0.35) + 0.1 * Math.sin(phi * 3 + 2.3 - y * 0.5);
  // punggungan/celah tegak: profil tajam (|sin|) agar terbaca sebagai lekuk batu, bukan gelombang
  const ridges = 0.06 * (Math.abs(Math.sin(phi * 4.5 + 1.7 + y * 0.15)) - 0.64)
    + 0.035 * (Math.abs(Math.sin(phi * 9 + 0.4 - y * 0.2)) - 0.64);
  return 1 + ramp * (lobes + ridges);
}

/** Lapisan batu sedikit miring & bergelombang mengelilingi pulau (geser kedalaman tekstur strata). */
export const strataTilt = phi => 0.08 * Math.sin(phi + 0.6) + 0.045 * Math.sin(phi * 3 + 1.9);

const SHADE = { rim: 1, lip: 1.12, face: 0.97, under: 0.72 };
/** Terang-gelap baris cangkang di sudut phi: bibir yang aus & ceruknya diwarnai seperti muka batu. */
export function rowShade(row, phi) {
  const s = SHADE[row.kind] ?? 0.9;
  if (!row.wear) return s;
  const worn = 1 - Math.min(1, row.wear(phi));
  return s + (SHADE.face - s) * worn;
}

/** Erosi bibir lapis per sudut: 0 = bibir habis (rata dengan muka batu), ±1.9 = menonjol jauh. */
function wear(band, phi) {
  const a = hash(band * 9.1 + 4) * 6.28, b = hash(band * 3.7 + 5) * 6.28;
  const e = 0.22 + 1.2 * Math.sin(phi * 2 + a) + 0.5 * Math.sin(phi * 5 + b);
  return Math.max(0, e);
}

/**
 * Baris-baris cincin cangkang bawah: { y, band, kind, scale(phi) } dari bibir ke ujung.
 * kind: 'rim' (sambungan dengan permukaan atas), 'lip' (bibir lapis), 'face', 'under' (ceruk).
 */
export const SHELL_ROWS = (() => {
  const rows = [{ y: RIM_Y, band: -1, kind: 'rim', scale: () => 1 }];
  STRATA.forEach((yT, b) => {
    const yB = STRATA[b + 1] ?? APEX_Y + 0.25;
    const h = yT - yB;
    const lip = b === 0 ? 0.045 : 0.03 + hash(b * 4.1) * 0.05;
    const under = 0.04 + hash(b * 6.7) * 0.06;
    // lapis teratas tepat di bawah rumput: goyangannya kecil agar tak menonjol melewati tepi pulau
    const top = b === 0 ? 0.3 : 1;
    const w = phi => bandWobble(b, phi) * top * 0.45;
    const yLip = yT - Math.min(0.04, h * 0.15), yFace = yT - h * 0.55, yUnder = yB + Math.min(0.035, h * 0.12);
    // bibir: menonjol di bawah tepi lapis atas — di beberapa busur sudah aus (rata), di busur lain menjorok jauh
    // di busur yang aus, anak tangga lapis ikut hilang: bibir diciutkan ke radius muka batu di bawahnya
    const step = baseRadius(yT - (yT - yFace) * 0.35) / baseRadius(yT - (yT - yLip) * 0.35);
    const lipScale = phi => {
      const e = wear(b, phi);
      return step + (1 - step) * Math.min(1, e) + lip * 1.1 * e * top + w(phi);
    };
    const worn = phi => wear(b, phi);
    rows.push({ y: yLip, band: b, kind: 'lip', scale: phi => lipScale(phi) * rockMass(yLip, phi), base: yT, wear: worn });
    // muka lapis: hampir tegak
    rows.push({ y: yFace, band: b, kind: 'face', scale: phi => (1 + w(phi) * 0.8) * rockMass(yFace, phi), base: yT });
    // ceruk di bawahnya, mengikuti aus bibir → bibir yang tersisa menggantung (bayangan gelap)
    rows.push({ y: yUnder, band: b, kind: 'under', scale: phi => (1 - under * (0.35 + 0.65 * Math.min(1, wear(b, phi))) + w(phi) * 0.5) * rockMass(yUnder, phi), base: yB, wear: worn });
  });
  return rows;
})();

/** Ujung bawah pulau: sedikit miring, tidak tepat di bawah pusat. */
export const TIP = { x: 0.45, y: APEX_Y - 0.55, z: -0.3 };

/** Radius cangkang pada baris `row` & sudut phi (rad, atan2(z, x)). */
export function shellRadius(row, phi) {
  if (row.kind === 'rim') return ISLAND_R;
  // radius dasar diambil dari puncak lapis, sehingga tiap lapis berupa "anak tangga" yang mengecil
  return baseRadius(row.base - (row.base - row.y) * 0.35) * row.scale(phi);
}

/** Pusat cincin pada kedalaman y: bergeser menuju ujung bawah yang miring. */
export function shellCenter(y) {
  const f = Math.max(0, Math.min(1, (RIM_Y - y) / (RIM_Y - TIP.y))) ** 2.2;
  return { x: TIP.x * f, z: TIP.z * f };
}

/** Sudut berada di dalam irisan potong? */
export function inCut(phiDeg) {
  const a = ((phiDeg % 360) + 360) % 360;
  return a > CUT[0] && a < CUT[1];
}
