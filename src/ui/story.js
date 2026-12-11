/** Chapter sections: height = weight × 120vh, text sits in a sticky panel. */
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

/** Epilog "Full Circle" di panel sticky bab terakhir: kesimpulan perjalanan pohon. */
export function renderEpilogue(section, data) {
  const el = document.createElement('aside');
  el.className = 'epilogue';
  el.setAttribute('aria-labelledby', 'epilogue-title');
  el.setAttribute('aria-hidden', 'true');
  el.style.opacity = '0';
  const stages = data.stages
    .map(s => `<li class="epilogue__stage"><span class="epilogue__dot" aria-hidden="true"></span><span></span></li>`)
    .join('');
  el.innerHTML = `
    <p class="chapter__num">Epilogue</p>
    <h2 id="epilogue-title" tabindex="-1"></h2>
    <div class="epilogue__body"></div>
    <ol class="epilogue__stages" aria-label="The journey">${stages}</ol>
    <p class="epilogue__closing"></p>`;
  el.querySelector('h2').textContent = data.title;
  const body = el.querySelector('.epilogue__body');
  for (const text of data.paragraphs) {
    const p = document.createElement('p');
    p.textContent = text;
    body.appendChild(p);
  }
  el.querySelectorAll('.epilogue__stage span:last-child').forEach((s, i) => { s.textContent = data.stages[i]; });
  el.querySelector('.epilogue__closing').textContent = data.closing;
  section.querySelector('.chapter__sticky').appendChild(el);
  return el;
}

/** Opasitas & translateY teks bab aktif mengikuti state.textVisible; bab lain disembunyikan. */
export function applyTextState(sections, state, epilogue) {
  document.body.dataset.tone = state.textTone;
  if (epilogue) {
    const e = Math.round((state.epilogue ?? 0) * 1000) / 1000;
    epilogue.style.opacity = String(e);
    epilogue.style.transform = `translateY(${Math.round((1 - e) * 24)}px)`;
    epilogue.setAttribute('aria-hidden', String(e < 0.5));
    epilogue.classList.toggle('is-active', e > 0);
  }
  sections.forEach((s, i) => {
    const v = i === state.chapter.index ? state.textVisible : 0;
    const block = s.querySelector('.chapter__text');
    block.style.opacity = String(Math.round(v * 1000) / 1000);
    block.style.transform = `translateY(${Math.round((1 - v) * 24)}px)`;
  });
}
