// node --test tests/film.test.mjs      the film runtime's maths (no browser needed)
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOTION } from '../engine/motion.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} expected ${b} ± ${eps}, got ${a}`);

test('at() is the clamped progress of a window', () => {
  assert.equal(MOTION.at(0.5, 1, 2), 0);
  assert.equal(MOTION.at(2, 1, 2), 0.5);
  assert.equal(MOTION.at(9, 1, 2), 1);
});

test('back() lands on 1 after overshooting by about a tenth', () => {
  near(MOTION.back(0), 0, 1e-12);
  near(MOTION.back(1), 1, 1e-9);
  let peak = 0;
  for (let k = 0; k <= 1; k += 0.01) peak = Math.max(peak, MOTION.back(k));
  near(peak, 1.1, 0.02, 'overshoot of the default');
});

test('anticipate() winds back before it goes', () => {
  assert.equal(MOTION.anticipate(0), 0);
  near(MOTION.anticipate(0.25), -0.15, 1e-9, 'the deepest point is at the end of the wind-up');
  near(MOTION.anticipate(1), 1, 1e-9);
  for (let k = 0.26; k <= 1; k += 0.01) assert.ok(MOTION.anticipate(k) >= MOTION.anticipate(k - 0.01), `rises after the wind-up (k=${k})`);
});

test('spring() overshoots by what its damping says and settles on 1', () => {
  assert.equal(MOTION.spring(0), 0);
  assert.equal(MOTION.spring(-1), 0);
  const peak = (zeta) => { let p = 0; for (let tau = 0; tau < 3; tau += 0.002) p = Math.max(p, MOTION.spring(tau, zeta, 2)); return p; };
  near(peak(0.5), 1.163, 0.01, 'zeta 0.5');
  near(peak(0.7), 1.046, 0.01, 'zeta 0.7');
  near(peak(1), 1, 0.001, 'a firm spring never passes its target');
  near(MOTION.spring(5, 0.5, 2), 1, 1e-3);
});

test('stagger() spreads the starts of n items over the spread', () => {
  [0, 0.2, 0.4, 0.6].forEach((want, i) => near(MOTION.stagger(i, 4, 0.6), want, 1e-12, `item ${i}`));
  near(MOTION.stagger(3, 4, 0.6), 0.6, 1e-12);
  near(MOTION.stagger(0, 4, 0.6, 'reverse'), 0.6, 1e-12);
  near(MOTION.stagger(0, 5, 0.6, 'center'), 0.6, 1e-12, 'the ends start last');
  assert.equal(MOTION.stagger(2, 5, 0.6, 'center'), 0);
  assert.equal(MOTION.stagger(0, 1, 0.6), 0);
  const r = [0, 1, 2, 3, 4].map((i) => MOTION.stagger(i, 5, 1, 'random'));
  assert.deepEqual(r, [0, 1, 2, 3, 4].map((i) => MOTION.stagger(i, 5, 1, 'random')), 'random is seeded');
  assert.ok(r.every((x) => x >= 0 && x <= 1) && new Set(r).size > 1);
});

test('arc() bows a straight move by a share of its length', () => {
  assert.deepEqual(MOTION.arc(0, 0, 0, 10, 0), [0, 0]);
  assert.deepEqual(MOTION.arc(1, 0, 0, 10, 0), [10, 0]);
  const [x, y] = MOTION.arc(0.5, 0, 0, 10, 0, 0.2);
  near(x, 5, 1e-9); near(y, 2, 1e-9, 'bend 0.2 of a 10 long move: the middle sits 2 to the left of the direction of travel');
  const [x2] = MOTION.arc(0.5, 0, 0, 0, 10, 0.2);
  near(x2, -2, 1e-9);
});

test('hold() keeps a drawing for whole steps of the drawing rate', () => {
  assert.equal(MOTION.hold(0.49, 12), MOTION.hold(0.44, 12));
  near(MOTION.hold(0.49, 12), 5 / 12, 1e-12);
  assert.equal(MOTION.hold(1, 12), 1);
});

test('cycle() walks through the frames of a loop', () => {
  assert.deepEqual([0, 0.1, 0.2, 0.3, 0.4, 0.45].map((t) => MOTION.cycle(t, 0.4, ['a', 'b', 'c', 'd'])), ['a', 'b', 'c', 'd', 'a', 'a']);
  assert.equal(MOTION.cycle(-0.05, 0.4, ['a', 'b', 'c', 'd']), 'd', 'time before zero wraps too');
});

test('pulse() rises on its cue and dies away', () => {
  assert.equal(MOTION.pulse(0.9, 1, 0.1, 0.5), 0);
  near(MOTION.pulse(1.1, 1, 0.1, 0.5), 1, 1e-9, 'the top is at the end of the attack');
  assert.ok(MOTION.pulse(1.3, 1, 0.1, 0.5) < 1 && MOTION.pulse(1.3, 1, 0.1, 0.5) > 0);
  assert.equal(MOTION.pulse(1.7, 1, 0.1, 0.5), 0);
});

