import { opened, still } from './site.js';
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

/* ---------- Moving row of photos ---------- */
const strip = $('.strip'), track = $('.strip__track'), set = $('.strip__set');
const items = $$('.strip li'), pics = items.map(li => $('img', li));
let x = 0, visible = false;
const speed = { v: 1 };
let lastY = scrollY, skew = 0;
gsap.ticker.add((t, dt) => {
  if (!visible || still) return;
  const w = set.offsetWidth;
  x = (x - (dt / 1000) * 62 * speed.v) % w;
  const scrolled = scrollY - lastY; lastY = scrollY;
  skew += (gsap.utils.clamp(-7, 7, scrolled * 0.16) - skew) * 0.1;
  track.style.transform = `translate3d(${x}px,0,0) skewX(${skew.toFixed(2)}deg)`;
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
        // The photo under the cursor grows and its neighbours lean out of the way.
        gsap.to(o, d === 0
          ? { scale: 1.09, x: 0, rotation: 0, zIndex: 2, opacity: 1, ...calm }
          : { scale: 0.95, x: Math.sign(d) * Math.max(0, 26 - Math.abs(d) * 5), rotation: Math.sign(d) * Math.max(0, 2.6 - Math.abs(d) * 0.7), zIndex: 1, opacity: 0.55, ...calm });
      });
    });
    li.addEventListener('pointermove', e => {
      const r = li.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      gsap.to(li, { rotationY: px * 11, rotationX: -py * 9, transformPerspective: 900, duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
      gsap.to(pics[i], { xPercent: -px * 9, yPercent: -py * 9, scale: 1.2, duration: 0.7, ease: 'power3.out', overwrite: true });
    });
    li.addEventListener('pointerleave', () => {
      gsap.to(pics[i], { xPercent: 0, yPercent: 0, scale: 1.12, duration: 0.9, ease: 'power3.out', overwrite: true });
      gsap.to(li, { rotationX: 0, rotationY: 0, duration: 0.9, ease: 'power3.out' });
    });
  });
  strip.addEventListener('pointerleave', () => {
    gsap.to(speed, { v: 1, duration: 1, overwrite: true });
    gsap.to(items, { scale: 1, x: 0, rotation: 0, rotationX: 0, rotationY: 0, opacity: 1, duration: 0.9, ease: 'power3.out', overwrite: true });
  });
}
