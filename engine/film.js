// cinezhann film runtime: draws a film (an ES module of sets and shots) with three.js. A set is a stack of flat
// sheets holding cut-out pieces; a shot's act($, cam, t, T) poses the pieces and the camera as a pure function of
// time, so any frame can be drawn alone and the same film always renders the same video.
//
// Page contract (shared with scripts/capture.mjs, the same one cinecode's capture uses):
//   window.READY            Promise<{ frames, fps, width, height, renderer, title, shots }>
//   window.captureFrame(i)  draws frame i, returns a data URL
//   window.renderAt(T)      draws film time T (seconds) without reading pixels (preview)
//
// URL params: film=../film.js  w,h (output size)  scale=0.5 (draft)  capture=1 (no preview UI)  format=jpeg|png  quality=0.92
import * as THREE from './vendor/three.module.js';
import { poseCamera } from './motion.js';
import { RIG, planeDistance, planeHeight, restCamera, cameraPose, shotAt, checkFilm, restOf, frameRests, restState, pieceMatrix,
  matMul, matInv, matPoint } from './filmcore.js';

const Q = new URLSearchParams(location.search);
const FILM_URL = new URL(Q.get('film') || '../film.js', location.href);
const REACH = 4;                                // an extended piece runs this many picture widths past each side

// ------------------------------------------------------------------ shaders
// A piece is a quad in picture space (u right, v down, 0..1). uM takes a picture point to the frame (after pose and
// parents); the frame point is then put on the sheet at the piece's depth.
const PIECE_VS = `
uniform vec4 uM0; uniform vec2 uM1; uniform vec2 uShift; uniform vec2 uPlane;
varying vec2 vUv;
void main(){
  vUv = position.xy;
  vec2 fr = vec2(uM0.x * vUv.x + uM0.z * vUv.y + uM1.x, uM0.y * vUv.x + uM0.w * vUv.y + uM1.y) + uShift;
  gl_Position = projectionMatrix * viewMatrix * vec4(fr * uPlane.x, -uPlane.y, 1.0);
}`;
const PIECE_FS = `
uniform sampler2D map; uniform float uOpacity; uniform float uScroll; uniform vec4 uShadow;
varying vec2 vUv;
void main(){
  vec4 c = texture2D(map, vec2(vUv.x - uScroll, vUv.y));                 // premultiplied
  if (uShadow.a > 0.0) { float a = c.a * uShadow.a * uOpacity; gl_FragColor = vec4(uShadow.rgb * a, a); return; }
  gl_FragColor = c * uOpacity;
}`;
const POST_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const POST_FS = `
uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tA, vUv).rgb;
  if (uMix > 0.0) c = mix(c, texture2D(tB, vUv).rgb, uMix);
  gl_FragColor = vec4(c, 1.0);
}`;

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
function rgb(css) {                             // any CSS colour -> [r, g, b] in 0..1, as stored (sRGB)
  ink.fillStyle = '#000'; ink.fillStyle = css; ink.fillRect(0, 0, 1, 1);
  const d = ink.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255];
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

function pieceMesh(geo) {
  const mat = new THREE.ShaderMaterial({ vertexShader: PIECE_VS, fragmentShader: PIECE_FS, transparent: true, premultipliedAlpha: true,
    depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: null }, uM0: { value: new THREE.Vector4(1, 0, 0, -1) }, uM1: { value: new THREE.Vector2() },
      uShift: { value: new THREE.Vector2() }, uPlane: { value: new THREE.Vector2(1, 1) }, uOpacity: { value: 1 }, uScroll: { value: 0 },
      uShadow: { value: new THREE.Vector4(0, 0, 0, 0) } } });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;                   // the shader moves the vertices
  return mesh;
}