test('along() follows a path through its points and reports the heading', () => {
  const pts = [[0, 0], [1, 0], [1, 1]];
  const a = MOTION.along(pts, 0), m = MOTION.along(pts, 0.5), b = MOTION.along(pts, 1);
  near(a.x, 0, 1e-9); near(a.y, 0, 1e-9);
  near(m.x, 1, 1e-9); near(m.y, 0, 1e-9, 'the path passes through its middle point');
  near(b.x, 1, 1e-9); near(b.y, 1, 1e-9);
  near(a.angle, 0, 20, 'starts heading right');
  near(b.angle, 90, 20, 'ends heading up');
  const q = MOTION.along(pts, 0.25);
  assert.ok(q.x > 0.3 && q.x < 0.8 && Math.abs(q.y) < 0.2, 'between the points the path stays near them');
});

// ------------------------------------------------------------------ the camera rig and the timeline
import * as THREE from '../engine/vendor/three.module.js';
import { poseCamera } from '../engine/motion.js';
import * as F from '../engine/filmcore.js';

const RIG = { fov: 40, near: 4, far: 20, aspect: 16 / 9 };
function threeCam(c) {
  const pose = F.cameraPose(c, RIG);
  const cam = new THREE.PerspectiveCamera(pose.fov, RIG.aspect, 0.05, 500);
  poseCamera(cam, pose);
  cam.updateMatrixWorld(true);
  return cam;
}
// where a frame point of a depth plane lands on screen: [x, y] in frame units (0, 0 = centre, 1 = frame height, y up)
function onScreen(c, x, y, depth) {
  const p = new THREE.Vector3(...F.framePoint(x, y, depth, RIG)).project(threeCam(c));
  return [(p.x * RIG.aspect) / 2, p.y / 2];
}

test('at rest every depth plane fills the frame the same way', () => {
  const c = F.restCamera();
  for (const depth of [0, 0.5, 1]) {
    const [x, y] = onScreen(c, 0.3, -0.2, depth);
    near(x, 0.3, 1e-6, `depth ${depth}`); near(y, -0.2, 1e-6, `depth ${depth}`);
  }
});

test('the camera centres on c.x, c.y of the focus plane and c.k brings it that many times nearer', () => {
  const c = { ...F.restCamera(), x: 0.25, y: -0.1, k: 2, focus: 0.5 };
  const [x, y] = onScreen(c, 0.25, -0.1, 0.5);
  near(x, 0, 1e-6); near(y, 0, 1e-6);
  const [x2] = onScreen(c, 0.35, -0.1, 0.5);
  near(x2, 0.2, 1e-6, 'a tenth of the frame beside the centre shows two tenths away at k = 2');
});

test('nearer planes slide faster than far ones when the camera travels sideways', () => {
  const c = { ...F.restCamera(), x: 0.2 };
  const farShift = onScreen(c, 0, 0, 0)[0], focusShift = onScreen(c, 0, 0, 0.5)[0], nearShift = onScreen(c, 0, 0, 1)[0];
  near(focusShift, -0.2, 1e-6);
  assert.ok(Math.abs(farShift) < Math.abs(focusShift) && Math.abs(focusShift) < Math.abs(nearShift), `${farShift} ${focusShift} ${nearShift}`);
});

test('orbit and rise swing the camera around the centred point, which stays in the middle', () => {
  const c = { ...F.restCamera(), x: 0.1, y: 0.05, orbit: 35, rise: 10, focus: 0.5 };
  const [x, y] = onScreen(c, 0.1, 0.05, 0.5);
  near(x, 0, 1e-6); near(y, 0, 1e-6);
  const pose = F.cameraPose(c, RIG);
  assert.ok(pose.x > 0 && pose.y > 0, 'a positive orbit puts the camera to the right, a positive rise above');
  assert.ok(onScreen(c, 0.1, 0.05, 0)[0] > 0, 'seen from the right, what lies behind the centre appears to its right');
});

test('zoom magnifies without parallax; pan, tilt and roll turn the camera on its own axis', () => {
  const z = { ...F.restCamera(), zoom: 2 };
  near(onScreen(z, 0.1, 0, 0)[0], 0.2, 1e-6); near(onScreen(z, 0.1, 0, 1)[0], 0.2, 1e-6);
  const p = { ...F.restCamera(), pan: 5 };
  assert.ok(onScreen(p, 0, 0, 0.5)[0] < 0, 'panning right moves the picture left');
  near(onScreen(p, 0, 0, 0)[0], onScreen(p, 0, 0, 1)[0], 1e-6, 'a pan has no parallax');
  const t = { ...F.restCamera(), tilt: 5 };
  assert.ok(onScreen(t, 0, 0, 0.5)[1] < 0, 'tilting up moves the picture down');
  const r = { ...F.restCamera(), roll: 90 };
  const [rx, ry] = onScreen(r, 0.1, 0, 0.5);
  near(rx, 0, 1e-6); near(Math.abs(ry), 0.1, 1e-6);
});

test('shotAt() finds the shot of a film time and the time inside it', () => {
  const shots = [{ id: 'a', from: 0, to: 2 }, { id: 'b', from: 2, to: 5 }, { id: 'c', from: 5, to: 6 }];
  assert.deepEqual(F.shotAt(shots, 0), { i: 0, t: 0, mix: null });
  assert.deepEqual(F.shotAt(shots, 1.999), { i: 0, t: 1.999, mix: null });
  assert.deepEqual(F.shotAt(shots, 2), { i: 1, t: 0, mix: null }, 'a cut: the new shot owns its first frame');
  assert.deepEqual(F.shotAt(shots, 99), { i: 2, t: 1, mix: null }, 'after the end the last frame holds');
});

