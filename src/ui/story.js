/** Bagian bab: tinggi = weight × 120vh, teks berada di panel sticky. */
export function renderChapters(container, chapters) {
  const total = String(chapters.length).padStart(2, '0');
  return chapters.map((c, i) => {
    const section = document.createElement('section');
    section.className = 'chapter';
    section.dataset.id = c.id;
    section.style.height = `${c.weight * 120}vh`;
    section.setAttribute('aria-labelledby', `bab-${c.id}`);
    section.innerHTML = `
      <div class="chapter__sticky">
        <div class="chapter__text">
          <p class="chapter__num">${String(i + 1).padStart(2, '0')} / ${total}</p>
          <h2 id="bab-${c.id}" tabindex="-1"></h2>
          <p class="chapter__body"></p>
        </div>
      </div>`;
    section.querySelector('h2').textContent = c.title;
    section.querySelector('.chapter__body').textContent = c.body;
    container.appendChild(section);
    return section;
  });
}

/** Opasitas & translateY teks bab aktif mengikuti state.textVisible; bab lain disembunyikan. */
export function applyTextState(sections, state) {
  document.body.dataset.tone = state.textTone;
  sections.forEach((s, i) => {
    const v = i === state.chapter.index ? state.textVisible : 0;
    const block = s.querySelector('.chapter__text');
    block.style.opacity = String(Math.round(v * 1000) / 1000);
    block.style.transform = `translateY(${Math.round((1 - v) * 24)}px)`;
  });
}
