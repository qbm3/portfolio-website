import { opened, lenis, still } from './site.js';
const { gsap } = window;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

if (!still) {
  gsap.set('.case__head > *', { autoAlpha: 0, y: 40 });
  opened.then(() => gsap.to('.case__head > *', { autoAlpha: 1, y: 0, duration: 1, stagger: 0.1, ease: 'power4.out', clearProps: 'transform' }));
  const later = $$('.tile:not(:first-child), .next .card');
  gsap.set(later, { autoAlpha: 0, y: 50 });
  const seen = new IntersectionObserver(list => {
    const now = list.filter(e => e.isIntersecting).map(e => e.target);
    now.forEach(t => seen.unobserve(t));
    if (now.length) gsap.to(now, { autoAlpha: 1, y: 0, duration: 1, stagger: 0.09, ease: 'power4.out', clearProps: 'transform' });
  }, { rootMargin: '0px 0px -6% 0px' });
  later.forEach(t => seen.observe(t));
}

/* ---------- First picture walks through the website ---------- */
const screens = $$('.screens img');
if (screens.length > 1 && !still) {
  let now = 0, shown = false;
  new IntersectionObserver(([e]) => { shown = e.isIntersecting; }).observe($('.screens'));
  const step = () => {
    gsap.delayedCall(2.6, step);
    const next = (now + 1) % screens.length;
    if (!shown || !screens[next].complete || !screens[next].naturalWidth) { screens[next].loading = 'eager'; return; }
    gsap.set(screens[next], { visibility: 'visible' });
    gsap.fromTo(screens[next], { yPercent: 100 }, { yPercent: 0, duration: 1.1, ease: 'power4.inOut' });
    const old = screens[now];
    gsap.fromTo(old, { yPercent: 0 }, { yPercent: -100, duration: 1.1, ease: 'power4.inOut', onComplete: () => gsap.set(old, { visibility: 'hidden' }) });
    now = next;
  };
  opened.then(() => gsap.delayedCall(1.8, step));
}

/* ---------- Notes beside the pictures follow the scroll ---------- */
const notes = $$('.note'), tiles = $('.tiles');
const wide = matchMedia('(min-width:801px)');
const starts = [0, 0.3, 0.66];
const fill = $('.bar__fill');
let queued = false;
function onScroll() {
  queued = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  fill.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0})`;
  const r = tiles.getBoundingClientRect();
  const p = (innerHeight * 0.45 - r.top) / r.height;
  const k = starts.reduce((a, s, i) => (p >= s ? i : a), 0);
  notes.forEach((n, i) => {
    n.classList.toggle('is-on', i === k);
    if (wide.matches) $('button', n).setAttribute('aria-expanded', i === k); else $('button', n).removeAttribute('aria-expanded');
  });
}
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener('resize', onScroll);
onScroll();
notes.forEach((n, i) => $('button', n).addEventListener('click', () => {
  if (!wide.matches) return;
  const r = tiles.getBoundingClientRect();
  const y = scrollY + r.top + r.height * (starts[i] + 0.02) - innerHeight * 0.45;
  if (lenis) lenis.scrollTo(Math.max(0, y), { duration: 1.2 }); else scrollTo(0, y);
}));

/* ---------- Bottom bar opens the menu ---------- */
const dock = $('.dock--case'), bar = $('.bar'), menu = $('.menu'), openBtn = $('.bar__menu'), closeBtn = $('.menu__close');
const links = $$('.menu .pill__link');
let isOpen = false;
menu.inert = true;
const speed = still ? 0 : 1;
function toggle(state, focus = true) {
  if (state === isOpen) return;
  isOpen = state;
  openBtn.setAttribute('aria-expanded', state);
  dock.classList.toggle('is-open', state);
  bar.inert = state; menu.inert = !state;
  const pill = $('.pill', menu);
  gsap.killTweensOf([bar, menu, pill, links, closeBtn]);
  if (state) {
    gsap.to(bar, { autoAlpha: 0, scale: 0.92, duration: 0.25 * speed, ease: 'power2.in' });
    gsap.set(menu, { autoAlpha: 1 });
    gsap.fromTo(pill, { autoAlpha: 0, scaleX: 0.82, scaleY: 0.92 }, { autoAlpha: 1, scaleX: 1, scaleY: 1, duration: 0.7 * speed, delay: 0.1 * speed, ease: 'power4.out' });
    gsap.fromTo(links, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6 * speed, delay: 0.16 * speed, stagger: 0.04 * speed, ease: 'power4.out' });
    gsap.fromTo(closeBtn, { autoAlpha: 0, scale: 0.2, rotation: -120 }, { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.7 * speed, delay: 0.22 * speed, ease: 'power4.out' });
    if (focus) closeBtn.focus({ preventScroll: true });
  } else {
    gsap.to(closeBtn, { scale: 0.2, rotation: -120, autoAlpha: 0, duration: 0.28 * speed, ease: 'power2.in' });
    gsap.to(menu, { autoAlpha: 0, duration: 0.25 * speed, delay: 0.06 * speed });
    gsap.to(bar, { autoAlpha: 1, scale: 1, duration: 0.6 * speed, delay: 0.16 * speed, ease: 'power4.out' });
    if (focus) openBtn.focus({ preventScroll: true });
  }
}
openBtn.addEventListener('click', () => toggle(true));
closeBtn.addEventListener('click', () => toggle(false));
addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });
document.addEventListener('pointerdown', e => { if (isOpen && !dock.contains(e.target)) toggle(false, false); });
