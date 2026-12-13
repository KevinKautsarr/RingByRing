// Kontrol pandangan: seret untuk memutar adegan 360° & memiringkannya, tombol putar untuk keyboard,
// dan tombol sembunyikan/tampilkan teks cerita (berguna di layar ponsel yang sempit).
import { orbitLimit, pitchLimits, stepOrbit } from '../core/orbit.js';

const STORE = 'rbr:text-hidden';
const IGNORE = 'button, a, input, select, textarea, [role="dialog"], .chapter__text, .epilogue, .resident__card, .nav';

export function createViewControls(root, { motion = {}, onTap = () => {} } = {}) {
  const dock = document.createElement('div');
  dock.className = 'view-dock';
  dock.innerHTML = `
    <div class="view-dock__orbit" role="group" aria-label="Turn the view">
      <button type="button" class="view-dock__btn" data-dir="-1" aria-label="Turn left">
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M15.5 9.5a6 6 0 0 0-11-2.6M4 3.5v3.6h3.6M4.5 10.5a6 6 0 0 0 11 2.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <span class="view-dock__hint">Drag to look around</span>
      <button type="button" class="view-dock__btn" data-dir="1" aria-label="Turn right">
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" style="transform:scaleX(-1)"><path d="M15.5 9.5a6 6 0 0 0-11-2.6M4 3.5v3.6h3.6M4.5 10.5a6 6 0 0 0 11 2.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
    </div>
    <button type="button" class="view-dock__btn view-dock__text" aria-pressed="false">
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path class="eye" d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle class="eye" cx="10" cy="10" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path class="slash" d="M3.5 16.5l13-13" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
      <span class="view-dock__label">Hide text</span>
    </button>`;
  root.appendChild(dock);

  const textBtn = dock.querySelector('.view-dock__text');
  const textLabel = dock.querySelector('.view-dock__label');
  const setText = hidden => {
    document.body.classList.toggle('is-text-hidden', hidden);
    textBtn.setAttribute('aria-pressed', String(hidden));
    textLabel.textContent = hidden ? 'Show text' : 'Hide text';
    try { localStorage.setItem(STORE, hidden ? '1' : '0'); } catch { /* penyimpanan tidak tersedia */ }
  };
  let stored = false;
  try { stored = localStorage.getItem(STORE) === '1'; } catch { /* abaikan */ }
  setText(stored);
  textBtn.addEventListener('click', () => setText(!document.body.classList.contains('is-text-hidden')));

  let orbit = { yaw: 0, target: 0, pitch: 0, pitchTarget: 0 };
  let pendingDrag = 0, pendingPitch = 0;
  let used = false;
  const markUsed = () => {
    if (used) return;
    used = true;
    dock.classList.add('is-used');
  };
  dock.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => {
    pendingDrag += Number(b.dataset.dir) * (Math.PI / 6);
    markUsed();
  }));

  // seret: mouse di mana saja yang bukan kontrol — ke segala arah (putar & miring; roda tetap menggulir cerita);
  // sentuh hanya bila gerakan dominan horizontal (gerakan vertikal tetap menggulir cerita)
  let drag = null;
  addEventListener('pointerdown', e => {
    // saat menunggang naga, seretan milik kamera naga — jangan ikut memutar pandangan cerita
    if (document.body.classList.contains('is-riding')) return;
    if (e.button > 0 || e.target.closest?.(IGNORE)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), lastX: e.clientX, lastY: e.clientY, mode: null, mouse: e.pointerType === 'mouse' };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.mode && Math.hypot(dx, dy) > 8) drag.mode = drag.mouse || Math.abs(dx) > Math.abs(dy) * 1.2 ? 'orbit' : 'scroll';
    if (drag.mode === 'orbit') {
      pendingDrag += (-(e.clientX - drag.lastX) / Math.max(320, innerWidth)) * Math.PI * 1.6;
      if (drag.mouse) pendingPitch += ((e.clientY - drag.lastY) / Math.max(320, innerHeight)) * Math.PI * 0.9;
      markUsed();
      document.body.classList.add('is-orbiting');
    }
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = !drag.mode && performance.now() - drag.t < 600;
    drag = null;
    document.body.classList.remove('is-orbiting');
    if (tap && e.type === 'pointerup') onTap(e.clientX, e.clientY);
  };
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);

  return {
    get yaw() { return orbit.yaw; },
    get pitch() { return orbit.pitch; },
    /** Satu langkah per frame. `scrolling`: cerita sedang bergulir → pandangan kembali ke bingkai cerita. */
    update(dt, state, scrolling) {
      const limit = orbitLimit(state);
      orbit = stepOrbit(orbit, {
        drag: pendingDrag, dragPitch: pendingPitch, limit, pitch: pitchLimits(state), scrolling, dt: motion.reducedMotion ? 1 : dt,
      });
      pendingDrag = pendingPitch = 0;
      return orbit.yaw;
    },
    setVisible(v) { dock.hidden = !v; },
  };
}
