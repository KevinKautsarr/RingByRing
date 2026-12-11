/** Titik navigasi bab (kanan layar). */
export function createProgressNav(root, chapters, { onSelect }) {
  const nav = document.createElement('nav');
  nav.className = 'nav';
  nav.setAttribute('aria-label', 'Story chapters');
  const list = document.createElement('ol');
  const dots = chapters.map((c, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nav__dot';
    b.setAttribute('aria-label', `Chapter ${i + 1}: ${c.title}`);
    b.addEventListener('click', () => onSelect(i));
    li.appendChild(b);
    list.appendChild(li);
    return b;
  });
  nav.appendChild(list);
  root.appendChild(nav);
  let active = -1;
  return {
    setActive(index) {
      if (index === active) return;
      dots[active]?.removeAttribute('aria-current');
      dots[index]?.setAttribute('aria-current', 'step');
      active = index;
    },
  };
}
