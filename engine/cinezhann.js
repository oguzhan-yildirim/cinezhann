// cinezhann engine: a layered picture becomes a 2.5D three.js shot. Every frame is a pure function of time,
// so the same scene.json always renders the same video (the capture can render frames in any order, in parallel).
//
// Page contract (shared with scripts/capture.mjs, and the same one cinecode's capture uses):
//   window.READY            Promise<{ frames, fps, width, height, renderer }>
//   window.captureFrame(i)  draws frame i, returns a data URL
//   window.renderAt(t)      draws time t (seconds) without reading pixels (preview / tests)
//
// URL params: scene=../scene.json  w,h (output size)  scale=0.5 (draft)  shutter=4 (motion-blur samples)
//             shots=s1,s3 (render only these)  capture=1 (no preview UI)  format=jpeg|png  quality=0.92
import * as THREE from './vendor/three.module.js';

const Q = new URLSearchParams(location.search);
const SCENE_URL = new URL(Q.get('scene') || '../scene.json', location.href);

// ------------------------------------------------------------------ math helpers (all pure)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
export const EASE = {
  linear: (t) => t,
  inSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  outSine: (t) => Math.sin((t * Math.PI) / 2),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  inCubic: (t) => t ** 3,
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  outExpo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  inOutExpo: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2),
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
};
const ease = (name) => EASE[name] || EASE.inOutSine;
// windowed progress: 0 before `at`, 1 after `at+dur`, eased in between
const prog = (t, at = 0, dur = 1, e = 'inOutCubic') => ease(e)(clamp((t - at) / Math.max(1e-6, dur)));

function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return s - Math.floor(s); }
// smooth 1D value noise, deterministic, in [-1, 1]
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash(i + seed * 57.3), hash(i + 1 + seed * 57.3), u) * 2 - 1;
}

// ------------------------------------------------------------------ camera
// The camera starts at the origin looking down -z. `amount` scales every preset (1 = the default strength).
// Returns { x, y, z, yaw, pitch, roll, fov } for a shot-local time t in [0, dur].
export function cameraAt(cam = {}, t, dur, baseFov) {
  const a = cam.amount ?? 1;
  const p = ease(cam.ease || 'inOutSine')(clamp(t / dur));
  const c = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: baseFov };
  switch (cam.move || 'static') {
    case 'push-in': c.z = -1.4 * a * p; break;
    case 'pull-out': c.z = -1.4 * a * (1 - p); break;
    case 'pan-left': c.x = lerp(0.7, -0.7, p) * a; break;
    case 'pan-right': c.x = lerp(-0.7, 0.7, p) * a; break;
    case 'tilt-up': c.y = lerp(-0.45, 0.45, p) * a; break;
    case 'tilt-down': c.y = lerp(0.45, -0.45, p) * a; break;
    case 'crane-up': c.y = lerp(-0.5, 0.5, p) * a; c.z = -0.6 * a * p; break;
    case 'orbit-left': case 'orbit-right': {
      const s = cam.move === 'orbit-left' ? -1 : 1, f = cam.focus ?? 8;      // focus: distance kept in place
      const ang = lerp(-0.07, 0.07, p) * a * s;
      c.x = Math.sin(ang) * f; c.z = f - Math.cos(ang) * f; c.yaw = -ang; break;
    }
    case 'drift':
      c.x = 0.25 * a * Math.sin(TAU * t / (cam.period ?? 14));
      c.y = 0.12 * a * Math.sin(TAU * t / ((cam.period ?? 14) * 1.37) + 1.1);
      c.z = -0.5 * a * p; break;
    case 'dolly-zoom': {                                                     // vertigo: subject plane holds its size
      const f = cam.focus ?? 6;
      c.z = -1.6 * a * p;
      const d0 = f, d1 = f + c.z;
      c.fov = 2 * Math.atan(Math.tan((baseFov * Math.PI) / 360) * (d0 / d1)) * 180 / Math.PI; break;
    }
    case 'keys': Object.assign(c, keyframes(cam.keys || [], t, c)); break;
    default: break;                                                         // static
  }
  if (cam.shake) {                                                           // handheld: smooth noise, seeded
    const s = cam.shake, f = cam.shakeFreq ?? 0.7, seed = cam.seed ?? 1;
    c.x += 0.05 * s * noise1(t * f, seed); c.y += 0.04 * s * noise1(t * f, seed + 1);
    c.roll += 0.004 * s * noise1(t * f * 0.8, seed + 2);
  }
  return c;
}