// ------------------------------------------------------------------ type
// A text piece is drawn on its own canvas. `h` is the height of one line (the em) in frame units.
function fontOf(def, px) {
  const font = def.font || 'sans-serif';
  return /\d(\.\d+)?px/.test(font) ? font.replace(/\d+(\.\d+)?px/, `${px}px`) : `${def.italic ? 'italic ' : ''}${def.weight ?? 700} ${px}px ${font}`;
}
function typeLayout(g, def, em, text) {
  const lines = String(text ?? '').split('\n'), lh = em * (def.lineHeight ?? 1.1), pad = Math.ceil(em * 0.5);
  g.font = fontOf(def, em);
  const widths = lines.map((l) => g.measureText(l).width);
  const tw = Math.max(1, ...widths), th = lh * lines.length;
  const W = Math.ceil(tw) + pad * 2, H = Math.ceil(th) + pad * 2, unit = (def.h ?? 0.08) / em;
  const align = def.align || 'center';
  const [pu, pv] = def.pivot || [align === 'left' ? 0 : align === 'right' ? 1 : 0.5, 0.5];
  const [x, y] = def.at || [0, 0];
  return { text, lines, widths, tw, lh, pad, W, H, align, rest: { x, y, w: W * unit, h: H * unit, pu: (pad + pu * tw) / W, pv: (pad + pv * th) / H } };
}
function drawType(p, text, reveal) {
  const t = p.type, key = `${reveal > 0 ? 1 : 0}|${text}`;
  if (t.drawn === key) return;
  t.drawn = key;
  if (t.layout.text !== text) t.layout = typeLayout(t.g, p.def, t.em, text);
  const L = t.layout, g = t.g;
  if (t.canvas.width !== L.W || t.canvas.height !== L.H) { t.canvas.width = L.W; t.canvas.height = L.H; }
  g.clearRect(0, 0, L.W, L.H);
  g.font = fontOf(p.def, t.em); g.textBaseline = 'alphabetic'; g.fillStyle = p.def.fill || '#ffffff';
  if (reveal > 0) L.lines.forEach((line, i) => {
    const x0 = L.pad + (L.align === 'left' ? 0 : L.align === 'right' ? L.tw - L.widths[i] : (L.tw - L.widths[i]) / 2);
    g.fillText(line, x0, L.pad + L.lh * i + L.lh / 2 + t.em * 0.35);
  });
  t.texture.needsUpdate = true;
}

