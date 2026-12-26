// Shared by every page: page load, page changes, bottom navigation, clock, small messages.
const { gsap } = window;
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const store = {
  get: k => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
};
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const lenis = still ? null : new window.Lenis({ duration: 1.1, anchors: false });
if (lenis) {
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

/* ---------- Light and dark ---------- */
const themeButton = $('.theme');
function paintTheme(mode) {
  root.dataset.theme = mode;
  $('meta[name=theme-color]').content = mode === 'dark' ? '#141414' : '#ffffff';
  themeButton.setAttribute('aria-label', mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
}
const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };
paintTheme(root.dataset.theme);
themeButton.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', next); } catch { /* private mode */ }
  paintTheme(next);
});
// Until the visitor picks one, follow their device.
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => { if (!saved()) paintTheme(e.matches ? 'dark' : 'light'); });

/* ---------- Page load ---------- */
const loader = $('.loader');
const main = $('main');
const firstVisit = !root.classList.contains('seen');

function openPage() {
  store.set('seen', '1');
  loader.style.animation = 'none';
  gsap.fromTo(main, { y: 90 }, { y: 0, duration: 1.1, ease: 'power4.out', clearProps: 'transform' });
  return new Promise(done => {
    gsap.to(loader, {
      clipPath: 'inset(0% 0% 100% 0%)', duration: 0.95, ease: 'power4.inOut',
      onComplete() { loader.style.visibility = 'hidden'; lenis?.start(); },
    });
    gsap.delayedCall(0.45, done);
  });
}

// Counts finished pictures and fonts, so both loaders follow the real download.
function watchDownload() {
  const pictures = $$('main img[src]').filter(i => i.loading !== 'lazy');
  const state = { loaded: 0, total: pictures.length + 1 };
  const tick = () => { state.loaded++; };
  document.fonts.ready.then(tick);
  pictures.forEach(i => (i.complete ? tick() : ['load', 'error'].forEach(e => i.addEventListener(e, tick, { once: true }))));
  return state;
}

/* LOADER 2, in use: the name fills with light from left to right while a line runs along the bottom. */
async function firstLoad() {
  lenis?.stop();
  const fill = $('.loader__fill'), bar = $('.loader__bar'), lines = $$('.loader__say span');
  const state = watchDownload();
  const shown = { p: 0 };
  const start = performance.now();
  let greeted = false;
  gsap.set(lines, { yPercent: 120 });
  gsap.set('.loader__say', { visibility: 'visible' });
  gsap.to(lines[0], { yPercent: 0, duration: 0.6, ease: 'power3.out', delay: 0.15 });
  await new Promise(done => {
    const step = () => {
      const time = performance.now() - start;
      // Never faster than 2.2s, never held up past 6s.
      const real = time > 6000 ? 1 : state.loaded / state.total;
      const goal = Math.min(real, gsap.parseEase('sine.inOut')(Math.min(1, time / 2200)));
      shown.p += (goal - shown.p) * 0.16;
      if (goal === 1 && shown.p > 0.995) shown.p = 1;
      fill.style.clipPath = `inset(-10% ${100 - shown.p * 100}% -10% 0)`;
      bar.style.transform = `scaleX(${shown.p})`;
      if (!greeted && shown.p > 0.6) {
        greeted = true;
        gsap.to(lines[0], { yPercent: -120, duration: 0.5, ease: 'power3.inOut', overwrite: true });
        gsap.to(lines[1], { yPercent: 0, duration: 0.5, ease: 'power3.inOut' });
      }
      if (shown.p === 1) { gsap.ticker.remove(step); done(); }
    };
    gsap.ticker.add(step);
  });
  gsap.to(lines[1], { yPercent: -120, duration: 0.4, ease: 'power3.in', delay: 0.1 });
  gsap.set(bar, { transformOrigin: 'right' });
  gsap.to(bar, { scaleX: 0, duration: 0.55, ease: 'power3.inOut', delay: 0.15 });
  await new Promise(r => gsap.delayedCall(0.5, r));
  gsap.to('.loader__name', { autoAlpha: 0, duration: 0.45, ease: 'power1.in' });
  await openPage();
}

/* LOADER 1, kept for later: a percentage climbing the right side.
   To bring it back: 1) uncomment this and comment out LOADER 2 above,
   2) swap the two loader lines in build.mjs, 3) swap the two loader blocks in css/site.css,
   4) run node build.mjs.

async function firstLoad() {
  lenis?.stop();
  const line = $('.loader__line i'), count = $('.loader__count');
  const state = watchDownload();
  const shown = { p: 0 };
  const start = performance.now();
  await new Promise(done => {
    const step = () => {
      const time = performance.now() - start;
      // Follows the real download, never faster than 1.5s and never held up past 6s.
      const real = time > 6000 ? 1 : state.loaded / state.total;
      const goal = Math.min(real, time / 1500);
      shown.p += (goal - shown.p) * 0.14;
      if (goal === 1 && shown.p > 0.995) shown.p = 1;
      line.style.transform = `scaleY(${shown.p})`;
      count.textContent = `${Math.round(shown.p * 100)}%`;
      const travel = loader.clientHeight - 2 * parseFloat(getComputedStyle(count).bottom || 0);
      count.style.transform = `translateY(${-shown.p * Math.max(0, (travel || innerHeight) - count.offsetHeight)}px)`;
      if (shown.p === 1) { gsap.ticker.remove(step); gsap.delayedCall(0.2, done); }
    };
    gsap.ticker.add(step);
  });
  await openPage();
}
*/

