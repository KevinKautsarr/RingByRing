// Tampilan saat menunggang: petunjuk kendali (kiri bawah, memudar setelah 6 dtk atau saat kendali pertama
// disentuh), tombol "Land" (kanan atas), dan pengumuman untuk pembaca layar. Gaya kartu titik-ketuk.

export function createRideHud(root, { onLand }) {
  const el = document.createElement('div');
  el.className = 'ride-hud';
  el.innerHTML = `
    <div class="ride-hud__hint" role="note">
      <p class="spot-card__kicker">Riding</p>
      <dl class="ride-hud__keys">
        <div><dt><kbd>W</kbd><kbd>S</kbd></dt><dd>Speed</dd></div>
        <div><dt><kbd>A</kbd><kbd>D</kbd></dt><dd>Turn</dd></div>
        <div><dt><kbd>Space</kbd><kbd>Shift</kbd></dt><dd>Up and down</dd></div>
        <div><dt>Drag</dt><dd>Look around</dd></div>
        <div><dt><kbd>Esc</kbd></dt><dd>Land</dd></div>
      </dl>
    </div>
    <button type="button" class="ride-hud__land">Land</button>
    <p class="ride-hud__live" aria-live="polite"></p>`;
  root.appendChild(el);
  const hint = el.querySelector('.ride-hud__hint');
  const land = el.querySelector('.ride-hud__land');
  const live = el.querySelector('.ride-hud__live');
  land.addEventListener('click', () => onLand());
  // jangan sampai klik tombol dianggap seretan pandangan
  land.addEventListener('pointerdown', e => e.stopPropagation());
  let shown = 0, faded = false;
  const fade = () => { if (!faded) { faded = true; hint.classList.add('is-faded'); } };

  return {
    show() {
      el.classList.add('is-on');
      shown = performance.now();
      live.textContent = 'Flying. Press Esc to land.';
    },
    /** Panggil tiap frame dengan masukan saat ini: petunjuk memudar saat kendali pertama atau setelah 6 dtk. */
    update(input) {
      if (faded || !shown) return;
      if (input.throttle || input.turn || input.climb || performance.now() - shown > 6000) fade();
    },
    setPhase(phase) {
      const back = phase === 'returning' || phase === 'landing';
      land.disabled = back;
      land.textContent = back ? 'Landing…' : 'Land';
      if (phase === 'returning') live.textContent = 'Flying home to land.';
    },
    dispose() {
      el.classList.remove('is-on');
      setTimeout(() => el.remove(), 400);
    },
  };
}