// keys: [{ t, x, y, z, yaw, pitch, roll, fov, scale, rot, opacity, ease }]; each key's ease shapes the move INTO it
export function keyframes(keys, t, base = {}) {
  if (!keys.length) return {};
  const ks = [...keys].sort((a, b) => a.t - b.t);
  if (t <= ks[0].t) return { ...base, ...strip(ks[0]) };
  if (t >= ks[ks.length - 1].t) return { ...base, ...strip(ks[ks.length - 1]) };
  let i = 0; while (ks[i + 1].t < t) i++;
  const A = { ...base, ...strip(ks[i]) }, B = { ...A, ...strip(ks[i + 1]) };
  const u = ease(ks[i + 1].ease || 'inOutSine')((t - ks[i].t) / (ks[i + 1].t - ks[i].t));
  const out = {};
  for (const k of Object.keys(B)) out[k] = typeof B[k] === 'number' && typeof A[k] === 'number' ? lerp(A[k], B[k], u) : B[k];
  return out;
}
const strip = (k) => { const { t, ease: _e, ...rest } = k; return rest; };

// ------------------------------------------------------------------ layer motion
// Offsets are in frame units (1 = frame height at the layer's depth); rot in degrees; scale multiplies.
export function layerAt(L, t, dur) {
  const s = { x: 0, y: 0, rot: 0, scale: 1, opacity: L.opacity ?? 1, blur: 0, chars: Infinity };
  for (const m of L.motion || []) {
    const ph = (m.phase ?? 0) * TAU, per = m.period ?? 4, amp = m.amp ?? 0.01;
    switch (m.type) {
      case 'float': s.y += (Array.isArray(amp) ? amp[1] : amp) * Math.sin(TAU * t / per + ph);
        if (Array.isArray(amp)) s.x += amp[0] * Math.sin(TAU * t / (per * 1.31) + ph + 0.7); break;
      case 'sway': s.rot += (m.deg ?? 2) * Math.sin(TAU * t / per + ph); break;
      case 'breathe': s.scale *= 1 + amp * Math.sin(TAU * t / per + ph); break;
      case 'wiggle': { const f = m.freq ?? 0.8, sd = m.seed ?? 3;
        s.x += amp * noise1(t * f, sd); s.y += amp * noise1(t * f, sd + 9); s.rot += (m.deg ?? 0) * noise1(t * f, sd + 17); break; }
      case 'drift': { const v = m.velocity ?? [0.02, 0]; s.x += v[0] * t; s.y += v[1] * t; break; }
      case 'spin': s.rot += (m.dps ?? 10) * t; break;
      case 'zoom': s.scale *= lerp(m.from ?? 1, m.to ?? 1.1, prog(t, m.at ?? 0, m.dur ?? dur, m.ease || 'inOutSine')); break;
      case 'enter': case 'exit': {
        const k = prog(t, m.at ?? 0, m.dur ?? 1, m.ease || (m.type === 'enter' ? 'outCubic' : 'inCubic'));
        const off = m.type === 'enter' ? 1 - k : k, d = m.distance ?? 1.2;
        const dir = { left: [-d, 0], right: [d, 0], top: [0, -d], bottom: [0, d] }[m.from || m.to || 'bottom'];
        s.x += dir[0] * off; s.y += dir[1] * off; break;
      }
      case 'fade': s.opacity *= lerp(m.from ?? 0, m.to ?? 1, prog(t, m.at ?? 0, m.dur ?? 1, m.ease || 'inOutSine')); break;
      case 'pop': { const k = prog(t, m.at ?? 0, m.dur ?? 0.6, 'outBack'); s.scale *= Math.max(0, k); s.opacity *= clamp(k * 3); break; }
      case 'rise': { const k = prog(t, m.at ?? 0, m.dur ?? 0.9, m.ease || 'outCubic');
        s.y += (m.distance ?? 0.04) * (1 - k); s.opacity *= k; break; }
      case 'flicker': s.opacity *= 1 - (m.amount ?? 0.3) * (0.5 + 0.5 * noise1(t * (m.freq ?? 6), m.seed ?? 5)); break;
      case 'focus': s.blur += lerp(m.from ?? 3, m.to ?? 0, prog(t, m.at ?? 0, m.dur ?? 1.5, m.ease || 'inOutSine')); break;
      case 'type': { const k = prog(t, m.at ?? 0, m.dur ?? 1.5, 'linear'); s.chars = Math.floor(k * (L.text || '').length + 1e-6); break; }
      case 'keys': { const k = keyframes(m.keys || [], t, {});
        s.x += k.x ?? 0; s.y += k.y ?? 0; s.rot += k.rot ?? 0; s.scale *= k.scale ?? 1; s.opacity *= k.opacity ?? 1; break; }
      default: break;
    }
  }
  return s;
}