/* ---------- Page changes: ten shutters close over the old page and open on the new one ---------- */
const shutter = $('.shutter'), blades = $$('.shutter i');
async function openShutter() {
  store.set('seen', '1');
  shutter.style.animation = 'none';
  // Open once the first pictures and letters are ready, but never keep anyone waiting.
  const first = $$('main img[src]').filter(i => i.loading !== 'lazy').slice(0, 4).map(i => i.decode().catch(() => {}));
  await Promise.race([Promise.all([document.fonts.ready, ...first]), new Promise(r => setTimeout(r, 700))]);
  gsap.fromTo(main, { y: 70 }, { y: 0, duration: 1.15, ease: 'power3.out', clearProps: 'transform' });
  gsap.fromTo(blades, { scaleY: 1, transformOrigin: '50% 0%' }, {
    scaleY: 0, duration: 0.62, ease: 'power3.inOut', stagger: { each: 0.042, from: 'end' },
    onComplete() { shutter.style.visibility = 'hidden'; lenis?.start(); },
  });
  await new Promise(r => gsap.delayedCall(0.38, r));
}
function closeShutter(then) {
  shutter.style.animation = 'none'; shutter.style.visibility = 'visible';
  gsap.killTweensOf([blades, main]);
  gsap.to(main, { y: -36, duration: 0.9, ease: 'power2.in' });
  gsap.fromTo(blades, { scaleY: 0, transformOrigin: '50% 100%' }, { scaleY: 1, duration: 0.5, ease: 'power3.inOut', stagger: { each: 0.036, from: 'end' }, onComplete: then });
}

export const opened = still ? (store.set('seen', '1'), Promise.resolve())
  : firstVisit ? firstLoad() : openShutter();

/* ---------- Leaving for another page of this site ---------- */
addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
  const url = new URL(a.href);
  if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
  if (url.pathname === location.pathname) {
    const goal = url.hash ? $(url.hash) : document.body;
    if (!goal) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(url.hash ? goal : 0, { duration: 1.3, offset: 0 });
    else goal.scrollIntoView();
    if (goal.id === 'main') { goal.tabIndex = -1; goal.focus({ preventScroll: true }); }
    return;
  }
  if (still) return;
  e.preventDefault();
  lenis?.stop();
  closeShutter(() => { location.href = a.href; });
});
addEventListener('pageshow', e => {
  if (e.persisted) { loader.style.visibility = shutter.style.visibility = 'hidden'; gsap.set(main, { clearProps: 'transform' }); lenis?.start(); }
});

// Fetch a page as soon as someone points at its link, so the shutters open without a wait.
const fetched = new Set();
document.addEventListener('pointerover', e => {
  const a = e.target.closest?.('a[href]');
  if (!a || a.target || a.origin !== location.origin || a.pathname === location.pathname || a.hasAttribute('download') || fetched.has(a.pathname)) return;
  fetched.add(a.pathname);
  const l = document.createElement('link'); l.rel = 'prefetch'; l.href = a.href; document.head.append(l);
});

/* ---------- Filmed websites play while they are on the screen ---------- */
if (!still) {
  const watch = new IntersectionObserver(list => list.forEach(({ target: v, isIntersecting }) => {
    if (!isIntersecting) { v.pause(); return; }
    if (!v.src) { v.src = v.dataset.src; v.addEventListener('playing', () => v.classList.add('is-on'), { once: true }); }
    v.play().catch(() => { /* the still picture stays */ });
  }), { rootMargin: '80px 0px' });
  opened.then(() => $$('video[data-src]').forEach(v => watch.observe(v)));
}

/* ---------- Bottom navigation ---------- */
const pill = $('.dock:not(.dock--case) .pill');
let activeId = null;
const fill = pill && $('.pill__fill i', pill);
export function setProgress(p) { if (fill) fill.style.transform = `scaleX(${p})`; }
export function setActive(id, instant = false) {
  if (!pill || id === activeId) return;
  const link = $(`[data-nav=${id}]`, pill), thumb = $('.pill__thumb', pill);
  if (!link) return;
  activeId = id;
  $$('.pill__link', pill).forEach(l => l.classList.toggle('is-on', l === link));
  store.set('nav', id);
  gsap.to(thumb, { x: link.offsetLeft, width: link.offsetWidth, duration: instant || still ? 0 : 0.7, ease: 'power4.out', overwrite: true });
}
if (pill) {
  const page = document.body.dataset.page;
  const before = store.get('nav');
  const place = () => {
    if (before && before !== page && !still) { setActive(before, true); opened.then(() => { if (activeId === before) setActive(page); }); }
    else setActive(page, true);
  };
  document.fonts.ready.then(place);
  addEventListener('resize', () => { const id = activeId; activeId = null; if (id) setActive(id, true); });
} else store.set('nav', 'work');

/* ---------- Lagos time ---------- */
function showTime() {
  $$('time[data-tz]').forEach(t => {
    t.textContent = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: t.dataset.tz }).format(new Date());
  });
}
showTime();
setInterval(showTime, 5000);

/* ---------- Small messages ---------- */
const toast = $('.toast');
let toastTimer;
export function say(text) {
  toast.textContent = text;
  toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-on'), 2600);
}
document.addEventListener('click', async e => {
  const soon = e.target.closest('[data-soon]'), copy = e.target.closest('[data-copy]');
  if (soon) say(soon.dataset.soon);
  if (copy) {
    try { await navigator.clipboard.writeText(copy.dataset.copy); say('Email address copied'); }
    catch { say(copy.dataset.copy); }
  }
});
