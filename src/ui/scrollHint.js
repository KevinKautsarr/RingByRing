/** "Gulir untuk memulai": hilang permanen setelah progress > 0.02 (spec §14.1). */
export function createScrollHint(root) {
  const el = document.createElement('div');
  el.className = 'scroll-hint';
  el.innerHTML = '<span>Gulir untuk memulai</span><svg aria-hidden="true" viewBox="0 0 16 24" width="16" height="24"><path d="M8 3v16M2 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  root.appendChild(el);
  let done = false;
  return {
    update(progress) {
      if (progress > 0.02) done = true;
      el.hidden = done;
    },
  };
}
