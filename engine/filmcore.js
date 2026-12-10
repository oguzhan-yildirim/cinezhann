// cinezhann film core: the maths of a film that needs no browser (camera rig, timeline, checks).
// engine/film.js draws with it; tests/film.test.mjs holds it to three.js's own camera.
import { clamp, lerp } from './motion.js';

const RAD = Math.PI / 180;

// ------------------------------------------------------------------ the rig
// A set is a stack of flat sheets. depth 0 is the farthest sheet, 1 the nearest; the camera rests at the origin
// and looks down -z. Positions on a sheet are in frame units: (0, 0) is the middle of the frame, 1 is the frame's
// height, y points up. At rest every sheet fills the frame the same way, whatever its depth, so a picture that
// was split into layers looks exactly like the picture until the camera moves.
export const RIG = { fov: 40, near: 4, far: 20 };
export const planeDistance = (depth, rig = RIG) => lerp(rig.far, rig.near, depth);
export const planeHeight = (depth, rig = RIG) => 2 * planeDistance(depth, rig) * Math.tan((rig.fov * RAD) / 2);

// world position of a frame point on the sheet at `depth`
export function framePoint(x, y, depth, rig = RIG) {
  const v = planeHeight(depth, rig);
  return [x * v, y * v, -planeDistance(depth, rig)];
}

// ------------------------------------------------------------------ the camera
// A shot's cam(c, t, T) writes these fields; every frame starts from restCamera().
//   x, y    the point of the focus sheet the camera centres on (frame units)
//   k       how many times nearer the camera stands to that sheet (a dolly: sheets slide past each other)
//   zoom    lens zoom (no parallax)
//   orbit, rise   degrees the camera swings around the centred point (orbit > 0: to the right, rise > 0: above)
//   pan, tilt, roll   degrees the camera turns on its own axis (pan > 0: right, tilt > 0: up)
//   focus   depth of the sheet that x, y, k, orbit and rise refer to, and that stays sharp
//   aperture   how fast sheets away from the focus go soft (0: everything sharp)
//   shake   handheld amount (0: none)
//   sheets  0..1: show every layer as the sheet it is (an outline around its canvas; whatever reaches past it is
//           trimmed), for the shot that steps back and shows how the picture is built
export const restCamera = () => ({ x: 0, y: 0, k: 1, zoom: 1, orbit: 0, rise: 0, pan: 0, tilt: 0, roll: 0, focus: 0.5, aperture: 0, shake: 0, sheets: 0 });

// the three.js pose of a camera state: { x, y, z, yaw, pitch, roll, fov } for motion.js's poseCamera()
export function cameraPose(c, rig = RIG) {
  const df = planeDistance(c.focus, rig), vf = planeHeight(c.focus, rig);
  const o = c.orbit * RAD, r = c.rise * RAD, d = df / Math.max(1e-6, c.k);
  return {
    x: c.x * vf + Math.sin(o) * Math.cos(r) * d,
    y: c.y * vf + Math.sin(r) * d,
    z: -df + Math.cos(o) * Math.cos(r) * d,
    yaw: o - c.pan * RAD,
    pitch: -r + c.tilt * RAD,
    roll: c.roll * RAD,
    fov: (2 * Math.atan(Math.tan((rig.fov * RAD) / 2) / Math.max(1e-6, c.zoom))) / RAD,
  };
}

// ------------------------------------------------------------------ the timeline
// shots: [{ from, to, in }] in film seconds, back to back. `in` is how a shot arrives: nothing or 'cut', or
// { type: 'whip' | 'dissolve', dur } for a window centred on the cut in which both shots run.
// Returns the shot that owns film time T, the time inside it, and the mix when T falls inside a window:
// { i, t, mix: null | { type, from, to, k, tFrom, tTo } } with k running 0..1 through the window.
const TICK = 1e-6;                                    // a cut at 7 * 2.1 s still owns frame 441 of 30 (14.7 s)
export function shotAt(shots, T) {
  let i = 0;
  while (i < shots.length - 1 && T >= shots[i + 1].from - TICK) i++;
  const s = shots[i];
  const t = clamp(T - s.from, 0, s.to - s.from);
  for (const j of [i, i + 1]) {                       // the window into this shot, or into the next one
    const win = transitionOf(shots[j]);
    if (j === 0 || !win) continue;
    const cut = shots[j].from, k = (T - (cut - win.dur / 2)) / win.dur;
    if (k > 0 && k < 1) return { i, t, mix: { type: win.type, from: j - 1, to: j, k, tFrom: T - shots[j - 1].from, tTo: T - cut } };
  }
  return { i, t, mix: null };
}
const transitionOf = (shot) => (shot && shot.in && typeof shot.in === 'object' && shot.in.dur > 0 ? shot.in : null);

