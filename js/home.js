import { opened, lenis, still, setActive } from './site.js';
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

/* ---------- Works: rotating view ---------- */
const slides = $$('.slide'), infos = $$('.info');
const n = slides.length;
const HOLD = 4.4;
let on = false, visible = false, hover = false, drag = null, pos = 0, active = -1, turn = null, rest = 0, width = 0, step = 0, bend = 0, lastPos = 0;
const wrap = d => ((d + n / 2) % n + n) % n - n / 2;

function measure() {
  const h = $('.reel__track').clientHeight, w = reel.clientWidth;
  width = w < 700 ? Math.min(w * 0.76, h * 0.8) : Math.min(w * 0.36, h * 0.92);
  step = width + (w < 700 ? 10 : 16);
  reel.style.setProperty('--card', `${Math.round(width)}px`);
  slides.forEach(s => { s.style.width = `${width}px`; s.style.marginLeft = `${-width / 2}px`; });
}
function draw() {
  // The turn follows how fast the row is moving, so it settles flat.
  bend += ((pos - lastPos) * 220 - bend) * 0.12;
  lastPos = pos;
  slides.forEach((s, i) => {
    const d = wrap(i - pos), a = Math.min(Math.abs(d), 1);
    s.style.visibility = Math.abs(d) * step > reel.clientWidth / 2 + width ? 'hidden' : 'visible';
    s.style.transform = `translate3d(${d * step}px,0,0) rotateY(${gsap.utils.clamp(-24, 24, bend)}deg)`;
    s.lastElementChild.style.opacity = a * 0.62;
  });
  const now = ((Math.round(pos) % n) + n) % n;
  if (now !== active) {
    const forward = active < 0 || wrap(now - active) > 0;
    const old = infos[active];
    if (old) gsap.to(old, { autoAlpha: 0, x: forward ? -24 : 24, duration: 0.3, overwrite: true });
    gsap.fromTo(infos[now], { autoAlpha: 0, x: forward ? 24 : -24 }, { autoAlpha: 1, x: 0, duration: still ? 0 : 0.6, delay: old ? 0.12 : 0, ease: 'power3.out', overwrite: true });
    active = now;
    slides.forEach((s, i) => { s.classList.toggle('is-on', i === now); s.tabIndex = i === now ? 0 : -1; });
    rest = 0;
  }
}
function goTo(p) {
  turn?.kill();
  const o = { p: pos };
  turn = gsap.to(o, { p, duration: still ? 0 : 1.25, ease: 'power3.inOut', onUpdate: () => { pos = o.p; }, onComplete: () => { pos = p; turn = null; rest = 0; } });
}
gsap.ticker.add((t, dt) => {
  if (!on || !visible) return;
  if (!turn && !drag && !hover && !still) { rest += dt / 1000; if (rest > HOLD) goTo(Math.round(pos) + 1); }
  draw();
});

reel.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && e.target.closest) hover = true; });
reel.addEventListener('pointerleave', () => { hover = false; });
reel.addEventListener('pointerdown', e => {
  if (e.button || e.target.closest('.reel__info')) return;
  turn?.kill(); turn = null;
  drag = { x: e.clientX, pos, id: e.pointerId, moved: false, v: 0, lx: e.clientX, lt: e.timeStamp };
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  if (!drag.moved && Math.abs(dx) > 6) { drag.moved = true; reel.classList.add('is-drag'); }
  if (!drag.moved) return;
  pos = drag.pos - dx / step;
  const dt = e.timeStamp - drag.lt;
  if (dt > 0) { drag.v = 0.6 * drag.v + 0.4 * ((e.clientX - drag.lx) / dt); drag.lx = e.clientX; drag.lt = e.timeStamp; }
});
let justDragged = false;
const drop = e => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  reel.classList.remove('is-drag');
  if (d.moved) { justDragged = true; setTimeout(() => { justDragged = false; }, 60); }
  const flick = Math.abs(d.v) > 0.35 ? -Math.sign(d.v) * 0.5 : 0;
  if (d.moved || !Number.isInteger(pos)) goTo(Math.round(pos + flick));
};
addEventListener('pointerup', drop);
addEventListener('pointercancel', drop);
reel.addEventListener('dragstart', e => e.preventDefault());
reel.addEventListener('click', e => {
  const s = e.target.closest('.slide');
  if (!s) return;
  const i = slides.indexOf(s);
  if (justDragged) { e.preventDefault(); return; }
  if (i !== active) { e.preventDefault(); goTo(Math.round(pos) + Math.round(wrap(i - pos))); }
});
let wheelLock = 0;
reel.addEventListener('wheel', e => {
  if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault();
  if (e.timeStamp < wheelLock || Math.abs(e.deltaX) < 8) return;
  wheelLock = e.timeStamp + 900;
  goTo(Math.round(pos) + Math.sign(e.deltaX));
}, { passive: false });
reel.addEventListener('keydown', e => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d) { e.preventDefault(); goTo(Math.round(pos) + d); }
});

/* ---------- Switching between the two ---------- */
const buttons = $$('.views button', works);
function setDark() {
  const r = works.getBoundingClientRect();
  document.body.classList.toggle('is-dark', on && r.top < innerHeight * 0.55 && r.bottom > innerHeight * 0.45);
}
async function show(view) {
  const next = view === 'motion';
  if (next === on) return;
  on = next;
  buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
  if (next) $$('img[data-src]', reel).forEach(i => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
  const out = next ? grid : reel, into = next ? reel : grid;
  if (!still) await gsap.to(out, { autoAlpha: 0, y: next ? 30 : 0, duration: 0.35, ease: 'power2.in' });
  if ((view === 'motion') !== on) return;
  out.hidden = true; into.hidden = false;
  gsap.set(out, { clearProps: 'all' });
  lenis?.resize();
  gsap.killTweensOf(into);
  gsap.set(into, { clearProps: 'all' });
  if (next) {
    measure(); active = -1; bend = 0; draw();
    if (lenis) lenis.scrollTo(works, { duration: 0.9, offset: -14 }); else works.scrollIntoView();
    if (!still) {
      const o = { p: Math.round(pos) - 1.6 };
      const end = Math.round(pos);
      pos = lastPos = o.p;
      turn = gsap.to(o, { p: end, duration: 1.5, ease: 'power4.out', onUpdate: () => { pos = o.p; }, onComplete: () => { pos = end; turn = null; } });
      gsap.from(reel, { autoAlpha: 0, duration: 0.5 });
    }
  } else {
    gsap.set(cards, { autoAlpha: 1, scale: 1, y: 0, clearProps: 'transform' });
    if (!still) gsap.from(cards, { autoAlpha: 0, y: 40, duration: 0.8, stagger: 0.05, ease: 'power4.out', clearProps: 'transform' });
  }
  setDark();
}
buttons.forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
addEventListener('resize', () => { if (on) { measure(); draw(); } });
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(reel);

/* ---------- Bottom navigation follows the scroll ---------- */
let queued = false;
function onScroll() {
  queued = false;
  setDark();
  const r = works.getBoundingClientRect();
  setActive(r.top < innerHeight * 0.45 && r.bottom > innerHeight * 0.3 ? 'work' : 'home');
}
opened.then(() => {
  onScroll();
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
});
