// Mode tunggang naga khusus laptop: pointer halus (mouse/trackpad), bukan layar sentuh utama, lebar ≥ 1024 px.

/** `fine`/`coarse`: hasil matchMedia('(pointer: fine|coarse)'); `width`: lebar jendela. */
export function canRide({ fine, coarse, width }) {
  return Boolean(fine) && !coarse && width >= 1024;
}