test('a cut lands on its own frame when its time is not a round binary number', () => {
  const bar = 2.1, shots = [{ id: 'a', from: 0, to: 7 * bar }, { id: 'b', from: 7 * bar, to: 10 * bar }];
  const at = F.shotAt(shots, 441 / 30);          // frame 441 at 30 fps is 14.7 s, and 7 * 2.1 is 14.700000000000001
  assert.equal(at.i, 1, 'the new shot owns the frame of its cut');
  assert.equal(at.t, 0);
});

test('a shot with a transition window mixes with the one before it', () => {
  const shots = [{ id: 'a', from: 0, to: 2 }, { id: 'b', from: 2, to: 5, in: { type: 'whip', dur: 0.4 } }];
  const m = F.shotAt(shots, 2.1);
  assert.equal(m.i, 1);
  near(m.t, 0.1, 1e-9);
  assert.equal(m.mix.from, 0);
  near(m.mix.k, 0.75, 1e-9, 'the window is centred on the cut: 0.3 s into a 0.4 s window');
  near(m.mix.tFrom, 2.1, 1e-9, 'the outgoing shot keeps running through the window');
  const before = F.shotAt(shots, 1.9);
  assert.equal(before.i, 0); assert.equal(before.mix.to, 1); near(before.mix.k, 0.25, 1e-9);
  assert.equal(F.shotAt(shots, 1.7).mix, null);
});

test('checkFilm() names what is wrong with a film before anything renders', () => {
  const ok = { size: [1920, 1080], fps: 30, sets: { s: { pieces: { p: { src: 'a.png' } } } }, shots: [{ id: 'a', set: 's', from: 0, to: 2 }] };
  assert.deepEqual(F.checkFilm(ok), []);
  const gap = structuredClone(ok); gap.shots.push({ id: 'b', set: 's', from: 2.5, to: 4 });
  assert.match(F.checkFilm(gap).join('\n'), /shot "b" starts at 2\.5.*"a" ends at 2/);
  const noSet = structuredClone(ok); noSet.shots[0].set = 'nope';
  assert.match(F.checkFilm(noSet).join('\n'), /shot "a".*set "nope"/);
  const orphan = structuredClone(ok); orphan.sets.s.pieces.q = { src: 'b.png', parent: 'ghost' };
  assert.match(F.checkFilm(orphan).join('\n'), /piece "q".*parent "ghost"/);
  const empty = structuredClone(ok); empty.sets.s.pieces.e = { depth: 0.5 };
  assert.match(F.checkFilm(empty).join('\n'), /piece "e".*src, frames or text/);
});

test('checkFilm() names a timeline, a cut or a family of pieces that cannot work', () => {
  const film = (shots, pieces = {}) => ({ sets: { s: { pieces } }, shots: shots.map((x) => ({ set: 's', ...x })) });
  const says = (f, re) => assert.match(F.checkFilm(f).join('\n'), re);
  says(film([{ id: 'a', from: 0, to: 2 }, { id: 'b', from: 2, to: 2 }]), /shot "b" ends at 2.*starts at 2/);
  says(film([{ id: 'a', from: 0 }]), /shot "a".*from and to/);
  says(film([{ id: 'a', from: 0.5, to: 2 }]), /starts at 0/);
  says(film([{ id: 'a', from: 0, to: 1 }, { id: 'a', from: 1, to: 2 }]), /"a".*twice/);
  says(film([{ id: 'a', from: 0, to: 1 }, { id: 'b', from: 1, to: 2, in: { type: 'wipe', dur: 0.4 } }]), /shot "b".*"wipe".*dissolve.*whip/);
  says(film([{ id: 'a', from: 0, to: 1 }, { id: 'b', from: 1, to: 2, in: 'dissolve' }]), /shot "b".*"dissolve".*dur/);     // a bare word used to be a hard cut
  says(film([{ id: 'a', from: 0, to: 1 }, { id: 'b', from: 1, to: 2, in: { type: 'whip', dur: 0.4, dir: 'sideways' } }]), /shot "b".*"sideways".*left/);
  says(film([{ id: 'a', from: 0, to: 1 }], { arm: { src: 'a.png', parent: 'hand' }, hand: { src: 'b.png', parent: 'arm' } }), /"arm".*own parent/);
  says(film([{ id: 'a', from: 0, to: 1 }], { bird: { frames: {} } }), /piece "bird".*no poses/);
  assert.deepEqual(F.checkFilm(film([{ id: 'a', from: 0, to: 1 }, { id: 'b', from: 1, to: 2, in: 'cut' }, { id: 'c', from: 2, to: 3, in: { type: 'whip', dur: 0.3, dir: 'up' } }])), []);
});

test('pickShots() keeps the film frames of the shots asked for, in film order', () => {
  const shots = [{ id: 'a', from: 0, to: 1 }, { id: 'b', from: 1, to: 1.5 }, { id: 'c', from: 1.5, to: 2.5 }];
  const run = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
  const p = F.pickShots(shots, 10, ['c', 'a']);
  assert.deepEqual(p.frames, [...run(0, 10), ...run(15, 25)]);
  assert.deepEqual(p.shots, [{ i: 0, start: 0, end: 1 }, { i: 2, start: 1, end: 2 }], 'where each one lies in the shorter video');
  assert.deepEqual(p.ranges, [[0, 1], [1.5, 2.5]], 'and what to keep of the sound');
  assert.deepEqual(F.pickShots(shots, 10, ['a', 'b']).ranges, [[0, 1.5]], 'neighbours stay one piece of sound');
  assert.throws(() => F.pickShots(shots, 10, ['a', 'kapi']), /no shot "kapi".*a, b, c/);
  const t = (x) => F.filmTime(p.ranges, x);
  assert.deepEqual([t(0), t(0.5), t(1), t(1.25)], [0, 0.5, 1.5, 1.75], 'the film time that a time of the shorter video shows');
  assert.ok(t(9) < 2.5 && t(9) > 2.49, 'never past the end');
});

