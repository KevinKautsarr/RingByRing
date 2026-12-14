/** "Start again" button, tampil bila progress ≥ 0.97 (spec §14.2). */
export function createRestartButton(root, { onRestart }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'restart';
  btn.hidden = true;
  btn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18"><path d="M4 10a6 6 0 1 0 2-4.5M4 3v3.5h3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Start again</span>';
  btn.addEventListener('click', () => {
    const r = btn.getBoundingClientRect();
    onRestart({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  });
  root.appendChild(btn);
  return {
    update(progress) {
      btn.hidden = progress < 0.97;
    },
  };
}

/** Daftarkan properti CSS yang dianimasikan (radius iris & lubang); false bila browser tidak mendukung. */
function registerIrisProps() {
  if (typeof CSS === 'undefined' || !CSS.registerProperty) return false;
  for (const name of ['--iris', '--hole']) {
    try {
      CSS.registerProperty({ name, syntax: '<percentage>', inherits: false, initialValue: '0%' });
    } catch {
      // sudah terdaftar
    }
  }
  return true;
}

const EASE = 'cubic-bezier(0.7, 0, 0.2, 1)';

/**
 * Tirai "lingkar tahun" untuk menutupi lompatan ke awal (bukan scroll mundur melintasi semua bab):
 * menutup sebagai lingkaran yang membesar dari tombol, sebuah cincin tergambar bersama nama cerita,
 * lalu adegan awal terbuka dari tengah layar, melebar seperti lingkar tahun yang baru.
 */
export function createCurtain(root) {
  const el = document.createElement('div');
  el.className = 'curtain';
  el.setAttribute('aria-hidden', 'true');
  el.style.opacity = '0';
  el.innerHTML = '<div class="curtain__mark"><svg class="curtain__ring" viewBox="0 0 64 64" width="64" height="64">'
    + '<circle cx="32" cy="32" r="29" pathLength="1"/><circle cx="32" cy="32" r="20" pathLength="1"/>'
    + '<circle cx="32" cy="32" r="11" pathLength="1"/></svg><p class="curtain__word">Ring by Ring</p></div>';
  root.appendChild(el);
  const mark = el.firstElementChild;
  const iris = registerIrisProps() && typeof el.animate === 'function';
  const run = (target, frames, opts) => (typeof target.animate === 'function'
    ? target.animate(frames, { fill: 'forwards', ...opts }).finished.catch(() => {})
    : Promise.resolve());
  const fadeTo = (value, ms) => {
    const from = el.style.opacity;
    el.style.opacity = String(value);
    if (ms <= 0) return Promise.resolve();
    return run(el, [{ opacity: from }, { opacity: String(value) }], { duration: ms, easing: 'ease-in-out', fill: 'none' });
  };
  return {
    async cover(ms = 900, origin = null) {
      el.classList.add('is-active');
      if (!iris) return fadeTo(1, ms);
      if (origin) {
        el.style.setProperty('--ox', `${origin.x}px`);
        el.style.setProperty('--oy', `${origin.y}px`);
      }
      el.classList.add('is-iris');
      el.style.opacity = '1';
      // cincin mulai tergambar saat iris hampir menutup layar
      const draw = run(mark, [{ opacity: 0, transform: 'scale(0.92)' }, { opacity: 1, transform: 'none' }],
        { duration: 700, delay: ms * 0.55, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
      el.querySelectorAll('circle').forEach((c, i) => run(c, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
        { duration: 900, delay: ms * 0.5 + i * 140, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }));
      await run(el, [{ '--iris': '0%' }, { '--iris': '150%' }], { duration: ms, easing: EASE });
      el.classList.remove('is-iris');
      await draw;
      await new Promise(r => setTimeout(r, 250));
    },
    async reveal(ms = 1300) {
      if (!iris) {
        await fadeTo(0, ms);
        el.classList.remove('is-active');
        return;
      }
      await run(mark, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.08)' }], { duration: 320, easing: 'ease-in' });
      el.classList.add('is-opening');
      await run(el, [{ '--hole': '0%' }, { '--hole': '160%' }], { duration: ms, easing: 'cubic-bezier(0.55, 0, 0.25, 1)' });
      el.style.opacity = '0';
      el.classList.remove('is-opening', 'is-active');
      el.getAnimations?.({ subtree: true }).forEach(a => a.cancel());
    },
  };
}

/** Urutan "Start again": tirai → lompat ke awal → tirai dibuka → fokus ke judul intro. */
export async function runRestart({ curtain, jumpToTop, focus, reducedMotion, origin = null }) {
  if (reducedMotion) {
    jumpToTop();
    focus();
    return;
  }
  await curtain.cover(undefined, origin);
  jumpToTop();
  // beri dua frame agar adegan intro sudah tergambar sebelum tirai dibuka
  await new Promise(r => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => requestAnimationFrame(r)) : r()));
  await curtain.reveal();
  focus();
}
