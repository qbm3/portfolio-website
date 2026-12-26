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

async function firstLoad() {
  lenis?.stop();
  const line = $('.loader__line i'), count = $('.loader__count');
  const pictures = $$('main img[src]').filter(i => i.loading !== 'lazy');
  let loaded = 0;
  const total = pictures.length + 1;
  const tick = () => { loaded++; };
  document.fonts.ready.then(tick);
  pictures.forEach(i => (i.complete ? tick() : ['load', 'error'].forEach(e => i.addEventListener(e, tick, { once: true }))));
  const shown = { p: 0 };
  const start = performance.now();
  await new Promise(done => {
    const step = () => {
      const time = performance.now() - start;
      // Follows the real download, never faster than 1.5s and never held up past 6s.
      const real = time > 6000 ? 1 : loaded / total;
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

export const opened = still ? (store.set('seen', '1'), Promise.resolve())
  : firstVisit ? firstLoad() : new Promise(r => requestAnimationFrame(() => r(openPage())));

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
  $$('.loader__line,.loader__count').forEach(n => { n.style.display = 'none'; });
  loader.style.visibility = 'visible';
  gsap.killTweensOf(loader);
  gsap.fromTo(loader, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.6, ease: 'power4.inOut', onComplete: () => { location.href = a.href; } });
});
addEventListener('pageshow', e => {
  if (e.persisted) { gsap.killTweensOf(loader); loader.style.visibility = 'hidden'; lenis?.start(); }
});

/* ---------- Bottom navigation ---------- */
const pill = $('.dock:not(.dock--case) .pill');
let activeId = null;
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
