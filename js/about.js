import { opened, still } from './site.js';
import { glitch } from './glitch.js';
const { gsap } = window;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

if (!still) {
  const parts = $$('.about__copy > *');
  gsap.set(parts, { autoAlpha: 0, y: 28 });
  gsap.set('.portrait', { clipPath: 'inset(100% 0% 0% 0% round 24px)' });
  opened.then(() => {
    gsap.to(parts, { autoAlpha: 1, y: 0, duration: 0.95, stagger: 0.07, ease: 'power4.out', clearProps: 'transform' });
    gsap.to('.portrait', { clipPath: 'inset(0% 0% 0% 0% round 24px)', duration: 1.3, ease: 'power4.inOut', clearProps: 'clipPath' });
  });
}

glitch($('.portrait'));

/* ---------- Moving row of photos ---------- */
const strip = $('.strip'), track = $('.strip__track'), set = $('.strip__set');
const items = $$('.strip li');
let x = 0, visible = false;
const speed = { v: 1 };
gsap.ticker.add((t, dt) => {
  if (!visible || still) return;
  const w = set.offsetWidth;
  x = (x - (dt / 1000) * 40 * speed.v) % w;
  track.style.transform = `translate3d(${x}px,0,0)`;
});
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '60px' }).observe(strip);
if (still) strip.style.overflowX = 'auto';

if (!still && matchMedia('(hover:hover)').matches) {
  const calm = { duration: 0.8, ease: 'power3.out', overwrite: 'auto' };
  items.forEach((li, i) => {
    li.addEventListener('pointerenter', () => {
      gsap.to(speed, { v: 0.12, duration: 0.6, overwrite: true });
      items.forEach((o, k) => {
        const d = k - i;
        // The photo under the cursor grows and its neighbours make room.
        gsap.to(o, d === 0
          ? { scale: 1.06, x: 0, zIndex: 2, opacity: 1, ...calm }
          : { scale: 0.97, x: Math.sign(d) * Math.max(0, 16 - Math.abs(d) * 3), zIndex: 1, opacity: 0.6, ...calm });
      });
    });
  });
  strip.addEventListener('pointerleave', () => {
    gsap.to(speed, { v: 1, duration: 1, overwrite: true });
    gsap.to(items, { scale: 1, x: 0, opacity: 1, duration: 0.9, ease: 'power3.out', overwrite: true });
  });
}
