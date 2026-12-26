import { opened, lenis, still } from './site.js';
const { gsap } = window;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = gsap.utils.clamp;

const gallery = $('.gallery'), stage = $('.stage'), wall = $('.wall');
const items = $$('.wall__item').map((el, i) => {
  const img = $('img', el);
  return { el, img, src: img.src, ratio: img.getAttribute('width') / img.getAttribute('height'), title: el.dataset.title, label: el.dataset.label, cat: el.dataset.cat, i, hidden: false };
});
let view = 'motion', filter = 'all', viewing = null, ring = null;
const shownItems = () => items.filter(t => filter === 'all' || t.cat === filter);

/* ---------- The 3D carousel ---------- */
// Pictures hang on a turning cylinder: two, one, two, one around the ring.
function createRing() {
  const ringEl = $('.ring', stage);
  const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const CRUISE = still ? 0 : 0.14;
  const s = { rot: 0, vel: 0, dir: 1, open: still ? 1 : 0, lean: 0 };
  const mouse = { x: 0, y: 0, gx: 0, gy: 0 }; // where the cursor is, and where the ring has followed it to
  let slots = [], columns = 8, W = 1, H = 1, R = 1, w = 1, h = 1, gap = 1;
  let hovered = null, inside = null, drag = null, aim = null, visible = true;

  function resize() {
    W = stage.clientWidth; H = stage.clientHeight;
    const small = W < 700;
    const u = small ? Math.min(W * 1.9, H * 0.95) : Math.min(W, H * 1.62);
    R = u * (columns === 8 ? 0.34 : 0.27);
    w = u * (columns === 8 ? 0.158 : 0.19); h = w * 0.625;
    gap = h * 1.04;
    stage.style.setProperty('--view', `${u * 1.02}px`);
    slots.forEach(t => { t.el.style.width = `${w}px`; t.el.style.height = `${h}px`; });
  }

  function build() {
    const list = shownItems();
    ringEl.replaceChildren();
    hovered = null;
    columns = list.length > 6 ? 8 : 4;
    slots = [];
    for (let c = 0; c < columns; c++) (c % 2 ? [0] : [-1, 1]).forEach(row => {
      const item = list[slots.length % list.length];
      const el = document.createElement('div'); el.className = 'panel';
      const face = document.createElement('div'); face.className = 'panel__face';
      const img = new Image(); img.src = item.src; img.alt = ''; img.draggable = false;
      const veil = document.createElement('i');
      face.append(img, veil); el.append(face); ringEl.append(el);
      slots.push({ el, face, img, veil, item, row, angle: c / columns * Math.PI * 2, lift: 0, dim: 0, seen: still ? 1 : 0, z: 0 });
    });
    resize();
  }
  function enter(delay = 0) {
    if (still) { s.open = 1; return; }
    s.vel = 1.6;
    gsap.fromTo(s, { open: 0 }, { open: 1, duration: 1.7, delay, ease: 'power3.out', overwrite: 'auto' });
    gsap.to(gsap.utils.shuffle(slots.slice()), { seen: 1, duration: 0.7, delay, stagger: 0.05, ease: 'power2.out' });
  }

  const slotAt = p => {
    const el = document.elementFromPoint(p.x, p.y)?.closest?.('.panel');
    return el ? slots.find(t => t.el === el && t.seen > 0.5) : null;
  };

  function frame(dt) {
    const ease = k => Math.min(1, dt * k);
    if (inside && !drag && !viewing) hovered = slotAt(inside); else if (!inside) hovered = null;
    stage.classList.toggle('is-card', !!hovered && !drag);
    const scroll = lenis ? gsap.utils.clamp(-60, 60, lenis.velocity || 0) : 0;
    if (aim !== null) {
      const d = aim - s.rot; s.rot += d * ease(4); s.vel = 0;
      if (Math.abs(d) < 0.002) aim = null;
    } else if (!drag?.moved) {
      const paused = hovered || viewing;
      s.vel += ((paused ? 0 : CRUISE * s.dir + scroll * 0.03) - s.vel) * ease(paused ? 5 : 1.8);
      s.rot += s.vel * dt;
    }
    // The whole ring leans towards the cursor, and tips a little when it is spun or scrolled.
    mouse.x += (mouse.gx - mouse.x) * ease(4); mouse.y += (mouse.gy - mouse.y) * ease(4);
    s.lean += (clamp(-6, 6, scroll * 0.25) - s.lean) * ease(5);
    const turn = mouse.x * 0.2;
    ringEl.style.transform = `translate3d(${mouse.x * -W * 0.012}px,0,0) rotateX(${(-4 - mouse.y * 11 + s.lean).toFixed(3)}deg) rotateZ(${(mouse.x * -1.500 + clamp(-3, 3, s.vel * -0.8)).toFixed(3)}deg)`;
    const radius = R * (0.35 + 0.65 * s.open);
    slots.forEach(t => {
      const a = t.angle + s.rot + turn, c = Math.cos(a);
      t.z = c;
      t.lift += ((t === hovered && !drag ? 1 : 0) - t.lift) * ease(8);
      t.dim += ((hovered && t !== hovered && !drag ? 1 : 0) - t.dim) * ease(7);
      const size = (0.6 + 0.4 * t.seen) * (1 + t.lift * 0.08);
      t.el.style.transform = `translate(-50%,-50%) rotateY(${a.toFixed(4)}rad) translate3d(0,${(t.row * gap * (0.5 + 0.5 * s.open)).toFixed(2)}px,${(radius + t.lift * R * 0.09).toFixed(2)}px) scale(${size.toFixed(4)})`;
      t.el.style.opacity = t.seen;
      t.el.style.visibility = t.item.hidden ? 'hidden' : '';
      // Pictures at the back are turned round, so writing never reads backwards.
      t.face.style.transform = c < 0 ? 'scaleX(-1)' : '';
      t.img.style.transform = `scale(${(1 + t.lift * 0.07).toFixed(4)}) translate(${(mouse.x * -3 * t.lift).toFixed(2)}%,${(mouse.y * -3 * t.lift).toFixed(2)}%)`;
      t.veil.style.opacity = Math.min(0.75, (1 - c) * 0.2 + t.dim * 0.24);
    });
  }

  stage.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') {
      inside = { x: e.clientX, y: e.clientY };
      if (fine && !still) { mouse.gx = e.clientX / innerWidth * 2 - 1; mouse.gy = clamp(-1, 1, (e.clientY - stage.getBoundingClientRect().top) / H * 2 - 1); }
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) { drag.moved = true; stage.classList.add('is-drag'); stage.setPointerCapture(e.pointerId); }
    if (!drag.moved) return;
    const step = dx / (R * 1.4);
    s.rot += step;
    const dt = Math.max(8, e.timeStamp - drag.t) / 1000;
    s.vel = s.vel * 0.7 + clamp(-7, 7, step / dt) * 0.3;
    if (step) s.dir = Math.sign(step);
    drag.x = e.clientX; drag.t = e.timeStamp;
  });
  stage.addEventListener('pointerleave', () => { inside = null; mouse.gx = mouse.gy = 0; });
  stage.addEventListener('pointerdown', e => {
    if (e.button || viewing) return;
    aim = null;
    drag = { id: e.pointerId, x: e.clientX, sx: e.clientX, sy: e.clientY, t: e.timeStamp, moved: false };
  });
  const drop = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    stage.classList.remove('is-drag');
    if (d.moved || e.type === 'pointercancel') return;
    const t = slotAt({ x: e.clientX, y: e.clientY });
    if (t) openViewer(t.item, t);
  };
  stage.addEventListener('pointerup', drop);
  stage.addEventListener('pointercancel', drop);
  addEventListener('resize', resize);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);

  build();
  opened.then(() => enter());
  gsap.ticker.add((t, ms) => { if (view === 'motion' && visible) frame(Math.min(ms, 50) / 1000); });

  const nearest = item => slots.filter(t => t.item === item).sort((a, b) => b.z - a.z)[0];
  return {
    resize,
    arrange() {
      gsap.killTweensOf([s, ...slots]);
      if (still) { build(); return; }
      gsap.to(slots, { seen: 0, duration: 0.3, ease: 'power2.in' });
      gsap.to(s, { open: 0.5, duration: 0.35, ease: 'power2.in', onComplete() { build(); enter(); } });
    },
    rect(item, slot) {
      const t = slot || nearest(item);
      if (!t) return null;
      const r = t.face.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height };
    },
    bring(item) { // turn the ring until this picture is in front
      const t = nearest(item);
      if (!t) return;
      let d = (-t.angle - s.rot) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      aim = s.rot + d;
    },
  };
}

