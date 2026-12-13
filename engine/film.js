// cinezhann film runtime: draws a film (an ES module of sets and shots) with three.js. A set is a stack of flat
// sheets holding cut-out pieces; a shot's act($, cam, t, T) poses the pieces and the camera as a pure function of
// time, so any frame can be drawn alone and the same film always renders the same video.
//
// Page contract (shared with scripts/capture.mjs, the same one cinecode's capture uses):
//   window.READY            Promise<{ frames, fps, width, height, renderer, title, shots, warnings }>
//   window.captureFrame(i)  draws frame i, returns a data URL
//   window.renderAt(T)      draws film time T (seconds) without reading pixels (preview)
//   window.renderAudio()    the film's sound(S) as a 32-bit float WAV, base64 (null when the film has no sound)
//
// URL params: film=../film.js  w,h (output size)  scale=0.5 (draft)  capture=1 (no preview UI)  format=jpeg|png  quality=0.92
//
// The film module's default export is the film, or a function that receives the kit's helpers (everything
// motion.js and filmcore.js export) and returns it, so a film file needs no import path into the engine.
import * as THREE from './vendor/three.module.js';
import * as motion from './motion.js';
import * as core from './filmcore.js';
import { makeSound, wavBase64 } from './sound.js';

const { clamp, noise1, poseCamera, MOTION } = motion;
const { RIG, planeDistance, planeHeight, restCamera, cameraPose, shotAt, checkFilm, restOf, frameRests, restState, pieceMatrix,
  matMul, matInv, matPoint, unitProgress } = core;
// what a film written as a function receives: export default ({ MOTION, lerp, layers, poses, ... }) => ({ sets, shots })
const KIT = { ...motion, ...core };

const Q = new URLSearchParams(location.search);
const FILM_URL = new URL(Q.get('film') || '../film.js', location.href);
const RAD = Math.PI / 180;
const REACH = 4;                                // an extended piece runs this many picture widths past each side