test('pickShots() names the sets its frames show, a transition with the shot it comes from', () => {
  const shots = [{ id: 'a', set: 'x', from: 0, to: 1 }, { id: 'b', set: 'y', from: 1, to: 2, in: { type: 'whip', dur: 0.4 } }, { id: 'c', set: 'z', from: 2, to: 3 }];
  assert.deepEqual(F.pickShots(shots, 10, ['c']).sets, ['z']);
  assert.deepEqual(F.pickShots(shots, 10, ['b']).sets.sort(), ['x', 'y'], 'the whip begins in shot a');
  assert.deepEqual(F.pickShots(shots, 10, ['a']).sets.sort(), ['x', 'y'], 'and ends in shot b');
});

test('brokenNumber() finds the field of a pose that holds no number', () => {
  const rest = F.restState({ x: 0, y: 0 });
  assert.equal(F.brokenNumber({ ...rest }, rest), null);
  assert.deepEqual(F.brokenNumber({ ...rest, rot: NaN }, rest), ['rot', 'NaN']);
  assert.deepEqual(F.brokenNumber({ ...rest, x: undefined }, rest), ['x', 'undefined']);
  assert.deepEqual(F.brokenNumber({ ...rest, scale: '2' }, rest), ['scale', '"2"']);
  assert.deepEqual(F.brokenNumber({ ...rest, y: 1 / 0 }, rest), ['y', 'Infinity']);
  assert.equal(F.brokenNumber({ ...rest, shadow: false, flip: true, frame: 'fly', text: 'a', tint: ['#fff', 1] }, rest), null, 'false is a fine 0, and the rest are no numbers');
  assert.deepEqual(F.brokenNumber({ ...rest, wave: { amp: 0.1, len: 1, phase: NaN } }, rest), ['wave.phase', 'NaN']);
  assert.equal(F.brokenNumber({ ...rest, wave: { amp: 0.1, len: 1, axis: 'x' } }, rest), null);
  assert.deepEqual(F.brokenNumber({ ...F.restCamera(), k: NaN }, F.restCamera()), ['k', 'NaN']);
});

test('cutSound() keeps the parts asked for and joins them without a click', async () => {
  const { cutSound } = await import('../engine/sound.js');
  const loud = new Float32Array(1000).fill(0.5), buf = { numberOfChannels: 1, length: 1000, sampleRate: 1000, getChannelData: () => loud };
  const out = cutSound(buf, [[0, 0.2], [0.5, 0.9]]), d = out.getChannelData(0);
  assert.equal(out.length, 600); assert.equal(d.length, 600); assert.equal(out.sampleRate, 1000);
  near(d[0], 0.5, 1e-6, 'the start of the film stays as it is');
  near(d[100], 0.5, 1e-6); near(d[400], 0.5, 1e-6);
  assert.ok(Math.abs(d[199]) < 0.2 && Math.abs(d[200]) < 0.2 && Math.abs(d[599]) < 0.2, 'each cut goes through silence');
});

// ------------------------------------------------------------------ pieces: where a cut-out sits and how it moves
const GLASS = { box: [874, 647, 236, 349], canvas: [2720, 1530], pivot: [0.5, 1] };

test('restOf() puts a piece cut from a picture back where it was in that picture', () => {
  const r = F.restOf(GLASS, 236, 349);
  near(r.w, 236 / 1530, 1e-12); near(r.h, 349 / 1530, 1e-12);
  near(r.x, (874 + 118 - 1360) / 1530, 1e-12, 'the pivot (bottom middle of the glass)');
  near(r.y, (765 - 996) / 1530, 1e-12);
  assert.deepEqual([r.pu, r.pv], [0.5, 1]);
});

test('restOf() lets a whole picture fill the frame height, and a prop sit where "at" says', () => {
  const full = F.restOf({}, 2720, 1530);
  near(full.h, 1, 1e-12); near(full.w, 2720 / 1530, 1e-12); near(full.x, 0, 1e-12); near(full.y, 0, 1e-12);
  const prop = F.restOf({ at: [0.3, -0.1], h: 0.2, pivot: [0, 0.5] }, 400, 200);
  near(prop.w, 0.4, 1e-12); assert.deepEqual([prop.x, prop.y], [0.3, -0.1]);
  const wide = F.restOf({ at: [0, 0], w: 0.5 }, 400, 200);
  near(wide.h, 0.25, 1e-12);
});

// frame position of a picture point (u, v) of a piece: v runs down the picture, y runs up the frame
const put = (m, u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];

test('pieceMatrix() at rest maps the picture onto its box', () => {
  const r = F.restOf(GLASS, 236, 349), m = F.pieceMatrix(F.restState(r), r);
  const [x0, y0] = put(m, 0, 0), [x1, y1] = put(m, 1, 1);
  near(x0, (874 - 1360) / 1530, 1e-12); near(y0, (765 - 647) / 1530, 1e-12);
  near(x1, (1110 - 1360) / 1530, 1e-12); near(y1, (765 - 996) / 1530, 1e-12);
});

