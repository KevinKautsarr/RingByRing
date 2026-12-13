// Titik "ketuk untuk tahu": tombol berbentuk lingkar tahun yang menempel pada benda di adegan 3D.
// Menekannya membuka kartu penjelasan (dan memicu reaksi di adegan, mis. robin berkicau).
// Di layar sempit kartu muncul sebagai lembar bawah agar tidak menutupi benda yang dijelaskan.

export function createHotspots(root, { onAction = () => {} } = {}) {
  const layer = document.createElement('div');
  layer.className = 'spots';
  root.appendChild(layer);

  const card = document.createElement('section');
  card.className = 'spot-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'false');
  card.setAttribute('aria-labelledby', 'spot-card-title');
  card.hidden = true;
  card.innerHTML = `
    <button type="button" class="spot-card__close" aria-label="Close">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
    </button>
    <p class="spot-card__kicker"></p>
    <h3 id="spot-card-title" class="spot-card__title"></h3>
    <p class="spot-card__body"></p>
    <button type="button" class="spot-card__again" hidden></button>`;
  root.appendChild(card);
  const kicker = card.querySelector('.spot-card__kicker');
  const title = card.querySelector('.spot-card__title');
  const body = card.querySelector('.spot-card__body');
  const again = card.querySelector('.spot-card__again');

  const buttons = new Map(); // id → { el, data }
  let openId = null;

  const AGAIN = { robin: 'Make it sing', squirrel: 'Say hello', shake: 'Shake the branches', owl: 'Wake the owl', woodpecker: 'Make it drum', mouse: 'Knock on the log', ride: 'Take off' };

  function open(h, trigger = true) {
    openId = h.id;
    kicker.textContent = h.label;
    title.textContent = h.title;
    body.textContent = h.body;
    again.hidden = !h.action;
    if (h.action) again.textContent = AGAIN[h.action] ?? 'Again';
    card.hidden = false;
    card.dataset.id = h.id;
    for (const [id, b] of buttons) b.el.setAttribute('aria-expanded', String(id === h.id));
    requestAnimationFrame(() => card.classList.add('is-open'));
    if (trigger && h.action) onAction(h.action, h);
  }
  function close({ focus = false } = {}) {
    if (!openId) return;
    const b = buttons.get(openId);
    openId = null;
    card.classList.remove('is-open');
    card.hidden = true;
    for (const x of buttons.values()) x.el.setAttribute('aria-expanded', 'false');
    if (focus) b?.el.focus({ preventScroll: true });
  }
  card.querySelector('.spot-card__close').addEventListener('click', () => close({ focus: true }));
  again.addEventListener('click', () => {
    const b = buttons.get(openId);
    if (b?.data.action) onAction(b.data.action, b.data);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && openId) close({ focus: true }); });
  addEventListener('pointerdown', e => {
    if (openId && !card.contains(e.target) && !e.target.closest?.('.spot')) close();
  });

  function button(h) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'spot';
    el.setAttribute('aria-expanded', 'false');
    el.setAttribute('aria-haspopup', 'dialog');
    el.innerHTML = `
      <span class="spot__rings" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="spot__arrow" aria-hidden="true"></span>
      <span class="spot__label"></span>`;
    el.querySelector('.spot__label').textContent = h.label;
    el.addEventListener('click', () => (openId === h.id ? close() : open(h)));
    layer.appendChild(el);
    return { el, data: h };
  }

  return {
    get openId() { return openId; },
    /** Buka kartu untuk hotspot id (mis. saat hewannya disentuh langsung di 3D), tanpa memicu aksi lagi. */
    show(id) {
      const b = buttons.get(id);
      if (b && openId !== id) open(b.data, false);
    },
    /**
     * @param active hotspot aktif dari activeHotspots(state)
     * @param project (h) → { x, y, onScreen, edge?, angle? } posisi layar jangkar; `edge`: ditempel di tepi layar, panah ke arah `angle`
     */
    update(active, project) {
      const ids = new Set(active.map(h => h.id));
      for (const [id, b] of buttons) {
        if (!ids.has(id)) {
          b.el.remove();
          buttons.delete(id);
          if (openId === id) close();
        }
      }
      for (const h of active) {
        const b = buttons.get(h.id) ?? (buttons.set(h.id, button(h)), buttons.get(h.id));
        const p = project(h);
        const on = p && p.onScreen;
        b.el.classList.toggle('is-off', !on);
        b.el.tabIndex = on ? 0 : -1;
        b.el.style.opacity = String(on ? Math.round(h.opacity * 1000) / 1000 : 0);
        b.el.classList.toggle('spot--edge', Boolean(p?.edge));
        if (p?.edge) b.el.style.setProperty('--edge-angle', `${p.angle.toFixed(3)}rad`);
        if (p) {
          b.el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
          b.el.classList.toggle('spot--left', p.x > innerWidth * 0.62);
        }
        if (openId === h.id && p) {
          card.style.setProperty('--x', `${Math.round(p.x)}px`);
          card.style.setProperty('--y', `${Math.round(p.y)}px`);
          card.classList.toggle('spot-card--left', p.x > innerWidth * 0.55);
        }
      }
    },
  };
}
