// The full-screen rotating view of the works: a slide fills the screen, shrinks into
// a ring, the ring turns by one, and the next slide grows back to fill the screen.
import { lenis, still, setProgress } from './site.js';
import { Renderer, Transform, Program, Mesh, Plane, Texture } from './vendor/ogl.js';
const { gsap } = window;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const mix = (a, b, t) => a + (b - a) * t;

const HOLD = 6;    // seconds a slide stays when its film can't play
const GAP = 8;     // space around a full slide, in pixels
const DEPTH = 2.5; // how much smaller slides get towards the back of the ring

const vertex = /* glsl */`
attribute vec3 position; attribute vec2 uv;
uniform vec2 uCenter, uSize, uView; uniform float uWarp;
varying vec2 vUv;
void main(){
  vUv = uv; vec2 p = position.xy;
  // Edges bend inward while a slide shrinks and outward while it grows.
  vec2 bend = 1. - uWarp * (1. - 4. * p.yx * p.yx);
  gl_Position = vec4((p * bend * uSize + uCenter) / uView * 2., 0., 1.);
}`;
const fragment = /* glsl */`
precision highp float;
uniform sampler2D tMap, tFilm; uniform vec2 uSize, uFull; uniform vec4 uRect; uniform float uRadius, uAlpha, uFilm, uCorner;
varying vec2 vUv;
void main(){
  vec2 q = abs((vUv - .5) * uSize) - uSize * .5 + uRadius;
  float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
  vec3 c = texture2D(tMap, vUv).rgb;
  // The film plays in the browser window drawn on the slide.
  vec2 at = (vec2(vUv.x, 1. - vUv.y) * uFull - uRect.xy) / uRect.zw;
  vec2 k = abs((at - .5) * uRect.zw) - uRect.zw * .5 + uCorner;
  float win = length(max(k, 0.)) + min(max(k.x, k.y), 0.) - uCorner;
  c = mix(c, texture2D(tFilm, vec2(at.x, 1. - at.y)).rgb, uFilm * (1. - smoothstep(-.75, .75, win)));
  gl_FragColor = vec4(c, uAlpha * (1. - smoothstep(-.75, .75, edge)));
}`;