test('a piece turns, grows and flips around its pivot', () => {
  const r = F.restOf(GLASS, 236, 349), s = F.restState(r);
  const pivot = put(F.pieceMatrix({ ...s, rot: 37, scale: 1.4 }, r), 0.5, 1);
  near(pivot[0], r.x, 1e-12); near(pivot[1], r.y, 1e-12, 'the pivot stays put');
  const top = put(F.pieceMatrix({ ...s, rot: 90 }, r), 0.5, 0);
  near(top[0], r.x - r.h, 1e-12, 'a quarter turn counter-clockwise lays the top to the left'); near(top[1], r.y, 1e-12);
  const tall = put(F.pieceMatrix({ ...s, sy: 2 }, r), 0.5, 0);
  near(tall[1], r.y + 2 * r.h, 1e-12);
  const right = put(F.pieceMatrix({ ...s, flip: true }, r), 1, 1);
  near(right[0], r.x - r.w / 2, 1e-12, 'flipped: the right edge of the picture is on the left');
  const moved = put(F.pieceMatrix({ ...s, x: s.x + 0.1 }, r), 0.5, 1);
  near(moved[0], r.x + 0.1, 1e-12);
});

test('a child piece is carried by what its parent does', () => {
  const pr = F.restOf({ at: [0, 0], h: 0.4, pivot: [0.5, 0.5] }, 100, 100);       // parent: a square around the origin
  const cr = F.restOf({ at: [0.2, 0], h: 0.1 }, 100, 100);                         // child: to its right
  const still = F.carry(F.pieceMatrix(F.restState(pr), pr), pr, F.pieceMatrix(F.restState(cr), cr));
  near(put(still, 0.5, 0.5)[0], 0.2, 1e-12, 'a parent at rest changes nothing');
  const turned = F.carry(F.pieceMatrix({ ...F.restState(pr), rot: 90 }, pr), pr, F.pieceMatrix(F.restState(cr), cr));
  const [cx, cy] = put(turned, 0.5, 0.5);
  near(cx, 0, 1e-12); near(cy, 0.2, 1e-12, 'the parent turned a quarter: the child is now above it');
  const away = F.carry(F.pieceMatrix({ ...F.restState(pr), x: 0.5, scale: 2 }, pr), pr, F.pieceMatrix(F.restState(cr), cr));
  near(put(away, 0.5, 0.5)[0], 0.9, 1e-12, 'moved by 0.5 and doubled: 0.5 + 2 * 0.2');
});

test('unitProgress() staggers the letters of a line and ends with all of them in', () => {
  for (let i = 0; i < 5; i++) { assert.equal(F.unitProgress(i, 5, 0), 0); assert.equal(F.unitProgress(i, 5, 1), 1); }
  assert.equal(F.unitProgress(0, 1, 0.3), 0.3);
  const mid = [0, 1, 2, 3, 4].map((i) => F.unitProgress(i, 5, 0.5));
  for (let i = 1; i < 5; i++) assert.ok(mid[i] <= mid[i - 1], 'earlier letters are ahead');
  assert.ok(mid[0] === 1 && mid[4] < 1, `${mid}`);
});

test('the frames of a pose set share one scale and each keeps its own pivot', () => {
  const def = { at: [0.1, -0.2], h: 0.46, frames: {
    stand: { src: 's', box: [85, 364, 825, 893], pivot: [0.58, 0.995] },
    grab: { src: 'g', box: [1667, 574, 953, 678], pivot: [0.44, 0.994] },
    big: { src: 'b', box: [0, 0, 100, 893], scale: 1.5 } } };
  const r = F.frameRests(def, {});
  near(r.stand.h, 0.46, 1e-12); near(r.stand.w, (0.46 * 825) / 893, 1e-12);
  assert.deepEqual([r.stand.x, r.stand.y, r.stand.pu, r.stand.pv], [0.1, -0.2, 0.58, 0.995]);
  near(r.grab.h, (0.46 * 678) / 893, 1e-12, 'a lower pose is lower by what its picture says');
  assert.equal(r.grab.pv, 0.994);
  near(r.big.h, 0.46 * 1.5, 1e-12);
  assert.deepEqual([r.big.pu, r.big.pv], [0.5, 0.5]);
  const plain = F.frameRests({ at: [0, 0], h: 0.2, frames: { a: 'a.png', b: { src: 'b.png', scale: 2 } } }, { a: [64, 64], b: [64, 64] });
  near(plain.a.h, 0.2, 1e-12); near(plain.b.h, 0.4, 1e-12); near(plain.b.w, 0.4, 1e-12);
});

// ------------------------------------------------------------------ art: from a pieces.json to piece definitions
const ART = { canvas: [2720, 1530], pieces: {
  glass: { src: 'glass.webp', box: [870, 643, 244, 357] },
  stand: { src: 'stand.webp', box: [85, 364, 825, 893], mid: [0.57, 0.48], foot: [0.58, 0.99] },
  up: { src: 'up.webp', box: [142, 91, 719, 588], mid: [0.48, 0.56], foot: [0.39, 0.99] } } };

test('layers() gives every cut-out of a pieces.json its place in the picture', () => {
  const L = F.layers(ART, 'art/deck/');
  assert.deepEqual(L.glass, { src: 'art/deck/glass.webp', box: [870, 643, 244, 357], canvas: [2720, 1530] });
  assert.deepEqual(Object.keys(L), ['glass', 'stand', 'up']);
});

