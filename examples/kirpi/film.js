// Kirpi: a 16-second picture-book film made with cinezhann. An apple drops in front of a small hedgehog. He pushes
// it along the path, a gust takes it into the puddle, he rolls after it, a second gust brings it back, and he goes
// home with the apple on his spines. Every picture is a Nano Banana 3 layer, pose or prop (art/, art/plan.json).
import style from './style.json' with { type: 'json' };   // styles.py show storybook
import woodArt from './art/orman/pieces.json' with { type: 'json' };
import hogArt from './art/hedgehog-poses/pieces.json' with { type: 'json' };
import propArt from './art/props/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, TAU, lerp, layers, poses, keep, orient }) => {
  // ---------------------------------------------------------------- time: the style's 3/4 at 78
  const B = 60 / 78;                                // one beat: 0.769 s
  const BAR = 3 * B;
  const CUT = { hook: 0, close: BAR, push: 2 * BAR, splash: 3.5 * BAR, back: 4.5 * BAR, end: 5.5 * BAR, out: 7 * BAR };
  const FALL = 0.25, LAND = 1.5 * B;                // the apple leaves the branch, hits the path
  const SNIFF = CUT.close + 1.3 * B;                // nose on the apple
  const SHOVE = CUT.close + 2 * B;                  // he starts to push
  const GUST = CUT.push + 2.25 * B;                 // the wind takes the apple
  const SPLASH = CUT.splash + 0.6 * B;              // the apple hits the water
  const STOPS = CUT.splash + 1.6 * B;               // the rolling hedgehog stops at the edge
  const GUST2 = CUT.back + 0.3 * B;                 // the wind blows the other way
  const ASHORE = CUT.back + 1.7 * B;                // the apple rolls out of the water to him
  const CURL = CUT.back + 1.9 * B;                  // he curls up as it comes
  const UP = CUT.end - 0.25 * B;                    // he opens up with the apple on his back
  const TITLE = CUT.end + 2 * B;

  // ---------------------------------------------------------------- art
  const wood = layers(woodArt, 'art/orman/');
  const GROUND = -0.215;                            // where the path runs in front of the puddle
  const WATER = [0.46, -0.235];                     // the middle of the puddle
  const EDGE = 0.17;                                // its near (left) shore
  const hog = poses(hogArt, 'art/hedgehog-poses/', { walk: 'foot', push: 'foot', surprised: 'foot', ball: [0.5, 0.52], proud: 'foot' });
  const prop = (name, more) => ({ src: `art/props/${propArt.pieces[name].src}`, ...more });
  const HOG = 0.105, APPLE = 0.062, R = APPLE * 0.4;                          // heights; R is the apple's rolling radius
  const NOSE = { walk: [0.97, 0.72], push: [0.988, 0.724] };                  // measured on the cut-outs
  const BACK = [0.6, 0.1];                          // the top of his spines in the proud pose (he faces left)
  const near = { depth: 0.5 };
  const AX = -0.16, X1 = -0.13, PUSH = 0.04;      // where the apple lands, where it settles, how far one shove takes it
  const XG = X1 + PUSH * (GUST - SHOVE) / B;        // where the gust finds it
  const BALL0 = GUST + 0.15 + 0.6 * B, XB = XG - 0.1;   // he curls up and rolls from here
  const ballX = (T) => lerp(XB, EDGE - 0.06, EASE.inOutSine(M.at(T, BALL0, STOPS - BALL0)));
  // the camera never shows past the edge of the focus sheet
  const inside = (cam) => { const lx = 0.889 - 0.889 / cam.k, ly = 0.5 - 0.5 / cam.k;
    cam.x = Math.max(-lx, Math.min(lx, cam.x)); cam.y = Math.max(-ly, Math.min(ly, cam.y)); };

  const set = { pieces: {
    plate: { ...wood.plate, depth: 0.2, z: -5, extend: 'mirror', shadow: false },
    birches: { ...wood.birches, depth: 0.3, z: -4 },
    path: { ...wood.path, ...near, z: -3 },
    puddle: { ...wood.puddle, ...near, z: -2.9 },
    oak: { ...wood.oak, depth: 0.45, z: -2 },
    hog: { frames: hog, at: [-0.52, GROUND], h: HOG, ...near },
    apple: prop('apple', { at: [AX, 0.45], h: APPLE, pivot: [0.52, 0.56], ...near, z: 0.5 }),
    splash: prop('splash', { at: WATER, h: 0.14, pivot: [0.5, 0.85], ...near, z: 0.6, visible: false, shadow: false }),
    windA: prop('wind', { at: [-1.2, 0.05], h: 0.12, ...near, z: 2, visible: false, shadow: false }),
    leafA: prop('leaf-a', { at: [0, 0], h: 0.05, pivot: [0.5, 0.5], depth: 0.6, z: 2 }),
    leafB: prop('leaf-b', { at: [0, 0], h: 0.045, pivot: [0.5, 0.5], depth: 0.62, z: 2 }),
    leafC: prop('leaf-a', { at: [0, 0], h: 0.035, pivot: [0.5, 0.5], depth: 0.4, z: -1 }),
    grass: { ...wood.grass, depth: 0.8, z: 3 },
    title: { text: 'Kirpi', font: style.type.font, weight: style.type.weight, fill: style.type.color, at: [0.42, 0.3], h: 0.12,
      align: 'center', by: 'letter', screen: true, depth: 1, visible: false, shadow: false },
    kit: { text: 'cinezhann', font: style.type.font, weight: 500, fill: style.colors.blue, at: [0.42, 0.21], h: 0.038,
      align: 'center', by: 'letter', screen: true, depth: 1, visible: false, shadow: false },
  } };

  // ---------------------------------------------------------------- what runs on through every shot
  // leaves let go of the oak one after another and see-saw down; pure functions of film time
  function leaves($, T, gust = 0) {
    [['leafA', 0, -0.55, 3.1], ['leafB', 1.3, -0.25, 3.6], ['leafC', 2.2, -0.7, 4.2]].forEach(([n, off, x0, per]) => {
      const p = $[n], u = ((T + off) % per) / per;
      p.x = x0 + 0.18 * Math.sin(TAU * u * 1.5) + 0.5 * u + gust * 1.4 * u;
      p.y = 0.42 - 0.75 * u;
      p.rot = 35 * Math.sin(TAU * u * 1.5 + off);
      p.opacity = Math.min(1, u * 8, (1 - u) * 6);
    });
  }
  // the walk: a step every half beat, a small bob and a rock
  function walk(p, T, x) {
    p.frame = 'walk'; p.x = x; p.y = GROUND + 0.006 * Math.abs(Math.sin(Math.PI * T / (B / 2)));
    p.rot = 2 * Math.sin(Math.PI * T / (B / 2));
  }
  // the apple: where the fall, the bounce and the rolls put it at film time T
  const roll = (x0, x) => (-(x - x0) / R) * 180 / Math.PI;
  function appleAt($, T) {
    const a = $.apple, rest = GROUND + 0.4 * APPLE;
    if (T < LAND) {                                           // drops from the branch, turning
      const k = EASE.inQuad(M.at(T, FALL, LAND - FALL));
      a.x = AX; a.y = lerp(0.45, rest, k); a.rot = 200 * k; a.visible = T >= FALL - 0.05;
      return;
    }
    const hop = Math.abs(Math.sin(Math.PI * M.at(T, LAND, 0.42))) * 0.07 * (1 - M.at(T, LAND, 0.42))
      + Math.abs(Math.sin(Math.PI * M.at(T, LAND + 0.42, 0.22))) * 0.02;
    a.x = AX + (X1 - AX) * EASE.outCubic(M.at(T, LAND, 0.7)); a.y = rest + hop; a.rot = 200 + 30 * M.at(T, LAND, 0.7);
    const x1 = X1;
    if (T >= SHOVE) {                                         // shoved: slow, a little on every beat
      const steps = (T - SHOVE) / B, k = Math.floor(steps) + EASE.inOutSine(steps % 1);
      a.x = x1 + PUSH * Math.min(k, (GUST - SHOVE) / B); a.rot = 230 + roll(x1, a.x);
    }
    if (T >= GUST) {                                          // the gust: off it goes, faster and faster, into the puddle
      const k = M.at(T, GUST, SPLASH - 0.4 - GUST), shore = EDGE + 0.03;
      a.x = lerp(XG, shore, EASE.inQuad(k)); a.y = rest + 0.012 * Math.abs(Math.sin(TAU * 2.5 * k));
      a.rot = 230 + roll(x1, a.x);
      if (T >= SPLASH - 0.4) {                                // off the bank in a little arc, plop
        const j = M.at(T, SPLASH - 0.4, 0.4);
        [a.x, a.y] = M.arc(j, shore, rest, WATER[0] - 0.02, WATER[1] - 0.012, 0.25);
        a.rot = 230 + roll(x1, shore) + 140 * j;
      }
    }
    if (T >= SPLASH) {                                        // afloat, bobbing, turning slowly
      const w = T - SPLASH;
      a.x = WATER[0] - 0.02 + 0.01 * Math.sin(1.7 * w); a.y = WATER[1] + 0.008 * Math.sin(5.3 * w) - 0.012 * EASE.outCubic(M.at(w, 0, 0.3));
      a.rot = 370 + roll(x1, EDGE + 0.03) + 8 * Math.sin(2.1 * w);
    }
  }
  const lift = (p, frame, x, y = GROUND) => { p.frame = frame; p.x = x; p.y = y; p.visible = true; };

  // ---------------------------------------------------------------- shot 1: walking along, and down comes an apple
  function hook($, cam, t, T) {
    const h = $.hog, x = lerp(-0.52, -0.3, EASE.outSine(M.at(T, 0, LAND + 0.1)));
    walk(h, T, x);
    if (T >= LAND + 0.05) {                                   // it lands under his nose: he sits up, spines up
      const j = M.spring(T - LAND - 0.05, 0.35, 4);
      lift(h, 'surprised', -0.3); h.y = GROUND + 0.03 * (1 - j); h.rot = -6 * (1 - j); h.sy = 1 + 0.08 * (1 - j);
    }
    appleAt($, T);
    leaves($, T);
    const a = $.apple.point(0.5, 0.5), n = h.point(0.5, 0.5);
    cam.focus = 0.5;
    cam.k = 1.7 + 0.15 * EASE.inOutSine(M.at(t, 0, BAR));
    cam.x = lerp(-0.36, -0.24, EASE.inOutSine(M.at(t, 0, BAR)));
    cam.y = lerp(-0.02, -0.1, EASE.inOutSine(M.at(T, FALL, LAND)));
    cam.shake = 0.012 * M.pulse(T, LAND, 0.01, 0.3);
    inside(cam);
    keep(cam, [a, n]);
  }

  // ---------------------------------------------------------------- shot 2, close: a sniff, then he pushes
  function close($, cam, t, T) {
    const h = $.hog, x0 = -0.3;
    appleAt($, T);
    const a = $.apple, at = a.point(0.02, 0.62);
    h.frame = 'walk'; h.put(...NOSE.walk, at[0], at[1]); const touch = h.x;      // where he stands with his nose on it
    lift(h, 'surprised', x0);
    if (T >= CUT.close + 0.7 * B) {                           // down on four feet, a few steps to the apple
      const k = EASE.inOutSine(M.at(T, CUT.close + 0.7 * B, 0.55 * B));
      walk(h, T, lerp(x0, touch - 0.004, k));
    }
    if (T >= SNIFF) h.rot = 3 * Math.sin(TAU * 7 * (T - SNIFF)) * (1 - M.at(T, SNIFF, 0.5));    // sniff sniff
    if (T >= SHOVE - 0.15) {                                  // nose to the apple, all his weight behind it
      h.frame = 'push'; h.put(...NOSE.push, at[0], at[1]); h.y = GROUND;
      h.sx = 1 - 0.04 * Math.abs(Math.sin(TAU * 1.6 * (T - SHOVE)));
      h.rot = -2 + 1.5 * Math.sin(T * 31) * M.at(T, SHOVE, 0.3);
    }
    leaves($, T);
    const n = h.point(0.6, 0.5);
    cam.focus = 0.5; cam.k = 3.25;                            // the camera walks with him
    cam.x = n[0] + 0.04; cam.y = n[1] + 0.02;
    inside(cam);
    keep(cam, [h.point(0, 0), $.apple.point(1, 0)]);
  }

  // ---------------------------------------------------------------- shot 3, wide: pushing, the gust, rolling after it
  function push($, cam, t, T) {
    const h = $.hog, a = $.apple;
    appleAt($, T);
    if (T < GUST + 0.15) {                                    // he keeps his nose on it, a shove on every beat
      h.frame = 'push'; h.visible = true;
      h.put(...NOSE.push, a.point(0.02, 0.62)[0], a.point(0.02, 0.62)[1]);
      h.y = GROUND; h.rot = -2 + 2 * Math.sin(TAU * (T - SHOVE) / B);
    } else if (T < GUST + 0.15 + 0.6 * B) {                   // the apple runs away from him: up he sits
      const j = M.spring(T - GUST - 0.15, 0.4, 4);
      lift(h, 'surprised', XB - 0.03 * (1 - j)); h.rot = 5 * (1 - j);
    } else {                                                  // then curls up and rolls after it
      lift(h, 'ball', ballX(T), GROUND + HOG * 0.45);
      h.rot = roll(XB, h.x) * 0.55;
    }
    // the gust: a swirl of wind across the frame, leaves taken with it
    const w = $.windA, g = M.at(T, GUST - 0.35, 1.3);
    w.visible = g > 0 && g < 1; w.x = lerp(-1.1, 1.1, g); w.y = 0.0 + 0.03 * Math.sin(TAU * g); w.opacity = Math.sin(Math.PI * g);
    w.sx = 1 + 0.3 * Math.sin(TAU * 2 * g);
    leaves($, T, M.at(T, GUST - 0.3, 0.8));
    cam.focus = 0.5;
    cam.k = 1.35; cam.y = -0.07;
    cam.x = lerp(-0.28, 0.02, EASE.inOutSine(M.at(t, 0, CUT.splash - CUT.push)));
    cam.shake = 0.004 * M.pulse(T, GUST, 0.2, 0.6);
    inside(cam);
    keep(cam, [h.point(0, 0), a.point(1, 1)]);
  }

  // ---------------------------------------------------------------- shot 4, medium: splash, and he stops at the edge
  function splash($, cam, t, T) {
    const h = $.hog;
    appleAt($, T);
    if (T < STOPS) {                                           // still rolling, slowing to the shore
      lift(h, 'ball', ballX(T), GROUND + HOG * 0.45);
      h.rot = roll(XB, h.x) * 0.55;
    } else {                                                   // pops open on the brink, sitting, staring at it
      const j = M.spring(T - STOPS, 0.35, 4);
      lift(h, 'surprised', EDGE - 0.06); h.sy = 1 + 0.1 * (1 - j); h.rot = -4 * (1 - j);
      h.y = GROUND + 0.004 * Math.sin(TAU * (T - STOPS) / B);
    }
    const s = $.splash, k = M.at(T, SPLASH, 0.55);
    s.visible = k > 0 && k < 1; s.x = WATER[0] - 0.02; s.y = WATER[1] - 0.01;
    s.sy = 0.3 + 1.0 * EASE.outCubic(k); s.sx = 0.7 + 0.5 * EASE.outCubic(k); s.opacity = 1 - EASE.inQuad(k);
    leaves($, T);
    cam.focus = 0.5;
    cam.k = 2.15 - 0.1 * EASE.inOutSine(M.at(t, 0, CUT.back - CUT.splash));
    cam.x = 0.3; cam.y = -0.17;
    cam.shake = 0.01 * M.pulse(T, SPLASH, 0.01, 0.3);
    inside(cam);
    keep(cam, [h.point(0, 0), $.apple.point(1, 0)]);
  }

  // ---------------------------------------------------------------- shot 5, close: the wind turns; the apple comes back
  function back($, cam, t, T) {
    const h = $.hog, a = $.apple, hx = EDGE - 0.06;
    lift(h, 'surprised', hx);
    const w = $.windA, g = M.at(T, GUST2 - 0.2, 1.1);
    w.visible = g > 0 && g < 1; w.flip = true; w.x = lerp(0.95, 0.15, g); w.y = -0.02; w.opacity = Math.sin(Math.PI * g);
    // the apple sails back across the water, rolls up the bank and stops against him
    const k = M.at(T, GUST2, ASHORE - GUST2), sx = WATER[0] - 0.02;
    a.x = lerp(sx, hx + 0.085, EASE.inOutSine(k)); a.y = lerp(WATER[1] - 0.012, GROUND + 0.4 * APPLE, EASE.inQuad(M.at(k, 0.6, 0.4)));
    a.rot = 230 + roll(X1, sx) + roll(sx, a.x);
    if (T >= CURL) {                                           // he curls up; the apple rolls on top of him and sticks
      const c = M.at(T, CURL, 0.25 * B);
      lift(h, 'ball', hx, GROUND + HOG * 0.45); h.sy = 1 - 0.1 * M.pulse(T, CURL, 0.02, 0.3);
      const top = h.point(0.55, 0.06), m = EASE.outBack(M.at(T, CURL + 0.1, 0.45));
      a.x = lerp(hx + 0.085, top[0], m); a.y = lerp(GROUND + 0.4 * APPLE, top[1] + 0.3 * APPLE, m) + 0.04 * Math.sin(Math.PI * m);
      a.rot = 230 + roll(X1, sx) + roll(sx, hx + 0.085) + 40 * m;
      h.rot = -6 * c;
    }
    if (T >= UP) {                                             // and opens up with it on his back, pleased with himself
      const j = M.spring(T - UP, 0.4, 3.5);
      lift(h, 'proud', hx); h.sy = 1 + 0.08 * (1 - j);
      const top = h.point(...BACK); a.x = top[0]; a.y = top[1] + 0.3 * APPLE; a.rot = 270;
    }
    leaves($, T, -0.5 * M.at(T, GUST2 - 0.2, 0.9));
    cam.focus = 0.5;
    cam.k = 2.8 + 0.25 * EASE.inSine(M.at(t, 0, CUT.end - CUT.back));
    const mid = [(hx + a.x) / 2, GROUND + 0.05];
    cam.x = lerp(0.2, mid[0] + 0.02, EASE.inOutSine(M.at(T, GUST2, ASHORE - GUST2))); cam.y = mid[1];
    inside(cam);
    keep(cam, [h.point(0, 0), h.point(1, 1), a.point(0.5, 0)]);
  }

  // ---------------------------------------------------------------- shot 6, wide: home with the apple; the title
  function end($, cam, t, T) {
    const h = $.hog, a = $.apple, hx = EDGE - 0.06;
    const x = lerp(hx, -0.62, M.at(T, CUT.end + 0.5 * B, CUT.out - CUT.end));
    const step = Math.abs(Math.sin(Math.PI * T / (B / 2)));
    lift(h, 'proud', x); h.y = GROUND + 0.007 * step; h.rot = -2.5 * Math.sin(Math.PI * T / (B / 2));
    const top = h.point(...BACK); a.x = top[0]; a.y = top[1] + 0.3 * APPLE + 0.004 * step; a.rot = 270 + 4 * Math.sin(Math.PI * T / B);
    leaves($, T);
    for (const [p, from] of [[$.title, TITLE], [$.kit, TITLE + B]]) {
      p.visible = T >= from; p.reveal = M.at(T, from, B);
      p.y = orient(cam, { wide: p.y, tall: p.y - 0.02 }); p.x = orient(cam, { wide: p.x, tall: 0 });
    }
    cam.focus = 0.5;
    cam.k = lerp(1.6, 1.08, EASE.inOutSine(M.at(t, 0, CUT.out - CUT.end)));
    cam.x = lerp(0.05, -0.08, EASE.inOutSine(M.at(t, 0, CUT.out - CUT.end))); cam.y = lerp(-0.1, -0.02, M.at(t, 0, CUT.out - CUT.end));
    inside(cam);
    keep(cam, [h.point(0, 0), h.point(1, 1), a.point(0.5, 0)]);
  }

  // ---------------------------------------------------------------- sound: guitar, glockenspiel, strings, page turns
  function sound(S) {
    const { hz } = S;
    S.room({ decay: 1.4, tone: 4200 });
    S.limit({ ceiling: -2 });
    const hit = (o) => ({ env: [[0, 0], [0.002, 1], [o.dur, 0]], ...o });
    // the wood: a soft breeze and a bird far off
    S.noise({ at: 0, dur: CUT.out, color: 'pink', seed: 3, gain: -40, filter: [{ type: 'highpass', f: 400 }, { type: 'lowpass', f: 2600 }],
      env: [[0, 0], [0.4, 1], [CUT.out - 0.6, 1], [CUT.out, 0]] });
    const chirp = (at, g = -30) => [0, 0.09, 0.2].forEach((d, i) => S.tone({ at: at + d, dur: 0.07, f: [[0, 3800 + 300 * i], [0.07, 4600 + 200 * i]],
      gain: g, pan: 0.6, space: 0.5, env: [[0, 0], [0.01, 1], [0.07, 0]] }));
    chirp(0.6); chirp(7.2, -32); chirp(13.3);

    // guitar: G major pentatonic arpeggios, a chord a bar (G Em C D | G Em C-D G)
    const guitar = (at, n, g = -15) => S.pluck({ at, f: hz(n), dur: 1.4, bright: 0.45, gain: g, pan: -0.2, space: 0.3 });
    const CH = { G: ['G2', 'D3', 'G3', 'B3', 'D4', 'B3'], Em: ['E2', 'B2', 'E3', 'G3', 'B3', 'G3'], C: ['C3', 'G3', 'C4', 'E4', 'G4', 'E4'],
      D: ['D3', 'A3', 'D4', 'F#4', 'A4', 'F#4'] };
    const PROG = ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'G'];
    PROG.forEach((c, k) => {
      const b0 = k * BAR;
      if (b0 >= CUT.out - 0.1) return;
      if (b0 >= CUT.splash - 0.01 && b0 < CUT.back) return;                         // the guitar holds its breath at the splash
      CH[c].forEach((n, i) => { const at = b0 + i * B / 2; if (at < CUT.out - 0.15) guitar(at, n, i === 0 ? -13 : -16); });
    });
    // strings: a soft pad under it all, swelling into the ending
    const pad = (at, dur, notes, g = -27) => notes.forEach((n, i) => S.tone({ at, dur, f: hz(n) * (1 + 0.002 * i), wave: 'sawtooth', gain: g,
      env: [[0, 0], [dur * 0.4, 1], [dur * 0.8, 0.8], [dur, 0]], filter: { type: 'lowpass', f: 1400 }, space: 0.5, pan: i % 2 ? 0.3 : -0.3 }));
    pad(0, 2 * BAR, ['G3', 'B3', 'D4']);
    pad(2 * BAR, 1.5 * BAR, ['C4', 'E4', 'G4'], -29);
    pad(CUT.back, BAR, ['D4', 'F#4', 'A4'], -29);
    pad(CUT.end, CUT.out - CUT.end, ['G3', 'B3', 'D4', 'G4'], -29);
    // glockenspiel: bright little bells on the big moments
    const glock = (at, n, g = -18) => [[1, 0], [2.76, -14], [5.4, -22]].forEach(([m, d]) => S.tone({ at, dur: 1.1, f: hz(n) * m, gain: g + d,
      env: [[0, 0], [0.003, 1], [1.1, 0]], space: 0.4, pan: 0.25 }));

    // the hedgehog's little feet: a tick on every step he walks
    const step = (at, g = -32) => S.noise(hit({ at, dur: 0.03, seed: 5 + Math.round(at * 10), gain: g, filter: { type: 'bandpass', f: 2800, q: 2 }, pan: -0.1 }));
    for (let T = 0; T < LAND; T += B / 2) step(T);
    for (let T = CUT.end + 0.5 * B; T < CUT.out - 0.3; T += B / 2) step(T, -33);
    // the apple: a whistle as it falls, a thump, two bounces; a sniff; a creak of effort on each shove
    S.tone({ at: FALL, dur: LAND - FALL, f: [[0, 1400], [LAND - FALL, 500]], wave: 'sine', gain: -30, env: [[0, 0], [0.1, 1], [LAND - FALL, 0.6]] });
    S.tone(hit({ at: LAND, dur: 0.22, f: [[0, 150], [0.22, 70]], gain: -9 }));
    S.noise(hit({ at: LAND, dur: 0.07, seed: 11, gain: -18, filter: { type: 'lowpass', f: 900 } }));
    S.tone(hit({ at: LAND + 0.42, dur: 0.12, f: [[0, 190], [0.12, 110]], gain: -18 }));
    S.tone(hit({ at: LAND + 0.64, dur: 0.08, f: [[0, 210], [0.08, 130]], gain: -24 }));
    glock(LAND + 0.08, 'B5', -20);
    [0, 0.13, 0.26].forEach((d) => S.noise(hit({ at: SNIFF + d, dur: 0.08, seed: 13, gain: -26, filter: { type: 'bandpass', f: 3000, q: 3 } })));
    for (let T = SHOVE; T < GUST; T += B) S.noise({ at: T, dur: 0.3, seed: 17, gain: -27, env: [[0, 0], [0.05, 1], [0.3, 0]],
      filter: [{ type: 'bandpass', f: [[0, 300], [0.3, 500]], q: 6 }] });
    // the gusts: a rush of air swept across the stereo field, leaves rattling
    const gust = (at, dur, from, to, g = -16) => {
      S.noise({ at, dur, seed: 19, color: 'pink', gain: g, env: [[0, 0], [dur * 0.4, 1], [dur, 0]], pan: from,
        filter: [{ type: 'bandpass', f: [[0, 500], [dur * 0.4, 1600], [dur, 700]], q: 0.7 }], space: 0.3 });
      S.noise({ at: at + 0.1, dur: dur * 0.8, seed: 23, gain: g - 10, env: [[0, 0], [0.2, 1], [dur * 0.8, 0]], pan: to,
        filter: { type: 'highpass', f: 3500 } });
    };
    gust(GUST - 0.35, 1.4, -0.7, 0.7);
    gust(GUST2 - 0.2, 1.1, 0.7, -0.7, -18);
    // rolling: a soft rumble while the apple runs and the hedgehog rolls
    S.noise({ at: GUST, dur: SPLASH - GUST, seed: 29, color: 'brown', gain: -22, env: [[0, 0], [SPLASH - GUST, 1]], filter: { type: 'lowpass', f: 500 } });
    S.noise({ at: GUST + 0.15 + 0.6 * B, dur: STOPS - (GUST + 0.15 + 0.6 * B), seed: 31, color: 'brown', gain: -24,
      env: [[0, 0], [0.3, 1], [STOPS - (GUST + 0.15 + 0.6 * B), 0]], filter: { type: 'lowpass', f: 400 } });
    // SPLASH: a plop, a burst of water, little drops falling back, a sad slide on the glockenspiel
    S.tone(hit({ at: SPLASH, dur: 0.18, f: [[0, 600], [0.18, 180]], gain: -10 }));
    S.noise(hit({ at: SPLASH, dur: 0.5, seed: 37, gain: -12, filter: [{ type: 'bandpass', f: 1800, q: 0.6 }], space: 0.3 }));
    [0.18, 0.27, 0.33, 0.41, 0.52].forEach((d, i) => S.tone(hit({ at: SPLASH + d, dur: 0.05, f: [[0, 900 + 180 * i], [0.05, 1500 + 200 * i]], gain: -24 })));
    glock(STOPS + 0.05, 'E5', -20); glock(STOPS + 0.05 + B / 2, 'D5', -21); glock(STOPS + 0.05 + B, 'B4', -22);
    // the curl and the stick: a crunch of spines, a squelchy tock as the apple lands on them
    S.noise(hit({ at: CURL, dur: 0.15, seed: 41, gain: -20, filter: { type: 'bandpass', f: 4200, q: 1.5 } }));
    S.tone(hit({ at: CURL + 0.32, dur: 0.1, f: [[0, 520], [0.1, 300]], wave: 'triangle', gain: -14 }));
    // ta-da: he opens up with his prize; the title chimes in on the downbeat
    ['G5', 'B5', 'D6', 'G6'].forEach((n, i) => glock(UP + i * 0.09, n, -19 - i));
    ['D5', 'G5', 'B5'].forEach((n, i) => glock(TITLE + i * B / 2, n, -21));
    S.noise({ at: CUT.end - 0.18, dur: 0.35, seed: 43, gain: -28, env: [[0, 0], [0.1, 1], [0.35, 0]], filter: { type: 'bandpass', f: 2500, q: 0.8 } });
  }

  return {
    title: 'Kirpi',
    size: [1920, 1080],
    fps: 30,
    fonts: style.fonts,
    look: style.look,
    sets: { wood: set },
    shots: [
      { id: 'hook', set: 'wood', from: CUT.hook, to: CUT.close, size: 'medium', move: 'push in', act: hook },
      { id: 'close', set: 'wood', from: CUT.close, to: CUT.push, size: 'close', move: 'track', act: close },
      { id: 'push', set: 'wood', from: CUT.push, to: CUT.splash, size: 'wide', move: 'pan', act: push },
      { id: 'splash', set: 'wood', from: CUT.splash, to: CUT.back, size: 'medium', move: 'pull out', act: splash },
      { id: 'back', set: 'wood', from: CUT.back, to: CUT.end, size: 'close', move: 'push in', act: back },
      { id: 'end', set: 'wood', from: CUT.end, to: CUT.out, size: 'wide', move: 'pull out', act: end },
    ],
    sound,
  };
};