// ------------------------------------------------------------------ checks
// Everything that can be said about a film before a frame is drawn. Returns a list of messages (empty: fine).
export function checkFilm(film) {
  const out = [];
  const sets = film.sets || {}, shots = film.shots || [];
  shots.forEach((s, n) => {
    const name = s.id ?? n;
    if (!(s.set in sets)) out.push(`shot "${name}" uses set "${s.set}", which the film does not define`);
    const prev = shots[n - 1];
    if (prev && Math.abs(s.from - prev.to) > 1e-6) out.push(`shot "${name}" starts at ${s.from} but "${prev.id ?? n - 1}" ends at ${prev.to}: shots run back to back`);
  });
  for (const [setName, set] of Object.entries(sets)) {
    const pieces = set.pieces || {};
    for (const [name, p] of Object.entries(pieces)) {
      if (!p.src && !p.frames && p.text === undefined) out.push(`piece "${name}" of set "${setName}" needs one of src, frames or text`);
      if (p.parent !== undefined && !(p.parent in pieces)) out.push(`piece "${name}" of set "${setName}" names parent "${p.parent}", which is not a piece of that set`);
    }
  }
  return out;
}

// ------------------------------------------------------------------ pieces
// Where a piece rests, in frame units: { x, y } is its pivot, { w, h } its size, { pu, pv } the pivot inside the
// picture (0..1, v down). A piece cut out of a picture (`box` in the pixels of that `canvas`) rests where it was
// in the picture; a prop rests where `at` says, `h` (or `w`) high; anything else fills the frame height.
export function restOf(def, imgW, imgH) {
  const [pu, pv] = def.pivot || [0.5, 0.5];
  if (def.box) {
    const [bx, by, bw, bh] = def.box, [W, H] = def.canvas;
    return { x: (bx + pu * bw - W / 2) / H, y: (H / 2 - (by + pv * bh)) / H, w: bw / H, h: bh / H, pu, pv };
  }
  const ar = imgW / imgH, h = def.h ?? (def.w !== undefined ? def.w / ar : 1), w = h * ar;
  if (def.at) return { x: def.at[0], y: def.at[1], w, h, pu, pv };
  return { x: (pu - 0.5) * w, y: (0.5 - pv) * h, w, h, pu, pv };
}

// The rests of a piece with poses (`frames: { name: 'file' | { src, box, pivot, scale } }`), one per pose. Poses cut
// from one sheet keep the sizes they had on that sheet: the first pose is `h` high and sets the scale for all of
// them (`scale` corrects a pose that was drawn at another size). Every pose stands on the piece's place with its
// own pivot, so a swap keeps the feet where they were. `sizes` gives [w, h] in pixels for poses without a box.
export function frameRests(def, sizes) {
  const names = Object.keys(def.frames), [pu0, pv0] = def.pivot || [0.5, 0.5];
  const frame = (n) => (typeof def.frames[n] === 'string' ? { src: def.frames[n] } : def.frames[n]);
  const pixels = (n) => (frame(n).box ? [frame(n).box[2], frame(n).box[3]] : sizes[n]);
  const unit = (def.h ?? 1) / pixels(names[0])[1];
  const out = {};
  for (const n of names) {
    const f = frame(n), [w, h] = pixels(n), k = unit * (f.scale ?? 1), [pu, pv] = f.pivot || [pu0, pv0];
    out[n] = { x: def.at ? def.at[0] : 0, y: def.at ? def.at[1] : 0, w: w * k, h: h * k, pu, pv };
  }
  return out;
}

// What a shot may change on a piece. Every frame starts from this, so a shot's code is a pure function of time.
export const restState = (rest, def = {}) => ({
  x: rest.x, y: rest.y, rot: 0, scale: 1, sx: 1, sy: 1, flip: false,      // rot in degrees, counter-clockwise
  opacity: def.opacity ?? 1, visible: def.visible ?? true, depth: def.depth ?? 0.5, z: def.z ?? 0,
  frame: def.frames ? Object.keys(def.frames)[0] : null,
  blur: 0, tint: null, bend: 0, wave: null, scroll: 0, shadow: 1, lift: 1,
  text: def.text, reveal: 1,
});
//   blur     pixels of a 1080-high frame          tint    ['#colour', amount 0..1]
//   bend     degrees the far end curls around the pivot (counter-clockwise), along the piece's longer side
//   wave     { amp, len, phase, pin, axis }: a sine of height amp and length len (frame units) running along the
//            longer side ('x' or 'y' to choose); phase in turns; pin 1 holds the pivot still
//   scroll   slides the picture inside an extended piece, in picture widths
//   shadow   0..1 strength of the piece's shadow     lift   how far it is thrown (1: as the look says)
//   reveal   0..1 of a text piece's entrance

