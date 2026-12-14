/**
 * Navigasi bab di kanan layar: satu "ruas" per bab yang terisi mengikuti progres (seperti lingkar
 * tahun yang bertambah), judul bab aktif selalu terlihat, judul lain muncul saat nav disorot/difokus.
 */
export function createProgressNav(root, chapters, { onSelect }) {
  const total = String(chapters.length).padStart(2, '0');
  const nav = document.createElement('nav');
  nav.className = 'nav';
  nav.setAttribute('aria-label', 'Story chapters');
  const count = document.createElement('p');
  count.className = 'nav__count';
  count.setAttribute('aria-hidden', 'true');
  const list = document.createElement('ol');
  const items = chapters.map((c, i) => {
    const li = document.createElement('li');
    li.className = 'nav__item';
    li.style.setProperty('--fill', '0');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nav__btn';
    b.setAttribute('aria-label', `Chapter ${i + 1}: ${c.title}`);
    b.innerHTML = '<span class="nav__label" aria-hidden="true"></span><span class="nav__tick" aria-hidden="true"></span>';
    b.querySelector('.nav__label').textContent = c.title;
    b.addEventListener('click', () => onSelect(i));
    li.appendChild(b);
    list.appendChild(li);
    return { li, b };
  });
  nav.append(count, list);
  root.appendChild(nav);

  let active = -1;
  const fills = items.map(() => -1);
  return {
    /** @param local progres di dalam bab aktif (0–1), untuk isi ruas */
    setActive(index, local = 0) {
      if (index !== active) {
        items[active]?.b.removeAttribute('aria-current');
        items[active]?.li.classList.remove('is-active');
        items[index]?.b.setAttribute('aria-current', 'step');
        items[index]?.li.classList.add('is-active');
        count.textContent = `${String(index + 1).padStart(2, '0')} / ${total}`;
        active = index;
      }
      items.forEach(({ li }, i) => {
        const f = i < index ? 1 : i > index ? 0 : Math.round(local * 100) / 100;
        if (f !== fills[i]) {
          li.style.setProperty('--fill', String(f));
          fills[i] = f;
        }
      });
    },
  };
}

const TYPING = /^(INPUT|TEXTAREA|SELECT)$/;

/** Panah atas/bawah, PageUp/PageDown, Home/End berpindah antarbab. Mengembalikan fungsi pelepas. */
export function bindChapterKeys(target, { count, current, go }) {
  const onKey = e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target;
    if (el && (TYPING.test(el.tagName ?? '') || el.isContentEditable)) return;
    const i = current();
    let next;
    switch (e.key) {
      case 'ArrowDown': case 'PageDown': next = Math.min(count, i + 1); break;
      case 'ArrowUp': case 'PageUp': next = Math.max(0, i - 1); break;
      case 'Home': next = 0; break;
      case 'End': next = count - 1; break;
      default: return;
    }
    e.preventDefault();
    go(next);
  };
  target.addEventListener('keydown', onKey);
  return () => target.removeEventListener('keydown', onKey);
}