// ------------------------------------------------------------------ shaders
// A piece is a quad in picture space (u right, v down, 0..1), grown by uPad so that a soft edge and a blur have
// room. The deformers (wave, bend) work in the piece's own space: frame units, y up, the pivot at the origin.
// uM then takes the picture point to the frame (pose and parents), and the frame point goes on its sheet.
const PIECE_VS = `
uniform vec4 uM0; uniform vec2 uM1; uniform vec4 uLocal; uniform vec2 uPad; uniform vec2 uShift; uniform vec2 uPlane;
uniform vec3 uBend; uniform vec4 uWave; uniform vec2 uWaveAxis; uniform vec2 uScreen;
varying vec2 vUv; varying vec2 vFrame;
float sinc(float x){ return abs(x) < 1e-4 ? 1.0 : sin(x) / x; }
void main(){
  vec2 q = (position.xy - 0.5) * (1.0 + 2.0 * uPad) + 0.5;
  vUv = q;
  vec2 p = vec2((q.x - uLocal.x) * uLocal.z, (uLocal.y - q.y) * uLocal.w);
  if (uWave.x != 0.0) {
    bool alongX = uWaveAxis.x < 0.5;
    float a = alongX ? p.x : p.y;
    float d = uWave.x * sin(6.28318530718 * (a / uWave.y - uWave.z)) * mix(1.0, clamp(abs(a) / uWaveAxis.y, 0.0, 1.0), uWave.w);
    if (alongX) p.y += d; else p.x += d;
  }
  if (uBend.x != 0.0) {                          // a circular arc: every point turns by its share of the angle
    bool alongX = uBend.y < 0.5;
    float a = alongX ? p.x : p.y, lat = alongX ? p.y : p.x;
    vec2 e = (alongX ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * (a < 0.0 ? -1.0 : 1.0);
    vec2 n = alongX ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
    float d = abs(a), th = uBend.x * d / uBend.z, c = cos(th), s = sin(th);
    p = d * (sinc(th) * e + sin(th * 0.5) * sinc(th * 0.5) * vec2(-e.y, e.x)) + lat * vec2(c * n.x - s * n.y, s * n.x + c * n.y);
  }
  vec2 uv = vec2(p.x / uLocal.z + uLocal.x, uLocal.y - p.y / uLocal.w);
  vec2 fr = vec2(uM0.x * uv.x + uM0.z * uv.y + uM1.x, uM0.y * uv.x + uM0.w * uv.y + uM1.y) + uShift;
  vFrame = fr;
  gl_Position = uScreen.x > 0.5 ? vec4(fr.x * 2.0 / uScreen.y, fr.y * 2.0, 0.0, 1.0)      // on the glass: no camera
    : projectionMatrix * viewMatrix * vec4(fr * uPlane.x, -uPlane.y, 1.0);
}`;
// uBlur is a radius in screen pixels: the mip bias averages about that many pixels per tap and a ring of taps
// rounds the result. Outside the picture there is nothing, so a blurred piece fades out past its own edge.
const PIECE_FS = `
uniform sampler2D map; uniform float uOpacity; uniform float uBlur; uniform vec4 uTint; uniform vec4 uShadow;
uniform float uScroll; uniform float uExtend; uniform float uClip; uniform float uAspect;
varying vec2 vUv; varying vec2 vFrame;
const vec2 RING[8] = vec2[8](vec2(1.0, 0.0), vec2(0.707, 0.707), vec2(0.0, 1.0), vec2(-0.707, 0.707),
  vec2(-1.0, 0.0), vec2(-0.707, -0.707), vec2(0.0, -1.0), vec2(0.707, -0.707));
vec4 tap(vec2 uv, float bias){
  vec2 in01 = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  return texture2D(map, vec2(uv.x - uScroll, uv.y), bias) * (uExtend > 0.5 ? in01.y : in01.x * in01.y);
}
vec4 picture(vec2 uv){
  if (uBlur < 0.35) {                            // sharp: one tap and an edge one screen pixel wide
    vec2 w = max(fwidth(uv), vec2(1e-6));
    vec2 edge = clamp(uv / w + 0.5, 0.0, 1.0) * clamp((1.0 - uv) / w + 0.5, 0.0, 1.0);
    return texture2D(map, vec2(uv.x - uScroll, uv.y)) * (uExtend > 0.5 ? edge.y : edge.x * edge.y);
  }
  float bias = log2(max(uBlur, 1.0)) - 0.5;
  mat2 J = mat2(dFdx(uv), dFdy(uv)) * uBlur;
  vec4 c = tap(uv, bias) * 2.0;
  for (int i = 0; i < 8; i++) c += tap(uv + J * RING[i] * (i % 2 == 0 ? 1.0 : 0.55), bias);
  return c / 10.0;
}
void main(){
  vec4 c = picture(vUv);                         // premultiplied
  float keep = uOpacity;
  if (uClip > 0.0) {                             // shown as a sheet: nothing past the canvas of the picture
    vec2 w = max(fwidth(vFrame), vec2(1e-6));
    vec2 d = clamp((vec2(uAspect * 0.5, 0.5) - abs(vFrame)) / w + 0.5, 0.0, 1.0);
    keep *= mix(1.0, d.x * d.y, uClip);
  }
  if (uShadow.a > 0.0) { float a = c.a * uShadow.a * keep; gl_FragColor = vec4(uShadow.rgb * a, a); return; }
  c.rgb = mix(c.rgb, uTint.rgb * c.a, uTint.a);
  gl_FragColor = c * keep;
}`;
// the outline and faint body of a sheet (the canvas of a layer's picture)
const SHEET_FS = `
uniform float uAspect; uniform vec4 uInk; uniform vec2 uLine;      // uLine: width in screen pixels, body opacity
varying vec2 vFrame;
void main(){
  vec2 w = max(fwidth(vFrame), vec2(1e-6));
  vec2 d = (vec2(uAspect * 0.5, 0.5) - abs(vFrame)) / w;           // screen pixels to the edge, per axis
  float e = min(d.x, d.y), inside = clamp(e + 0.5, 0.0, 1.0);
  float a = inside * mix(uLine.y, 0.9, 1.0 - clamp(e - uLine.x + 0.5, 0.0, 1.0)) * uInk.a;
  gl_FragColor = vec4(uInk.rgb * a, a);
}`;
const POST_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const POST_FS = `
uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; uniform int uKind; uniform vec2 uDir;
uniform vec4 uGrade; uniform vec3 uLift; uniform vec3 uGain; uniform vec3 uFinish; uniform float uFrame; uniform vec2 uRes;
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n2(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
}
// a whip pan: both pictures side by side slide past, smeared along the way they travel
vec3 whip(float k){
  float p = k < 0.5 ? 4.0 * k * k * k : 1.0 - pow(2.0 - 2.0 * k, 3.0) / 2.0;
  float len = (k < 0.5 ? 12.0 * k * k : 12.0 * (1.0 - k) * (1.0 - k)) * 0.12;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    vec2 s = vUv + uDir * (p + ((float(i) + 0.5) / 16.0 - 0.5) * len);
    bool next = any(greaterThan(s, vec2(1.0))) || any(lessThan(s, vec2(0.0)));
    acc += next ? textureLod(tB, s - uDir, 0.0).rgb : textureLod(tA, s, 0.0).rgb;
  }
  return acc / 16.0;
}
void main(){
  vec3 c;
  if (uKind == 2) c = whip(uMix);
  else { c = texture2D(tA, vUv).rgb; if (uKind == 1) c = mix(c, texture2D(tB, vUv).rgb, uMix); }
  c *= uGrade.x;                                                    // exposure
  c += vec3(uGrade.w, 0.0, -uGrade.w) * 0.05;                       // temperature
  c = c * uGain + uLift * (1.0 - c);
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uGrade.z); // saturation
  c = (c - 0.5) * uGrade.y + 0.5;                                   // contrast
  vec2 px = vUv * uRes * (1080.0 / uRes.y);                         // the paper's tooth does not change with the size
  if (uFinish.z > 0.0) c *= 1.0 + uFinish.z * (0.5 * n2(px / 2.5) + 0.3 * n2(px / 9.0) + 0.2 * n2(px / 45.0) - 0.5);
  vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y;
  c *= 1.0 - uFinish.x * smoothstep(0.35, 1.05, length(q) * 1.25);  // vignette
  c += (h(vUv * uRes + uFrame * 17.13) - 0.5) * uFinish.y;          // grain
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
const KINDS = { dissolve: 1, whip: 2 };
const WHIP_DIRS = { left: [1, 0], right: [-1, 0], up: [0, -1], down: [0, 1] };   // the way the picture travels

// ------------------------------------------------------------------ pictures, colours, geometry
const loader = new THREE.ImageLoader();
const pictures = new Map();
function loadPicture(url) {
  if (!pictures.has(url)) pictures.set(url, new Promise((ok, fail) => loader.load(url, ok, undefined, () => fail(new Error(`cannot load ${url}`)))));
  return pictures.get(url);
}
const WRAP = { mirror: THREE.MirroredRepeatWrapping, repeat: THREE.RepeatWrapping, clamp: THREE.ClampToEdgeWrapping };
function finish(tex, extend) {
  tex.colorSpace = THREE.NoColorSpace;          // composite in sRGB like a 2D compositor (no hidden conversions)
  tex.premultiplyAlpha = true;
  tex.flipY = false;                            // picture space runs like the picture: v down
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 8;
  tex.wrapS = WRAP[extend] ?? THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
const textures = new Map();
function textureOf(img, url, extend) {
  const key = `${extend || ''}|${url}`;
  if (!textures.has(key)) textures.set(key, finish(new THREE.Texture(img), extend));
  return textures.get(key);
}

const inkPad = document.createElement('canvas');
inkPad.width = inkPad.height = 1;
const ink = inkPad.getContext('2d', { willReadFrequently: true });
const inks = new Map();
function rgb(css) {                             // any CSS colour -> [r, g, b] in 0..1, as stored (sRGB)
  if (!inks.has(css)) {
    ink.fillStyle = '#000'; ink.fillStyle = css; ink.fillRect(0, 0, 1, 1);
    const d = ink.getImageData(0, 0, 1, 1).data;
    inks.set(css, [d[0] / 255, d[1] / 255, d[2] / 255]);
  }
  return inks.get(css);
}
const plainColor = (css) => new THREE.Color().setRGB(...rgb(css), THREE.LinearSRGBColorSpace);   // no conversion on the way in or out

const grids = new Map();
function gridOf(nx, ny, extend) {
  const key = `${nx}x${ny}${extend ? 'e' : ''}`;
  if (grids.has(key)) return grids.get(key);
  const u0 = extend ? -REACH : 0, u1 = extend ? 1 + REACH : 1, cols = extend ? nx * (2 * REACH + 1) : nx;
  const pos = new Float32Array((cols + 1) * (ny + 1) * 3), idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= cols; i++) pos.set([u0 + ((u1 - u0) * i) / cols, j / ny, 0], (j * (cols + 1) + i) * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  grids.set(key, geo);
  return geo;
}

function quad(geo, fragmentShader, more) {
  const mat = new THREE.ShaderMaterial({ vertexShader: PIECE_VS, fragmentShader, transparent: true, premultipliedAlpha: true,
    depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uM0: { value: new THREE.Vector4(1, 0, 0, -1) }, uM1: { value: new THREE.Vector2() }, uLocal: { value: new THREE.Vector4(0.5, 0.5, 1, 1) },
      uPad: { value: new THREE.Vector2() }, uShift: { value: new THREE.Vector2() }, uPlane: { value: new THREE.Vector2(1, 1) },
      uBend: { value: new THREE.Vector3(0, 1, 1) }, uWave: { value: new THREE.Vector4(0, 1, 0, 0) }, uWaveAxis: { value: new THREE.Vector2(0, 1) },
      uScreen: { value: new THREE.Vector2(0, 1) }, uAspect: { value: 1 }, ...more } });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;                   // the shader moves the vertices
  return mesh;
}
const pieceMesh = (geo) => quad(geo, PIECE_FS, { map: { value: null }, uOpacity: { value: 1 }, uBlur: { value: 0 }, uTint: { value: new THREE.Vector4(0, 0, 0, 0) },
  uShadow: { value: new THREE.Vector4(0, 0, 0, 0) }, uScroll: { value: 0 }, uExtend: { value: 0 }, uClip: { value: 0 } });

// ------------------------------------------------------------------ type
// A text piece is drawn on its own canvas, unit by unit (letters, words, lines or all at once). `h` is the height
// of one line (the em) in frame units; `reveal` 0..1 brings the units in one after another, each rising into place.
function fontOf(def, px) {
  const font = def.font || 'sans-serif';
  return /\d(\.\d+)?px/.test(font) ? font.replace(/\d+(\.\d+)?px/, `${px}px`) : `${def.italic ? 'italic ' : ''}${def.weight ?? 700} ${px}px ${font}`;
}
function typeLayout(g, def, em, text) {
  const lines = String(text ?? '').split('\n'), lh = em * (def.lineHeight ?? 1.1), pad = Math.ceil(em * 0.75);
  g.font = fontOf(def, em);
  const wide = (s) => g.measureText(s).width;
  const widths = lines.map(wide), tw = Math.max(1, ...widths), th = lh * lines.length;
  const W = Math.ceil(tw) + pad * 2, H = Math.ceil(th) + pad * 2, unit = (def.h ?? 0.08) / em;
  const align = def.align || 'center', by = def.by || 'letter', units = [];
  lines.forEach((line, i) => {
    const x0 = pad + (align === 'left' ? 0 : align === 'right' ? tw - widths[i] : (tw - widths[i]) / 2), y = pad + lh * i + lh / 2 + em * 0.35;
    const parts = by === 'letter' ? [...line.matchAll(/\S/gu)] : by === 'word' ? [...line.matchAll(/\S+/gu)] : [{ 0: line, index: 0 }];
    for (const m of parts) units.push({ str: m[0], x: x0 + wide(line.slice(0, m.index)), y, group: by === 'all' ? 0 : units.length });
  });
  const count = by === 'all' ? 1 : units.length;
  const [pu, pv] = def.pivot || [align === 'left' ? 0 : align === 'right' ? 1 : 0.5, 0.5];
  const [x, y] = def.at || [0, 0];
  return { text, units, count, W, H, rest: { x, y, w: W * unit, h: H * unit, pu: (pad + pu * tw) / W, pv: (pad + pv * th) / H } };
}
function drawType(p, text, reveal) {
  const t = p.type, key = `${reveal.toFixed(4)}|${text}`;
  if (t.drawn === key) return;
  t.drawn = key;
  if (t.layout.text !== text) t.layout = typeLayout(t.g, p.def, t.em, text);
  const L = t.layout, g = t.g;
  if (t.canvas.width !== L.W || t.canvas.height !== L.H) { t.canvas.width = L.W; t.canvas.height = L.H; t.texture.dispose(); }   // a texture keeps the size it was made with
  g.clearRect(0, 0, L.W, L.H);
  g.font = fontOf(p.def, t.em); g.textBaseline = 'alphabetic'; g.fillStyle = p.def.fill || '#ffffff';
  for (const u of L.units) {
    const k = unitProgress(u.group, L.count, reveal);
    if (k <= 0) continue;
    g.globalAlpha = clamp(k * 3);
    g.fillText(u.str, u.x, u.y + (1 - MOTION.back(k, 1.4)) * 0.6 * t.em);
  }
  g.globalAlpha = 1;
  t.texture.needsUpdate = true;
}

// ------------------------------------------------------------------ captions
// film.captions = { cues: [{ start, end, lines: ['words', ...] }], font, weight, h, fill, stroke, box, y, by }
// (voice.py captions writes the cues from the narration). Words appear as they are spoken (by: 'word', each at its
// share of the cue's time by its letters) or the whole cue at once (by: 'cue'). ?captions=0 leaves them out.
function makeCaptions(def, look, W, H) {
  if (!def || !(def.cues || []).length || Q.get('captions') === '0') return null;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false })));
  const cues = [...def.cues].sort((a, b) => a.start - b.start);
  const px = Math.round((def.h ?? 0.055) * H), lead = px * (def.lineHeight ?? 1.2);
  const font = `${def.italic ? 'italic ' : ''}${def.weight ?? 800} ${px}px ${def.font || 'sans-serif'}`;
  let shown = '';
  return {
    scene,
    draw(T) {
      const n = cues.findIndex((c) => T >= c.start && T < c.end);
      if (n < 0) { if (shown) { shown = ''; g.clearRect(0, 0, W, H); texture.needsUpdate = true; } return false; }
      const c = cues[n], lines = c.lines.map((l) => l.split(/\s+/).filter(Boolean));
      const letters = lines.flat().reduce((sum, w) => sum + w.length + 1, 0);
      const k = (T - c.start) / Math.max(1e-6, c.end - c.start);
      g.clearRect(0, 0, W, H);
      g.font = font; g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round';
      const y0 = H / 2 - (def.y ?? -0.38) * H - ((lines.length - 1) * lead) / 2, space = g.measureText(' ').width;
      if (def.box) {
        const wide = Math.max(...lines.map((ws) => g.measureText(ws.join(' ')).width)), pad = px * 0.35;
        g.fillStyle = def.box;
        g.fillRect(W / 2 - wide / 2 - pad, y0 - lead / 2 - pad / 2, wide + 2 * pad, lead * lines.length + pad);
      }
      let before = 0;
      lines.forEach((ws, row) => {
        let x = W / 2 - g.measureText(ws.join(' ')).width / 2;
        const y = y0 + row * lead;
        for (const w of ws) {
          const at = before / letters;                // when this word is spoken, as a share of the cue
          before += w.length + 1;
          const pop = def.by === 'cue' ? 1 : clamp((k - at) / 0.06);
          if (pop > 0) {
            g.globalAlpha = clamp(pop * 2);
            const lift = (1 - MOTION.back(pop, 1.6)) * 0.25 * px;
            if (def.stroke) { g.strokeStyle = def.stroke; g.lineWidth = px * 0.18; g.strokeText(w, x, y + lift); }
            g.fillStyle = def.fill || '#ffffff';
            g.fillText(w, x, y + lift);
          }
          x += g.measureText(w).width + space;
        }
      });
      g.globalAlpha = 1;
      shown = `${n}`;
      texture.needsUpdate = true;
      return true;
    },
  };
}

// ------------------------------------------------------------------ sets
async function buildSet(name, sdef, ctx) {
  const rig = { fov: sdef.fov ?? RIG.fov, near: sdef.near ?? RIG.near, far: sdef.far ?? RIG.far };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(rig.fov, ctx.W / ctx.H, 0.05, 400);
  const pieces = [], byName = {}, $ = {};
  for (const [pname, def] of Object.entries(sdef.pieces || {})) {
    const art = {};                               // what every copy of the piece shares
    if (def.text !== undefined) {
      art.em = Math.min(512, Math.max(12, Math.round((def.h ?? 0.08) * ctx.H * (def.res ?? 2))));
      await document.fonts.load(fontOf(def, art.em));
    } else if (def.frames) {
      const sizes = {};
      art.textures = {};
      for (const [f, v] of Object.entries(def.frames)) {
        const url = new URL(typeof v === 'string' ? v : v.src, ctx.base).href, img = await loadPicture(url);
        sizes[f] = [img.width, img.height];
        art.textures[f] = textureOf(img, url, def.extend);
      }
      art.rests = frameRests(def, sizes);
      art.rest0 = art.rests[Object.keys(def.frames)[0]];
    } else {
      const url = new URL(def.src, ctx.base).href, img = await loadPicture(url);
      art.texture = textureOf(img, url, def.extend);
      art.rest0 = restOf(def, img.width, img.height);
    }
    const cast = def.shadow === false ? null : def.shadow && typeof def.shadow === 'object' ? { ...ctx.look.shadow, ...def.shadow } : ctx.look.shadow;
    const copies = [];
    for (let n = 0; n < (def.copies ?? 1); n++) {
      const p = { name: pname, def, index: pieces.length, parent: null, ...art };
      if (def.text !== undefined) {
        const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
        p.type = { canvas, g, em: art.em, layout: typeLayout(g, def, art.em, def.text), drawn: null, texture: null };
        canvas.width = p.type.layout.W; canvas.height = p.type.layout.H;
        p.type.texture = finish(new THREE.CanvasTexture(canvas));
        p.rest0 = p.type.layout.rest;
      }
      p.rest0Inv = matInv(pieceMatrix(restState(p.rest0), p.rest0));
      p.template = restState(p.rest0, def);
      // point(u, v): where a point of the piece's picture is in the frame, as posed so far;
      // put(u, v, x, y): move the piece so that this point lands on (x, y) (set rot, scale and frame first)
      p.state = Object.assign(Object.create({
        point: (u, v) => matPoint(worldOf(p), u, v),
        put(u, v, x, y) { const [px, py] = matPoint(worldOf(p), u, v); this.x += x - px; this.y += y - py; return this; },
      }), p.template);
      const geo = gridOf(def.grid?.[0] ?? 1, def.grid?.[1] ?? 1, !!def.extend);
      if (def.box && def.canvas && def.parent === undefined && !def.screen) {   // a layer of a picture: it has a sheet to show
        p.aspect = def.canvas[0] / def.canvas[1];
        p.sheet = quad(gridOf(1, 1, false), SHEET_FS, { uInk: { value: new THREE.Vector4(...rgb(ctx.sheet.ink), 0) }, uLine: { value: new THREE.Vector2() } });
        p.sheet.material.uniforms.uM0.value.set(p.aspect, 0, 0, -1);
        p.sheet.material.uniforms.uM1.value.set(-p.aspect / 2, 0.5);
        scene.add(p.sheet);
      }
      if (cast) {
        p.cast = { x: 0, y: 0, blur: 0, opacity: 0.35, color: '#000000', ...cast };
        p.shade = pieceMesh(geo);
        scene.add(p.shade);
      }
      p.mesh = pieceMesh(geo);
      scene.add(p.mesh);
      pieces.push(p); copies.push(p);
    }
    byName[pname] = copies[0];
    $[pname] = def.copies === undefined ? copies[0].state : copies.map((p) => p.state);
  }
  for (const p of pieces) if (p.def.parent !== undefined) p.parent = byName[p.def.parent];
  return { name, rig, scene, camera, pieces, $, backdrop: plainColor(sdef.backdrop ?? ctx.look.backdrop ?? '#000000') };
}

// where a piece rests in the pose (or with the text) it shows now
function restNow(p) {
  if (p.type) return p.type.layout.rest;
  if (!p.rests) return p.rest0;
  const r = p.rests[p.state.frame];
  if (!r) throw new Error(`piece "${p.name}" has no pose "${p.state.frame}" (it has: ${Object.keys(p.rests).join(', ')})`);
  return r;
}
// what a piece does since its rest, which carries its children along
const moved = (p) => { const m = matMul(pieceMatrix(p.state, p.rest0), p.rest0Inv); return p.parent ? matMul(moved(p.parent), m) : m; };
function worldOf(p) {
  if (p.type && p.type.layout.text !== p.state.text) p.type.layout = typeLayout(p.type.g, p.def, p.type.em, p.state.text);
  const own = pieceMatrix(p.state, restNow(p));
  return p.parent ? matMul(moved(p.parent), own) : own;
}
const rootOf = (p) => (p.parent ? rootOf(p.parent) : p);
const shown = (p) => p.state.visible && (!p.parent || shown(p.parent));
const alphaOf = (p) => p.state.opacity * (p.parent ? alphaOf(p.parent) : 1);

// one piece into its meshes for this frame; `view` knows the camera (for sizes in screen pixels)
function place(p, set, cam, view, ctx) {
  const s = p.state, alpha = alphaOf(p), on = shown(p) && alpha > 0.001;
  p.mesh.visible = on;
  if (p.shade) p.shade.visible = on && s.shadow > 0;
  if (p.sheet) p.sheet.visible = on && cam.sheets > 0.001;
  if (!on) return;
  if (p.type) drawType(p, s.text, s.reveal);
  const root = rootOf(p), depth = root.state.depth, rest = restNow(p), m = worldOf(p);
  const screen = !!root.def.screen;               // a piece on the glass of the lens: the frame is its sheet, whatever the camera does
  const V = planeHeight(depth, set.rig), D = planeDistance(depth, set.rig);
  const px = screen ? ctx.H : (ctx.H * V) / (2 * Math.max(0.05, view.z + D) * Math.tan((view.fov * RAD) / 2));   // screen pixels per frame unit on this sheet
  const tex = p.type ? p.type.texture : p.rests ? p.textures[s.frame] : p.texture;
  const order = depth * 1000 + s.z * 10 + p.index * 0.01;   // a screen piece keeps its turn too: what is nearer passes in front of it
  const soft = (s.blur + (screen ? 0 : cam.aperture * Math.abs(depth - cam.focus) * 40)) * (ctx.H / 1080);
  const tall = rest.h >= rest.w, wave = s.wave;
  const waveY = wave ? (wave.axis ? wave.axis === 'y' : tall) : false;
  for (const mesh of p.shade && p.shade.visible ? [p.shade, p.mesh] : [p.mesh]) {
    const u = mesh.material.uniforms, shade = mesh === p.shade;
    const blur = shade ? soft + p.cast.blur * s.lift * (ctx.H / 1080) : soft;
    const room = blur < 0.35 ? 1.5 : 2 + blur * 2.2;                 // screen pixels the quad grows by
    u.map.value = tex;
    u.uM0.value.set(m[0], m[1], m[2], m[3]); u.uM1.value.set(m[4], m[5]);
    u.uLocal.value.set(rest.pu, rest.pv, rest.w, rest.h);
    u.uPad.value.set(p.def.extend ? 0 : Math.min(4, room / Math.max(1e-6, Math.hypot(m[0], m[1]) * px)), Math.min(4, room / Math.max(1e-6, Math.hypot(m[2], m[3]) * px)));
    u.uPlane.value.set(V, D); u.uScreen.value.set(screen ? 1 : 0, ctx.W / ctx.H);
    u.uBend.value.set(s.bend * RAD, tall ? 1 : 0, tall ? Math.max(rest.pv, 1 - rest.pv) * rest.h : Math.max(rest.pu, 1 - rest.pu) * rest.w);
    if (wave) {
      u.uWave.value.set(wave.amp ?? 0, wave.len ?? 1, wave.phase ?? 0, wave.pin ?? 0);
      u.uWaveAxis.value.set(waveY ? 1 : 0, waveY ? Math.max(rest.pv, 1 - rest.pv) * rest.h : Math.max(rest.pu, 1 - rest.pu) * rest.w);
    } else u.uWave.value.set(0, 1, 0, 0);
    u.uOpacity.value = alpha; u.uBlur.value = blur; u.uScroll.value = s.scroll; u.uExtend.value = p.def.extend ? 1 : 0;
    u.uClip.value = !screen && (p.def.box || p.def.extend) ? cam.sheets : 0; u.uAspect.value = p.aspect ?? ctx.W / ctx.H;
    if (s.tint) u.uTint.value.set(...rgb(s.tint[0]), s.tint[1] ?? 1); else u.uTint.value.set(0, 0, 0, 0);
    if (shade) { u.uShift.value.set(p.cast.x * s.lift, p.cast.y * s.lift); u.uShadow.value.set(...rgb(p.cast.color), p.cast.opacity * s.shadow); }
    mesh.renderOrder = order - (shade ? 0.005 : 0);
  }
  if (p.sheet && p.sheet.visible) {
    const u = p.sheet.material.uniforms;
    u.uPlane.value.set(V, D); u.uAspect.value = p.aspect;
    u.uPad.value.set(2 / (p.aspect * px), 2 / px);
    u.uInk.value.w = cam.sheets; u.uLine.value.set(ctx.sheet.line * (ctx.H / 1080), ctx.sheet.fill);
    p.sheet.renderOrder = order - 0.008;
  }
}

// ------------------------------------------------------------------ main
async function main() {
  const made = (await import(FILM_URL.href)).default;
  const film = typeof made === 'function' ? await made(KIT) : made;
  if (!film || typeof film !== 'object') throw new Error(`${FILM_URL.pathname} has no default export: export default { sets, shots, ... }`);
  const problems = checkFilm(film);
  if (!(film.shots || []).length) problems.push('the film has no shots');
  if (problems.length) throw new Error(`this film cannot be drawn:\n${problems.join('\n')}`);

  const scale = +(Q.get('scale') || 1), [fw, fh] = film.size || [1920, 1080];
  const W = Math.round(((+Q.get('w') || fw) * scale) / 2) * 2, H = Math.round(((+Q.get('h') || fh) * scale) / 2) * 2;
  const fps = film.fps || 30, shots = film.shots, total = shots[shots.length - 1].to;
  const frames = Math.max(1, Math.round(total * fps));
  const look = film.look || {};
  const grade = { exposure: 1, contrast: 1, saturation: 1, temperature: 0, lift: [0, 0, 0], gain: [1, 1, 1], ...(look.grade || {}) };

  for (const f of film.fonts || []) {
    const face = new FontFace(f.family, `url(${new URL(f.src, FILM_URL).href})`, { weight: String(f.weight || 'normal'), style: f.style || 'normal' });
    try { document.fonts.add(await face.load()); } catch { throw new Error(`cannot load the font "${f.family}" from ${f.src}`); }
  }
  await document.fonts.ready;

  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  document.body.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.autoClear = false;                               // every pass clears explicitly
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // pass-through: pictures are composited as stored
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';

  const ctx = { W, H, base: FILM_URL, look, sheet: { ink: '#ffffff', line: 3, fill: 0.06, ...(look.sheet || {}) } };
  const sets = {};
  for (const [name, sdef] of Object.entries(film.sets)) sets[name] = await buildSet(name, sdef, ctx);

  const rt = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, colorSpace: THREE.NoColorSpace }));
  const postMat = new THREE.ShaderMaterial({ vertexShader: POST_VS, fragmentShader: POST_FS, depthTest: false, depthWrite: false,
    uniforms: { tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, uKind: { value: 0 }, uDir: { value: new THREE.Vector2(1, 0) },
      uGrade: { value: new THREE.Vector4(grade.exposure, grade.contrast, grade.saturation, grade.temperature) },
      uLift: { value: new THREE.Vector3(...grade.lift) }, uGain: { value: new THREE.Vector3(...grade.gain) },
      uFinish: { value: new THREE.Vector3(look.vignette ?? 0.2, look.grain ?? 0.03, look.paper ?? 0) },
      uFrame: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) } } });
  const quadScene = new THREE.Scene();
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const steps = Math.max(1, Math.round(look.steps ?? 1));
  const composed = fw / fh;                                // the frame the film was composed for (film.size)
  function drawShot(shot, t, T, target) {
    const set = sets[shot.set], cam = restCamera();
    cam.aspect = W / H; cam.composed = composed;
    for (const p of set.pieces) Object.assign(p.state, p.template);
    if (shot.act) shot.act(set.$, cam, t, T);
    if (shot.act && steps > 1) {                            // on twos: the camera above, the pieces from the held pose
      const held = core.heldTime(t, T, fps, steps);
      for (const p of set.pieces) Object.assign(p.state, p.template);
      shot.act(set.$, Object.assign(restCamera(), { aspect: W / H, composed }), held.t, held.T);
    }
    const view = cameraPose(cam, set.rig);
    if (cam.shake) {                                        // handheld: smooth, seeded by the film's clock
      const vf = planeHeight(cam.focus, set.rig);
      view.x += 0.006 * cam.shake * vf * noise1(T * 1.7, 11); view.y += 0.005 * cam.shake * vf * noise1(T * 1.9, 23);
      view.roll += 0.12 * RAD * cam.shake * noise1(T * 1.3, 37);
    }
    for (const p of set.pieces) place(p, set, cam, view, ctx);
    poseCamera(set.camera, view);
    renderer.setRenderTarget(target);
    renderer.setClearColor(set.backdrop, 1);
    renderer.clear();
    renderer.render(set.scene, set.camera);
    return target.texture;
  }

  // captions: drawn over the finished frame, after the grade and the grain, like subtitles on a screen
  const caps = makeCaptions(film.captions, look, W, H);

  function renderAt(T, frameNo = Math.round(T * fps)) {
    const at = shotAt(shots, T), u = postMat.uniforms;
    if (at.mix) {
      const how = shots[at.mix.to].in;
      u.tA.value = drawShot(shots[at.mix.from], at.mix.tFrom, T, rt[0]);
      u.tB.value = drawShot(shots[at.mix.to], at.mix.tTo, T, rt[1]);
      u.uMix.value = at.mix.k; u.uKind.value = KINDS[how.type] ?? 1;
      u.uDir.value.set(...(WHIP_DIRS[how.dir] ?? WHIP_DIRS.left));
    } else {
      u.tA.value = u.tB.value = drawShot(shots[at.i], at.t, T, rt[0]);
      u.uMix.value = 0; u.uKind.value = 0;
    }
    u.uFrame.value = frameNo % 997;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, flat);
    if (caps && caps.draw(T)) renderer.render(caps.scene, flat);
  }

  const fmt = (Q.get('format') || 'png') === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = +(Q.get('quality') || 0.92);
  window.renderAt = (T) => renderAt(T);
  window.captureFrame = (i) => {
    renderAt(i / fps, i);
    // a lost context (a GPU process that failed to start, a crash, memory) draws black without an error: never return that
    if (gl.isContextLost()) throw new Error(`WebGL context lost at frame ${i}`);
    return canvas.toDataURL(fmt, quality);
  };
  const list = shots.map((s, n) => ({ id: s.id ?? String(n), start: s.from, end: s.to, size: s.size, move: s.move }));
  window.FILM = { shots: list, total };
  window.renderAudio = async () => {
    if (typeof film.sound !== 'function') return null;
    const S = makeSound(total, 48000, FILM_URL.href);
    await film.sound(S, KIT);
    return wavBase64(await S.render());
  };

  if (!Q.get('capture')) startPreview(canvas, renderAt, total, fps, W, H);
  return { frames, fps, width: W, height: H, renderer: gpu, title: film.title, shots: list, warnings: core.filmWarnings(film) };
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
  const loop = (now) => { if (!playing) return; show((from + (now - t0) / 1000) % total); requestAnimationFrame(loop); };
  btn.onclick = () => { playing = !playing; btn.textContent = playing ? '❚❚' : '▶'; from = +scrub.value; t0 = performance.now(); if (playing) requestAnimationFrame(loop); };
  scrub.oninput = () => { playing = false; btn.textContent = '▶'; show(+scrub.value); };
  addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); btn.onclick(); } });
  show(0);
}

window.READY = main().catch((e) => { console.error(e); document.body.dataset.error = String(e.message || e); throw e; });
