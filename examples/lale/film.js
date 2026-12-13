// Lale: a 17-second film in the manner of an Ottoman miniature, made with cinezhann. An old palace gardener waters
// his one prized tulip until it opens. While he stands with his eyes shut in delight, a goat tiptoes in and eats it.
// He chases the goat once round the fountain and it leaps the wall; he kneels by the bare stem, a tear falls, and a
// new bud comes up. Every picture is a Nano Banana 3 layer, pose or prop (art/, art/plan.json).
import style from './style.json' with { type: 'json' };   // styles.py show minyatur
import gardenArt from './art/bahce/pieces.json' with { type: 'json' };
import oldArt from './art/gardener-poses/pieces.json' with { type: 'json' };
import goatArt from './art/goat-poses/pieces.json' with { type: 'json' };
import propArt from './art/props/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, TAU, lerp, layers, poses, keep, orient }) => {
  // ---------------------------------------------------------------- time: the style's 4/4 at 72
  const B = 60 / 72;                                // one beat: 0.833 s
  const CUT = { water: 0, sneak: 4 * B, eat: 7 * B, notice: 9 * B, chase: 11 * B, end: 15 * B, out: 20 * B };
  const BLOOM = 2.2 * B;                            // the bud opens
  const BLISS = 3 * B;                              // he clasps his hands, eyes shut
  const BITE = CUT.eat + 0.5 * B;                   // the goat bites the flower off
  const SEES = CUT.notice + 0.4 * B;                // he opens his eyes
  const RUN = CUT.chase;                            // the chase starts with the cut ...
  const LEAP = CUT.chase + 3.1 * B;                 // ... and the goat goes over the wall
  const TEAR = CUT.end + 1.2 * B;                   // a tear leaves his eye ...
  const SOIL = TEAR + 0.75 * B;                     // ... and reaches the ground
  const JOY = SOIL + 1.1 * B;                       // the new bud is up: arms in the air
  const TITLE = JOY + 0.6 * B;

  // ---------------------------------------------------------------- art
  const garden = layers(gardenArt, 'art/bahce/');
  const GROUND = -0.33;                             // the sand in front of the fountain, above the wall
  const FX = 0.33;                                  // where the tulip grows
  const OLD = 0.36, GOAT = 0.147, FLOWER = 0.11;    // heights of each first pose
  const old = poses(oldArt, 'art/gardener-poses/', { water: 'foot', admire: 'foot', notice: 'foot', run: 'foot', kneel: 'foot', joy: 'foot' });
  const goat = poses(goatArt, 'art/goat-poses/', { sneak: 'foot', chew: 'foot', leap: 'foot', trot: 'foot' });
  const flower = poses(propArt, 'art/props/', { bud: 'foot', tulip: 'foot', stem: 'foot' });
  const prop = (name, more) => ({ src: `art/props/${propArt.pieces[name].src}`, ...more });
  // measured on the cut-outs (u, v of each pose's picture)
  const SPOUT = [0.989, 0.608], FINGER = [0.991, 0.255], HAND = [0.991, 0.659], EYE = [0.52, 0.26];
  const MOUTH = { sneak: [0.08, 0.6], chew: [0.11, 0.33] };
  const BLOOMTOP = [0.5, 0.05];                     // the top of the flower head
  const near = { depth: 0.5 };
  const unitO = OLD / oldArt.pieces.water.box[3];
  // where he stands to water: his spout right above the bud
  const WX = FX - 0.004 - (SPOUT[0] - oldArt.pieces.water.foot[0]) * oldArt.pieces.water.box[2] * unitO;
  const kn = oldArt.pieces.kneel;                   // where he kneels: open hands just short of the stem
  const KX = FX - 0.03 - (HAND[0] - kn.foot[0]) * kn.box[2] * unitO;
  // the camera never shows past the edge of the page
  const inside = (cam) => { const lx = 0.889 - 0.889 / cam.k, ly = 0.5 - 0.5 / cam.k;
    cam.x = Math.max(-lx, Math.min(lx, cam.x)); cam.y = Math.max(-ly, Math.min(ly, cam.y)); };

  const set = { pieces: {
    plate: { ...garden.plate, depth: 0.2, z: -6, extend: 'mirror', shadow: false },
    trees: { ...garden.trees, depth: 0.25, z: -5.5 },
    kiosk: { ...garden.kiosk, depth: 0.27, z: -5 },
    beds: { ...garden.beds, depth: 0.35, z: -4 },
    fountain: { ...garden.fountain, depth: 0.5, z: -2 },
    wall: { ...garden.wall, depth: 0.7, z: 4 },
    flower: { frames: flower, at: [FX, GROUND], h: FLOWER, ...near, z: -0.5 },
    sprout: prop('sprout', { at: [FX + 0.04, GROUND], h: 0.05, pivot: [0.53, 0.99], ...near, z: -0.4, visible: false }),
    petal: prop('petal', { at: [0, 0], h: 0.022, pivot: [0.5, 0.5], ...near, z: 1, visible: false }),
    old: { frames: old, at: [WX, GROUND], h: OLD, ...near, z: 0 },
    goat: { frames: goat, at: [0.9, GROUND], h: GOAT, ...near, z: 0.5 },
    drops: prop('drops', { at: [0, 0], h: 0.05, pivot: [0.5, 0], ...near, z: 0.8, visible: false, copies: 2 }),
    tear: prop('drop', { at: [0, 0], h: 0.014, pivot: [0.5, 0.5], ...near, z: 1.2, visible: false }),
    panel: { src: 'art/ink/panel.webp', at: [0.5, 0.3], h: 0.2, pivot: [0.5, 0.5], screen: true, depth: 1, z: 5, visible: false },
    title: { text: 'Lale', font: style.type.font, weight: style.type.weight, fill: style.type.color, at: [0.5, 0.325], h: 0.11,
      align: 'center', by: 'letter', screen: true, depth: 1, z: 6, visible: false },
    kit: { text: 'cinezhann', font: style.type.font, weight: 500, fill: style.colors.accent, at: [0.5, 0.25], h: 0.036,
      align: 'center', by: 'letter', screen: true, depth: 1, z: 6, visible: false },
  } };

  // ---------------------------------------------------------------- who does what, as functions of film time
  // the chase: once round the fountain, counter-clockwise; θ = -90° is the front of it
  const LAP = { cx: 0.0, cy: -0.2, rx: 0.5, ry: 0.15 };
  const lapAt = (th) => { const r = (th * Math.PI) / 180;
    return { x: LAP.cx + LAP.rx * Math.cos(r), y: LAP.cy + LAP.ry * Math.sin(r), right: Math.sin(r) < 0,
      far: (Math.sin(r) + 1) / 2 }; };                   // far: 0 at the front of the fountain, 1 behind it
  const goatTh = (T) => lerp(-48, 268, EASE.inOutSine(M.at(T, RUN, LEAP - RUN)));
  const STOPS = LEAP + 0.3 * B;                       // where he gives up, out of breath
  const oldTh = (T) => lerp(-68, 230, EASE.inOutSine(M.at(T, RUN + 0.2 * B, STOPS - RUN - 0.2 * B)));
  function onLap(p, at, T, period) {                   // place a runner on the lap: further away is higher, smaller, behind
    p.x = at.x; p.y = at.y + 0.012 * Math.abs(Math.sin(Math.PI * T / period));
    p.scale = 1 - 0.22 * at.far; p.flip = !at.right; p.z = at.far > 0.5 ? -3 : p.z;
  }
  function gardener($, T) {
    const o = $.old;
    o.frame = 'water'; o.x = WX; o.y = GROUND;
    o.rot = 1.5 * Math.sin(TAU * T / (4 * B));                                     // the can tips and rocks as he pours
    if (T >= BLISS) {                                                               // hands clasped, eyes shut, swaying with joy
      o.frame = 'admire'; o.x = WX + 0.02; o.rot = 1.2 * Math.sin(TAU * (T - BLISS) / (2 * B));
    }
    if (T >= SEES) {                                                                // eyes open: a goat, eating his tulip
      const k = EASE.outSine(M.at(T, SEES, 0.5 * B));
      o.frame = 'notice'; o.rot = 7 * k; o.x = WX + 0.02 - 0.045 * k; o.y = GROUND + 0.012 * Math.sin(Math.PI * k);   // he staggers back
      o.rot += 1.2 * Math.sin(TAU * 3 * (T - SEES)) * M.at(T, SEES + 0.6 * B, 0.3);  // the pointing finger shakes
    }
    if (T >= RUN) { o.frame = 'run'; o.rot = 0; onLap(o, lapAt(oldTh(T)), T, B / 2); }
    if (T >= STOPS && T < CUT.end) {                                                // at the wall he gives up
      const at = lapAt(oldTh(STOPS));
      o.frame = 'notice'; o.flip = false; o.scale = 1 - 0.22 * at.far; o.z = 0; o.x = at.x; o.y = at.y; o.rot = -3;
    }
    if (T >= CUT.end) {                                                             // on his knees by the stem
      o.frame = 'kneel'; o.flip = false; o.scale = 1; o.z = 0; o.x = KX; o.y = GROUND; o.rot = -1.5 * Math.sin(TAU * (T - CUT.end) / (3 * B));
    }
    if (T >= JOY) { const k = EASE.outSine(M.at(T, JOY, 0.5 * B)); o.frame = 'joy'; o.rot = 0; o.y = GROUND + 0.008 * k; }
  }
  function goatie($, T) {
    const g = $.goat, f = $.flower;
    g.visible = T >= CUT.sneak - 0.5;
    const top = f.point(...BLOOMTOP);
    // the sneak: in from the right on tiptoe, a step every half beat, till its nose is at the flower
    const reach = (g.frame = 'sneak', g.x = 0, g.y = GROUND, g.put(...MOUTH.sneak, top[0] + 0.006, top[1]).x);
    const k = EASE.outSine(M.at(T, CUT.sneak - 0.5, BITE - 0.25 * B - CUT.sneak + 0.5));
    g.x = lerp(0.98, reach, k); g.y = GROUND + 0.005 * Math.abs(Math.sin(Math.PI * T / (B / 2))) * (k < 1 ? 1 : 0);
    if (T >= BITE) {                                                                // chomp: it stands, the flower in its teeth, and chews
      g.frame = 'chew'; g.y = GROUND; g.put(...MOUTH.chew, top[0] - 0.004, top[1]); g.y = GROUND;
      g.sy = 1 + 0.015 * Math.abs(Math.sin(Math.PI * (T - BITE) / (B / 3)));
      g.rot = 3 * Math.sin(Math.PI * (T - BITE) / (B / 3));                     // munch, munch: the head nods
    }
    if (T >= RUN) { g.frame = 'trot'; g.sy = 1; onLap(g, lapAt(goatTh(T)), T, B / 3); }
    if (T >= LEAP) {                                                                // over the wall and away, toward us
      const k2 = M.at(T, LEAP, 0.9 * B), from = lapAt(goatTh(LEAP));
      g.frame = 'leap'; g.flip = false; g.z = 5; g.scale = lerp(1, 1.5, k2);
      g.x = from.x + 0.35 * k2; g.y = from.y + 0.22 * Math.sin(Math.PI * k2) - 0.5 * k2 * k2;
      g.visible = k2 < 1;
    }
    if (T >= CUT.end) g.visible = false;
  }
  function tulip($, T) {
    const f = $.flower;
    f.frame = 'bud'; f.rot = 1.5 * Math.sin(TAU * T / (3 * B));                     // a breath of wind
    if (T >= BLOOM) {                                                               // the bud opens, slowly, no overshoot
      const k = EASE.outSine(M.at(T, BLOOM, 0.8 * B));
      f.frame = 'tulip'; f.sx = lerp(0.7, 1, k); f.sy = lerp(0.96, 1, k);
    }
    if (T >= BITE) { f.frame = 'stem'; f.sx = 1; f.sy = 1; f.rot = 4 * Math.sin(TAU * 2.5 * (T - BITE)) * Math.exp(-2 * (T - BITE)); }
    const p = $.petal, d = T - BITE;                                                // one petal falls, see-sawing
    p.visible = d > 0 && d < 1.6 * B;
    const top = [FX, GROUND + FLOWER * 0.95];
    p.x = top[0] + 0.03 * Math.sin(TAU * 0.9 * d) + 0.01 * d; p.y = Math.max(GROUND + 0.004, top[1] - 0.06 * d);
    p.rot = 40 * Math.sin(TAU * 0.9 * d);
    const s = $.sprout, g = M.at(T, SOIL + 0.15, 0.9 * B);                         // and later a new bud comes up
    s.visible = g > 0; s.sy = EASE.outSine(g); s.sx = lerp(0.6, 1, EASE.outSine(g)); s.rot = 3 * Math.sin(TAU * T / (2 * B));
  }
  function water($, T) {                                                            // the can pours: two strings of drops
    const o = $.old, on = T < BLISS - 0.1;
    $.drops.forEach((d, i) => {
      const u = ((T / 0.45) + i * 0.5) % 1, sp = o.point(...SPOUT);
      d.visible = on && o.frame === 'water'; d.x = sp[0] + 0.004; d.y = sp[1] - 0.008 - 0.05 * u; d.sy = 0.6 + 0.4 * u;
      d.opacity = Math.min(1, u * 5, (1 - u) * 4) * 0.9;
    });
  }
  function tear($, T) {
    const t = $.tear, k = M.at(T, TEAR, SOIL - TEAR), eye = [KX + (EYE[0] - kn.foot[0]) * kn.box[2] * unitO, GROUND + (1 - EYE[1]) * kn.box[3] * unitO];
    t.visible = T >= TEAR && T < SOIL;
    t.x = lerp(eye[0] + 0.01, FX + 0.04, k); t.y = lerp(eye[1], GROUND + 0.004, EASE.inQuad(k));
  }
  function everyone($, T) { gardener($, T); goatie($, T); tulip($, T); water($, T); tear($, T); }

  // ---------------------------------------------------------------- shot 1: the eye slides down the page to him watering
  function watering($, cam, t, T) {
    everyone($, T);
    cam.focus = 0.5;
    cam.k = 1.7;
    cam.x = lerp(0.12, 0.2, EASE.inOutSine(M.at(t, 0, CUT.sneak)));
    cam.y = lerp(0.0, -0.19, EASE.inOutSine(M.at(t, 0, 1.6 * B)));
    inside(cam);
    keep(cam, [$.old.point(0, 0.2), $.flower.point(0.5, 0)]);
  }
  // ---------------------------------------------------------------- shot 2: a goat, on tiptoe, from the right
  function sneak($, cam, t, T) {
    everyone($, T);
    cam.focus = 0.5;
    cam.k = 2.3;
    cam.x = lerp(0.5, 0.4, EASE.inOutSine(M.at(t, 0, CUT.eat - CUT.sneak))); cam.y = -0.2;
    inside(cam);
    keep(cam, [$.goat.point(0, 0.5), $.flower.point(0.5, 0)]);
  }
  // ---------------------------------------------------------------- shot 3, close: chomp
  function eat($, cam, t, T) {
    everyone($, T);
    cam.focus = 0.5;
    cam.k = lerp(3.4, 3.7, M.at(t, 0, CUT.notice - CUT.eat)); cam.x = FX + 0.04; cam.y = GROUND + 0.09;
    inside(cam);
    keep(cam, [$.flower.point(0.5, 0), $.goat.point(0.3, 0.3)]);
  }
  // ---------------------------------------------------------------- shot 4: he opens his eyes
  function notice($, cam, t, T) {
    everyone($, T);
    cam.focus = 0.5;
    cam.k = lerp(2.5, 2.15, EASE.inOutSine(M.at(T, SEES, CUT.chase - SEES)));       // he staggers back and so do we
    cam.x = 0.22; cam.y = -0.16;
    inside(cam);
    keep(cam, [$.old.point(0.3, 0), $.goat.point(0.5, 0.5)]);
  }
  // ---------------------------------------------------------------- shot 5, the whole page: once round the fountain
  function chase($, cam, t, T) {
    everyone($, T);
    cam.focus = 0.5;
    cam.k = 1.25; cam.x = 0.02; cam.y = lerp(-0.12, -0.15, M.at(t, 0, CUT.end - CUT.chase));
    inside(cam);
    keep(cam, [$.old.point(0.5, 0.5), $.goat.point(0.5, 0.5)]);
  }
  // ---------------------------------------------------------------- shot 6: on his knees, a tear, a new bud
  function end($, cam, t, T) {
    everyone($, T);
    const card = M.at(T, TITLE, 0.6 * B);
    $.panel.visible = T >= TITLE; $.panel.opacity = EASE.outSine(card);
    for (const [p, from] of [[$.title, TITLE + 0.2 * B], [$.kit, TITLE + 0.8 * B]]) { p.visible = T >= from; p.reveal = M.at(T, from, 0.8 * B); }
    for (const p of [$.panel, $.title, $.kit]) { p.x = orient(cam, { wide: p.x, tall: 0 }); p.y = orient(cam, { wide: p.y, tall: p.y + 0.06 }); }
    cam.focus = 0.5;
    cam.k = lerp(2.5, 2.1, EASE.inOutSine(M.at(t, 0, CUT.out - CUT.end)));
    cam.x = lerp(0.2, 0.3, EASE.inOutSine(M.at(t, 0, CUT.out - CUT.end)));
    cam.y = lerp(-0.2, -0.12, EASE.inOutSine(M.at(T, JOY - 0.3 * B, 1.5 * B)));   // and the eye rises up the page with him
    inside(cam);
    keep(cam, [$.old.point(0.3, 0.1), $.flower.point(0.5, 0)]);
  }

  // ---------------------------------------------------------------- sound: drone, kanun, ney, kudüm; rast on G
  function sound(S) {
    const { hz } = S;
    S.room({ decay: 2.4, tone: 3800 });
    S.limit({ ceiling: -2 });
    const hit = (o) => ({ env: [[0, 0], [0.002, 1], [o.dur, 0]], ...o });
    // birds and a fountain far off, under it all
    S.noise({ at: 0, dur: CUT.out, color: 'pink', seed: 4, gain: -40, filter: [{ type: 'highpass', f: 1500 }, { type: 'lowpass', f: 5000 }],
      env: [[0, 0], [0.5, 1], [CUT.out - 0.8, 1], [CUT.out, 0]] });
    const bird = (at, g = -33) => [0, 0.11, 0.19].forEach((d, i) => S.tone({ at: at + d, dur: 0.08, f: [[0, 3100 + 400 * i], [0.08, 3900 + 300 * i]],
      gain: g, pan: -0.5, space: 0.6, env: [[0, 0], [0.01, 1], [0.08, 0]] }));
    bird(1.1); bird(6.1, -35); bird(15.2);
    // the drone: G and D, breathing slowly
    [['G2', -24], ['D3', -28], ['G3', -33]].forEach(([n, g], i) => S.tone({ at: 0, dur: CUT.out, f: hz(n), detune: 4 * (i - 1), wave: 'triangle', gain: g,
      env: [[0, 0], [1.5, 1], [CUT.end - 0.2, 1], [CUT.end, 0.75], [CUT.out - 1.4, 1], [CUT.out, 0]], filter: { type: 'lowpass', f: 900 }, space: 0.3 }));
    // the kanun: plucked zither, a bright arpeggio climbing the rast scale
    const kanun = (at, n, g = -17, pan = 0.25) => S.pluck({ at, f: hz(n), dur: 1.6, bright: 0.72, gain: g, pan, space: 0.45 });
    const RAST = ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5'];
    [0, 2, 4, 7, 4, 2, 0, 4].forEach((i, k) => kanun(k * B / 2, RAST[i]));
    [7, 9, 11, 9, 7, 6, 4, 2].forEach((i, k) => kanun(CUT.sneak + k * B / 2, RAST[i], -19));
    // a shimmer up the strings as the bud opens
    for (let i = 0; i < 9; i++) kanun(BLOOM + i * 0.06, RAST[3 + i] || 'D5', -20 - i * 0.5, -0.2 + 0.05 * i);
    // the ney: a breathy flute, a long phrase for the garden, a sad one on his knees, a rising one for the new bud
    const ney = (at, n, dur, g = -17) => {
      const f = hz(n), vib = []; for (let t = 0; t <= dur + 0.01; t += 0.05) vib.push([t, f * (1 + 0.006 * Math.sin(TAU * 5.5 * t) * Math.min(1, t / 0.4))]);
      S.tone({ at, dur, f: vib, wave: 'sine', gain: g, env: [[0, 0], [0.12, 1], [dur - 0.15, 0.85], [dur, 0]], space: 0.6, pan: -0.15 });
      S.tone({ at, dur, f: vib.map(([t, x]) => [t, 2 * x]), wave: 'sine', gain: g - 16, env: [[0, 0], [0.12, 1], [dur, 0]], space: 0.6, pan: -0.15 });
      S.noise({ at, dur, seed: 40 + Math.round(at * 7), gain: g - 13, filter: { type: 'bandpass', f: f * 2, q: 4 },
        env: [[0, 0], [0.08, 1], [dur * 0.5, 0.5], [dur, 0]], space: 0.5, pan: -0.15 });
    };
    ney(0.2, 'D4', 1.1); ney(1.35, 'E4', 0.5); ney(1.9, 'G4', 1.6, -16); ney(BLISS + 0.1, 'A4', 0.9, -18); ney(BLISS + 1.05, 'G4', 1.5, -18);
    ney(CUT.end + 0.2, 'D4', 1.0, -18); ney(CUT.end + 1.25, 'C4', 0.6, -19); ney(TEAR + 0.35, 'A3', 1.2, -19);
    ney(JOY - 0.05, 'D4', 0.4, -17); ney(JOY + 0.35, 'G4', 0.4, -16); ney(JOY + 0.75, 'B4', 0.5, -15); ney(JOY + 1.25, 'D5', 1.8, -15);
    // the kudüm: dum (low) and tek (high); a single stroke on every page turn, a run of them for the chase
    const dum = (at, g = -11) => { S.tone(hit({ at, dur: 0.35, f: [[0, 120], [0.35, 70]], gain: g })); S.noise(hit({ at, dur: 0.06, seed: 51, gain: g - 12, filter: { type: 'lowpass', f: 700 } })); };
    const tek = (at, g = -16) => { S.tone(hit({ at, dur: 0.12, f: [[0, 420], [0.12, 300]], gain: g })); S.noise(hit({ at, dur: 0.05, seed: 53, gain: g - 6, filter: { type: 'bandpass', f: 2500, q: 1.5 } })); };
    [CUT.sneak, CUT.eat, CUT.notice, CUT.chase, CUT.end].forEach((at) => dum(at));
    for (let k = 0; k < 12; k++) { const at = RUN + 0.25 * B + k * B / 4; (k % 4 === 0 ? dum : tek)(at, k % 4 === 0 ? -12 : -18 + (k % 2)); }
    // the goat: tiptoe clicks, the chomp, a pleased bleat, hooves and a leap
    for (let at = CUT.sneak - 0.4; at < BITE - 0.3 * B; at += B / 2) S.noise(hit({ at, dur: 0.025, seed: 61, gain: -27, filter: { type: 'bandpass', f: 4200, q: 3 }, pan: 0.4 }));
    S.noise(hit({ at: BITE, dur: 0.12, seed: 63, gain: -12, filter: { type: 'bandpass', f: 1800, q: 0.9 } }));
    S.noise(hit({ at: BITE + 0.16, dur: 0.09, seed: 64, gain: -16, filter: { type: 'bandpass', f: 1500, q: 0.9 } }));
    for (let i = 0; i < 5; i++) S.noise(hit({ at: BITE + 0.3 + i * B / 3, dur: 0.07, seed: 65 + i, gain: -17, filter: { type: 'bandpass', f: 1100, q: 1 } }));
    ['D4', 'C4', 'B3', 'A3', 'G3'].forEach((n, i) => kanun(BITE + 0.25 + i * B / 4, n, -15, -0.2));   // uh-oh, down the strings
    const bleat = (at, g = -17) => { const f = []; for (let t = 0; t <= 0.7; t += 0.03) f.push([t, 430 * (1 + 0.05 * Math.sin(TAU * 11 * t)) * (1 - 0.15 * t)]);
      S.tone({ at, dur: 0.7, f, wave: 'sawtooth', gain: g, env: [[0, 0], [0.05, 1], [0.55, 0.8], [0.7, 0]], filter: [{ type: 'bandpass', f: 1100, q: 1.2 }], pan: 0.3, space: 0.3 }); };
    bleat(CUT.notice + 0.05); bleat(LEAP + 0.05, -16);
    for (let at = RUN; at < LEAP; at += B / 3) S.noise(hit({ at, dur: 0.03, seed: 71, gain: -24, filter: { type: 'bandpass', f: 3000, q: 2 }, pan: 0.2 }));
    S.noise({ at: LEAP, dur: 0.5, seed: 73, color: 'pink', gain: -18, env: [[0, 0], [0.15, 1], [0.5, 0]], filter: { type: 'bandpass', f: [[0, 600], [0.5, 2400]], q: 1 } });
    // he: a gasp up the ney when he sees it; a thump of slippers as he runs
    ney(SEES, 'G4', 0.25, -15); ney(SEES + 0.25, 'D5', 0.7, -15);
    for (let at = RUN + 0.25 * B; at < LEAP + 0.2 * B; at += B / 2) S.tone(hit({ at, dur: 0.1, f: [[0, 110], [0.1, 70]], gain: -18 }));
    // the water, the petal, the tear, the sprout
    for (let i = 0; i < 22; i++) { const at = 0.1 + i * 0.12 + 0.04 * Math.sin(i * 7.3); if (at < BLISS - 0.1)
      S.tone(hit({ at, dur: 0.05, f: [[0, 900 + 250 * ((i * 37) % 5)], [0.05, 1600 + 250 * ((i * 37) % 5)]], gain: -29, pan: 0.2 })); }
    S.tone({ at: BITE + 0.1, dur: 1.2, f: [[0, 1400], [1.2, 700]], gain: -32, env: [[0, 0], [0.2, 1], [1.2, 0]], space: 0.5 });
    S.tone(hit({ at: SOIL, dur: 0.08, f: [[0, 1300], [0.08, 2400]], gain: -18, space: 0.5 }));
    for (let i = 0; i < 6; i++) kanun(SOIL + 0.2 + i * 0.09, RAST[4 + i], -20, 0.1 * i - 0.2);
    // joy: the kanun rings out, a dum for the title page
    ['G3', 'D4', 'G4', 'B4', 'D5'].forEach((n, i) => kanun(JOY + i * 0.05, n, -17));
    dum(TITLE + 0.2 * B, -12); tek(TITLE + 0.7 * B, -18);
  }

  return {
    title: 'Lale',
    size: [1920, 1080],
    fps: 30,
    fonts: style.fonts,
    look: style.look,
    sets: { garden: set },
    shots: [
      { id: 'water', set: 'garden', from: CUT.water, to: CUT.sneak, size: 'medium', move: 'tilt down', act: watering },
      { id: 'sneak', set: 'garden', from: CUT.sneak, to: CUT.eat, size: 'close', move: 'pan', act: sneak },
      { id: 'eat', set: 'garden', from: CUT.eat, to: CUT.notice, size: 'extreme close', move: 'push in', act: eat },
      { id: 'notice', set: 'garden', from: CUT.notice, to: CUT.chase, size: 'medium', move: 'pull out', act: notice },
      { id: 'chase', set: 'garden', from: CUT.chase, to: CUT.end, size: 'wide', move: 'tilt', act: chase },
      { id: 'end', set: 'garden', from: CUT.end, to: CUT.out, size: 'close', move: 'pull out', act: end },
    ],
    sound,
  };
};