// ------------------------------------------------------------------ sets
async function buildSet(name, sdef, ctx) {
  const rig = { fov: sdef.fov ?? RIG.fov, near: sdef.near ?? RIG.near, far: sdef.far ?? RIG.far };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(rig.fov, ctx.W / ctx.H, 0.05, 400);
  const pieces = [], byName = {}, $ = {};
  for (const [pname, def] of Object.entries(sdef.pieces || {})) {
    const p = { name: pname, def, index: pieces.length, parent: null };
    if (def.text !== undefined) {
      const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
      const em = Math.min(512, Math.max(12, Math.round((def.h ?? 0.08) * ctx.H * (def.res ?? 2))));
      await document.fonts.load(fontOf(def, em));
      p.type = { canvas, g, em, layout: typeLayout(g, def, em, def.text), drawn: null, texture: null };
      canvas.width = p.type.layout.W; canvas.height = p.type.layout.H;
      p.type.texture = finish(new THREE.CanvasTexture(canvas));
      p.rest0 = p.type.layout.rest;
    } else if (def.frames) {
      const sizes = {}, pics = {};
      p.textures = {};
      for (const [f, v] of Object.entries(def.frames)) {
        const url = new URL(typeof v === 'string' ? v : v.src, ctx.base).href;
        pics[f] = await loadPicture(url);
        sizes[f] = [pics[f].width, pics[f].height];
        p.textures[f] = textureOf(pics[f], url, def.extend);
      }
      p.rests = frameRests(def, sizes);
      p.rest0 = p.rests[Object.keys(def.frames)[0]];
    } else {
      const url = new URL(def.src, ctx.base).href, img = await loadPicture(url);
      p.texture = textureOf(img, url, def.extend);
      p.rest0 = restOf(def, img.width, img.height);
    }
    p.rest0Inv = matInv(pieceMatrix(restState(p.rest0), p.rest0));
    p.template = restState(p.rest0, def);
    p.state = Object.assign(Object.create({ point: (u, v) => matPoint(worldOf(p), u, v) }), p.template);
    const geo = gridOf(1, 1, !!def.extend);
    const cast = def.shadow && typeof def.shadow === 'object' ? def.shadow : null;
    if (cast) {
      p.cast = { x: 0, y: 0, opacity: 0.35, color: '#000000', ...cast };
      p.cast.rgb = rgb(p.cast.color);
      p.shade = pieceMesh(geo);
      scene.add(p.shade);
    }
    p.mesh = pieceMesh(geo);
    scene.add(p.mesh);
    pieces.push(p); byName[pname] = p; $[pname] = p.state;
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

function place(p, set) {
  const s = p.state, alpha = alphaOf(p), on = shown(p) && alpha > 0.001;
  p.mesh.visible = on;
  if (p.shade) p.shade.visible = on && s.shadow > 0;
  if (!on) return;
  if (p.type) drawType(p, s.text, s.reveal);
  const depth = rootOf(p).state.depth, m = worldOf(p);
  const tex = p.type ? p.type.texture : p.rests ? p.textures[s.frame] : p.texture;
  const order = depth * 1000 + s.z * 10 + p.index * 0.01;
  for (const mesh of p.shade && p.shade.visible ? [p.mesh, p.shade] : [p.mesh]) {
    const u = mesh.material.uniforms, shade = mesh === p.shade;
    u.map.value = tex;
    u.uM0.value.set(m[0], m[1], m[2], m[3]); u.uM1.value.set(m[4], m[5]);
    u.uPlane.value.set(planeHeight(depth, set.rig), planeDistance(depth, set.rig));
    u.uOpacity.value = alpha; u.uScroll.value = s.scroll;
    if (shade) { u.uShift.value.set(p.cast.x, p.cast.y); u.uShadow.value.set(...p.cast.rgb, p.cast.opacity * s.shadow); }
    mesh.renderOrder = order - (shade ? 0.005 : 0);
  }
}

// ------------------------------------------------------------------ main
async function main() {
  const film = (await import(FILM_URL.href)).default;
  if (!film || typeof film !== 'object') throw new Error(`${FILM_URL.pathname} has no default export: export default { sets, shots, ... }`);
  const problems = checkFilm(film);
  if (!(film.shots || []).length) problems.push('the film has no shots');
  if (problems.length) throw new Error(`this film cannot be drawn:\n${problems.join('\n')}`);

  const scale = +(Q.get('scale') || 1), [fw, fh] = film.size || [1920, 1080];
  const W = Math.round(((+Q.get('w') || fw) * scale) / 2) * 2, H = Math.round(((+Q.get('h') || fh) * scale) / 2) * 2;
  const fps = film.fps || 30, shots = film.shots, total = shots[shots.length - 1].to;
  const frames = Math.max(1, Math.round(total * fps));
  const look = film.look || {};

  for (const f of film.fonts || []) {
    const face = new FontFace(f.family, `url(${new URL(f.src, FILM_URL).href})`, { weight: String(f.weight || 'normal'), style: f.style || 'normal' });
    document.fonts.add(await face.load());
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

  const ctx = { W, H, base: FILM_URL, look };
  const sets = {};
  for (const [name, sdef] of Object.entries(film.sets)) sets[name] = await buildSet(name, sdef, ctx);

  const rt = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, colorSpace: THREE.NoColorSpace }));
  const postMat = new THREE.ShaderMaterial({ vertexShader: POST_VS, fragmentShader: POST_FS, depthTest: false, depthWrite: false,
    uniforms: { tA: { value: null }, tB: { value: null }, uMix: { value: 0 } } });
  const quadScene = new THREE.Scene();
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  function drawShot(shot, t, T, target) {
    const set = sets[shot.set], cam = restCamera();
    for (const p of set.pieces) Object.assign(p.state, p.template);
    if (shot.act) shot.act(set.$, cam, t, T);
    for (const p of set.pieces) place(p, set);
    poseCamera(set.camera, cameraPose(cam, set.rig));
    renderer.setRenderTarget(target);
    renderer.setClearColor(set.backdrop, 1);
    renderer.clear();
    renderer.render(set.scene, set.camera);
    return target.texture;
  }

  function renderAt(T) {
    const at = shotAt(shots, T), u = postMat.uniforms;
    if (at.mix) {
      u.tA.value = drawShot(shots[at.mix.from], at.mix.tFrom, T, rt[0]);
      u.tB.value = drawShot(shots[at.mix.to], at.mix.tTo, T, rt[1]);
      u.uMix.value = at.mix.k;
    } else {
      u.tA.value = u.tB.value = drawShot(shots[at.i], at.t, T, rt[0]);
      u.uMix.value = 0;
    }
    renderer.setRenderTarget(null);
    renderer.render(quadScene, flat);
  }

  const fmt = (Q.get('format') || 'png') === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = +(Q.get('quality') || 0.92);
  window.renderAt = (T) => renderAt(T);
  window.captureFrame = (i) => { renderAt(i / fps); return canvas.toDataURL(fmt, quality); };
  const list = shots.map((s, n) => ({ id: s.id ?? String(n), start: s.from, end: s.to }));
  window.FILM = { shots: list, total };

  if (!Q.get('capture')) startPreview(canvas, renderAt, total, fps, W, H);
  return { frames, fps, width: W, height: H, renderer: gpu, title: film.title, shots: list };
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