// The 2D matrix [a, b, c, d, e, f] that takes a picture point (u, v) of the piece to the frame:
// x = a u + c v + e, y = b u + d v + f.
export function pieceMatrix(s, r) {
  const a = s.rot * RAD, cos = Math.cos(a), sin = Math.sin(a);
  const kx = s.scale * s.sx * (s.flip ? -1 : 1) * r.w, ky = s.scale * s.sy * r.h;
  return [cos * kx, sin * kx, sin * ky, -cos * ky, s.x - cos * kx * r.pu - sin * ky * r.pv, s.y - sin * kx * r.pu + cos * ky * r.pv];
}
export const matMul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export function matInv(m) {
  const det = m[0] * m[3] - m[1] * m[2], a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}
export const matPoint = (m, u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
// A child is posed as if its parent stood at rest; whatever the parent does since then carries the child along.
export const carry = (parentNow, parentRest, child) => matMul(matMul(parentNow, matInv(pieceMatrix(restState(parentRest), parentRest))), child);

// ------------------------------------------------------------------ type
// Progress of unit i of n (letters, words or lines) when the whole reveal stands at k: units start one after
// another and overlap by `overlap` of their own duration.
export function unitProgress(i, n, k, overlap = 0.6) {
  const d = 1 / (1 + (n - 1) * (1 - overlap));
  return clamp((k - i * d * (1 - overlap)) / d);
}

// ------------------------------------------------------------------ art
// scripts/pieces.py writes a pieces.json next to the cut-outs: { canvas, pieces: { name: { src, box, mid, foot } } }.
// layers() turns it into piece definitions that rest where they were in the picture: spread one into a piece and
// add its depth. `dir` is the folder of the cut-outs, as the film names it.
export function layers(art, dir = '') {
  const out = {};
  for (const [name, p] of Object.entries(art.pieces)) out[name] = { src: dir + p.src, box: p.box, canvas: art.canvas };
  return out;
}
// poses() builds the `frames` of a character from the same file. `want` names the poses in the order the piece
// should know them and says what each one stands on: 'foot' or 'mid' (measured by pieces.py), a pivot [u, v], or
// { pivot, scale } for a pose that was drawn at another size than the first.
export function poses(art, dir, want) {
  const out = {};
  for (const [name, how] of Object.entries(want)) {
    const p = art.pieces[name];
    if (!p) throw new Error(`poses(): the art has no piece "${name}" (it has: ${Object.keys(art.pieces).join(', ')})`);
    const spec = how && typeof how === 'object' && !Array.isArray(how) ? how : { pivot: how };
    const pivot = Array.isArray(spec.pivot) ? spec.pivot : p[spec.pivot];
    if (!pivot) throw new Error(`poses(): piece "${name}" has no "${spec.pivot}" in its pieces.json`);
    out[name] = { src: dir + p.src, box: p.box, pivot, ...(spec.scale === undefined ? {} : { scale: spec.scale }) };
  }
  return out;
}

// ------------------------------------------------------------------ film rules
// What a film's cut and words should keep to (references/film-craft.md), said before a frame is drawn. Warnings,
// not errors: fix each, or keep it and say why in STATE.md. Shots may declare `size` ('wide', 'medium', 'close' ...)
// and `move` ('push', 'pan', 'orbit', 'still' ...) for these checks; the runtime does not use them.
const STILL = new Set(['still', 'none', 'locked']);
// ------------------------------------------------------------------ one film, every frame
// keep(cam, points): the camera holds these points ([x, y] in frame units, as $.piece.point() gives them) inside
// the frame, with a margin. In the frame the film was composed for it does nothing (the film's own camera is the
// truth there; `always: true` follows anyway); in a narrower frame (9:16 from a 16:9 film) the camera pans just
// far enough to hold them, steps back when they do not
// fit (never wider than k = minK, the edge of the sheets), and never shows past the side of the set. Exact for points
// on the focus sheet, close for the others.
export function keep(cam, points, { margin = 0.05, minK = 1, always = false } = {}) {
  const pts = points.filter(Boolean);
  const aspect = cam.aspect ?? cam.composed ?? 16 / 9, composed = cam.composed ?? aspect;
  if (!pts.length || (!always && aspect >= composed - 1e-6)) return cam;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - margin, x1 = Math.max(...xs) + margin, y0 = Math.min(...ys) - margin, y1 = Math.max(...ys) + margin;
  const fit = Math.min(aspect / (x1 - x0), 1 / (y1 - y0));
  if (fit < cam.k) cam.k = Math.max(minK, fit);
  const hw = aspect / (2 * cam.k), hh = 1 / (2 * cam.k);
  const hold = (c, a, b, half) => (b - a > 2 * half ? (a + b) / 2 : a < c - half ? a + half : b > c + half ? b - half : c);
  cam.x = hold(cam.x, x0, x1, hw);
  cam.y = hold(cam.y, y0, y1, hh);
  const lx = composed / 2 - hw, ly = 0.5 - hh;
  if (lx >= 0) cam.x = clamp(cam.x, -lx, lx);
  if (ly >= 0) cam.y = clamp(cam.y, -ly, ly);
  return cam;
}

// pin(cam, [sx, sy], depth): the place on the sheet at `depth` that shows at point [sx, sy] of the frame (frame units,
// the centre 0, y up), for a camera without orbit or rise: type that must sit on the right of whatever frame it is in.
export function pin(cam, [sx, sy], depth, rig = RIG) {
  const pose = cameraPose(cam, rig), v = planeHeight(depth, rig);
  const span = (pose.z + planeDistance(depth, rig)) * 2 * Math.tan((pose.fov * RAD) / 2);
  return [(pose.x + sx * span) / v, (pose.y + sy * span) / v];
}

// orient(cam, { wide, tall, square }): a value by the shape of the frame (a square frame without one is tall)
export function orient(cam, v) {
  const a = cam.aspect ?? 16 / 9;
  return a > 1.05 ? v.wide : a < 0.95 ? v.tall : (v.square ?? v.tall);
}

// On twos (steps 2) or threes: the pose a shot shows at shot time t, film time T. Each pose is held `steps` frames,
// counted from the shot's own first frame, so every cut lands on a fresh pose. The camera is not held.
export function heldTime(t, T, fps, steps = 1) {
  if (!(steps > 1)) return { t, T };
  const k = Math.round(t * fps), held = (k - (k % steps)) / fps;
  const r = (x) => Math.round(x * 1e9) / 1e9;
  return { t: r(held), T: r(T - (t - held)) };
}

const GENERATED = [
  [/\bdeğil,\s/iu, '"X değil, Y"'], [/\badeta\b/iu, '"adeta"'], [/fısıld/iu, '"fısıldıyor"'], [/\bpeki ya\b/iu, '"peki ya"'],
  [/\bnot just\b/i, '"not just"'], [/\bit'?s not\b[^.]*\bit'?s\b/i, '"it\'s not X, it\'s Y"'], [/\bdelve/i, '"delve"'],
  [/\btapestry\b/i, '"tapestry"'], [/\btestament to\b/i, '"a testament to"'], [/\bin a world where\b/i, '"in a world where"'],
];
export function filmWarnings(film) {
  const out = [], shots = film.shots || [];
  const name = (s, n) => s.id ?? String(n);
  const unsized = shots.filter((s) => !s.size).map(name);
  if (unsized.length) out.push(`give every shot a size ('wide', 'medium', 'close' ...) so the cuts can be checked: ${unsized.map((n) => `"${n}"`).join(', ')}`);
  shots.forEach((s, n) => {
    const prev = shots[n - 1];
    if (!prev) return;
    const a = `"${name(prev, n - 1)}" and "${name(s, n)}"`;
    if (s.size && s.size === prev.size) out.push(`shots ${a} are both ${s.size}: change the shot size at the cut`);
    if (s.move && s.move === prev.move && !STILL.has(s.move)) out.push(`shots ${a} both ${s.move}: never the same camera move twice in a row`);
    const tin = s.in && typeof s.in === 'object' && s.in.type, pin = prev.in && typeof prev.in === 'object' && prev.in.type;
    if (tin && tin === pin) out.push(`shots "${name(prev, n - 1)}" and "${name(s, n)}" both arrive by ${tin}: never the same designed transition twice in a row`);
  });
  const words = [];
  for (const set of Object.values(film.sets || {})) for (const p of Object.values(set.pieces || {})) if (typeof p.text === 'string') words.push(p.text);
  for (const c of (film.captions && film.captions.cues) || []) words.push((c.lines || []).join(' '));
  for (const w of words) {
    if (/[—–]|--|\s-\s/u.test(w)) out.push(`words "${w}": a dash; write it without one (a comma, a full stop, two lines)`);
    for (const [re, tell] of GENERATED) if (re.test(w)) out.push(`words "${w}": ${tell} sounds generated; rewrite it, or keep it and say why`);
  }
  return out;
}
