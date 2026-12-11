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