// ------------------------------------------------------------------ shaders
const LAYER_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const LAYER_FS = `
uniform sampler2D map; uniform float opacity; uniform float bias; uniform vec3 haze; uniform float hazeAmt;
uniform float exposure; varying vec2 vUv;
void main(){
  vec4 c = texture2D(map, vUv, bias);                       // premultiplied; mip bias = depth-of-field blur
  c.rgb = mix(c.rgb, haze * c.a, hazeAmt) * exposure;      // atmospheric perspective toward the haze colour
  gl_FragColor = c * opacity;
}`;
const POST_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const POST_FS = `
uniform sampler2D tA; uniform sampler2D tB; uniform float mixAmt; uniform int kind; uniform float frame;
uniform float exposure, contrast, saturation, vignette, grain, aberration, temperature;
uniform vec3 lift; uniform vec3 gain; uniform vec2 res; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
vec3 sampleA(vec2 uv){
  if (aberration <= 0.0) return texture2D(tA, uv).rgb;
  vec2 d = (uv - 0.5) * aberration * 0.01;
  return vec3(texture2D(tA, uv + d).r, texture2D(tA, uv).g, texture2D(tA, uv - d).b);
}
vec3 sampleB(vec2 uv){
  if (aberration <= 0.0) return texture2D(tB, uv).rgb;
  vec2 d = (uv - 0.5) * aberration * 0.01;
  return vec3(texture2D(tB, uv + d).r, texture2D(tB, uv).g, texture2D(tB, uv - d).b);
}
void main(){
  vec3 a = sampleA(vUv), c = a;
  if (mixAmt > 0.0) {
    vec3 b = sampleB(vUv);
    if (kind == 0) c = mix(a, b, mixAmt);                                           // crossfade
    else if (kind == 1) c = mixAmt < 0.5 ? a * (1.0 - mixAmt * 2.0) : b * (mixAmt * 2.0 - 1.0);   // dip to black
    else if (kind == 2) c = mixAmt < 0.5 ? mix(a, vec3(1.0), mixAmt * 2.0) : mix(vec3(1.0), b, mixAmt * 2.0 - 1.0); // flash
    else if (kind == 3) c = mix(a, b, smoothstep(mixAmt * 1.2 - 0.1, mixAmt * 1.2, 1.0 - vUv.x));   // wipe left
    else if (kind == 4) c = mix(a, b, smoothstep(mixAmt * 1.2 - 0.1, mixAmt * 1.2, vUv.x));         // wipe right
    else if (kind == 5) c = mix(a, b, smoothstep(mixAmt * 1.2 - 0.1, mixAmt * 1.2, vUv.y));         // wipe up
    else c = mixAmt < 0.5 ? a : b;                                                   // cut
  }
  c *= exposure;
  c += vec3(temperature, 0.0, -temperature) * 0.05;
  c = c * gain + lift * (1.0 - c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c = (c - 0.5) * contrast + 0.5;
  vec2 q = vUv - 0.5; q.x *= res.x / res.y;
  c *= 1.0 - vignette * smoothstep(0.35, 1.05, length(q) * 1.25);
  c += (h(vUv * res + frame * 17.13) - 0.5) * grain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
const TRANSITIONS = { crossfade: 0, dip: 1, flash: 2, 'wipe-left': 3, 'wipe-right': 4, 'wipe-up': 5, cut: 6 };

// particles: positions are a function of (seed, time) in the vertex shader, so any frame can be drawn alone
const PART_VS = `
attribute float seed; uniform float time; uniform vec3 box; uniform vec3 vel; uniform float size; uniform float sway;
uniform float pxScale; varying float vA;
float h(float n){ return fract(sin(n * 91.345) * 47453.5453); }
void main(){
  vec3 p = vec3(h(seed), h(seed + 1.7), h(seed + 3.1)) * box - box * 0.5;
  p += vel * (0.6 + 0.8 * h(seed + 5.3)) * time;
  p.x += sway * sin(time * (0.5 + h(seed + 7.7)) + seed);
  p = mod(p + box * 0.5, box) - box * 0.5;                     // wrap inside the box
  p.z -= box.z * 0.5 + 2.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = size * pxScale * (0.5 + h(seed + 9.9)) / -mv.z;
  vA = 0.35 + 0.65 * h(seed + 11.3);
}`;
const PART_FS = `uniform vec3 color; uniform float opacity; varying float vA;
void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)) * vA * opacity;
  gl_FragColor = vec4(color * a, a); }`;
const PARTICLE_PRESETS = {
  dust:   { count: 220, vel: [0.03, 0.02, 0], size: 5, sway: 0.05, color: '#fff3d6', opacity: 0.55 },
  snow:   { count: 450, vel: [0.05, -0.35, 0], size: 4, sway: 0.15, color: '#ffffff', opacity: 0.85 },
  embers: { count: 260, vel: [0.04, 0.4, 0], size: 6, sway: 0.2, color: '#ff9a3c', opacity: 0.9 },
  rain:   { count: 900, vel: [-0.2, -3.5, 0], size: 3, sway: 0, color: '#c9d6e8', opacity: 0.5 },
  fireflies: { count: 90, vel: [0.02, 0.03, 0], size: 9, sway: 0.4, color: '#e8ff8a', opacity: 0.9 },
};

// ------------------------------------------------------------------ build
const loader = new THREE.ImageLoader();
const loadImage = (url) => new Promise((ok, fail) => loader.load(url, ok, undefined, () => fail(new Error(`cannot load ${url}`))));

function makeTexture(img) {
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.NoColorSpace;          // composite in sRGB like a 2D compositor (no hidden conversions)
  tex.premultiplyAlpha = true;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function drawText(L, chars, H) {
  const px = Math.max(8, Math.round((L.size ?? 0.07) * H * 2));            // 2x supersampled
  const font = `${L.style || ''} ${L.weight ?? 700} ${px}px ${L.font ? `"${L.font}", ` : ''}sans-serif`;
  const lines = String(L.text ?? '').slice(0, chars === Infinity ? undefined : chars).split('\n');
  const all = String(L.text ?? '').split('\n');
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = font;
  const track = (L.tracking ?? 0) * px;
  const width = (s) => g.measureText(s).width + track * Math.max(0, [...s].length - 1);
  const lh = px * (L.lineHeight ?? 1.15);
  const pad = Math.ceil(px * 0.5);
  const widths = all.map(width);                                     // measured before letterSpacing is set
  c.width = Math.ceil(Math.max(...widths, 1)) + pad * 2;             // sized for the full text: stable while typing
  c.height = Math.ceil(lh * all.length) + pad * 2;
  g.font = font; g.textBaseline = 'alphabetic';
  if ('letterSpacing' in g) g.letterSpacing = `${track}px`;
  if (L.shadow) { g.shadowColor = L.shadow.color || 'rgba(0,0,0,0.6)'; g.shadowBlur = (L.shadow.blur ?? 0.3) * px; }
  g.fillStyle = L.color || '#ffffff';
  const align = L.align || 'center';
  lines.forEach((line, i) => {
    const w = widths[i] ?? 0, y = pad + lh * i + px * 0.92;
    const x0 = align === 'left' ? pad : align === 'right' ? c.width - pad - w : (c.width - w) / 2;
    if (L.stroke) { g.lineWidth = L.stroke.width * px; g.strokeStyle = L.stroke.color; g.strokeText(line, x0, y); }
    g.fillText(line, x0, y);
  });
  return c;
}

class Shot {
  constructor(def, scene, W, H) {
    this.def = def; this.W = W; this.H = H;
    this.scene = new THREE.Scene();
    this.fov = def.fov ?? scene.fov ?? 40;
    this.camera = new THREE.PerspectiveCamera(this.fov, W / H, 0.05, 200);
    this.near = def.depthNear ?? scene.depthNear ?? 4;     // world distance of depth 1
    this.far = def.depthFar ?? scene.depthFar ?? 20;       // world distance of depth 0
    this.items = [];
    this.hud = new THREE.Scene();                          // text with "screen": true ignores the camera move
    this.hudCamera = new THREE.PerspectiveCamera(this.fov, W / H, 0.05, 200);
    this.fx = { ...(scene.fx || {}), ...(def.fx || {}) };
    this.bg = new THREE.Color(def.background || scene.background || '#000000');
  }
  dist(depth) { return lerp(this.far, this.near, clamp(depth)); }
  visH(D, fov = this.fov) { return 2 * D * Math.tan((fov * Math.PI) / 360); }

  async build(base) {
    const layers = [...(this.def.layers || [])].sort((a, b) => (a.depth ?? 0.5) - (b.depth ?? 0.5));
    for (const L of layers) {
      const D = this.dist(L.depth ?? 0.5);
      let tex, aspect;
      if (L.type === 'text') {
        const canvas = drawText(L, Infinity, this.H);
        tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.NoColorSpace; tex.premultiplyAlpha = true;
        tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
        aspect = canvas.width / canvas.height;
        var frameH = canvas.height / (2 * this.H);              // canvas is drawn at 2x the output size
      } else {
        if (!L.src) throw new Error(`layer "${L.name}" has no src`);
        const img = await loadImage(new URL(L.src, base).href);
        tex = makeTexture(img); aspect = img.width / img.height;
      }
      const mat = new THREE.ShaderMaterial({
        vertexShader: LAYER_VS, fragmentShader: LAYER_FS, transparent: true, depthWrite: false, depthTest: false,
        premultipliedAlpha: true, blending: THREE.NormalBlending,
        uniforms: { map: { value: tex }, opacity: { value: 1 }, bias: { value: 0 }, haze: { value: new THREE.Color(this.fx.haze?.color || '#9fb3c8') },
          hazeAmt: { value: 0 }, exposure: { value: L.exposure ?? 1 } },
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      const pivot = new THREE.Group(); pivot.add(mesh); (L.screen ? this.hud : this.scene).add(pivot);
      mesh.renderOrder = this.items.length; pivot.renderOrder = this.items.length;
      this.items.push({ L, D, tex, mat, mesh, pivot, aspect, chars: Infinity, frameH });
      frameH = undefined;
    }
    for (const p of [].concat(this.fx.particles || [])) this.addParticles(p);
  }

  addParticles(p) {
    const P = { ...(PARTICLE_PRESETS[p.type] || PARTICLE_PRESETS.dust), ...p };
    const g = new THREE.BufferGeometry();
    const seeds = new Float32Array(P.count).map((_, i) => i * 1.618 + (P.seed ?? 0) * 1000);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.count * 3), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
    const D = this.dist(P.depth ?? 0.7);
    const box = P.box || [this.visH(D) * (this.W / this.H) * 1.6, this.visH(D) * 1.6, 6];
    const mat = new THREE.ShaderMaterial({
      vertexShader: PART_VS, fragmentShader: PART_FS, transparent: true, depthWrite: false, depthTest: false,
      blending: P.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending, premultipliedAlpha: true,
      uniforms: { time: { value: 0 }, box: { value: new THREE.Vector3(...box) }, vel: { value: new THREE.Vector3(...P.vel) },
        size: { value: P.size }, sway: { value: P.sway }, color: { value: new THREE.Color(P.color) }, opacity: { value: P.opacity },
        pxScale: { value: this.H / 1080 * 40 } },
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    pts.position.z = -(D - 2.5 - box[2] / 2) + 0;   // centre the box around the chosen depth
    pts.renderOrder = 1000 + (P.depth ?? 0.7) * 100;
    // insert by depth: particles in front of layers nearer than them would be wrong, so order by depth
    const order = this.items.filter((it) => (it.L.depth ?? 0.5) <= (P.depth ?? 0.7)).length;
    pts.renderOrder = order - 0.5;
    for (const it of this.items) if (it.mesh.renderOrder >= order) { it.mesh.renderOrder += 1; it.pivot.renderOrder += 1; }
    this.scene.add(pts);
    this.items.push({ particles: pts, mat });
  }

  // overscan: the smallest uniform scale that keeps the opaque layers covering the frame for the whole move
  computeOverscan(samples = 48) {
    const dur = this.def.duration;
    let need = 1;
    // opaque layers must cover the whole frame; a cut-out layer only along the frame edges it touches ("edges": "lrtb")
    const watch = this.items.filter((it) => it.L && it.L.type !== 'text').map((it) => {
      const full = it.L.cover ?? (it.L.depth ?? 0.5) <= 0.05;
      const e = full ? 'lrtb' : (it.L.edges || '');
      return { it, x: /[lr]/.test(e), y: /[tb]/.test(e) };
    }).filter((w) => w.x || w.y);
    for (const { it, x, y } of watch) {
      const { w, h } = this.restSize(it, 1);
      for (let i = 0; i <= samples; i++) {
        const t = (i / samples) * dur;
        const c = cameraAt(this.def.camera, t, dur, this.fov);
        const s = layerAt(it.L, t, dur);
        const dist = it.D + c.z;
        const vh = this.visH(dist, c.fov) * 1.02, vw = vh * this.W / this.H;
        const cx = Math.abs(c.x + Math.tan(c.yaw) * dist) + Math.abs(s.x) * this.visH(it.D);
        const cy = Math.abs(c.y + Math.tan(c.pitch) * dist) + Math.abs(s.y) * this.visH(it.D);
        const rotPad = 1 + Math.abs(Math.sin(((s.rot + c.roll * 57.3) * Math.PI) / 180)) * 0.9;
        if (x) need = Math.max(need, ((vw / 2 + cx) * rotPad) / (w * s.scale / 2));
        if (y) need = Math.max(need, ((vh / 2 + cy) * rotPad) / (h * s.scale / 2));
      }
    }
    this.overscan = Math.min(need, 2.5);
    if (need > 1.25) console.warn(`[cinezhann] shot ${this.def.id}: the camera move needs ${need.toFixed(2)}x overscan (the picture is cropped that much); lower camera.amount or move near layers back`);
  }

  // size of a full-frame layer at rest (camera at origin): covers the frame, image aspect kept
  restSize(it, k = this.overscan) {
    const vh = this.visH(it.D), vw = vh * this.W / this.H;
    if (it.L.type === 'text') {                                // shrink to fit the frame width (vertical formats)
      let h = vh * it.frameH, w = h * it.aspect;
      const maxW = (it.L.maxWidth ?? 0.9) * vw;
      if (w > maxW) { h *= maxW / w; w = maxW; }
      return { w, h };
    }
    if (it.aspect > vw / vh) return { w: vh * it.aspect * k, h: vh * k };
    return { w: vw * k, h: (vw / it.aspect) * k };
  }

  // reframe: which horizontal point of the picture (0..1) sits in the middle when the output is narrower than the
  // picture (a 16:9 picture in 9:16). A number, or per format: { "9:16": 0.7, "1:1": 0.6 }.
  reframeShift() {
    let r = this.def.reframe;
    if (r && typeof r === 'object') {
      const key = Object.keys(r).find((k) => { const [a, b] = k.split(':').map(Number); return Math.abs(a / b - this.W / this.H) < 0.02; });
      r = key ? r[key] : undefined;
    }
    if (typeof r !== 'number') return 0;
    const bg = this.items.find((it) => it.L && it.L.type !== 'text');
    if (!bg) return 0;
    const { w } = this.restSize(bg), vw = this.visH(bg.D) * this.W / this.H;
    const lim = Math.max(0, (w - vw) / (2 * w));
    return clamp(0.5 - r, -lim, lim);                       // fraction of the picture's width
  }

  update(t) {
    const dur = this.def.duration;
    if (this.shift === undefined) this.shift = this.reframeShift();
    const c = cameraAt(this.def.camera, t, dur, this.fov);
    const cam = this.camera;
    cam.fov = c.fov; cam.aspect = this.W / this.H; cam.updateProjectionMatrix();
    cam.position.set(c.x, c.y, c.z);
    cam.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ');
    const focus = this.def.camera?.focusDepth;
    const dof = this.fx.dof ?? 0;
    const haze = this.fx.haze?.amount ?? 0;
    for (const it of this.items) {
      if (it.particles) { it.mat.uniforms.time.value = t + (this.def.timeOffset ?? 0); continue; }
      const { L, D, mat, mesh, pivot } = it;
      const s = layerAt(L, t, dur);
      if (L.type === 'text' && s.chars !== it.chars) {          // typewriter: redraw only when the count changes
        it.chars = s.chars;
        const canvas = drawText(L, s.chars, this.H);
        it.tex.image = canvas; it.tex.needsUpdate = true;
      }
      const vh = this.visH(D);
      const { w, h } = this.restSize(it);
      if (L.type === 'text') {
        // text: x,y are frame coordinates (0..1, y down) of the text's anchor, not scaled by overscan
        const ax = (L.x ?? 0.5) - 0.5, ay = 0.5 - (L.y ?? 0.5);
        const ox = L.align === 'left' ? w / 2 : L.align === 'right' ? -w / 2 : 0;
        pivot.position.set(ax * vh * this.W / this.H + ox + s.x * vh, ay * vh - s.y * vh, -D);
        mesh.position.set(0, 0, 0);
      } else {
        const an = L.anchor || [0.5, 0.5];                     // pivot in frame coords of the layer image
        const px = (an[0] - 0.5) * w, py = (0.5 - an[1]) * h;
        pivot.position.set(px + s.x * vh * this.overscan + this.shift * w, py - s.y * vh * this.overscan, -D);
        mesh.position.set(-px, -py, 0);
        if (L.x !== undefined || L.y !== undefined) pivot.position.x += (L.x ?? 0) * vh, pivot.position.y -= (L.y ?? 0) * vh;
      }
      mesh.scale.set(w * (L.scale ?? 1), h * (L.scale ?? 1), 1);
      pivot.scale.setScalar(s.scale);
      pivot.rotation.z = (-s.rot * Math.PI) / 180;
      mat.uniforms.opacity.value = clamp(s.opacity);
      const depth = L.depth ?? 0.5;
      mat.uniforms.bias.value = s.blur + (focus !== undefined ? dof * Math.abs(depth - focus) * 4 : 0) + (L.blur ?? 0);
      mat.uniforms.hazeAmt.value = L.type === 'text' ? 0 : haze * (1 - depth) ** 1.5;
      mesh.visible = s.opacity > 0.001;
    }
  }
}

// ------------------------------------------------------------------ main
async function main() {
  const res = await fetch(SCENE_URL);
  if (!res.ok) throw new Error(`cannot load ${SCENE_URL}`);
  const S = await res.json();
  const scale = +(Q.get('scale') || 1);
  const W = Math.round((+Q.get('w') || S.width || 1920) * scale / 2) * 2;
  const H = Math.round((+Q.get('h') || S.height || 1080) * scale / 2) * 2;
  const fps = S.fps || 30;
  const shutter = Math.max(1, +(Q.get('shutter') || S.shutter || 1));
  const shutterAngle = S.shutterAngle ?? 0.5;
  const only = Q.get('shots') ? Q.get('shots').split(',') : null;

  // fonts named by text layers or scene.fonts load before the first frame
  for (const f of S.fonts || []) {
    const face = new FontFace(f.family, `url(${new URL(f.src, SCENE_URL).href})`, { weight: f.weight || 'normal', style: f.style || 'normal' });
    document.fonts.add(await face.load());
  }
  await document.fonts.ready;

  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  document.body.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.autoClear = false;                               // every pass clears explicitly
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // pass-through: textures are composited as stored
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';

  // timeline: a shot starts when the previous one ends minus the incoming transition
  const defs = (S.shots || []).filter((d) => !only || only.includes(d.id));
  if (!defs.length) throw new Error('scene has no shots');
  const shots = [];
  let at = 0;
  for (const [i, d] of defs.entries()) {
    const tr = i === 0 ? { type: 'cut', dur: 0 } : { type: 'crossfade', dur: 0.6, ...(d.transition || {}) };
    if (tr.type === 'cut') tr.dur = 0;
    const start = Math.max(0, at - tr.dur);
    const shot = new Shot(d, S, W, H);
    await shot.build(SCENE_URL);
    shot.computeOverscan();
    shots.push({ shot, start, end: start + d.duration, tr });
    at = start + d.duration;
  }
  const total = at;
  const frames = Math.max(1, Math.round(total * fps));

  const rtOpts = { type: THREE.HalfFloatType, depthBuffer: false, colorSpace: THREE.NoColorSpace };
  const rt = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, rtOpts));
  const rtAcc = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, rtOpts));
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const quadScene = new THREE.Scene(); quadScene.add(quad);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const accMat = new THREE.ShaderMaterial({ vertexShader: POST_VS, transparent: true, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb * w, 1.0); }',
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { t: { value: null }, w: { value: 1 } } });
  const G = { exposure: 1, contrast: 1, saturation: 1, vignette: 0.25, grain: 0.035, aberration: 0, temperature: 0, lift: [0, 0, 0], gain: [1, 1, 1], ...(S.grade || {}) };
  const postMat = new THREE.ShaderMaterial({ vertexShader: POST_VS, fragmentShader: POST_FS, depthTest: false, depthWrite: false,
    uniforms: { tA: { value: null }, tB: { value: null }, mixAmt: { value: 0 }, kind: { value: 0 }, frame: { value: 0 }, res: { value: new THREE.Vector2(W, H) },
      exposure: { value: G.exposure }, contrast: { value: G.contrast }, saturation: { value: G.saturation }, vignette: { value: G.vignette },
      grain: { value: G.grain }, aberration: { value: G.aberration }, temperature: { value: G.temperature },
      lift: { value: new THREE.Vector3(...G.lift) }, gain: { value: new THREE.Vector3(...G.gain) } } });

  function renderShot(entry, T, target, acc) {
    const { shot } = entry;
    const dt = 1 / fps;
    if (shutter === 1) {
      shot.update(clamp(T - entry.start, 0, shot.def.duration));
      renderer.setRenderTarget(acc); renderer.setClearColor(shot.bg, 1); renderer.clear();
      renderer.render(shot.scene, shot.camera);
      renderer.render(shot.hud, shot.hudCamera);
      return acc;
    }
    renderer.setRenderTarget(acc); renderer.setClearColor(0x000000, 1); renderer.clear();
    for (let k = 0; k < shutter; k++) {
      const sub = T + ((k + 0.5) / shutter - 0.5) * dt * shutterAngle;
      shot.update(clamp(sub - entry.start, 0, shot.def.duration));
      renderer.setRenderTarget(target); renderer.setClearColor(shot.bg, 1); renderer.clear();
      renderer.render(shot.scene, shot.camera);
      renderer.render(shot.hud, shot.hudCamera);
      accMat.uniforms.t.value = target.texture; accMat.uniforms.w.value = 1 / shutter;
      quad.material = accMat;
      renderer.setRenderTarget(acc); renderer.render(quadScene, orthoCam);
    }
    return acc;
  }

  function renderAt(T, frameNo = Math.round(T * fps)) {
    const active = shots.filter((e) => T >= e.start - 1e-9 && T < e.end + 1e-9);
    let A = active[0] || shots[shots.length - 1], B = null, mixAmt = 0;
    if (active.length > 1) {
      B = active[1];
      mixAmt = prog(T, B.start, B.tr.dur, B.tr.ease || 'inOutSine');
    }
    const ta = renderShot(A, T, rt[0], rtAcc[0]);
    postMat.uniforms.tA.value = ta.texture;
    postMat.uniforms.tB.value = B ? renderShot(B, T, rt[1], rtAcc[1]).texture : ta.texture;
    postMat.uniforms.mixAmt.value = B ? mixAmt : 0;
    postMat.uniforms.kind.value = B ? (TRANSITIONS[B.tr.type] ?? 0) : 0;
    postMat.uniforms.frame.value = frameNo % 997;
    quad.material = postMat;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, orthoCam);
  }

  const fmt = (Q.get('format') || 'png') === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = +(Q.get('quality') || 0.92);
  window.renderAt = (t) => renderAt(t);
  window.captureFrame = (i) => { renderAt(i / fps, i); return canvas.toDataURL(fmt, quality); };
  window.SCENE = { shots: shots.map((e) => ({ id: e.shot.def.id, start: e.start, end: e.end, overscan: +e.shot.overscan.toFixed(3) })), total };

  if (!Q.get('capture')) startPreview(canvas, renderAt, total, fps, W, H);
  return { frames, fps, width: W, height: H, renderer: gpu, title: S.title, shots: window.SCENE.shots };
}

function startPreview(canvas, renderAt, total, fps, W, H) {
  document.body.classList.add('preview');
  const ui = document.createElement('div'); ui.id = 'ui';
  ui.innerHTML = `<button id="play">▶</button><input id="scrub" type="range" min="0" max="${total}" step="${1 / fps}" value="0"><span id="time"></span>`;
  document.body.appendChild(ui);
  const fit = () => { const k = Math.min(innerWidth / W, (innerHeight - 48) / H); canvas.style.width = `${W * k}px`; canvas.style.height = `${H * k}px`; };
  addEventListener('resize', fit); fit();
  const scrub = ui.querySelector('#scrub'), time = ui.querySelector('#time'), btn = ui.querySelector('#play');
  let playing = false, t0 = 0, from = 0;
  const show = (t) => { renderAt(t); scrub.value = t; time.textContent = `${t.toFixed(2)} / ${total.toFixed(2)} s`; };
  const loop = (now) => { if (!playing) return; const t = from + (now - t0) / 1000; show(t % total); requestAnimationFrame(loop); };
  btn.onclick = () => { playing = !playing; btn.textContent = playing ? '❚❚' : '▶'; from = +scrub.value; t0 = performance.now(); if (playing) requestAnimationFrame(loop); };
  scrub.oninput = () => { playing = false; btn.textContent = '▶'; show(+scrub.value); };
  addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); btn.onclick(); } });
  show(0);
}

window.READY = main().catch((e) => { console.error(e); document.body.dataset.error = String(e.message || e); throw e; });
