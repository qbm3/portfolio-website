import { opened, lenis, still } from './site.js';
import { Renderer, Camera, Transform, Program, Mesh, Plane, Texture } from './vendor/ogl.js';
const { gsap } = window;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = gsap.utils.clamp;

const gallery = $('.gallery'), stage = $('.stage'), wall = $('.wall');
const items = $$('.wall__item').map((el, i) => {
  const img = $('img', el);
  return { el, img, src: img.src, ratio: img.getAttribute('width') / img.getAttribute('height'), title: el.dataset.title, label: el.dataset.label, cat: el.dataset.cat, i, on: 1, want: 1, angle: 0, hover: 0, rect: null, z: 0, hidden: false };
});
let view = 'motion', filter = 'all', viewing = null;
const shownItems = () => items.filter(t => filter === 'all' || t.cat === filter);

/* ---------- The moving ring ---------- */
const vertex = /* glsl */`
attribute vec3 position; attribute vec2 uv;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform float uPull;
varying vec2 vUv;
void main(){
  vUv = uv; vec3 p = position;
  // Pictures sit flat at rest and lean softly when the ring is turned quickly.
  p.x -= sin(uv.y * 3.14159) * uPull * .09;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const fragment = /* glsl */`
precision highp float;
uniform sampler2D tMap; uniform vec2 uSize;
uniform float uHover, uFade, uAlpha, uRadius;
varying vec2 vUv;
void main(){
  vec2 q = abs((vUv - .5) * uSize) - uSize * .5 + uRadius;
  float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
  float a = 1. - smoothstep(-.75, .75, edge);
  vec3 c = texture2D(tMap, (vUv - .5) * (1. - .04 * uHover) + .5).rgb;
  c = mix(c, vec3(1.), uFade);
  // A hairline keeps white pictures visible on the white page.
  c = mix(c, vec3(.55), smoothstep(-1.6, -.4, edge) * .28);
  gl_FragColor = vec4(c, a * uAlpha);
}`;

let ring = null;
function createRing() {
  const canvas = $('canvas', stage);
  const renderer = new Renderer({ canvas, alpha: true, antialias: true, dpr: Math.min(devicePixelRatio || 1, 2), premultipliedAlpha: false });
  const { gl } = renderer;
  gl.clearColor(1, 1, 1, 0);
  const camera = new Camera(gl);
  const scene = new Transform();
  const geometry = new Plane(gl, { widthSegments: 20, heightSegments: 20 });
  const FAR = 1500;
  let W = 1, H = 1, R = 1, cy = 0;
  const size = { v: 0.5, r: 1 };

  items.forEach(t => {
    const texture = new Texture(gl, { generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR, anisotropy: 8 });
    t.program = new Program(gl, {
      vertex, fragment, transparent: true, depthTest: false, depthWrite: false, cullFace: false,
      uniforms: { tMap: { value: texture }, uPull: { value: 0 }, uHover: { value: 0 }, uSize: { value: [1, 1] }, uFade: { value: 0 }, uAlpha: { value: 0 }, uRadius: { value: 12 } },
    });
    t.mesh = new Mesh(gl, { geometry, program: t.program, frustumCulled: false });
    t.mesh.setParent(scene);
    t.ready = 0;
    // Pictures are drawn smaller before they go to the graphics card, to stay light on phones.
    const im = new Image();
    im.onload = async () => {
      try { await im.decode(); } catch { /* draw anyway */ }
      const k = Math.min(1, 800 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
      texture.image = c;
      gsap.to(t, { ready: 1, duration: 0.7, ease: 'power2.out' });
    };
    im.src = t.src;
  });

  function resize() {
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H);
    camera.perspective({ fov: 2 * Math.atan(H / 2 / FAR) * 180 / Math.PI, aspect: W / H, near: 10, far: 6000 });
    camera.position.set(0, 0, FAR);
    R = W < 700 ? Math.min(W * 0.5, H * 0.4) : Math.min(W * 0.31, H * 0.62);
    cy = H * (W < 700 ? 0.03 : 0.035);
  }

  // rot: where the ring is. vel: how fast it turns. tilt: how far we look down on it.
  const s = { rot: 0, vel: 0, tilt: 0.4, tiltGoal: 0.4, open: still ? 1 : 0, pull: 0 };
  const CRUISE = still ? 0 : 0.16;
  let hovered = null, drag = null, aim = null, inside = null;

  function arrange(instant) {
    const list = shownItems();
    const n = list.length;
    items.forEach(t => { t.want = list.includes(t) ? 1 : 0; });
    list.forEach((t, k) => {
      const goal = (k / n) * Math.PI * 2;
      // Take the short way round to the new place.
      let d = (goal - t.angle) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      gsap.to(t, { angle: t.angle + d, duration: instant || still ? 0 : 1.3, ease: 'power3.inOut', overwrite: 'auto' });
    });
    items.forEach(t => gsap.to(t, { on: t.want, duration: instant || still ? 0 : 0.8, ease: 'power3.inOut' }));
    gsap.to(size, { v: (n > 7 ? clamp(0.34, 0.5, 3.5 / n) : n > 2 ? 0.5 : 0.78) * (W < 700 ? 1.12 : 1), r: n === 1 ? 0 : n === 2 ? 0.62 : 1, duration: instant || still ? 0 : 1.3, ease: 'power3.inOut' });
  }

  function hit(x, y) {
    let best = null;
    for (const t of items) {
      if (t.on < 0.5 || t.hidden || !t.rect) continue;
      const r = t.rect;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h && (!best || t.z > best.z)) best = t;
    }
    return best;
  }

  function frame(dt) {
    s.tilt += (s.tiltGoal - s.tilt) * Math.min(1, dt * 5);
    if (inside && !drag) hovered = hit(inside.x, inside.y); else if (!inside) hovered = null;
    stage.classList.toggle('is-card', !!hovered && !drag);
    const paused = hovered || viewing;
    if (aim !== null) {
      const d = aim - s.rot;
      s.vel = d * 4; s.rot += d * Math.min(1, dt * 4);
      if (Math.abs(d) < 0.002) { aim = null; s.vel = 0; }
    } else if (!drag) {
      const goal = paused ? 0 : CRUISE * (s.dir || 1);
      s.vel += (goal - s.vel) * Math.min(1, dt * (paused ? 6 : 1.8));
      s.rot += s.vel * dt;
    }
    s.pull += (clamp(-1, 1, s.vel * 0.32) - s.pull) * Math.min(1, dt * 7);

    const sin = Math.sin(s.tilt), cos = Math.cos(s.tilt);
    const spread = R * size.r * (0.25 + 0.75 * s.open);
    items.forEach(t => {
      const a = t.angle + s.rot + (1 - s.open) * 2.4;
      const x = Math.sin(a) * spread, d = Math.cos(a) * spread;
      const y = -d * sin + cy;
      const z = d * cos;
      const depth = (Math.cos(a) + 1) / 2;
      t.hover += ((t === hovered && !drag ? 1 : 0) - t.hover) * Math.min(1, dt * 8);
      const area = R * size.v * t.on * (0.4 + 0.6 * s.open) * (1 + t.hover * 0.1);
      const h = area / Math.sqrt(t.ratio), w = h * t.ratio;
      const m = t.mesh, u = t.program.uniforms;
      m.position.set(x, y, z);
      m.scale.set(w, h, 1);
      m.visible = t.on > 0.01 && t.ready > 0 && !t.hidden;
      m.renderOrder = z;
      t.z = z;
      const k = FAR / (FAR - z);
      t.rect = { x: W / 2 + x * k - w * k / 2, y: H / 2 - y * k - h * k / 2, w: w * k, h: h * k };
      u.uPull.value = still ? 0 : s.pull; u.uHover.value = still ? 0 : t.hover;
      u.uSize.value = [w, h];
      u.uFade.value = (size.r < 0.1 ? 0 : 1 - depth) * 0.3 * (1 - t.hover); u.uAlpha.value = t.ready * Math.min(1, t.on * 1.4) * Math.min(1, s.open * 2);
      u.uRadius.value = Math.min(w, h) * 0.06;
    });
    renderer.render({ scene, camera });
  }

  const point = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  stage.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') inside = point(e);
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) { drag.moved = true; stage.classList.add('is-drag'); stage.setPointerCapture(e.pointerId); }
    if (!drag.moved) return;
    const step = dx / R;
    s.rot += step;
    const dt = Math.max(8, e.timeStamp - drag.t) / 1000;
    s.vel = s.vel * 0.7 + clamp(-7, 7, step / dt) * 0.3;
    if (step) s.dir = Math.sign(step);
    if (e.pointerType === 'mouse') s.tiltGoal = clamp(0.1, 0.55, s.tiltGoal + dy * 0.0016);
    drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp;
  });
  stage.addEventListener('pointerleave', () => { inside = null; });
  stage.addEventListener('pointerdown', e => {
    if (e.button || viewing) return;
    aim = null;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, moved: false };
  });
  const drop = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    stage.classList.remove('is-drag');
    if (d.moved || e.type === 'pointercancel') return;
    const p = point(e), t = hit(p.x, p.y);
    if (t) openViewer(t);
  };
  stage.addEventListener('pointerup', drop);
  stage.addEventListener('pointercancel', drop);

  addEventListener('resize', resize);
  resize();
  arrange(true);

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
  gsap.ticker.add((t, ms) => { if (view === 'motion' && visible) frame(Math.min(ms, 50) / 1000); });
  if (!still) opened.then(() => { s.vel = 3; gsap.to(s, { open: 1, duration: 2, ease: 'power3.out' }); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); show('grid'); });

  return {
    arrange, resize,
    rect(t) { const r = stage.getBoundingClientRect(); return t.rect && { x: t.rect.x + r.left, y: t.rect.y + r.top, w: t.rect.w, h: t.rect.h }; },
    bring(t) { // turn the ring until this picture is in front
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
    if (next === 'motion') { ring?.resize(); ring?.arrange(); }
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
const from = t => {
  if (view === 'motion') return ring?.rect(t);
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
function openViewer(t) {
  if (viewing) return;
  viewing = t; lastFocus = document.activeElement;
  const a = from(t), b = fit(t);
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

try { ring = createRing(); }
catch (err) { // no 3D on this device
  console.warn('Showing the grid instead:', err.message);
  $('.views').hidden = true; show('grid');
}
