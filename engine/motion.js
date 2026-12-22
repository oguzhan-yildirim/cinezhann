// cinezhann motion maths: everything here is a pure function of its arguments (no DOM, no three.js), so it runs in
// the browser engine and in the node tests alike. Time in seconds, lengths in world units, angles in radians unless
// a name says degrees.

// ------------------------------------------------------------------ math helpers (all pure)
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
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
export const ease = (name) => EASE[name] || EASE.inOutSine;
// windowed progress: 0 before `at`, 1 after `at+dur`, eased in between
export const prog = (t, at = 0, dur = 1, e = 'inOutCubic') => ease(e)(clamp((t - at) / Math.max(1e-6, dur)));

// the name in `names` that a mistyped one was probably meant to be, or null when none is close enough
export function nearest(name, names) {
  let best = null, least = Infinity;
  for (const to of names) {
    let row = [...Array(to.length + 1).keys()];                // letters to change to turn `name` into `to`
    for (let i = 1; i <= name.length; i++) {
      const next = [i];
      for (let j = 1; j <= to.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (name[i - 1] === to[j - 1] ? 0 : 1));
      row = next;
    }
    const far = row[to.length], long = Math.max(name.length, to.length);
    if (far < least && far < long && far <= (long > 3 ? 2 : 1)) { best = to; least = far; }
  }
  return best;
}

