// Portrait effect: the picture breaks into blocks that are dragged along by the cursor, then settle back.
import { still } from './site.js';
import { Renderer, Program, Mesh, Plane, Texture } from './vendor/ogl.js';

const COLS = 26, ROWS = 34;
const vertex = `attribute vec2 uv, position; varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position, 0., 1.); }`;
const fragment = /* glsl */`
precision highp float;
uniform sampler2D tMap, tPush; uniform vec2 uCover; uniform float uBeat;
varying vec2 vUv;
float rnd(float n){ return fract(sin(n * 91.345 + uBeat * 17.13) * 47453.545); }
void main(){
  vec2 push = texture2D(tPush, vUv).xy;
  // Thin rows inside each block slide a little more or less than their neighbours.
  push.x *= .55 + rnd(floor(vUv.y * ${ROWS * 3}.)) * .9;
  vec2 uv = clamp(vUv - push, 0., 1.);
  gl_FragColor = texture2D(tMap, (uv - .5) * uCover + .5);
}`;

export function glitch(box) {
  const img = box.querySelector('img');
  if (still || !img) return;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try { renderer = new Renderer({ canvas, dpr: Math.min(devicePixelRatio || 1, 2), webgl: 2 }); }
  catch { return; } // the plain picture stays
  const { gl } = renderer;
  if (!renderer.isWebgl2) return;
  const push = new Float32Array(COLS * ROWS * 4);
  const weight = Float32Array.from({ length: COLS * ROWS }, () => 0.35 + Math.random() ** 2 * 1.5);
  const map = new Texture(gl, { generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR });
  const grid = new Texture(gl, { image: push, width: COLS, height: ROWS, type: gl.FLOAT, format: gl.RGBA, internalFormat: gl.RGBA32F, minFilter: gl.NEAREST, magFilter: gl.NEAREST, generateMipmaps: false, flipY: false });
  const program = new Program(gl, { vertex, fragment, uniforms: { tMap: { value: map }, tPush: { value: grid }, uCover: { value: [1, 1] }, uBeat: { value: 0 } } });
  const mesh = new Mesh(gl, { geometry: new Plane(gl, { width: 2, height: 2 }), program });

  function resize() {
    const w = box.clientWidth, h = box.clientHeight;
    renderer.setSize(w, h);
    canvas.style.width = canvas.style.height = '100%';
    const k = (w / h) / (img.naturalWidth / img.naturalHeight);
    program.uniforms.uCover.value = k > 1 ? [1, 1 / k] : [k, 1];
    renderer.render({ scene: mesh });
  }
  img.decode().catch(() => {}).then(() => {
    map.image = img;
    box.append(canvas);
    resize();
    new ResizeObserver(resize).observe(box);
  });

  let last = null, running = false, beat = 0;
  function frame() {
    let most = 0;
    for (let i = 0; i < push.length; i += 4) {
      push[i] *= 0.915; push[i + 1] *= 0.915;
      most = Math.max(most, Math.abs(push[i]), Math.abs(push[i + 1]));
    }
    grid.needsUpdate = true;
    program.uniforms.uBeat.value = Math.floor(beat++ / 6) % 50;
    if (most < 0.0006) { push.fill(0); running = false; }
    renderer.render({ scene: mesh });
    if (running) requestAnimationFrame(frame);
  }
  box.addEventListener('pointermove', e => {
    const r = box.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = 1 - (e.clientY - r.top) / r.height;
    if (last) {
      const cap = v => Math.max(-0.09, Math.min(0.09, v));
      const vx = cap(x - last.x), vy = cap(y - last.y), tall = r.height / r.width, reach = 0.24;
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
        const d = Math.hypot((i + 0.5) / COLS - x, ((j + 0.5) / ROWS - y) * tall);
        if (d > reach) continue;
        const k = j * COLS + i, f = (1 - d / reach) * weight[k] * 1.1;
        push[k * 4] = Math.max(-0.24, Math.min(0.24, push[k * 4] + vx * f));
        push[k * 4 + 1] = Math.max(-0.16, Math.min(0.16, push[k * 4 + 1] + vy * f * 0.6));
      }
      if (!running) { running = true; requestAnimationFrame(frame); }
    }
    last = { x, y };
  });
  box.addEventListener('pointerleave', () => { last = null; });
}
