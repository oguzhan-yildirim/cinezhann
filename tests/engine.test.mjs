// node --test tests/        engine maths, checked against three.js's own camera (no browser needed)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../engine/vendor/three.module.js';
import * as M from '../engine/motion.js';

const FOV = 40, ASPECT = 16 / 9;
const TAN_V = Math.tan((FOV * Math.PI) / 360);

// a real three.js camera posed the way the engine poses it
function posed(c) {
  const cam = new THREE.PerspectiveCamera(c.fov ?? FOV, ASPECT, 0.05, 200);
  M.poseCamera(cam, c);
  cam.updateMatrixWorld(true);
  return cam;
}
// largest |x| and |y| of the four frame corners on the plane z = -D, found by casting three.js rays
function cornersOnPlane(c, D) {
  const cam = posed(c);
  let x = 0, y = 0;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const dir = new THREE.Vector3(sx, sy, 0.5).unproject(cam).sub(cam.position);
    const s = (-D - cam.position.z) / dir.z;
    x = Math.max(x, Math.abs(cam.position.x + dir.x * s));
    y = Math.max(y, Math.abs(cam.position.y + dir.y * s));
  }
  return { x, y };
}

test('a file name is taken as it is written, an address stays one', () => {
  const base = 'http://x/p/film.js', at = (name) => M.fileUrl(name, base);
  assert.equal(at('art/gull.webp'), 'http://x/p/art/gull.webp');
  for (const name of ['%50 indirim.png', '100%.png', 'çay #2?.png']) assert.equal(decodeURIComponent(new URL(at(name)).pathname), `/p/${name}`);
  for (const url of ['data:image/svg+xml,%3Csvg/%3E#a', 'https://y/z%20.png?v=1']) assert.equal(at(url), url);
});

test('orbit keeps the focus distance in the middle of the frame', () => {
  for (const move of ['orbit-left', 'orbit-right']) {
    for (const t of [0, 1.5, 3, 6]) {
      const c = M.cameraAt({ move, focus: 8, amount: 1 }, t, 6, FOV);
      const p = new THREE.Vector3(0, 0, -8).project(posed(c));
      assert.ok(Math.abs(p.x) < 0.002, `${move} at ${t} s: the focus point sits at ndc x ${p.x.toFixed(4)}`);
    }
  }
});

test('orbit-right ends with the camera on the right', () => {
  assert.ok(M.cameraAt({ move: 'orbit-right' }, 6, 6, FOV).x > 0.3);
  assert.ok(M.cameraAt({ move: 'orbit-left' }, 6, 6, FOV).x < -0.3);
});

test('frameExtent is where the corners of the posed camera meet a plane', () => {
  const c = { x: 0.4, y: -0.2, z: -1, yaw: 0.06, pitch: -0.03, roll: 0.02, fov: 35 };
  for (const D of [6, 12, 20]) {
    const want = cornersOnPlane(c, D), got = M.frameExtent(c, D, ASPECT);
    assert.ok(Math.abs(got.x - want.x) < 1e-6, `x at ${D}: ${got.x} vs ${want.x}`);
    assert.ok(Math.abs(got.y - want.y) < 1e-6, `y at ${D}: ${got.y} vs ${want.y}`);
  }
});

test('coverScale keeps a frame-filling layer over the frame for the whole move, without waste', () => {
  const shot = { camera: { move: 'orbit-right', focus: 8, amount: 1 }, duration: 6, fov: FOV, aspect: ASPECT };
  const D = 20, halfH = D * TAN_V, halfW = halfH * ASPECT;
  const k = M.coverScale(shot, { D, halfW, halfH, x: true, y: true });
  let worst = 0;
  for (let i = 0; i <= 60; i++) {
    const e = cornersOnPlane(M.cameraAt(shot.camera, (i / 60) * shot.duration, shot.duration, FOV), D);
    worst = Math.max(worst, e.x / halfW, e.y / halfH);
  }
  assert.ok(k >= worst, `scale ${k} leaves a gap: the move needs ${worst}`);
  assert.ok(k <= worst * 1.04, `scale ${k} crops more than the move needs (${worst})`);
});

test('coverScale checks a relief layer at its nearest distance', () => {
  const shot = { camera: { move: 'pan-right', amount: 1 }, duration: 6, fov: FOV, aspect: ASPECT };
  const D = 20, nearD = 8, halfH = D * TAN_V, halfW = halfH * ASPECT;
  const flat = M.coverScale(shot, { D, halfW, halfH, x: true, y: true });
  const k = M.coverScale(shot, { D, nearD, halfW, halfH, x: true, y: true });
  assert.ok(k > flat + 0.02, `relief ${k} should need more than flat ${flat}`);
  let worst = 0;                     // a relief point at distance d sits at its flat position times d / D
  for (let i = 0; i <= 60; i++) {
    const e = cornersOnPlane(M.cameraAt(shot.camera, (i / 60) * shot.duration, shot.duration, FOV), nearD);
    worst = Math.max(worst, e.x / (halfW * nearD / D), e.y / (halfH * nearD / D));
  }
  assert.ok(k >= worst && k <= worst * 1.04, `scale ${k}, the near edge needs ${worst}`);
});

