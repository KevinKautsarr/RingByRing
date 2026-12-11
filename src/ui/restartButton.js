/** Tombol "Ulangi dari awal", tampil bila progress ≥ 0.97 (spec §14.2). */
export function createRestartButton(root, { onRestart }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'restart';
  btn.hidden = true;
  btn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18"><path d="M4 10a6 6 0 1 0 2-4.5M4 3v3.5h3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Ulangi dari awal</span>';
  btn.addEventListener('click', () => onRestart());
  root.appendChild(btn);
  return {
    update(progress) {
      btn.hidden = progress < 0.97;
    },
  };
}

/** Tirai layar penuh untuk menutupi lompatan ke awal (bukan scroll mundur melintasi semua bab). */
export function createCurtain(root) {
  const el = document.createElement('div');
  el.className = 'curtain';
  el.setAttribute('aria-hidden', 'true');
  el.style.opacity = '0';
  root.appendChild(el);
  const to = (value, ms) => {
    const from = el.style.opacity;
    el.style.opacity = String(value);
    if (!el.animate || ms <= 0) return Promise.resolve();
    return el.animate([{ opacity: from }, { opacity: String(value) }], { duration: ms, easing: 'ease-in-out' })
      .finished.catch(() => {});
  };
  return {
    cover: (ms = 700) => { el.classList.add('is-active'); return to(1, ms); },
    reveal: async (ms = 1100) => { await to(0, ms); el.classList.remove('is-active'); },
  };
}

/** Urutan "Ulangi dari awal": tirai → lompat ke awal → tirai dibuka → fokus ke judul intro. */
export async function runRestart({ curtain, jumpToTop, focus, reducedMotion }) {
  if (reducedMotion) {
    jumpToTop();
    focus();
    return;
  }
  await curtain.cover();
  jumpToTop();
  // beri dua frame agar adegan intro sudah tergambar sebelum tirai dibuka
  await new Promise(r => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => requestAnimationFrame(r)) : r()));
  await curtain.reveal();
  focus();
}
