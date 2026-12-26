import { opened, lenis, still, setActive } from './site.js';
import { createReel } from './reel.js';
const { gsap } = window;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ---------- Opening sentence ---------- */
if (!still) {
  const h1 = $('.hero h1');
  h1.setAttribute('aria-label', h1.textContent.trim());
  const split = node => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const parts = n.textContent.split(/(\s+)/).filter(Boolean).map(w => {
          if (/^\s+$/.test(w)) return document.createTextNode(' ');
          const o = document.createElement('span'); o.className = 'w'; o.ariaHidden = 'true';
          const i = document.createElement('span'); i.textContent = w; o.append(i);
          return o;
        });
        n.replaceWith(...parts);
      } else split(n);
    });
  };
  split(h1);
  const words = $$('.w > span', h1);
  gsap.set(words, { yPercent: 118 });
  gsap.set('.facts > div', { autoAlpha: 0, y: 24 });
  opened.then(() => {
    gsap.to(words, { yPercent: 0, duration: 1.05, stagger: 0.028, ease: 'power4.out' });
    gsap.to('.facts > div', { autoAlpha: 1, y: 0, duration: 0.9, delay: 0.45, stagger: 0.09, ease: 'power3.out' });
  });
}

/* ---------- Works: grid ---------- */
const works = $('#work'), grid = $('.grid'), reel = $('.reel');
const cards = $$('.grid .card');
const cols = $$('.grid__col');
const home = cards.map(c => c.parentElement);
// Two columns on tablets; the page is built with three.
const tablet = matchMedia('(min-width:601px) and (max-width:900px)');
function spread() {
  grid.style.gridTemplateColumns = tablet.matches ? 'repeat(2,minmax(0,1fr))' : '';
  cols[2].style.display = tablet.matches ? 'none' : '';
  const order = cards.slice().sort((a, b) => a.style.order - b.style.order);
  if (tablet.matches) {
    const h = [0, 0];
    order.forEach(c => { const i = $('img', c); const k = h[1] < h[0] ? 1 : 0; cols[k].append(c); h[k] += (i ? i.getAttribute('height') / i.getAttribute('width') : 0.72) + 0.3; });
  } else cards.forEach((c, i) => home[i].append(c));
}
spread();
tablet.addEventListener('change', spread);

if (!still) {
  gsap.set(cards, { autoAlpha: 0, scale: 0.94, y: 40 });
  const seen = new IntersectionObserver(list => {
    const now = list.filter(e => e.isIntersecting).map(e => e.target).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    now.forEach(c => seen.unobserve(c));
    if (now.length) gsap.to(now, { autoAlpha: 1, scale: 1, y: 0, duration: 1, stagger: 0.1, ease: 'power4.out', clearProps: 'transform' });
  }, { rootMargin: '0px 0px -8% 0px' });
  opened.then(() => cards.forEach(c => seen.observe(c)));
}

/* ---------- Switching between the grid and the rotating view ---------- */
const buttons = $$('.views button', works);
let on = false, rotating = null;
async function show(view) {
  const next = view === 'motion';
  if (next === on) return;
  if (next && !rotating) {
    try { rotating = createReel(works); rotating.onLost(() => show('grid')); }
    catch (err) { // no 3D on this device: keep the grid
      console.warn('Showing the grid instead:', err.message);
      $('.views', works).hidden = true;
      return;
    }
  }
  on = next;
  buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
  const out = next ? grid : reel, into = next ? reel : grid;
  if (!still) await gsap.to(out, { autoAlpha: 0, duration: 0.3, ease: 'power2.in' });
  if (next !== on) return;
  if (!next) rotating.stop();
  works.classList.toggle('is-reel', next);
  out.hidden = true; into.hidden = false;
  gsap.killTweensOf(into);
  gsap.set([out, into], { clearProps: 'all' });
  lenis?.resize();
  if (next) {
    if (lenis) lenis.scrollTo(works, { duration: 0.8, offset: 0 }); else works.scrollIntoView();
    rotating.start();
  } else {
    gsap.set(cards, { autoAlpha: 1, scale: 1, y: 0, clearProps: 'transform' });
    if (!still) gsap.from(cards, { autoAlpha: 0, y: 40, duration: 0.8, stagger: 0.05, ease: 'power4.out', clearProps: 'transform' });
  }
}
buttons.forEach(b => b.addEventListener('click', () => show(b.dataset.view)));

/* ---------- Bottom navigation follows the scroll ---------- */
let queued = false;
function onScroll() {
  queued = false;
  const r = works.getBoundingClientRect();
  setActive(r.top < innerHeight * 0.45 && r.bottom > innerHeight * 0.3 ? 'work' : 'home');
}
opened.then(() => {
  onScroll();
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
});