test('poses() builds the frames of a character, each pose on the pivot asked for', () => {
  const P = F.poses(ART, 'art/gull/', { stand: 'foot', up: { pivot: 'mid', scale: 1.3 }, glass: [0.5, 1] });
  assert.deepEqual(P.stand, { src: 'art/gull/stand.webp', box: [85, 364, 825, 893], pivot: [0.58, 0.99] });
  assert.deepEqual(P.up, { src: 'art/gull/up.webp', box: [142, 91, 719, 588], pivot: [0.48, 0.56], scale: 1.3 });
  assert.deepEqual(P.glass.pivot, [0.5, 1]);
  assert.deepEqual(Object.keys(P), ['stand', 'up', 'glass'], 'in the order asked for: the first pose sets the size');
  assert.throws(() => F.poses(ART, '', { nope: 'foot' }), /no piece "nope"/);
  assert.throws(() => F.poses(ART, '', { glass: 'foot' }), /piece "glass" has no "foot"/);
});

test('a piece can be defined hidden, so that only the shots that need it bring it in', () => {
  const r = F.restOf({ at: [0, 0], h: 0.1 }, 10, 10);
  assert.equal(F.restState(r).visible, true);
  assert.equal(F.restState(r, { visible: false }).visible, false);
  assert.equal(F.restState(r, { opacity: 0.5 }).opacity, 0.5);
});

// ------------------------------------------------------------------ film rules (warnings, before a frame is drawn)
import { filmWarnings } from '../engine/filmcore.js';

const shot = (id, from, to, more = {}) => ({ id, set: 's', from, to, ...more });
const ruled = (shots, pieces = {}, more = {}) => filmWarnings({ sets: { s: { pieces } }, shots, ...more });

test('a well-cut film has no warnings', () => {
  assert.deepEqual(ruled([shot('a', 0, 2, { size: 'medium', move: 'push' }), shot('b', 2, 5, { size: 'wide', move: 'pan' }),
    shot('c', 5, 7, { size: 'close', move: 'still', in: { type: 'whip', dur: 0.3 } })],
  { t: { text: 'Kadıköy vapuru, 07:42' } }), []);
});

test('two shots of the same size side by side are named', () => {
  const w = ruled([shot('a', 0, 2, { size: 'medium' }), shot('b', 2, 4, { size: 'medium' })]);
  assert.equal(w.length, 1);
  assert.match(w[0], /"a" and "b".*medium/);
});

test('the same camera move twice in a row is named, a still camera is not', () => {
  assert.equal(ruled([shot('a', 0, 2, { size: 'wide', move: 'push' }), shot('b', 2, 4, { size: 'close', move: 'push' })]).length, 1);
  assert.equal(ruled([shot('a', 0, 2, { size: 'wide', move: 'still' }), shot('b', 2, 4, { size: 'close', move: 'still' })]).length, 0);
});

test('the same designed transition on two cuts in a row is named', () => {
  const w = ruled([shot('a', 0, 2, { size: 'wide' }), shot('b', 2, 4, { size: 'close', in: { type: 'whip', dur: 0.3 } }),
    shot('c', 4, 6, { size: 'wide', in: { type: 'whip', dur: 0.3 } })]);
  assert.equal(w.length, 1);
  assert.match(w[0], /whip/);
});

test('shots without sizes are asked for them once', () => {
  const w = ruled([shot('a', 0, 2), shot('b', 2, 4)]);
  assert.equal(w.length, 1);
  assert.match(w[0], /size/);
});

test('a dash in the words on screen is named, with the words', () => {
  for (const t of ['Simit — a film', 'Simit – a film', 'Simit -- a film', 'sabah - akşam']) {
    const w = ruled([shot('a', 0, 2, { size: 'wide' })], { t: { text: t } });
    assert.equal(w.length, 1, t);
    assert.match(w[0], /dash/);
  }
  assert.deepEqual(ruled([shot('a', 0, 2, { size: 'wide' })], { t: { text: 'Kadıköy-Eminönü hattı' } }), [], 'a hyphen inside a word is fine');
});

test('words that sound generated are named, in the captions too', () => {
  const caps = { cues: [{ start: 0, end: 1, lines: ['Bu bir vapur değil, bir yolculuk.'] }] };
  const w = ruled([shot('a', 0, 2, { size: 'wide' })], { t: { text: 'Martı adeta uçtu' } }, { captions: caps });
  assert.equal(w.length, 2);
  assert.ok(w.some((x) => /adeta/.test(x)) && w.some((x) => /değil/.test(x)));
});

test('every example film keeps the rules the kit checks', async () => {
  const motion = await import('../engine/motion.js');
  const core = await import('../engine/filmcore.js');
  for (const name of ['simit', 'sinek', 'kirpi', 'turna', 'dondurma', 'lale', 'gece', 'golge']) {
    const made = (await import(`../examples/${name}/film.js`)).default;
    const film = typeof made === 'function' ? await made({ ...motion, ...core }) : made;
    assert.deepEqual(filmWarnings(film), [], name);
  }
});

