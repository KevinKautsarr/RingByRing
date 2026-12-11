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

/** Satu ScrollTrigger untuk seluruh cerita. */
export function initScroll({ trigger, motion, onProgress }) {
  const proxy = { p: 0 };
  let tween = null;
  const st = ScrollTrigger.create({
    trigger,
    start: 'top top',
    end: 'bottom bottom',
    scrub: motion.scrub,
    onUpdate(self) {
      if (motion.scrub !== false) return onProgress(self.progress);
      const target = snapProgress(self.progress);
      if (tween && tween.vars.p === target) return;
      tween?.kill();
      tween = gsap.to(proxy, { p: target, duration: 0.4, ease: 'power1.inOut', onUpdate: () => onProgress(proxy.p) });
    },
  });
  if (motion.scrub === false) {
    proxy.p = snapProgress(st.progress);
    onProgress(proxy.p);
  } else {
    onProgress(st.progress);
  }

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
    refresh() { ScrollTrigger.refresh(); },
    get progress() { return st.progress; },
  };
}
