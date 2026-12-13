// Turna: a 17-second origami film made with cinezhann. A paper crane on a desk tries to fly to the open window and
// falls flat. A paper aeroplane glides past and out into the city; the crane folds itself into a plane, takes off
// through the window and, over the rooftops, unfolds into a crane again. Every picture is a Nano Banana 3 layer,
// pose or prop (art/, art/plan.json).
import style from './style.json' with { type: 'json' };   // styles.py show origami
import deskArt from './art/masa/pieces.json' with { type: 'json' };
import skyArt from './art/sky/pieces.json' with { type: 'json' };
import craneArt from './art/crane-poses/pieces.json' with { type: 'json' };
import propArt from './art/props/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, TAU, lerp, layers, poses, keep, orient }) => {
  // ---------------------------------------------------------------- time: the style's 4/4 at 84
  const B = 60 / 84;                                // one beat: 0.714 s
  const BAR = 4 * B;
  const CUT = { hook: 0, close: BAR, wide: 2 * BAR, fold: 3 * BAR, launch: 3.75 * BAR, sky: 4.5 * BAR, out: 6 * BAR };
  const RISE = CUT.close + 0.5 * B;                 // flapping harder, he gets off the desk
  const FALL = CUT.close + 2.4 * B;                 // and loses it
  const THUD = CUT.close + 3.2 * B;                 // flat on the desk
  const UPAGAIN = CUT.wide + 1.2 * B;               // back on his feet
  const PASS = CUT.wide + 0.5 * B;                  // a paper plane comes in from the left
  const GONE = CUT.fold - 0.2;                      // and is gone into the city
  const FOLD = CUT.fold + 1.25 * B;                 // the crease: crane becomes plane
  const LIFT = CUT.launch + 0.9 * B;                // off the edge of the desk
  const UNFOLD = CUT.sky + 1.5 * B;                 // plane becomes crane again, in the sky
  const TITLE = CUT.sky + 3.25 * B;

  // ---------------------------------------------------------------- art
  const desk = layers(deskArt, 'art/masa/'), sky = layers(skyArt, 'art/sky/');
  const GROUND = -0.355;                            // the desk top, in front of the window
  const WIN = [-0.4, 0.06];                         // the opening of the swung-out casement
  const crane = poses(craneArt, 'art/crane-poses/', { stand: 'foot', up: [0.487, 0.661], down: [0.487, 0.414], flat: 'foot',
    plane: 'foot', glide: [0.489, 0.645] });          // the wing poses pivot so that the beak stays put as the wings beat
  const prop = (name, more) => ({ src: `art/props/${propArt.pieces[name].src}`, ...more });
  const flat = { depth: 0.5 };
  const title = (text, h, y, more = {}) => ({ text, font: style.type.font, weight: style.type.weight, fill: style.type.color, at: [0, y], h,
    align: 'center', by: 'letter', screen: true, depth: 1, visible: false, shadow: false, ...more });

  const deskSet = { pieces: {
    plate: { ...desk.plate, ...flat, z: -3, extend: 'mirror', shadow: false },
    note: prop('plane', { at: [-1.2, 0.1], h: 0.1, pivot: [0.5, 0.5], ...flat, z: 3, visible: false }),
    cup: { ...desk.cup, depth: 0.56, z: 1 },
    crane: { frames: crane, at: [0.2, GROUND], h: 0.11, ...flat },
    puff: prop('puff', { at: [0, 0], h: 0.16, pivot: [0.5, 0.5], ...flat, z: 2, visible: false, shadow: false }),
    lamp: { ...desk.lamp, depth: 0.58, z: 2 },
  } };
  const skySet = { pieces: {
    plate: { ...sky.plate, depth: 0.08, z: -5, extend: 'mirror', shadow: false },
    far: { ...sky.far, depth: 0.2, z: -4, extend: 'mirror' },
    bird: prop('bird', { at: [-1.2, 0.2], h: 0.035, pivot: [0.5, 0.5], depth: 0.3, z: -3.5 }),
    clouds: { ...sky.clouds, depth: 0.36, z: -3, extend: 'mirror' },
    cloud: prop('cloud', { at: [0.9, -0.05], h: 0.17, pivot: [0.5, 0.5], depth: 0.78, z: 3 }),
    crane: { frames: crane, at: [-0.9, -0.3], h: 0.16, ...flat },
    puff: prop('puff', { at: [0, 0], h: 0.24, pivot: [0.5, 0.5], ...flat, z: 2, visible: false, shadow: false }),
    roofs: { ...sky.roofs, depth: 0.62, z: 1, extend: 'mirror' },
    title: title('Turna', 0.12, 0.3),
    kit: title('cinezhann', 0.038, 0.205, { weight: 500, fill: style.colors.accent }),
  } };

  // ---------------------------------------------------------------- helpers
  const FLAP = 4 / 30;                              // a wing beat on twos: two frames up, two down (7.5 a second)
  const flapFrame = (T, rate = FLAP) => (Math.floor((2 * T) / rate + 1e-6) % 2 ? 'down' : 'up');   // counted in whole frames
  // a puff of paper confetti: bursts out and fades
  function puff(p, at, T, x, y, size = 1) {
    const k = M.at(T, at, 0.55);
    p.visible = k > 0 && k < 1; p.x = x; p.y = y; p.scale = size * (0.4 + 0.9 * EASE.outCubic(k)); p.opacity = 1 - EASE.inQuad(k);
    p.rot = 40 * k;
  }
  // the crease: the piece folds flat along its middle, the frame swaps, it opens out again
  function crease(p, T, at, before, after) {
    const k = M.at(T, at - 0.1, 0.32);
    p.frame = k < 0.31 ? before : after;
    p.sx *= k <= 0 || k >= 1 ? 1 : k < 0.31 ? 1 - k / 0.31 : EASE.outBack(M.at(k, 0.31, 0.69));
  }
  // the hops of the hook: a flap and a hop on every beat, never getting anywhere
  function hopping(c, T, x) {
    const u = ((T + 0.25 * B) % B) / B, air = u < 0.55;
    c.x = x;
    if (air) { c.frame = flapFrame(T); c.y = GROUND + 0.075 + 0.055 * Math.sin(Math.PI * u / 0.55); }
    else { c.frame = 'stand'; c.y = GROUND; c.sy = 1 - 0.08 * M.pulse(u, 0.55, 0.02, 0.15); }
    c.rot = air ? 4 * Math.sin(TAU * u) : 0;
  }
  // where the passing paper plane is: a long glide from the left, out through the casement, small into the city
  function notePlane(p, T) {
    const k = M.at(T, PASS, GONE - PASS);
    p.visible = k > 0 && k < 1;
    const a = M.at(k, 0, 0.62);
    if (k < 0.62) [p.x, p.y] = M.arc(EASE.inOutSine(a), -1.05, 0.0, 0.3, -0.2, -0.12);
    else [p.x, p.y] = M.arc(EASE.inOutSine(M.at(k, 0.62, 0.38)), 0.3, -0.2, WIN[0] + 0.05, WIN[1] + 0.06, 0.2);
    p.flip = k >= 0.62;
    p.scale = k < 0.62 ? 1 : lerp(1, 0.18, EASE.inQuad(M.at(k, 0.62, 0.38)));
    p.rot = k < 0.62 ? -6 + 8 * Math.sin(TAU * a) : 10;
  }

  // ---------------------------------------------------------------- shot 1: flapping, hopping, getting nowhere
  function hook($, cam, t, T) {
    const c = $.crane;
    hopping(c, T, 0.2);
    cam.focus = 0.5;
    cam.k = 2.0 + 0.2 * EASE.inOutSine(M.at(t, 0, BAR));
    cam.x = 0.08 - 0.06 * EASE.inOutSine(M.at(t, 0, BAR)); cam.y = -0.2;
    keep(cam, [c.point(0, 0), c.point(1, 1)]);
  }

  // ---------------------------------------------------------------- shot 2, close: up he goes, and down
  function close($, cam, t, T) {
    const c = $.crane;
    if (T < RISE) hopping(c, T, 0.2);
    else if (T < THUD) {                                     // flapping hard, a wobbling climb, then a tumble
      const up = EASE.outSine(M.at(T, RISE, FALL - RISE));
      c.frame = flapFrame(T); c.x = 0.2 + 0.03 * Math.sin(T * 5);
      c.y = GROUND + 0.075 + 0.17 * up + 0.01 * Math.sin((TAU * T) / FLAP);       // a lift on every wing beat
      c.rot = 6 * Math.sin(T * 7) * up;
      if (T >= FALL) {
        const f = M.at(T, FALL, THUD - FALL);
        c.frame = 'down'; c.y = lerp(GROUND + 0.245, GROUND + 0.05, EASE.inQuad(f)); c.x = 0.2 + 0.06 * f; c.rot = -160 * EASE.inQuad(f);
      }
    } else {                                                  // flat on his back, crumpled
      const j = M.spring(T - THUD, 0.3, 5);
      c.frame = 'flat'; c.x = 0.27; c.y = GROUND; c.sy = 1 - 0.25 * (1 - j); c.rot = 3 * (1 - j);
    }
    puff($.puff, THUD, T, 0.27, GROUND + 0.04, 0.6);
    cam.focus = 0.5;                                          // follow where he is, not his drawing: the flaps change size
    cam.k = 3.0;
    const lift = T >= RISE && T < FALL ? 0.01 * Math.sin((TAU * T) / FLAP) : 0;   // the camera does not beat its wings
    cam.x = lerp(0.2, c.x, 0.6); cam.y = lerp(-0.2, c.y - lift + 0.06, 0.7);
    cam.shake = 0.012 * M.pulse(T, THUD, 0.01, 0.3);
    keep(cam, [c.point(0, 0), c.point(1, 1)]);
  }

  // ---------------------------------------------------------------- shot 3, wide: a paper plane shows how it is done
  function wide($, cam, t, T) {
    const c = $.crane, n = $.note;
    c.frame = 'flat'; c.x = 0.27; c.y = GROUND;
    if (T >= UPAGAIN) {                                       // up on his feet, a shake to smooth the creases
      c.frame = 'stand'; c.x = 0.25; c.sy = 1 - 0.06 * M.pulse(T, UPAGAIN, 0.02, 0.2);
      c.rot = 4 * Math.sin(TAU * 6 * (T - UPAGAIN)) * (1 - M.at(T, UPAGAIN, 0.5));
    }
    notePlane(n, T);
    const seen = CUT.wide + 2.6 * B;                          // it goes past: he hops after it, once
    if (T >= seen && T < seen + 0.45) {
      const u = M.at(T, seen, 0.45); c.frame = flapFrame(T); c.y = GROUND + 0.075 + 0.06 * Math.sin(Math.PI * u);
    }
    cam.focus = 0.5;
    cam.k = 1.08 + 0.04 * M.at(t, 0, BAR); cam.x = -0.04; cam.y = -0.02;
    keep(cam, [c.point(0, 0), c.point(1, 1)]);
  }

  // ---------------------------------------------------------------- shot 4, close: the crease
  function fold($, cam, t, T) {
    const c = $.crane;
    c.frame = 'stand'; c.x = 0.25; c.y = GROUND;
    const nod = M.at(T, CUT.fold + 0.2 * B, 0.7 * B);
    c.rot = -10 * Math.sin(Math.PI * nod);                    // a nod: he has made up his mind
    if (T >= FOLD - 0.1) {
      crease(c, T, FOLD, 'stand', 'plane');
      c.y = GROUND; c.rot = 2 * Math.sin(TAU * 1.5 * (T - FOLD)) * M.at(T, FOLD + 0.3, 0.3);
    }
    puff($.puff, FOLD, T, 0.25, GROUND + 0.05, 0.75);
    cam.focus = 0.5;
    cam.k = 3.3 - 0.25 * EASE.inOutSine(M.at(t, 0, CUT.launch - CUT.fold));
    cam.x = 0.24; cam.y = GROUND + 0.07;
    keep(cam, [c.point(0, 0), c.point(1, 1)]);
  }

  // ---------------------------------------------------------------- shot 5: along the desk and out of the window
  function launch($, cam, t, T) {
    const c = $.crane;
    c.frame = 'plane'; c.flip = true;                         // facing the window now
    const slide = EASE.inQuad(M.at(T, CUT.launch, LIFT - CUT.launch));
    c.x = lerp(0.25, 0.02, slide); c.y = GROUND;
    if (T >= LIFT) {                                          // up off the desk, banking, small into the opening
      const k = M.at(T, LIFT, CUT.sky - LIFT);
      [c.x, c.y] = M.arc(EASE.inOutSine(k), 0.02, GROUND, WIN[0], WIN[1], -0.25);
      c.scale = lerp(1, 0.35, EASE.inQuad(k)); c.rot = -18 * Math.sin(Math.PI * k);
    }
    cam.focus = 0.5;
    const k = EASE.inOutSine(M.at(t, 0, CUT.sky - CUT.launch));
    cam.k = lerp(1.6, 2.4, k); cam.x = lerp(0.12, WIN[0] + 0.05, k); cam.y = lerp(-0.2, WIN[1] - 0.02, k);
    keep(cam, [c.point(0, 0), c.point(1, 1)]);
  }

  // ---------------------------------------------------------------- shot 6, the sky: a crane again, over the rooftops
  function skyShot($, cam, t, T) {
    const c = $.crane;
    const k = M.at(T, CUT.sky, CUT.out - CUT.sky);
    [c.x, c.y] = M.arc(EASE.outSine(k), -0.75, -0.2, 0.55, 0.06, 0.12);
    c.frame = 'plane'; c.rot = 8 - 6 * k;
    if (T >= UNFOLD - 0.1) {
      crease(c, T, UNFOLD, 'plane', 'glide');
      if (T >= UNFOLD + 0.6) c.frame = M.cycle(T, 1 / 5, ['up', 'glide', 'down', 'glide']);   // slow, easy wing beats
      c.rot = 4 * Math.sin(TAU * 0.6 * T);
      c.y += 0.01 * Math.sin(TAU * 1.25 * T);
    }
    puff($.puff, UNFOLD, T, c.x, c.y, 0.9);
    const b = $.bird, kb = M.at(T, CUT.sky + 0.5, 4.5);       // a tiny paper bird far off comes along
    b.x = lerp(-1.0, 0.35, kb); b.y = 0.22 + 0.02 * Math.sin(TAU * 1.3 * T); b.sy = 1 - 0.3 * Math.abs(Math.sin(TAU * 2.5 * T));
    $.cloud.x = lerp(0.9, 0.35, k);
    for (const [p, from] of [[$.title, TITLE], [$.kit, TITLE + B]]) {
      p.visible = T >= from; p.reveal = M.at(T, from, B);
      p.y = orient(cam, { wide: p.y, tall: p.y - 0.02 });
    }
    cam.focus = 0.5;
    cam.k = lerp(1.25, 1.1, EASE.inOutSine(k)); cam.x = lerp(-0.2, 0.2, EASE.inOutSine(k)); cam.y = lerp(-0.05, 0.02, k);
    keep(cam, [c.point(0, 0), c.point(1, 1)]);
  }

  // ---------------------------------------------------------------- sound: marimba, paper, air
  function sound(S) {
    const { hz } = S;
    S.room({ decay: 1.5, tone: 5000 });
    S.limit({ ceiling: -2 });
    const hit = (o) => ({ env: [[0, 0], [0.002, 1], [o.dur, 0]], ...o });
    // the room: the city through the open window, faint; in the sky, wind
    S.noise({ at: 0, dur: CUT.sky, color: 'pink', seed: 2, gain: -42, filter: [{ type: 'highpass', f: 250 }, { type: 'lowpass', f: 3000 }], pan: -0.3,
      env: [[0, 0], [0.3, 1], [CUT.sky - 0.2, 1], [CUT.sky, 0]] });
    S.noise({ at: CUT.sky - 0.4, dur: CUT.out - CUT.sky + 0.4, color: 'pink', seed: 4, gain: -30,
      filter: [{ type: 'bandpass', f: [[0, 400], [2, 900], [4.6, 600]], q: 0.5 }], env: [[0, 0], [0.6, 1], [CUT.out - CUT.sky, 0.7], [CUT.out - CUT.sky + 0.4, 0]], space: 0.3 });

    // marimba: a soft mallet, the fundamental and a bright partial four times up, C major pentatonic
    const mar = (at, n, g = -15, pan = 0) => {
      const f = hz(n);
      S.tone({ at, dur: 0.9, f, gain: g, env: [[0, 0], [0.004, 1], [0.15, 0.45], [0.9, 0]], pan, space: 0.3 });
      S.tone({ at, dur: 0.15, f: f * 3.98, gain: g - 14, env: [[0, 0], [0.002, 1], [0.15, 0]], pan, space: 0.3 });
    };
    // a figure a bar, the bass under it; it leaves off as he falls and comes back changed when he has an idea
    const FIG = [['C5', 0], ['E5', 0.5], ['G5', 1], ['E5', 1.5], ['A5', 2], ['G5', 2.5], ['E5', 3], ['D5', 3.5]];
    const FIG2 = [['G5', 0], ['A5', 0.5], ['C6', 1], ['A5', 1.5], ['G5', 2], ['E5', 2.5], ['D5', 3], ['E5', 3.5]];
    const BASS = ['C3', 'A2', 'F2', 'G2', 'C3', 'F2'];
    for (let k = 0; k < 6; k++) {
      const b0 = k * BAR;
      if (k !== 1) mar(b0, BASS[k], -11, -0.1);
      if (k === 0) FIG.forEach(([n, q]) => mar(b0 + q * B, n, -17, 0.15));
      if (k === 1) FIG.slice(0, 5).forEach(([n, q]) => mar(b0 + q * B, n, -17, 0.15));      // stops where he loses it
      if (k === 2) [['E5', 2], ['G5', 2.5], ['C6', 3]].forEach(([n, q]) => mar(b0 + q * B, n, -19, 0.3));   // the plane's little tune
      if (k === 3) FIG2.slice(0, 4).forEach(([n, q]) => mar(b0 + q * B, n, -17, 0.15));
      if (k >= 4) FIG2.forEach(([n, q]) => b0 + q * B < CUT.out - 0.3 && mar(b0 + q * B, n, k === 5 ? -15 : -16, 0.15));
    }
    // an airy pad: in the sky it opens up
    const pad = (at, dur, notes, g = -28) => notes.forEach((n, i) => S.tone({ at, dur, f: hz(n) * (1 + 0.002 * i), wave: 'triangle', gain: g,
      env: [[0, 0], [dur * 0.45, 1], [dur, 0]], filter: { type: 'lowpass', f: 2200 }, space: 0.6, pan: i % 2 ? 0.35 : -0.35 }));
    pad(CUT.wide, BAR, ['F4', 'A4', 'C5'], -26);
    pad(CUT.sky - 0.3, CUT.out - CUT.sky + 0.3, ['C4', 'G4', 'E5', 'G5'], -26);

    // paper: wings are paper, every flap a dry flutter; a crease is a crisp snap; landing a soft papery thud
    const flap = (at, g = -30) => S.noise(hit({ at, dur: 0.06, seed: 7 + Math.round(at * 40), gain: g, filter: [{ type: 'bandpass', f: 2200, q: 0.9 }], pan: 0.1 }));
    const snap = (at, g = -12) => {
      S.noise(hit({ at, dur: 0.05, seed: 11, gain: g, filter: { type: 'highpass', f: 2500 }, space: 0.2 }));
      S.noise({ at: at + 0.04, dur: 0.18, seed: 13, gain: g - 10, env: [[0, 0], [0.02, 1], [0.18, 0]], filter: { type: 'bandpass', f: 5000, q: 1 } });
    };
    for (let T = 0; T < THUD - 0.6; T += 1 / 8) {
      const u = ((T + 0.25 * B) % B) / B;
      if (T >= RISE || u < 0.55) flap(T, T >= RISE ? -27 : -31);
    }
    for (let T = 0; T < RISE; T += B) S.tone(hit({ at: T + 0.55 * B - 0.25 * B, dur: 0.05, f: 900, wave: 'triangle', gain: -30 }));   // tiny landings
    S.tone({ at: FALL, dur: THUD - FALL, f: [[0, 900], [THUD - FALL, 300]], wave: 'sine', gain: -26, env: [[0, 0], [0.05, 1], [THUD - FALL, 0.5]] });
    S.noise(hit({ at: THUD, dur: 0.12, seed: 17, gain: -12, filter: { type: 'bandpass', f: 1200, q: 0.8 } }));
    S.tone(hit({ at: THUD, dur: 0.12, f: [[0, 220], [0.12, 120]], gain: -14 }));
    mar(THUD + 0.2, 'D4', -16); mar(THUD + 0.2 + B / 2, 'C4', -17);
    // the plane: a smooth whoosh across the stereo field and out of the window
    S.noise({ at: PASS, dur: GONE - PASS, seed: 19, color: 'pink', gain: -18, pan: -0.5, env: [[0, 0], [0.8, 1], [GONE - PASS - 0.8, 0.6], [GONE - PASS, 0]],
      filter: [{ type: 'bandpass', f: [[0, 700], [1.6, 1500], [GONE - PASS, 900]], q: 1.2 }], space: 0.3 });
    snap(UPAGAIN, -24);
    for (let i = 0; i < 4; i++) flap(CUT.wide + 2.6 * B + i / 8, -28);
    // the fold, the take-off, the unfold
    snap(FOLD - 0.1); snap(FOLD + 0.05, -16);
    ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => mar(FOLD + 0.1 + i * 0.07, n, -16 - i, 0.2));
    S.noise({ at: CUT.launch, dur: LIFT - CUT.launch, seed: 23, gain: -30, env: [[0, 0], [LIFT - CUT.launch, 1]], filter: { type: 'bandpass', f: 3000, q: 1.5 } });
    S.noise({ at: LIFT, dur: CUT.sky - LIFT + 0.3, seed: 29, color: 'pink', gain: -18, env: [[0, 0], [0.3, 1], [CUT.sky - LIFT + 0.3, 0]],
      filter: [{ type: 'bandpass', f: [[0, 600], [CUT.sky - LIFT, 2000]], q: 0.8 }], pan: -0.3, space: 0.3 });
    snap(UNFOLD - 0.1, -13); snap(UNFOLD + 0.05, -17);
    for (let T = UNFOLD + 0.6; T < CUT.out - 0.4; T += 0.4) flap(T, -30);
    ['G5', 'C6', 'E6'].forEach((n, i) => mar(TITLE + i * B / 2, n, -17, 0));
  }

  return {
    title: 'Turna',
    size: [1920, 1080],
    fps: 30,
    fonts: style.fonts,
    look: style.look,
    sets: { desk: deskSet, sky: skySet },
    shots: [
      { id: 'hook', set: 'desk', from: CUT.hook, to: CUT.close, size: 'medium', move: 'push in', act: hook },
      { id: 'close', set: 'desk', from: CUT.close, to: CUT.wide, size: 'close', move: 'shake', act: close },
      { id: 'wide', set: 'desk', from: CUT.wide, to: CUT.fold, size: 'wide', move: 'still', act: wide },
      { id: 'fold', set: 'desk', from: CUT.fold, to: CUT.launch, size: 'close', move: 'pull out', act: fold },
      { id: 'launch', set: 'desk', from: CUT.launch, to: CUT.sky, size: 'medium', move: 'push in', act: launch },
      { id: 'sky', set: 'sky', from: CUT.sky, to: CUT.out, size: 'wide', move: 'pan', act: skyShot },
    ],
    sound,
  };
};
