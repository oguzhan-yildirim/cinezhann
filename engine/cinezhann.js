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
import { clamp, lerp, prog, cameraAt, layerAt, poseCamera, coverNeed, reliefDepth, depthGrid, sampleGrid } from './motion.js';

const Q = new URLSearchParams(location.search);
const SCENE_URL = new URL(Q.get('scene') || '../scene.json', location.href);

// ------------------------------------------------------------------ shaders
// A layer is a plane that fills the frame at its distance. With a depth map ("relief") every vertex slides along its
// ray from the rest camera (the world origin) to its own distance: from the rest position the picture looks exactly
// the same, and as soon as the camera moves the near parts shift more than the far ones.
const LAYER_VS = `
varying vec2 vUv;
#ifdef RELIEF
attribute float slide; attribute float vdepth; varying float vDepth;   // slide = own distance / the plane's distance
#endif
void main(){
  vUv = uv;
  #ifdef RELIEF
  vec4 wp = modelMatrix * vec4(position, 1.0);
  wp.xyz *= slide;
  vDepth = vdepth;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #else
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}`;
const LAYER_FS = `
uniform sampler2D map; uniform float opacity; uniform float bias; uniform float dofK; uniform float focusDepth;
uniform vec3 haze; uniform float hazeAmt; uniform float layerDepth; uniform float exposure; varying vec2 vUv;
#ifdef RELIEF
varying float vDepth;
#endif
void main(){
  #ifdef RELIEF
  float d = vDepth;
  #else
  float d = layerDepth;
  #endif
  vec4 c = texture2D(map, vUv, bias + dofK * abs(d - focusDepth));   // premultiplied; mip bias = depth-of-field blur
  float hz = hazeAmt * pow(max(0.0, 1.0 - d), 1.5);                   // atmospheric perspective toward the haze colour
  c.rgb = mix(c.rgb, haze * c.a, hz) * exposure;
  gl_FragColor = c * opacity;
}`;
const POST_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const POST_FS = `
uniform sampler2D tA; uniform sampler2D tB; uniform float mixAmt; uniform int kind; uniform float frame; uniform float fade;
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
  gl_FragColor = vec4(clamp(c, 0.0, 1.0) * fade, 1.0);     // fade: the whole video in from black and out to black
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

// ------------------------------------------------------------------ relief
const DEPTH_GRID_W = 384;                       // a depth map is read at this width, whatever the size of its file
async function loadDepthGrid(url, L) {
  const img = await loadImage(url);
  const w = DEPTH_GRID_W, h = Math.max(2, Math.round((w * img.height) / img.width));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h);
  return depthGrid(g.getImageData(0, 0, w, h).data, w, h, (L.depthBlur ?? 0.006) * w);
}

// A segmented plane whose vertices carry the relief: `slide` (own distance / the plane's distance) and `vdepth`.
// Returns the nearest distance along the border too: that is where the frame edge shows first during a move.
function reliefGeometry(grid, L, D0, distOf, aspect) {
  const sx = Math.max(8, Math.round(L.reliefGrid ?? 256)), sy = Math.max(4, Math.round(sx / aspect));
  const geo = new THREE.PlaneGeometry(1, 1, sx, sy);
  const n = (sx + 1) * (sy + 1), slide = new Float32Array(n), vdepth = new Float32Array(n);
  let nearD = D0;
  for (let j = 0; j <= sy; j++) for (let i = 0; i <= sx; i++) {
    const k = j * (sx + 1) + i, d = reliefDepth(sampleGrid(grid, i / sx, j / sy), L), D = distOf(d);
    vdepth[k] = d; slide[k] = D / D0;
    if (i === 0 || j === 0 || i === sx || j === sy) nearD = Math.min(nearD, D);
  }
  geo.setAttribute('slide', new THREE.BufferAttribute(slide, 1));
  geo.setAttribute('vdepth', new THREE.BufferAttribute(vdepth, 1));
  // far triangles first: where the sheet folds over itself during a move, the near side stays on top
  const idx = geo.index.array, tris = idx.length / 3;
  const keys = new Float32Array(tris);
  for (let t = 0; t < tris; t++) keys[t] = slide[idx[t * 3]] + slide[idx[t * 3 + 1]] + slide[idx[t * 3 + 2]];
  const order = Array.from(keys.keys()).sort((a, b) => keys[b] - keys[a] || a - b);
  const sorted = new idx.constructor(idx.length);
  order.forEach((t, o) => { sorted[o * 3] = idx[t * 3]; sorted[o * 3 + 1] = idx[t * 3 + 1]; sorted[o * 3 + 2] = idx[t * 3 + 2]; });
  geo.setIndex(new THREE.BufferAttribute(sorted, 1));
  return { geo, nearD };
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
    const defs = this.def.layers || [];
    // relief: a picture layer with a depth map. The first one is the shot's ground: a layer with "ground": [x, y]
    // stands on that point of it, at exactly the distance the depth map gives there.
    const grids = new Map();
    for (const L of defs) if (L.type !== 'text' && L.depthMap) grids.set(L, await loadDepthGrid(new URL(L.depthMap, base).href, L));
    const floor = defs.find((L) => grids.has(L));
    const depthOf = (L) => (L.ground && floor && L !== floor
      ? reliefDepth(sampleGrid(grids.get(floor), L.ground[0], L.ground[1]), floor) : L.depth ?? 0.5);
    const layers = defs.map((L) => ({ L, depth: depthOf(L) })).sort((a, b) => a.depth - b.depth);
    for (const { L, depth } of layers) {
      const D = this.dist(depth);
      let tex, aspect, frameH, geo, nearD;
      if (L.type === 'text') {
        const canvas = drawText(L, Infinity, this.H);
        tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.NoColorSpace; tex.premultiplyAlpha = true;
        tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
        aspect = canvas.width / canvas.height;
        frameH = canvas.height / (2 * this.H);                  // canvas is drawn at 2x the output size
      } else {
        if (!L.src) throw new Error(`layer "${L.name}" has no src`);
        const img = await loadImage(new URL(L.src, base).href);
        tex = makeTexture(img); aspect = img.width / img.height;
        if (grids.has(L)) ({ geo, nearD } = reliefGeometry(grids.get(L), L, D, (d) => this.dist(d), aspect));
      }
      const mat = new THREE.ShaderMaterial({
        vertexShader: LAYER_VS, fragmentShader: LAYER_FS, transparent: true, depthWrite: false, depthTest: false,
        premultipliedAlpha: true, blending: THREE.NormalBlending, defines: geo ? { RELIEF: 1 } : {},
        uniforms: { map: { value: tex }, opacity: { value: 1 }, bias: { value: 0 }, dofK: { value: 0 }, focusDepth: { value: 0 },
          haze: { value: new THREE.Color(this.fx.haze?.color || '#9fb3c8') }, hazeAmt: { value: 0 }, layerDepth: { value: depth },
          exposure: { value: L.exposure ?? 1 } },
      });
      const mesh = new THREE.Mesh(geo || new THREE.PlaneGeometry(1, 1), mat);
      if (geo) mesh.frustumCulled = false;                     // the vertex shader moves the vertices
      const pivot = new THREE.Group(); pivot.add(mesh); (L.screen ? this.hud : this.scene).add(pivot);
      mesh.renderOrder = this.items.length; pivot.renderOrder = this.items.length;
      this.items.push({ L, D, depth, nearD, tex, mat, mesh, pivot, aspect, chars: Infinity, frameH });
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
    const order = this.items.filter((it) => it.depth <= (P.depth ?? 0.7)).length;
    pts.renderOrder = order - 0.5;
    for (const it of this.items) if (it.mesh.renderOrder >= order) { it.mesh.renderOrder += 1; it.pivot.renderOrder += 1; }
    this.scene.add(pts);
    this.items.push({ particles: pts, mat });
  }

  // overscan: the smallest uniform scale that keeps the layers covering the frame for the whole move.
  // Opaque layers must cover the whole frame; a cut-out layer only along the frame edges it touches ("edges": "lrtb").
  computeOverscan() {
    const shot = { camera: this.def.camera, duration: this.def.duration, fov: this.fov, aspect: this.W / this.H };
    let need = 1;
    for (const it of this.items) {
      if (!it.L || it.L.type === 'text') continue;
      const { w, h } = this.restSize(it, 1);
      it.need = coverNeed(shot, { D: it.D, nearD: it.nearD, halfW: w / 2, halfH: h / 2, x: true, y: true, L: it.L });
      const e = (it.L.cover ?? (it.L.depth ?? 0.5) <= 0.05) ? 'lrtb' : (it.L.edges || '');
      if (/[lr]/.test(e)) need = Math.max(need, it.need.x);
      if (/[tb]/.test(e)) need = Math.max(need, it.need.y);
    }
    this.overscan = Math.min(need, 2.5);
    if (need > 1.25) console.warn(`[cinezhann] shot ${this.def.id}: the camera move needs ${need.toFixed(2)}x overscan (the picture is cropped that much); lower camera.amount, lower the relief or move near layers back`);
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
    const lim = Math.max(0, (this.overscan - bg.need.x) / (2 * this.overscan));   // the width the camera move leaves spare
    return clamp(0.5 - r, -lim, lim);                       // fraction of the picture's width
  }

  update(t) {
    const dur = this.def.duration;
    if (this.shift === undefined) this.shift = this.reframeShift();
    const c = cameraAt(this.def.camera, t, dur, this.fov);
    const cam = this.camera;
    cam.fov = c.fov; cam.aspect = this.W / this.H; cam.updateProjectionMatrix();
    poseCamera(cam, c);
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
      mat.uniforms.bias.value = s.blur + (L.blur ?? 0);      // the shader adds depth of field and haze by depth
      mat.uniforms.dofK.value = focus !== undefined ? dof * 4 : 0;
      mat.uniforms.focusDepth.value = focus ?? 0;
      mat.uniforms.hazeAmt.value = L.type === 'text' ? 0 : haze;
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
    uniforms: { tA: { value: null }, tB: { value: null }, mixAmt: { value: 0 }, kind: { value: 0 }, frame: { value: 0 }, fade: { value: 1 },
      res: { value: new THREE.Vector2(W, H) },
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
    postMat.uniforms.fade.value = (S.fadeIn ? prog(T, 0, S.fadeIn, 'inOutSine') : 1) * (S.fadeOut ? 1 - prog(T, total - S.fadeOut, S.fadeOut, 'inOutSine') : 1);
    quad.material = postMat;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, orthoCam);
  }

  const fmt = (Q.get('format') || 'png') === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = +(Q.get('quality') || 0.92);
  window.renderAt = (t) => renderAt(t);
  window.captureFrame = (i) => {
    renderAt(i / fps, i);
    // a lost context (a GPU process that failed to start, a crash, memory) draws black without an error: never return that
    if (gl.isContextLost()) throw new Error(`WebGL context lost at frame ${i}`);
    return canvas.toDataURL(fmt, quality);
  };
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
