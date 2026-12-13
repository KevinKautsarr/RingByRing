// Kendali tunggang: W/S (↑/↓) laju, A/D (←/→) belok, Space naik, Shift turun, Esc mendarat.
// Seret mouse = memutar pandangan; dilepas → pandangan kembali ke belakang naga (±1,5 dtk).
// Heading 0 menghadap +z sehingga kanan layar = −x: D (kanan) → turn −1, A (kiri) → turn +1.

const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'rise', ShiftLeft: 'sink', ShiftRight: 'sink',
};
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function createRideInput(target = window, { onLand = () => {}, doc = globalThis.document } = {}) {
  const held = new Set();
  const look = { yaw: 0, pitch: 0 };
  let drag = null;

  const on = (t, type, f, opts) => { t?.addEventListener(type, f, opts); return () => t?.removeEventListener(type, f, opts); };
  const keydown = e => {
    if (e.code === 'Escape') { onLand(); return; }
    const k = KEYS[e.code];
    if (!k) return;
    if (PREVENT.has(e.code)) e.preventDefault?.();
    held.add(k);
  };
  const keyup = e => { const k = KEYS[e.code]; if (k) held.delete(k); };
  const release = () => { held.clear(); drag = null; };
  const pdown = e => { if ((e.button ?? 0) !== 0) return; drag = { x: e.clientX ?? 0, y: e.clientY ?? 0 }; };
  const pmove = e => {
    if (!drag) return;
    const x = e.clientX ?? drag.x, y = e.clientY ?? drag.y;
    look.yaw -= (x - drag.x) * 0.006;
    look.yaw = Math.max(-Math.PI, Math.min(Math.PI, look.yaw));
    look.pitch = Math.max(-0.3, Math.min(0.6, look.pitch + (y - drag.y) * 0.004));
    drag.x = x; drag.y = y;
  };
  const pup = () => { drag = null; };
  const vis = () => { if (doc?.hidden) release(); };

  const offs = [
    on(target, 'keydown', keydown), on(target, 'keyup', keyup), on(target, 'blur', release),
    on(target, 'pointerdown', pdown), on(target, 'pointermove', pmove), on(target, 'pointerup', pup),
    on(target, 'pointercancel', pup), doc && doc !== target ? on(doc, 'visibilitychange', vis) : () => {},
  ];

  return {
    look,
    read() {
      const b = k => (held.has(k) ? 1 : 0);
      return { throttle: b('up') - b('down'), turn: b('left') - b('right'), climb: b('rise') - b('sink') };
    },
    get dragging() { return Boolean(drag); },
    update(dt) {
      if (drag) return;
      const k = Math.exp(-3 * dt);
      look.yaw *= k; look.pitch *= k;
      if (Math.abs(look.yaw) < 1e-4) look.yaw = 0;
      if (Math.abs(look.pitch) < 1e-4) look.pitch = 0;
    },
    dispose() { for (const f of offs) f(); release(); },
  };
}