test('coverScale ignores edges the layer does not touch', () => {
  const shot = { camera: { move: 'pan-right', amount: 1 }, duration: 6, fov: FOV, aspect: ASPECT };
  const D = 8, halfH = D * TAN_V, halfW = halfH * ASPECT;
  assert.equal(M.coverScale(shot, { D, halfW, halfH, x: false, y: false }), 1);
  assert.ok(M.coverScale(shot, { D, halfW, halfH, x: false, y: true }) < M.coverScale(shot, { D, halfW, halfH, x: true, y: true }));
});

test('reliefDepth: black keeps the layer depth, white reaches `relief`', () => {
  const L = { depth: 0.1, relief: 0.8 };
  assert.equal(M.reliefDepth(0, L), 0.1);
  assert.ok(Math.abs(M.reliefDepth(1, L) - 0.8) < 1e-12);
  assert.ok(Math.abs(M.reliefDepth(0.5, L) - 0.45) < 1e-12);
  assert.ok(Math.abs(M.reliefDepth(1, { depth: 0 }) - 0.85) < 1e-12, 'default relief is 0.85');
});

test('reliefDepth: gamma bends the middle, invert swaps the ends', () => {
  const L = { depth: 0, relief: 1 };
  assert.ok(M.reliefDepth(0.5, { ...L, depthGamma: 2 }) < 0.3);
  assert.equal(M.reliefDepth(1, { ...L, depthInvert: true }), 0);
  assert.equal(M.reliefDepth(0, { ...L, depthInvert: true }), 1);
});

test('depthGrid turns picture pixels into 0..1 values that sample smoothly', () => {
  const w = 4, h = 2, px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const v = i % w >= 2 ? 255 : 0; px.set([v, v, v, 255], i * 4); }
  const g = M.depthGrid(px, w, h, 0);
  assert.equal(M.sampleGrid(g, 0, 0.5), 0);
  assert.equal(M.sampleGrid(g, 1, 0.5), 1);
  assert.ok(Math.abs(M.sampleGrid(g, 0.5, 0.5) - 0.5) < 1e-6);
});

test('depthGrid blur softens a step and leaves a flat field alone', () => {
  const w = 32, h = 8, px = new Uint8ClampedArray(w * h * 4), flat = new Uint8ClampedArray(w * h * 4).fill(200);
  for (let i = 0; i < w * h; i++) { const v = i % w >= 16 ? 255 : 0; px.set([v, v, v, 255], i * 4); }
  const g = M.depthGrid(px, w, h, 2), row = [...g.data.slice(0, w)];
  assert.ok(row[15] > 0.05 && row[16] < 0.95, 'the step is soft');
  for (let i = 1; i < w; i++) assert.ok(row[i] >= row[i - 1] - 1e-6, 'still rising left to right');
  assert.ok(row[0] < 0.01 && row[w - 1] > 0.99, 'far from the step nothing changes');
  const f = M.depthGrid(flat, w, h, 2);
  for (const v of f.data) assert.ok(Math.abs(v - 200 / 255) < 1e-5);
});

// ------------------------------------------------------------------ the scene, before a layer is loaded
const scene = (...shots) => ({ shots: shots.map((s, n) => ({ id: `s${n + 1}`, duration: 2, layers: [], ...s })) });

test('checkScene() names what is wrong with a scene', () => {
  const says = (s, re) => assert.match(M.checkScene(s).join('\n'), re);
  assert.deepEqual(M.checkScene(scene({}, { transition: { type: 'wipe-left', dur: 0.5 }, camera: { move: 'push-in', ease: 'outCubic' } })), []);
  says({}, /no shots/);
  says(scene({ duration: undefined }), /shot "s1".*duration/);                 // a shot with "dur" instead used to crash the capture
  says(scene({}, { transition: 'wipe-left' }), /shot "s2".*transition.*"type"/);   // a bare word used to be a crossfade
  says(scene({}, { transition: { type: 'wipe-down' } }), /shot "s2".*"wipe-down".*wipe-left/);
  says(scene({ camera: { move: 'push_in' } }), /shot "s1".*"push_in".*push-in/);
  says(scene({ camera: { move: 'push-in', ease: 'outCubik' } }), /shot "s1".*"outCubik".*outCubic/);
  says(scene({ layers: [{ name: 'tree', motion: [{ type: 'swing' }] }] }), /shot "s1".*layer "tree".*"swing".*sway/);
  says({ shots: [{ id: 'a', duration: 1 }, { id: 'a', duration: 1 }] }, /"a".*twice/);
});

test('checkScene() finds nothing in the scenes the kit ships', async () => {
  const { readFileSync } = await import('node:fs');
  for (const name of ['valley', 'demo']) {
    const s = JSON.parse(readFileSync(new URL(`../examples/${name}/scene.json`, import.meta.url), 'utf8'));
    assert.deepEqual(M.checkScene(s), [], name);
  }
});

test('nearest() finds the name a typo was meant to be', () => {
  assert.equal(M.nearest('vidoe', ['video', 'root', 'out']), 'video');
  assert.equal(M.nearest('zom', ['x', 'k', 'zoom', 'roll']), 'zoom');
  assert.equal(M.nearest('colour', ['video', 'root', 'out']), null, 'nothing close: no guess');
  assert.equal(M.nearest('kk', ['x', 'k', 'zoom']), 'k');
  assert.equal(M.nearest('a', ['x', 'k', 'zoom']), null, 'one letter for another is no typo');
});