export function createReel(works) {
  const reel = $('.reel', works), canvas = $('canvas', reel), overlay = $('.reel__over', reel), count = $('.reel__count', reel);
  const data = JSON.parse($('.reel__data', reel).textContent);
  const shots = $$('.shot', reel);
  const n = data.length;
  const wrap = d => ((d + n / 2) % n + n) % n - n / 2;

  const renderer = new Renderer({ canvas, alpha: true, antialias: true, dpr: Math.min(devicePixelRatio || 1, 2), premultipliedAlpha: false, webgl: 2 });
  const { gl } = renderer;
  gl.clearColor(1, 1, 1, 0);
  const scene = new Transform();
  const geometry = new Plane(gl, { widthSegments: 32, heightSegments: 32 });
  const slides = data.map(d => {
    const texture = new Texture(gl, { generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR, anisotropy: 8 });
    const film = new Texture(gl, { generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR, magFilter: gl.LINEAR });
    const program = new Program(gl, {
      vertex, fragment, transparent: true, depthTest: false, depthWrite: false, cullFace: false,
      uniforms: { tMap: { value: texture }, tFilm: { value: film }, uFilm: { value: 0 }, uFull: { value: [1, 1] }, uRect: { value: [0, 0, 1, 1] }, uCorner: { value: 16 }, uCenter: { value: [0, 0] }, uSize: { value: [1, 1] }, uView: { value: [1, 1] }, uWarp: { value: 0 }, uRadius: { value: 12 }, uAlpha: { value: 0 } },
    });
    const mesh = new Mesh(gl, { geometry, program, frustumCulled: false });
    mesh.setParent(scene);
    return { ...d, texture, film, mesh, u: program.uniforms, tone: '#fff', canvas: document.createElement('canvas'), still: null, player: null, shown: -1 };
  });

  const words = shots.map(s => {
    const a = $('h3 a', s);
    a.setAttribute('aria-label', a.textContent);
    a.innerHTML = a.textContent.split(' ').map(() => '<span class="w" aria-hidden="true"><span></span></span>').join(' ');
    const list = $$('.w > span', a);
    a.getAttribute('aria-label').split(' ').forEach((t, i) => { list[i].textContent = t; });
    return list;
  });

  let W = 1, H = 1, on = false, visible = false, busy = false, drag = null, now = 0, timer = 0, tl = null, hold = false;
  const s = { pos: 0, zoom: 0, warp: 0 };
  let lastZoom = 0;

  /* ---------- Pictures ---------- */
  const load = slide => (slide.still ??= (() => { const i = new Image(); i.src = slide.poster; return i.decode().then(() => i, () => null); })());
  function player(slide) {
    if (still) return null;
    if (!slide.player) {
      const v = slide.player = document.createElement('video');
      v.muted = v.playsInline = true; v.preload = 'auto'; v.src = slide.video;
    }
    return slide.player;
  }
  function play() {
    const v = player(slides[now]);
    if (v) { v.currentTime = 0; v.play().catch(() => { /* the still picture stays */ }); }
    player(slides[(now + 1) % n]);
  }
  // Passes a new film frame to the graphics card. True when the picture changed.
  function refresh(slide) {
    const v = slide.player;
    if (!v || v.readyState < 2 || !v.currentTime || v.currentTime === slide.shown) return false;
    slide.shown = v.currentTime;
    slide.film.image = v; slide.film.needsUpdate = true;
    slide.u.uFilm.value = 1;
    return true;
  }
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  const pixel = (src, x, y) => { probe.drawImage(src, x, y, 1, 1, 0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data]; };

  async function paint(slide) {
    const im = await load(slide);
    if (!im) return;
    const vw = W - GAP * 2, vh = H - GAP * 2, small = W < 700;
    const ratio = Math.min(renderer.dpr, 2000 / Math.max(vw, vh));
    const c = slide.canvas, x = c.getContext('2d');
    c.width = Math.round(vw * ratio); c.height = Math.round(vh * ratio);
    x.setTransform(ratio, 0, 0, ratio, 0, 0);
    x.imageSmoothingQuality = 'high';
    const iw = im.naturalWidth, ih = im.naturalHeight;
    x.fillStyle = slide.color; x.fillRect(0, 0, vw, vh);
    const w = small ? vw * 0.9 : Math.min(vw * 0.64, vh * 0.74 * iw / ih), h = w * ih / iw;
    const l = (vw - w) / 2, t = (vh - h) / 2 - (small ? vh * 0.06 : vh * 0.015), corner = small ? 10 : 16;
    x.save(); x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = 60 * ratio; x.shadowOffsetY = 24 * ratio;
    x.fillStyle = '#111'; x.beginPath(); x.roundRect(l, t, w, h, corner); x.fill(); x.restore();
    x.save(); x.beginPath(); x.roundRect(l, t, w, h, corner); x.clip(); x.drawImage(im, l, t, w, h); x.restore();
    slide.u.uFull.value = [vw, vh]; slide.u.uRect.value = [l, t, w, h]; slide.u.uCorner.value = corner;
    const [r, g, b] = pixel(c, c.width * 0.04, c.height * (small ? 0.8 : 0.5)); // where the title sits
    slide.tone = r * 0.3 + g * 0.59 + b * 0.11 > 150 ? '#141414' : '#fff';
    slide.texture.image = c; slide.texture.needsUpdate = true;
    slide.ready = true;
    if (on && !busy && slide === slides[now]) overlay.style.color = slide.tone;
    draw();
  }

  /* ---------- Drawing ---------- */
  function measure() {
    W = reel.clientWidth; H = reel.clientHeight;
    renderer.setSize(W, H);
  }
  function draw() {
    const small = W < 700, f = small ? 0.62 : 0.5, R = 1.18 * W * (f / 0.5);
    slides.forEach((o, i) => {
      const d = wrap(i - s.pos), a = d / n * Math.PI * 2;
      const persp = 1 / (1 + DEPTH * (1 - Math.cos(a)));
      const front = Math.max(0, 1 - Math.abs(d) * 2);
      const scale = mix(f * persp * mix(1.12, 1, s.zoom), mix(1, f * persp, s.zoom), front);
      o.u.uCenter.value = [-Math.sin(a) * R * persp * mix(1.1, 1, s.zoom), 0];
      o.u.uSize.value = [(W - GAP * 2) * scale, (H - GAP * 2) * scale];
      o.u.uView.value = [W, H];
      o.u.uWarp.value = s.warp * front;
      o.u.uRadius.value = mix(18, 8, s.zoom) * Math.min(1, scale * 2);
      o.u.uAlpha.value = o.ready ? 1 : 0;
      o.mesh.renderOrder = Math.round(scale * 1000);
    });
    renderer.render({ scene });
  }

  /* ---------- Titles ---------- */
  function hideText(fast) {
    // Keep the slide's text colour until the words have left.
    gsap.delayedCall(fast ? 0 : 0.28, () => { if (busy || drag?.moved) overlay.style.color = ''; });
    shots.forEach((el, i) => {
      if (el.hidden) return;
      gsap.killTweensOf([words[i], $('.live', el), count]);
      gsap.to(words[i], { yPercent: 115, duration: fast ? 0 : 0.3, ease: 'power2.in', onComplete: () => { el.hidden = true; } });
      gsap.to([$('.live', el), count], { autoAlpha: 0, duration: fast ? 0 : 0.2 });
    });
  }
  function showText() {
    const el = shots[now];
    shots.forEach((o, i) => { gsap.killTweensOf(words[i]); o.hidden = o !== el; });
    overlay.style.color = slides[now].tone;
    count.textContent = `${String(now + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
    const d = still ? 0 : 1;
    play();
    gsap.fromTo(words[now], { yPercent: 115 }, { yPercent: 0, duration: 0.7 * d, stagger: 0.07 * d, ease: 'power4.out', overwrite: true });
    gsap.fromTo([$('.live', el), count], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 * d, delay: 0.1 * d, overwrite: true });
  }

  /* ---------- Turning ---------- */
  function land(target) {
    s.pos = target; now = ((target % n) + n) % n;
    timer = 0;
  }
  function finish() {
    busy = false; tl = null; s.zoom = 0; s.warp = 0; lastZoom = 0;
    slides.forEach((o, i) => { if (i !== now) { o.player?.pause(); o.u.uFilm.value = 0; o.shown = -1; } });
    draw();
  }
  function goTo(target, short) {
    tl?.kill();
    setProgress(0);
    if (still) { hideText(true); land(target); finish(); showText(); return; }
    busy = true;
    if (!short) hideText();
    const a = short ? 0 : 0.3;
    tl = gsap.timeline({ onComplete: finish });
    if (!short) tl.to(s, { zoom: 1, duration: 0.55, ease: 'power3.inOut' }, 0);
    tl.to(s, { pos: target, duration: short ? 0.6 : 0.95, ease: short ? 'power3.out' : 'power2.inOut' }, a)
      .add(() => land(target), short ? 0.45 : 1.24)
      .to(s, { zoom: 0, duration: 0.85, ease: 'power3.inOut' }, short ? 0.4 : 1.15)
      .add(showText, short ? 0.95 : 1.7);
  }

  gsap.ticker.add((t, ms) => {
    if (!on || !visible) return;
    const dt = Math.min(ms, 60) / 1000;
    if (busy || drag?.moved) {
      const v = (s.zoom - lastZoom) / Math.max(dt, 0.004);
      lastZoom = s.zoom;
      s.warp += (gsap.utils.clamp(-0.05, 0.05, v * 0.013) - s.warp) * Math.min(1, dt * 16);
      refresh(slides[now]);
      draw();
      return;
    }
    if (still) return;
    timer += dt;
    const v = slides[now].player;
    if (refresh(slides[now])) draw();
    // Follow the film; if it can't play, count the seconds instead.
    const filming = v && v.duration && v.currentTime > 0;
    const p = filming ? v.currentTime / v.duration : timer < 2.5 && v && !v.error ? 0 : (timer - 2.5) / HOLD;
    setProgress(Math.min(1, p));
    if (p >= 0.995 && !drag && !hold) goTo(Math.round(s.pos) + 1);
  });

  /* ---------- Drag, click, wheel and keys ---------- */
  reel.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('a')) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, v: 0, lx: e.clientX, lt: e.timeStamp };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true; drag.x = e.clientX;
      tl?.kill(); tl = null; busy = false; drag.pos = s.pos;
      reel.classList.add('is-drag'); hideText(); setProgress(0);
      gsap.to(s, { zoom: 1, duration: still ? 0 : 0.5, ease: 'power3.out', overwrite: true });
    }
    if (!drag.moved) return;
    s.pos = drag.pos + (e.clientX - drag.x) / (W * (W < 700 ? 0.7 : 0.45));
    const dt = e.timeStamp - drag.lt;
    if (dt > 0) { drag.v = 0.6 * drag.v + 0.4 * (e.clientX - drag.lx) / dt; drag.lx = e.clientX; drag.lt = e.timeStamp; }
  });
  const drop = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    reel.classList.remove('is-drag');
    if (!d.moved) { if (e.type === 'pointerup' && !busy && reel.contains(e.target)) $('h3 a', shots[now]).click(); return; }
    gsap.killTweensOf(s);
    goTo(Math.round(s.pos + (Math.abs(d.v) > 0.35 ? Math.sign(d.v) * 0.5 : 0)), true);
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  let wheelLock = 0;
  reel.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (e.timeStamp < wheelLock || Math.abs(e.deltaX) < 8 || busy) return;
    wheelLock = e.timeStamp + 1200;
    goTo(Math.round(s.pos) - Math.sign(e.deltaX));
  }, { passive: false });
  reel.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d && !busy) { e.preventDefault(); goTo(Math.round(s.pos) + d); }
  });
  // Nobody should lose a link while reaching for it.
  $$('a', reel).forEach(a => {
    a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hold = true; });
    a.addEventListener('pointerleave', () => { hold = false; });
    a.addEventListener('focus', () => { if (a.matches(':focus-visible')) hold = true; });
    a.addEventListener('blur', () => { hold = false; });
  });

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; const v = slides[now].player; if (on && !busy && v) { if (visible) v.play().catch(() => {}); else v.pause(); } }, { threshold: 0.35 }).observe(reel);
  let wait;
  addEventListener('resize', () => {
    if (!on) return;
    clearTimeout(wait);
    wait = setTimeout(() => { if (on && (W !== reel.clientWidth || H !== reel.clientHeight)) { measure(); slides.forEach(paint); draw(); } }, 120);
  });

  return {
    onLost(fn) { canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fn(); }); },
    async start() {
      on = true; hold = false;
      measure();
      shots.forEach(el => { el.hidden = true; });
      gsap.set(count, { autoAlpha: 0 });
      overlay.style.color = '';
      busy = true; s.zoom = lastZoom = 1; s.warp = 0;
      const end = Math.round(s.pos);
      s.pos = end - 1.6;
      const first = slides.map(paint);
      player(slides[((end % n) + n) % n]);
      await Promise.race([Promise.all(first), new Promise(r => setTimeout(r, 1500))]);
      if (!on) return;
      lenis?.resize();
      if (still) goTo(end);
      else {
        land(end); s.pos = end - 1.6;
        tl = gsap.timeline({ onComplete: finish })
          .to(s, { pos: end, duration: 1.2, ease: 'power3.out' }, 0)
          .to(s, { zoom: 0, duration: 0.95, ease: 'power3.inOut' }, 0.8)
          .add(showText, 1.45);
      }
    },
    stop() { on = false; busy = false; tl?.kill(); tl = null; setProgress(0); overlay.style.color = ''; slides.forEach(o => o.player?.pause()); },
  };
}
