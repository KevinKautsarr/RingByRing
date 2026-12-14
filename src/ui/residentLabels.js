// Label penghuni batang tumbang: pin yang mengikuti posisi 3D tiap hewan (diproyeksikan oleh pemanggil).
// Label penghuni di atas batang mengarah ke atas, penghuni di bawah/samping mengarah ke bawah.
const BELOW = new Set(['mouse', 'frog', 'fungi']);
// kartu yang berdekatan di layar diberi tingkat lebih tinggi supaya tidak saling menutup
const HIGH = new Set(['seedling', 'frog']);

export function createResidentLabels(root, residents) {
  const wrap = document.createElement('div');
  wrap.className = 'residents';
  wrap.setAttribute('role', 'list');
  wrap.setAttribute('aria-label', 'Who lives in the fallen log');
  wrap.hidden = true;

  const pins = residents.map(r => {
    const el = document.createElement('div');
    el.className = `resident resident--${BELOW.has(r.id) ? 'down' : 'up'}${HIGH.has(r.id) ? ' resident--high' : ''}`;
    el.setAttribute('role', 'listitem');
    el.dataset.id = r.id;
    el.innerHTML = `
      <span class="resident__dot" aria-hidden="true"></span>
      <button type="button" class="resident__card" aria-expanded="false">
        <span class="resident__name"></span>
        <span class="resident__benefit"></span>
      </button>`;
    el.querySelector('.resident__name').textContent = r.name;
    el.querySelector('.resident__benefit').textContent = r.benefit;
    const btn = el.querySelector('button');
    btn.addEventListener('click', () => {
      const open = !el.classList.contains('is-open');
      el.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
    wrap.appendChild(el);
    return el;
  });
  root.appendChild(wrap);

  return {
    /** @param points posisi layar (px) per penghuni: { x, y, onScreen } */
    update(state, points) {
      const o = state.residentLabels ?? 0;
      wrap.hidden = o <= 0;
      if (wrap.hidden) return;
      wrap.style.opacity = String(Math.round(o * 1000) / 1000);
      pins.forEach((el, k) => {
        const p = points[k];
        const inNow = (state.residents?.[k] ?? 0) > 0.5 && p?.onScreen;
        el.classList.toggle('is-in', Boolean(inNow));
        if (p) el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
      });
    },
  };
}
