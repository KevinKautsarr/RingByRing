const RINGS = 5;
const NS = 'http://www.w3.org/2000/svg';
export const FAIL_MESSAGE = "Couldn't load the 3D scene. Showing the illustrated version.";

/** Layar muat: lingkaran lingkar-tahun yang tergambar sesuai progres (spec §5). */
export function createLoader(root) {
  const el = document.createElement('div');
  el.className = 'loader';
  el.setAttribute('role', 'progressbar');
  el.setAttribute('aria-label', 'Loading the scene');
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', '100');
  el.setAttribute('aria-valuenow', '0');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.setAttribute('aria-hidden', 'true');
  const rings = [];
  for (let i = 0; i < RINGS; i++) {
    const r = 12 + i * 10 + (i % 2) * 1.5;
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', '60');
    c.setAttribute('cy', '60');
    c.setAttribute('r', String(r));
    c.setAttribute('class', 'loader__ring');
    const len = 2 * Math.PI * r;
    c.style.strokeDasharray = String(len);
    c.style.strokeDashoffset = String(len);
    c.setAttribute('transform', `rotate(${-90 + i * 37} 60 60)`);
    svg.appendChild(c);
    rings.push({ c, len });
  }
  const msg = document.createElement('p');
  msg.className = 'loader__msg';
  msg.setAttribute('aria-live', 'polite');
  el.append(svg, msg);
  root.appendChild(el);

  return {
    el,
    /** Cincin dalam terisi lebih dulu, seperti pohon yang tumbuh dari dalam. */
    setProgress(p) {
      const v = Math.min(1, Math.max(0, p));
      el.setAttribute('aria-valuenow', String(Math.round(v * 100)));
      rings.forEach(({ c, len }, i) => {
        const local = Math.min(1, Math.max(0, v * RINGS - i));
        c.style.strokeDashoffset = String(len * (1 - local));
      });
    },
    fail(message) {
      msg.textContent = message;
      el.classList.add('is-failed');
      setTimeout(() => el.remove(), 2500);
    },
    done() {
      el.classList.add('is-done');
      setTimeout(() => el.remove(), 700);
    },
  };
}

/** Pilih jalur 3D atau gambar statis. Tidak pernah reject. */
export async function boot({ hasWebGL, load, loader, showStatic, timeoutMs = 20000 }) {
  if (!hasWebGL) {
    loader.done();
    showStatic();
    return 'static';
  }
  let timer;
  // Promise.race tidak membatalkan load(): sinyal ini memberi tahu pekerjaan yang terlambat agar berhenti.
  const controller = new AbortController();
  try {
    await Promise.race([
      load(controller.signal),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs); }),
    ]);
    loader.setProgress(1);
    loader.done();
    return '3d';
  } catch (err) {
    controller.abort();
    console.warn('[lingkar-waktu] 3D gagal dimuat:', err);
    loader.fail(FAIL_MESSAGE);
    showStatic();
    return 'static';
  } finally {
    clearTimeout(timer);
  }
}

const ALT = {
  intro: 'A small island floating in a dusk sky, empty and quiet.',
  biji: 'A cutaway of the soil reveals a single glowing seed.',
  tunas: 'A small sprout with two leaves breaks through the soil.',
  tumbuh: 'A young tree grows tall in the middle of the island.',
  semi: 'A leafy tree covered in pink spring blossoms.',
  panas: 'A deep green tree under a blue summer sky.',
  gugur: 'Orange and red leaves falling from the tree.',
  dingin: 'A bare tree on a snow-covered island.',
  tumbang: 'The tree crashing down in a storm at night.',
  rumah: 'The fallen trunk, covered in moss and mushrooms, with a new seed beside it.',
};

/** Versi tanpa WebGL: satu gambar render per bab, canvas dihapus. */
export function showStatic(sections, chapters) {
  document.getElementById('scene')?.remove();
  document.body.classList.add('is-static');
  sections.forEach((s, i) => {
    const c = chapters[i];
    const img = document.createElement('img');
    img.src = `/stills/${c.id}.webp`;
    img.alt = `${c.title}: ${ALT[c.id] ?? c.body}`;
    img.width = 1600;
    img.height = 1000;
    img.loading = i === 0 ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.className = 'chapter__still';
    s.querySelector('.chapter__sticky').prepend(img);
    const text = s.querySelector('.chapter__text');
    text.style.opacity = '1';
    text.style.transform = 'none';
  });
}
