// Reaksi hewan saat disentuh: lompatan (dan sedikit putaran) yang selalu mendarat kembali di pose
// asalnya. Fungsi murni dari lama waktu sejak disentuh, jadi tidak ada keadaan yang menumpuk.

const KINDS = {
  //            tinggi  lama  lompatan  putar (rad)
  squirrel:   { h: 0.16, dur: 0.75, hops: 1, spin: Math.PI * 2 },
  frog:       { h: 0.2,  dur: 0.7,  hops: 1, spin: 0 },
  mouse:      { h: 0.07, dur: 0.8,  hops: 2, spin: 0 },
  woodpecker: { h: 0.08, dur: 0.6,  hops: 2, spin: 0 },
  beetle:     { h: 0.05, dur: 0.5,  hops: 1, spin: Math.PI },
  robin:      { h: 0.09, dur: 0.9,  hops: 2, spin: 0 },
  owl:        { h: 0.03, dur: 1.4,  hops: 1, spin: 0 },
  fungi:      { h: 0,    dur: 0.6,  hops: 1, spin: 0 },
  seedling:   { h: 0,    dur: 0.8,  hops: 1, spin: 0 },
};

export const pokeDuration = id => KINDS[id]?.dur ?? 0;

/** @returns {{ y, spin, squash }} squash: skala tegak (lebar dikompensasi oleh pemanggil). */
export function pokeOffset(id, age) {
  const k = KINDS[id];
  if (!k || age <= 0 || age >= k.dur) return { y: 0, spin: 0, squash: 1 };
  const u = age / k.dur;
  const per = 1 / k.hops;
  const hu = (u % per) / per; // fase dalam satu lompatan
  // jongkok sebentar → melambung → mendarat & memantul kecil
  const crouch = hu < 0.18 ? Math.sin((hu / 0.18) * Math.PI) : 0;
  const air = hu >= 0.18 && hu < 0.85 ? Math.sin(((hu - 0.18) / 0.67) * Math.PI) : 0;
  const land = hu >= 0.85 ? Math.sin(((hu - 0.85) / 0.15) * Math.PI) : 0;
  const height = k.h * (u < per ? 1 : 0.6);
  const wobble = k.h === 0 ? Math.sin(u * Math.PI * 6) * (1 - u) * 0.12 : 0;
  return {
    y: height * air,
    spin: k.spin * (hu >= 0.18 && hu < 0.85 ? (hu - 0.18) / 0.67 : hu >= 0.85 ? 1 : 0) * (u < per ? 1 : 0) % (Math.PI * 2),
    squash: 1 - 0.22 * crouch - 0.12 * land + 0.12 * air + wobble,
  };
}