/* ---------- Views and filters ---------- */
const viewButtons = $$('.views button'), filterButtons = $$('.filters button');
function show(next) {
  if (next === view) return;
  const swap = () => {
    view = next;
    gallery.dataset.view = next;
    viewButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.view === next));
    lenis?.resize();
    if (lenis) lenis.scrollTo(0, { immediate: true }); else scrollTo(0, 0);
    if (next === 'motion') ring?.resize();
    if (still) return;
    if (next === 'grid') appear(); else gsap.fromTo(stage, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6 });
  };
  if (still) swap();
  else gsap.to(view === 'grid' ? wall : stage, { autoAlpha: 0, duration: 0.25, onComplete() { gsap.set([wall, stage], { clearProps: 'opacity,visibility' }); swap(); } });
}
function appear() {
  const list = shownItems().map(t => t.el);
  gsap.fromTo(list, { autoAlpha: 0, y: 36, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, stagger: 0.025, ease: 'power4.out', overwrite: true, clearProps: 'transform' });
}
function pick(f) {
  if (f === filter) return;
  filter = f;
  filterButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === f));
  const apply = () => { items.forEach(t => { t.el.hidden = !(f === 'all' || t.cat === f); }); lenis?.resize(); };
  if (view === 'grid' && !still) {
    gsap.to(items.map(t => t.el), { autoAlpha: 0, duration: 0.2, overwrite: true, onComplete() { apply(); appear(); } });
  } else { apply(); gsap.set(items.map(t => t.el), { clearProps: 'opacity,visibility,transform' }); }
  ring?.arrange();
}
viewButtons.forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
filterButtons.forEach(b => b.addEventListener('click', () => pick(b.dataset.filter)));
items.forEach(t => {
  t.el.addEventListener('click', () => openViewer(t));
  t.el.addEventListener('focus', () => { if (view === 'motion' && t.el.matches(':focus-visible')) ring?.bring(t); });
});

