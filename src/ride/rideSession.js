// Alur satu kali tunggang (murni, tanpa DOM): idle → loading → takeoff → flying → returning → landing → done,
// atau cancelled. `u` = kemajuan dalam fase berdurasi (takeoff, landing), 0..1.

export function createRideSession({ takeoff = 2.2, blend = 1.5, landing = 2.5, maxReturn = 45 } = {}) {
  let phase = 'idle', t = 0;
  const go = (p, at = 0) => { phase = p; t = at; };
  return {
    get phase() { return phase; },
    get t() { return t; },
    get blend() { return blend; },
    get landing() { return landing; },
    /** Kemajuan fase berdurasi (0..1); fase lain 0. */
    get u() {
      if (phase === 'takeoff') return Math.min(1, t / takeoff);
      if (phase === 'landing') return Math.min(1, t / landing);
      return 0;
    },
    get over() { return phase === 'done' || phase === 'cancelled'; },
    start() { if (phase === 'idle') go('loading'); },
    loaded() { if (phase === 'loading') go('takeoff'); },
    /** Esc / tombol Land. Saat memuat: batal. Saat lepas landas: langsung mendarat dari titik itu. */
    land() {
      if (phase === 'loading' || phase === 'idle') go('cancelled');
      else if (phase === 'takeoff') go('landing', (1 - Math.min(1, t / takeoff)) * landing);
      else if (phase === 'flying') go('returning');
    },
    cancel() { if (phase !== 'done') go('cancelled'); },
    step(dt, { home = false } = {}) {
      t += dt;
      if (phase === 'takeoff' && t >= takeoff) go('flying');
      else if (phase === 'returning' && (home || t >= maxReturn)) go('landing'); // pengaman: jangan pernah terjebak
      else if (phase === 'landing' && t >= landing) go('done');
    },
  };
}

/**
 * Mengunci halaman selama menunggang: tidak bisa di-scroll, teks cerita & tombol lain disembunyikan (CSS
 * `body.is-riding`). `unlock` mengembalikan semuanya sekali saja dan kembali ke posisi cerita semula.
 */
export function createScrollLock(doc, scroll) {
  let saved = null, at = 0;
  return {
    lock(progress) {
      if (saved !== null) return;
      at = progress;
      saved = doc.documentElement.style.overflow;
      doc.documentElement.style.overflow = 'hidden';
      doc.body.classList.add('is-riding');
    },
    unlock() {
      if (saved === null) return;
      doc.documentElement.style.overflow = saved;
      saved = null;
      doc.body.classList.remove('is-riding');
      scroll?.scrollToProgress(at, 'auto');
    },
    get locked() { return saved !== null; },
  };
}

/** Kamera mengikuti ukuran jendela baru. */
export function fitRideCamera(camera, { w, h }) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

/**
 * Bauran kamera cerita ↔ kamera pengikut (0 = cerita, 1 = pengikut). Bergerak linear ke tujuannya dalam
 * `blend` detik lalu dihaluskan — selalu bersambung, juga saat lepas landas dibatalkan di tengah jalan.
 */
export function createCameraBlend() {
  let x = 0;
  return {
    update(session, dt, blend) {
      const goal = session.phase === 'landing' || session.over ? 0 : session.phase === 'loading' || session.phase === 'idle' ? 0 : 1;
      const stepv = dt / Math.max(blend, 1e-3);
      x = goal > x ? Math.min(goal, x + stepv) : Math.max(goal, x - stepv);
      return x * x * (3 - 2 * x);
    },
  };
}
