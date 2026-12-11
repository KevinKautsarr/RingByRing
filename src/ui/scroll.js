import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { chapterRanges, getChapterState } from '../core/chapters.js';

gsap.registerPlugin(ScrollTrigger);

const RANGES = chapterRanges();
// Titik "diam" tiap bab saat reduced-motion: tengah bab, kecuali bab tepi yang teksnya di [0, 0.4].
const restLocal = id => (id === 'intro' || id === 'rumah' ? 0.2 : 0.5);
export function snapProgress(p) {
  const { index, id } = getChapterState(p);
  const r = RANGES[index];
  return r.start + (r.end - r.start) * restLocal(id);
}

/**
 * Satu ScrollTrigger untuk seluruh cerita.
 * - Normal: `onProgress` menerima progres scroll mentah (inersia ditambahkan di loop render).
 * - Reduced motion (`scrub === false`): progres di-snap ke titik diam bab; perpindahan bab memakai
 *   `fade(swap)` (crossfade visual 400 ms dari pemanggil) lalu loncat langsung, tanpa melintasi bab lain.
 */
export function initScroll({ trigger, motion, onProgress, fade = swap => swap() }) {
  const snapped = motion.scrub === false;
  let current = 0;
  let ready = false; // ScrollTrigger memanggil onRefresh saat dibuat, sebelum progres awal di-set
  const emit = p => { current = p; onProgress(p); };
  function handle(raw) {
    if (!ready) return;
    if (!snapped) return emit(raw);
    const target = snapProgress(raw);
    if (target === current) return;
    fade(() => emit(target));
  }
  const st = ScrollTrigger.create({
    trigger,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: self => handle(self.progress),
    onRefresh: self => handle(self.progress),
  });
  emit(snapped ? snapProgress(st.progress) : st.progress);
  ready = true;

  const yFor = p => st.start + (st.end - st.start) * p;
  return {
    scrollToChapter(index) {
      const r = RANGES[index];
      const y = yFor(r.start + (r.end - r.start) * restLocal(r.id));
      window.scrollTo({ top: y, behavior: motion.reducedMotion ? 'auto' : 'smooth' });
    },
    scrollToTop(duration) {
      if (duration <= 0) return Promise.resolve(window.scrollTo(0, 0));
      const s = { y: window.scrollY };
      return new Promise(resolve => {
        gsap.to(s, { y: 0, duration, ease: 'power2.inOut', onUpdate: () => window.scrollTo(0, s.y), onComplete: resolve });
      });
    },
    refresh() {
      ScrollTrigger.refresh();
      handle(st.progress);
    },
    /** Progres yang sedang ditampilkan (sudah di-snap saat reduced motion). */
    get progress() { return current; },
    /** Untuk test & debug: perlakukan `raw` seolah berasal dari ScrollTrigger. */
    setRaw: handle,
  };
}