/* ---------- Opening a picture ---------- */
const viewer = $('.viewer'), big = $('.viewer > img'), bg = $('.viewer__bg');
const controls = $$('.viewer button');
let lastFocus = null, closing = false;
const from = (t, slot) => {
  if (view === 'motion') return ring.rect(t, slot);
  const r = t.el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height };
};
function fit(t) {
  const small = innerWidth < 700;
  const mw = innerWidth - (small ? 36 : 200), mh = innerHeight - (small ? 220 : 150);
  const w = Math.min(mw, mh * t.ratio, Number(t.img.getAttribute('width')));
  return { w, h: w / t.ratio, x: (innerWidth - w) / 2, y: (innerHeight - w / t.ratio) / 2 - 10 };
}
const place = r => ({ x: r.x, y: r.y, width: r.w, height: r.h });
function hold(t) { items.forEach(o => { o.hidden = o === t; o.el.style.visibility = o === t && view === 'grid' ? 'hidden' : ''; }); }
function openViewer(t, slot) {
  if (viewing) return;
  viewing = t; lastFocus = document.activeElement;
  const a = from(t, slot), b = fit(t);
  big.src = t.src; big.alt = t.title;
  viewer.hidden = false;
  $('main').inert = true; $('.dock').inert = true;
  lenis?.stop();
  hold(t);
  gsap.killTweensOf([big, bg, controls]);
  const d = still ? 0 : 1;
  gsap.fromTo(bg, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 * d });
  gsap.fromTo(big, { ...place(a || b), autoAlpha: 1, borderRadius: 12 }, { ...place(b), borderRadius: 18, duration: 0.9 * d, ease: 'power4.inOut' });
  gsap.fromTo(controls, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 * d, delay: 0.5 * d });
  $('.viewer__close').focus({ preventScroll: true });
}
function closeViewer() {
  if (!viewing || closing) return;
  closing = true;
  const t = viewing, a = from(t) || fit(t), d = still ? 0 : 1;
  gsap.killTweensOf([big, bg, controls]);
  gsap.to(controls, { autoAlpha: 0, duration: 0.2 * d });
  gsap.to(bg, { autoAlpha: 0, duration: 0.55 * d, delay: 0.1 * d });
  gsap.to(big, { ...place(a), borderRadius: 12, duration: 0.75 * d, ease: 'power4.inOut', onComplete() {
    viewer.hidden = true; viewing = null; closing = false; hold(null);
    $('main').inert = false; $('.dock').inert = false;
    lenis?.start();
    lastFocus?.focus?.({ preventScroll: true });
  } });
}
function move(d) {
  if (!viewing || closing) return;
  const list = shownItems();
  const t = list[(list.indexOf(viewing) + d + list.length) % list.length];
  viewing = t; hold(t);
  if (view === 'motion') ring?.bring(t); else t.el.scrollIntoView({ block: 'center' });
  const swap = () => {
    big.src = t.src; big.alt = t.title;
    gsap.set(big, place(fit(t)));
    gsap.fromTo(big, { autoAlpha: 0, x: fit(t).x + d * 50 }, { autoAlpha: 1, x: fit(t).x, duration: still ? 0 : 0.5, ease: 'power3.out' });
  };
  gsap.killTweensOf(big);
  if (still) swap(); else gsap.to(big, { autoAlpha: 0, x: `-=${d * 50}`, duration: 0.2, ease: 'power2.in', onComplete: swap });
}
$('.viewer__close').addEventListener('click', closeViewer);
bg.addEventListener('click', closeViewer);
$('.viewer__prev').addEventListener('click', () => move(-1));
$('.viewer__next').addEventListener('click', () => move(1));
addEventListener('keydown', e => {
  if (!viewing) return;
  if (e.key === 'Escape') closeViewer();
  if (e.key === 'ArrowRight') move(1);
  if (e.key === 'ArrowLeft') move(-1);
  if (e.key === 'Tab') { // keep the focus inside
    const b = $$('.viewer button'); const k = b.indexOf(document.activeElement);
    e.preventDefault(); b[(k + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus();
  }
});
addEventListener('resize', () => { if (viewing && !closing) { gsap.killTweensOf(big); gsap.set(big, { ...place(fit(viewing)), autoAlpha: 1 }); } });

ring = createRing();