test('on twos a shot holds each pose for two frames, counted from its own first frame', () => {
  const at = (t, T) => F.heldTime(t, T, 10, 2);
  assert.deepEqual(at(0.3, 2.3), { t: 0.2, T: 2.2 });
  assert.deepEqual(at(0.2, 2.2), { t: 0.2, T: 2.2 });
  assert.deepEqual(at(0, 2.1), { t: 0, T: 2.1 }, 'the first frame of a shot is always a fresh pose');
  assert.deepEqual(at(0.1, 2.2), { t: 0, T: 2.1 });
  assert.deepEqual(F.heldTime(0.37, 1.37, 30, 1), { t: 0.37, T: 1.37 }, 'on ones nothing changes');
});

const cam16 = (more = {}) => ({ ...F.restCamera(), aspect: 16 / 9, composed: 16 / 9, ...more });
const cam9 = (more = {}) => ({ ...F.restCamera(), aspect: 9 / 16, composed: 16 / 9, ...more });

test('keep changes nothing in the frame the film was composed for', () => {
  const c = cam16({ x: 0.1, k: 1.3 });
  F.keep(c, [[0.5, 0.1], [-0.3, -0.2]]);
  assert.equal(c.x, 0.1); assert.equal(c.k, 1.3); assert.equal(c.y, 0);
});

test('keep pans a tall frame just far enough to hold the actor', () => {
  const c = cam9();
  F.keep(c, [[0.6, 0]], { margin: 0.05 });
  assert.ok(Math.abs(c.x - (0.65 - 0.28125)) < 1e-9, `x ${c.x}`);
  assert.equal(c.k, 1);
});

test('keep steps back to hold two actors, but not past the edge of the sheets', () => {
  const c = cam9({ k: 1.6 });
  F.keep(c, [[-0.2, 0], [0.2, 0]], { margin: 0.05 });
  assert.ok(Math.abs(c.k - 0.5625 / 0.5) < 1e-9, `k ${c.k}`);
  const far = cam9({ k: 1.6 });
  F.keep(far, [[-0.6, 0], [0.6, 0]], { margin: 0.05 });
  assert.equal(far.k, 1, 'never wider than the sheets');
  assert.ok(Math.abs(far.x) < 1e-9, 'and centred between them');
});

test('keep never shows past the side of a set', () => {
  const c = cam9();
  F.keep(c, [[0.88, 0]], { margin: 0.05 });
  assert.ok(Math.abs(c.x - (16 / 9 / 2 - 0.28125)) < 1e-9, `x ${c.x}`);
});

test('orient picks a value by the shape of the frame', () => {
  const v = { wide: 1, tall: 0.6, square: 0.8 };
  assert.equal(F.orient(cam16(), v), 1);
  assert.equal(F.orient(cam9(), v), 0.6);
  assert.equal(F.orient({ aspect: 1 }, v), 0.8);
  assert.equal(F.orient({ aspect: 1 }, { wide: 1, tall: 0.6 }), 0.6, 'a square frame without its own value is tall');
});

test('in the frame it was composed for, keep leaves an actor free to leave the frame', () => {
  const c = cam16({ k: 2 });
  F.keep(c, [[0.7, 0]]);
  assert.equal(c.x, 0, 'the film\'s own camera is the truth in its own frame');
  F.keep(c, [[0.7, 0]], { always: true });
  assert.ok(Math.abs(c.x - (0.75 - 16 / 9 / 4)) < 1e-9, 'unless asked to follow');
});

test('pin finds the place on a sheet that shows at a given point of the frame', () => {
  const c = { ...F.restCamera(), x: 0.2, y: 0.1, k: 1.5, focus: 0.48, zoom: 1.1 };
  const [x, y] = F.pin(c, [0.25, -0.1], 0.92);
  const [X, Y, Z] = F.framePoint(x, y, 0.92), pose = F.cameraPose(c);
  const t = 2 * Math.tan((pose.fov * Math.PI) / 360), d = pose.z - Z;
  assert.ok(Math.abs((X - pose.x) / (d * t) - 0.25) < 1e-9);
  assert.ok(Math.abs((Y - pose.y) / (d * t) + 0.1) < 1e-9);
});

// ------------------------------------------------------------------ the preview's playhead
import { playhead, settled } from '../engine/preview.js';

test('a change is shown once it has come to rest', () => {
  const look = settled('a');
  assert.deepEqual(['a', 'a', 'b', 'c', 'd', 'd'].map(look), [false, false, false, false, false, true], 'files that are still being written are left to finish');
  const again = settled('a');
  assert.deepEqual(['b', null, 'b'].map(again), [false, false, true], 'a server that does not answer says nothing');
  assert.deepEqual(['b', 'a', 'a'].map(settled('a')), [false, false, false], 'and what was taken back is no change');
});

test('the playhead runs with the clock, stands, and goes around at the end', () => {
  const h = playhead(4);
  assert.deepEqual(h.look(100), { t: 0, around: false }, 'it stands until it is told to run');
  h.run(100);
  assert.deepEqual(h.look(101.5), { t: 1.5, around: false });
  h.stand(102);
  assert.deepEqual(h.look(150), { t: 2, around: false });
  h.run(150);
  assert.deepEqual(h.look(152.5), { t: 0, around: true }, 'past the end it starts over and says so');
  assert.deepEqual(h.look(153), { t: 0.5, around: false });
});

test('the playhead waits for a sound that needs time to reach the speakers', () => {
  const h = playhead(4);
  h.seek(1, 0); h.run(10); h.seek(1, 10.2);                   // the sound that starts now is heard in 0.2 s
  assert.equal(h.look(10.1).t, 1); near(h.look(10.7).t, 1.5, 1e-9);
});