// the address of a file that a film or a scene names: the name is taken as it is written ("%50 #2.png" is a file too)
export const fileUrl = (name, base) => new URL(/^[a-z][\w+.-]*:/i.test(name) ? name : String(name).replace(/[%#?]/g, encodeURIComponent), base).href;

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
      c.x = Math.sin(ang) * f; c.z = f - Math.cos(ang) * f; c.yaw = ang; break;      // turn back toward the focus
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

// The one place a camera state becomes a three.js camera pose. Positive yaw turns the view to the left, positive
// pitch turns it up (three.js 'YXZ' Euler order).
export function poseCamera(cam, c) {
  cam.position.set(c.x, c.y, c.z);
  cam.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ');
  if (c.fov && cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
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

// ------------------------------------------------------------------ checks
// Everything that can be said about a scene before a layer is loaded. Returns a list of messages (empty: fine). A name
// the engine does not know would otherwise do nothing, and the shot would just stand still.
export const TRANSITIONS = ['cut', 'crossfade', 'dip', 'flash', 'wipe-left', 'wipe-right', 'wipe-up'];
const MOVES = ['static', 'push-in', 'pull-out', 'pan-left', 'pan-right', 'tilt-up', 'tilt-down', 'crane-up', 'orbit-left', 'orbit-right', 'drift', 'dolly-zoom', 'keys'];
const MOTIONS = ['float', 'sway', 'breathe', 'wiggle', 'drift', 'spin', 'zoom', 'enter', 'exit', 'fade', 'pop', 'rise', 'flicker', 'focus', 'type', 'keys'];
export function checkScene(scene) {
  const out = [], shots = scene.shots || [], seen = new Set();
  const oneOf = (list) => `(one of ${list.join(', ')})`;
  if (!shots.length) out.push('the scene has no shots');
  shots.forEach((s, n) => {
    const name = `shot "${s.id ?? n + 1}"`, eases = [];
    if (s.id !== undefined && seen.has(s.id)) out.push(`${name} is there twice: give every shot its own id`);
    seen.add(s.id);
    if (!(s.duration > 0)) out.push(`${name} needs a duration in seconds, like "duration": 6`);
    const cam = s.camera || {}, tr = s.transition;
    if (cam.move !== undefined && !MOVES.includes(cam.move)) out.push(`${name}: there is no camera move "${cam.move}" ${oneOf(MOVES)}`);
    eases.push(cam.ease, ...(cam.keys || []).map((k) => k.ease));
    if (tr !== undefined && tr !== null) {
      if (typeof tr !== 'object') out.push(`${name}: a transition is written { "type": "${tr}", "dur": 0.6 }`);
      else if (!TRANSITIONS.includes(tr.type ?? 'crossfade')) out.push(`${name}: there is no transition "${tr.type}" ${oneOf(TRANSITIONS)}`);
      eases.push(tr.ease);
    }
    for (const [i, l] of (s.layers || []).entries()) for (const m of l.motion || []) {
      if (!MOTIONS.includes(m.type)) out.push(`${name}, layer "${l.name ?? l.src ?? i + 1}": there is no motion "${m.type}" ${oneOf(MOTIONS)}`);
      eases.push(m.ease, ...(m.keys || []).map((k) => k.ease));
    }
    for (const e of new Set(eases)) if (e !== undefined && !Object.hasOwn(EASE, e)) out.push(`${name}: there is no ease "${e}" ${oneOf(Object.keys(EASE))}`);
  });
  return out;
}

// ------------------------------------------------------------------ frame geometry
// Largest |x| and |y| (world units) of the frame's four corner rays where they meet the plane z = -D, for a
// camera state c (c.fov = vertical field of view in degrees).
export function frameExtent(c, D, aspect) {
  const tv = Math.tan(((c.fov ?? 40) * Math.PI) / 360), th = tv * aspect;
  const cy = Math.cos(c.yaw || 0), sy = Math.sin(c.yaw || 0), cp = Math.cos(c.pitch || 0), sp = Math.sin(c.pitch || 0);
  const cr = Math.cos(c.roll || 0), sr = Math.sin(c.roll || 0);
  let mx = 0, my = 0;
  for (const [ax, ay] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x0 = ax * th, y0 = ay * tv;                               // camera-space ray (x0, y0, -1)
    const x1 = x0 * cr - y0 * sr, y1 = x0 * sr + y0 * cr;            // roll about z
    const y2 = y1 * cp + sp, z2 = y1 * sp - cp;                      // pitch about x
    const x3 = x1 * cy + z2 * sy, z3 = -x1 * sy + z2 * cy;           // yaw about y
    const s = (-D - (c.z || 0)) / z3;
    mx = Math.max(mx, Math.abs((c.x || 0) + x3 * s));
    my = Math.max(my, Math.abs((c.y || 0) + y2 * s));
  }
  return { x: mx, y: my };
}

// How much a frame-filling layer has to be scaled, per axis, to stay over the frame for the whole camera move.
//   shot:  { camera, duration, fov, aspect }
//   layer: { D, halfW, halfH, x, y, nearD, L }: half-size at rest on the plane z = -D (camera at the origin);
//          x / y: whether the left-right / top-bottom frame edges have to stay covered; nearD: nearest distance of
//          a relief layer (a relief point at distance d sits at its flat spot times d / D); L: the layer
//          definition, for its own motion.
// A value below 1 means the layer is larger than the frame on that axis and has room to spare.
const SAFE = 1.02;
export function coverNeed(shot, layer, samples = 48) {
  const { camera, duration: dur, fov, aspect } = shot;
  const dists = layer.nearD && layer.nearD < layer.D ? [layer.D, layer.nearD] : [layer.D];
  const vh = 2 * layer.D * Math.tan((fov * Math.PI) / 360);        // frame height at the layer's distance
  const need = { x: 0, y: 0 };
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * dur;
    const c = cameraAt(camera, t, dur, fov);
    const s = layer.L ? layerAt(layer.L, t, dur) : { x: 0, y: 0, rot: 0, scale: 1 };
    const rotPad = 1 + Math.abs(Math.sin((s.rot * Math.PI) / 180)) * 0.9;
    const roomX = layer.halfW * s.scale - Math.abs(s.x) * vh, roomY = layer.halfH * s.scale - Math.abs(s.y) * vh;
    for (const d of dists) {
      const e = frameExtent(c, d, aspect), k = d / layer.D;
      if (layer.x) need.x = Math.max(need.x, roomX > 0 ? (e.x * SAFE * rotPad) / (roomX * k) : Infinity);
      if (layer.y) need.y = Math.max(need.y, roomY > 0 ? (e.y * SAFE * rotPad) / (roomY * k) : Infinity);
    }
  }
  return need;
}
// the smallest uniform scale (never below 1) that satisfies coverNeed on the axes the layer has to cover
export function coverScale(shot, layer, samples = 48) {
  const n = coverNeed(shot, layer, samples);
  return Math.max(1, n.x, n.y);
}

// ------------------------------------------------------------------ relief (a depth map on a layer)
export const RELIEF_DEFAULT = 0.85;
// Depth (0 far .. 1 near) that one depth-map value v (0 black .. 1 white) stands for on layer L: black stays at the
// layer's own depth, white comes forward to L.relief. depthGamma above 1 keeps the middle greys farther back;
// depthInvert reads a map that paints near things dark.
export function reliefDepth(v, L) {
  const base = L.depth ?? 0, top = L.relief ?? RELIEF_DEFAULT;
  let u = clamp(L.depthInvert ? 1 - v : v);
  if (L.depthGamma && L.depthGamma !== 1) u **= L.depthGamma;
  return base + (top - base) * u;
}

// RGBA pixels (w x h) of a depth picture -> { data: Float32Array of 0..1, w, h }, softened by three box-blur passes
// of `blur` cells (about a gaussian), so the relief has no steps to tear along.
export function depthGrid(px, w, h, blur = 0) {
  let a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 765;
  const r = Math.max(0, Math.round(blur));
  if (r > 0) {
    let b = new Float32Array(w * h);
    const pass = (src, dst, n, stride, lines, lineStride) => {      // running box sum along one axis, edges repeated
      for (let l = 0; l < lines; l++) {
        const o = l * lineStride;
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += src[o + Math.min(n - 1, Math.max(0, k)) * stride];
        for (let i = 0; i < n; i++) {
          dst[o + i * stride] = sum / (2 * r + 1);
          sum += src[o + Math.min(n - 1, i + r + 1) * stride] - src[o + Math.max(0, i - r) * stride];
        }
      }
    };
    for (let n = 0; n < 3; n++) {
      pass(a, b, w, 1, h, w);                                        // rows
      pass(b, a, h, w, w, 1);                                        // columns
    }
  }
  return { data: a, w, h };
}

// bilinear read of a grid at picture coordinates u, v in 0..1 (v down); each cell stands for its centre
export function sampleGrid(g, u, v) {
  const x = clamp(u * g.w - 0.5, 0, g.w - 1), y = clamp(v * g.h - 0.5, 0, g.h - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(g.w - 1, x0 + 1), y1 = Math.min(g.h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0, d = g.data;
  return lerp(lerp(d[y0 * g.w + x0], d[y0 * g.w + x1], fx), lerp(d[y1 * g.w + x0], d[y1 * g.w + x1], fx), fy);
}

// ------------------------------------------------------------------ MOTION: how things in the frame move
// The helper set a film's act() functions are written with. The vocabulary (at, back, anticipate, spring, stagger,
// arc) follows cinecode's motion guide (github.com/sarpstar/cinecode, MIT), so a film reads the same in both kits;
// the code is this kit's own. Every helper is a pure function of its arguments.
const seeded = (n, salt = 0) => hash(n * 1.37 + salt * 91.7 + 0.5);
export const MOTION = {
  // progress 0..1 of the window that starts at `start` and lasts `dur` (a follower uses at(t - lag, ...))
  at: (t, start, dur) => clamp((t - start) / Math.max(1e-9, dur)),
  // ease out past the target and back: s 1 is about 4 % overshoot, 1.7 about 10 %, 2.2 about 15 %
  back: (k, s = 1.7) => 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2,
  // wind back by `amount` during the first `share` of the move, then release and ease out to 1
  anticipate: (k, amount = 0.15, share = 0.25) => (k <= 0 ? 0 : k < share
    ? (-amount * (1 - Math.cos((Math.PI * k) / share))) / 2
    : -amount + (1 + amount) * (1 - (1 - (k - share) / (1 - share)) ** 3)),
  // a damped spring `tau` seconds after its release, going from 0 to 1: zeta 1 firm (no overshoot), 0.7 about 5 %,
  // 0.5 about 16 %, 0.4 about 25 %; f = swings per second
  spring: (tau, zeta = 0.7, f = 2) => {
    if (tau <= 0) return 0;
    const w = TAU * f;
    if (zeta >= 1) return 1 - Math.exp(-w * tau) * (1 + w * tau);
    const wd = w * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w * tau) * (Math.cos(wd * tau) + ((zeta * w) / wd) * Math.sin(wd * tau));
  },
  // start delay of item i of n when their starts are spread over `spread` seconds
  stagger: (i, n, spread, order = 'seq', salt = 0) => {
    if (n <= 1) return 0;
    const u = i / (n - 1);
    if (order === 'reverse') return spread * (1 - u);
    if (order === 'center') return spread * Math.abs(u - 0.5) * 2;
    if (order === 'random') return spread * seeded(i, salt);
    return spread * u;
  },
  // a point on a bowed path from a to b: at the middle it sits bend x length to the left of the direction of travel
  arc: (k, ax, ay, bx, by, bend = 0.15) => {
    const dx = bx - ax, dy = by - ay, cx = (ax + bx) / 2 - dy * bend * 2, cy = (ay + by) / 2 + dx * bend * 2, m = 1 - k;
    return [m * m * ax + 2 * m * k * cx + k * k * bx, m * m * ay + 2 * m * k * cy + k * k * by];
  },
  // time that only moves `fps` times a second: a drawing held "on twos" is hold(t, 12) in a 24 fps film
  hold: (t, fps = 12) => Math.floor(t * fps + 1e-9) / fps,
  // the frame of a loop of `period` seconds that shows at time t (frames: a list of names or anything else)
  cycle: (t, period, frames) => {
    const u = (((t / period) % 1) + 1) % 1;
    return frames[Math.min(frames.length - 1, Math.floor(u * frames.length + 1e-9))];
  },
  // 0 -> 1 during `attack` seconds from the cue `at`, then back to 0 over `release` seconds: a reaction, a flash
  pulse: (t, at, attack = 0.08, release = 0.4) => {
    const d = t - at;
    if (d <= 0 || d >= attack + release) return 0;
    return d < attack ? EASE.outCubic(d / attack) : 1 - EASE.inOutSine((d - attack) / release);
  },
  // a smooth path through every point of `pts` ([[x, y], ...]) at progress k 0..1: { x, y, angle } with the
  // heading in degrees (0 = to the right, 90 = up)
  along: (pts, k) => {
    const n = pts.length - 1;
    if (n < 1) return { x: pts[0][0], y: pts[0][1], angle: 0 };
    const u = clamp(k) * n, i = Math.min(n - 1, Math.floor(u)), f = u - i;
    const P = (j) => pts[Math.min(n, Math.max(0, j))];
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    const cr = (a, b, c, d) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3);
    const dcr = (a, b, c, d) => 0.5 * ((c - a) + 2 * (2 * a - 5 * b + 4 * c - d) * f + 3 * (3 * b - a - 3 * c + d) * f * f);
    const dx = dcr(p0[0], p1[0], p2[0], p3[0]), dy = dcr(p0[1], p1[1], p2[1], p3[1]);
    return { x: cr(p0[0], p1[0], p2[0], p3[0]), y: cr(p0[1], p1[1], p2[1], p3[1]), angle: (Math.atan2(dy, dx) * 180) / Math.PI };
  },
};