test('the playhead can go around one shot', () => {
  const h = playhead(10);
  h.seek(1, 0); h.within(0, 4, 6);
  assert.equal(h.look(0).t, 4, 'it goes to the shot');
  h.run(0);
  assert.deepEqual(h.look(1.5), { t: 5.5, around: false });
  assert.deepEqual(h.look(2.25), { t: 4, around: true });
  h.within(2.25);
  assert.deepEqual(h.look(7.25), { t: 9, around: false }, 'and around the whole film again');
  h.stand(7.25); h.seek(99, 8);
  assert.equal(h.look(8).t, 10, 'never past the end');
});

// ------------------------------------------------------------------ how a set is built
test('seen() is the place in the frame where a point of a sheet shows', () => {
  for (const c of [{}, { x: 0.2, y: -0.1, k: 1.2, focus: 0.3 }, { orbit: 40, rise: 15, k: 0.4 }, { pan: 8, tilt: -5, roll: 12, zoom: 1.4 }]) {
    const cam = { ...F.restCamera(), ...c };
    for (const [x, y, d] of [[0.3, -0.2, 0], [-0.8, 0.5, 0.5], [0.1, 0.1, 1]]) {
      const [a, b] = F.seen(cam, [x, y], d, RIG), [p, q] = onScreen(cam, x, y, d);
      near(a, p, 1e-9); near(b, q, 1e-9);
    }
  }
  assert.equal(F.seen({ ...F.restCamera(), k: 4 }, [0, 0], 1, RIG), null, 'a sheet behind the camera is nowhere');
});

const BUILT = {
  size: [1920, 1080], fps: 30, sound() {}, captions: { cues: [] },
  sets: {
    sea: { pieces: { sky: { src: 'a', depth: 0 }, boat: { src: 'b', depth: 0.5 }, spray: { src: 'c', depth: 0.9 }, logo: { text: 'x', screen: true } } },
    deck: { pieces: { wall: { src: 'd', depth: 0.2 }, cat: { src: 'e', depth: 0.6 } } },
  },
  shots: [
    { id: 'a', set: 'sea', from: 0, to: 2, act($, cam, t) { $.boat.x = t; cam.x = 0.1; cam.k = 1.3; cam.aperture = 0.2; } },
    { id: 'b', set: 'deck', from: 2, to: 4, act($, cam, t) { $.cat.rot = 10 * t; } }],
};
// the pieces and the camera of the derived film at its time t, in a frame of this aspect
function built(film, t, aspect = 16 / 9) {
  const shot = film.shots[0], $ = {}, cam = { ...F.restCamera(), aspect, composed: 16 / 9 };
  for (const [n, def] of Object.entries(film.sets[shot.set].pieces)) $[n] = F.restState({ x: 0, y: 0 }, def);
  shot.act($, cam, t, t);
  return { $, cam };
}

test('sheetsFilm() leaves one moment of the film, shows its set as a stack of sheets and comes back', () => {
  const film = F.sheetsFilm(BUILT, { seconds: 5 });
  assert.deepEqual([film.shots.length, film.shots[0].set, film.shots[0].to], [1, 'sea', 5]);
  assert.deepEqual(F.checkFilm(film), []);
  assert.deepEqual(F.filmWarnings(film), []);
  assert.ok(!film.sound && !film.captions);
  const first = built(film, 0), mid = built(film, 2.8), last = built(film, 5);
  for (const { cam } of [first, last]) assert.deepEqual([cam.sheets, cam.orbit, cam.x, cam.k, cam.aperture], [0, 0, 0.1, 1.3, 0.2], 'the frame of the film itself');
  assert.equal(mid.cam.sheets, 1);
  assert.ok(mid.cam.orbit > 25 && mid.cam.rise > 5 && mid.cam.aperture === 0);
  assert.ok(built(film, 3.4).cam.orbit > mid.cam.orbit, 'it keeps turning');
  for (const t of [0, 1.7, 2.8, 5]) assert.equal(built(film, t).$.boat.x, 1, 'nothing on it moves: the middle of the first shot');
  assert.equal(mid.$.logo.visible, false, 'what sits on the lens is no part of the stack');
});

test('sheetsFilm() steps back until every sheet is in the frame, whatever its shape', () => {
  const film = F.sheetsFilm(BUILT, { seconds: 5 });
  for (const aspect of [16 / 9, 1, 9 / 16]) for (const t of [2.2, 2.8, 3.4]) {
    const { cam } = built(film, t, aspect);
    const at = [0, 0.9].flatMap((d) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => F.seen(cam, [(i * 16) / 18, j / 2], d)));
    const w = Math.max(...at.map((p) => Math.abs(p[0]))) / (aspect / 2), h = Math.max(...at.map((p) => Math.abs(p[1]))) / 0.5;
    assert.ok(w <= 1 && h <= 1, `aspect ${aspect.toFixed(2)} at ${t}: ${w.toFixed(3)} ${h.toFixed(3)}`);
    assert.ok(Math.max(w, h) > 0.8, 'and no farther than it has to');
  }
});

test('sheetsFilm() shows the moment or the set asked for', () => {
  assert.equal(built(F.sheetsFilm(BUILT, { at: 3 }), 1).$.cat.rot, 10);
  assert.equal(built(F.sheetsFilm(BUILT, { set: 'deck' }), 1).$.cat.rot, 10);
  assert.throws(() => F.sheetsFilm(BUILT, { set: 'dek' }), /no set "dek".*sea, deck/);
});
