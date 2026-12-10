// Simit: a 21-second cut-paper film made with cinezhann. On a morning Bosphorus ferry a gull steals a passenger's
// simit. Every picture is a Nano Banana 3 layer or pose (art/); this file is the whole film: the sets, six shots
// and what each piece does in them, written as functions of time.
import deckArt from './art/deck/pieces.json' with { type: 'json' };
import wideArt from './art/wide/pieces.json' with { type: 'json' };
import gullArt from './art/gull/pieces.json' with { type: 'json' };
import propArt from './art/props/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, TAU, lerp, layers, poses, planeHeight, RIG }) => {
  // ---------------------------------------------------------------- time
  const BAR = 2.1;                                  // one bar of the 9/8 the film is cut to (63 frames; a quaver is 7)
  const CUT = { hook: 0, wide: BAR, creep: 3 * BAR, snatch: 5 * BAR, after: 6 * BAR, reveal: 7 * BAR, end: 10 * BAR };
  const F = (frames) => frames / 30;                // cues are written in frames of the 30 fps film
  const twos = (t) => M.hold(t, 15);                // characters are drawn on twos; cameras, sea and smoke run on ones
  const rnd = (i, salt) => M.stagger(i, 2, 1, 'random', salt);     // a repeatable 0..1 for item i

  // ---------------------------------------------------------------- art
  const deck = layers(deckArt, 'art/deck/'), wide = layers(wideArt, 'art/wide/');
  const prop = (name, more) => ({ src: `art/props/${propArt.pieces[name].src}`, ...more });
  const lower = (L, dy) => ({ ...L, box: [L.box[0], L.box[1] + dy, L.box[2], L.box[3]] });   // a layer, moved down in its picture
  const spot = (art, name, u, v) => {               // where a point of a layer's picture is in the frame
    const [x, y, w, h] = art.pieces[name].box, [W, H] = art.canvas;
    return [(x + u * w - W / 2) / H, (H / 2 - y - v * h) / H];
  };
  const flat = { shadow: false };

  // the gull: three standing poses on their feet, five flying ones around the wing root
  const GULL = 0.46;                                // the standing gull, in frame heights (twice the tea glass)
  const PX = GULL / gullArt.pieces.stand.box[3];    // frame units per pixel of the pose sheets
  const FLY = 1.35;                                 // the flying sheet drew the same bird smaller
  const ROOT = { land: [0.583, 0.495], up: [0.583, 0.737], mid: [0.583, 0.52], down: [0.603, 0.253], glide: [0.583, 0.5] };
  const BEAK = { stand: [0.955, 0.124], look: [0.855, 0.186], grab: [0.924, 0.762], land: [0.985, 0.55], up: [0.96, 0.815],
    mid: [0.895, 0.72], down: [0.975, 0.19], glide: [0.835, 0.655] };
  const FLAP = ['up', 'mid', 'down', 'mid'];
  const flying = (scale) => Object.fromEntries(Object.entries(ROOT).map(([n, pivot]) => [n, { pivot, scale }]));
  const gullFrames = poses(gullArt, 'art/gull/', { stand: 'foot', look: 'foot', grab: 'foot', ...flying(FLY) });
  const birdFrames = poses(gullArt, 'art/gull/', { up: ROOT.up, mid: ROOT.mid, down: ROOT.down, glide: ROOT.glide });
  const land = gullArt.pieces.land;                 // from the wing root of the landing pose down to its feet
  const LAND_FEET = [(land.foot[0] - ROOT.land[0]) * land.box[2] * PX * FLY, -(land.foot[1] - ROOT.land[1]) * land.box[3] * PX * FLY];

  // the hand: arm.webp is hand.webp with the sleeve drawn out, so the arm always comes from outside the frame
  const ONHAND = propArt.pieces.hand.box[2] / propArt.pieces.arm.box[2];
  const onHand = (u, v) => [u * ONHAND, v];         // a point measured on the hand's picture
  const GRASP = onHand(0.08, 0.78);                 // between finger and thumb
  const PALM = onHand(0.13, 0.6);                   // what closes on the tea glass

  // ---------------------------------------------------------------- the deck
  const RAIL = -0.17;                               // where feet stand on the handrail
  const RIM = [0.13, 0.5];                          // the point of the simit's picture a beak takes it by
  const WAIST = [0.5, 0.45];                        // the point of the glass a hand takes it by
  const seeds = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`seed${n}`, prop(`seed${n}`, { at: [0, 0], h: 0.017, depth: 0.82, copies: 3, visible: false })]));
  const deckSet = { pieces: {
    sky: { ...deck.sky, depth: 0, extend: 'clamp', ...flat },
    hills: { ...deck.hills, depth: 0.1, extend: 'mirror' },
    shore: { ...deck.shore, depth: 0.14 },
    sea1: { ...deck.sea1, depth: 0.22, extend: 'mirror' },
    sea2: { ...deck.sea2, depth: 0.3, extend: 'mirror' },
    sea3: { ...deck.sea3, depth: 0.38, extend: 'mirror' },
    sea4: { ...deck.sea4, depth: 0.46, extend: 'mirror' },
    sea5: { ...deck.sea5, depth: 0.54, extend: 'mirror' },
    side: { ...deck.side, depth: 0.8, extend: 'mirror' },
    handrail: { ...deck.handrail, depth: 0.82, extend: 'mirror' },
    paper: { ...deck.paper, depth: 0.82, pivot: [0.5, 0.6], grid: [16, 4] },
    gull: { frames: gullFrames, at: [-0.6, RAIL], h: GULL, depth: 0.82 },
    saucer: { ...deck.saucer, depth: 0.82, pivot: [0.45, 0.75] },
    glass: { ...deck.glass, depth: 0.82, pivot: [0.5, 0.97] },
    steamA: prop('steam1', { at: [0, 0], h: 0.17, pivot: [0.5, 1], depth: 0.82, grid: [2, 16], ...flat }),
    steamB: prop('steam2', { at: [0, 0], h: 0.13, pivot: [0.5, 1], depth: 0.82, grid: [2, 16], ...flat }),
    simit: { ...deck.simit, depth: 0.82, pivot: RIM },
    ...seeds,
    hand: prop('arm', { at: [1.6, 0.1], h: 0.22, pivot: onHand(1, 0.5), depth: 0.82, visible: false }),
  } };
  const SEA = ['sea1', 'sea2', 'sea3', 'sea4', 'sea5'];

  // What never stops on the deck: the sea slides and the tea steams. T is film time, so it runs on through the
  // cuts. Called last in every shot, because the steam goes where the glass has gone.
  function deckLife($, T) {
    $.sky.sy = 1.3;                                  // room above the picture for the shots that look up
    SEA.forEach((n, i) => {
      const s = $[n], near = i / 4;
      s.x += (0.012 + 0.02 * near) * Math.sin((TAU * T) / (5.2 - 1.6 * near) + i * 1.7);
      s.y += (0.003 + 0.004 * near) * Math.sin((TAU * T) / (2.9 - 0.8 * near) + i * 2.3);
      s.scroll = (i % 2 ? -1 : 1) * (0.003 + 0.005 * near) * T;
    });
    const [gx, gy] = $.glass.point(0.5, 0.04);
    [$.steamA, $.steamB].forEach((s, i) => {
      const u = (T / 2.6 + i * 0.5) % 1;
      s.visible = $.glass.visible;
      s.x = gx + (i ? 0.016 : -0.014) + 0.008 * Math.sin(TAU * (u + i * 0.3));
      s.y = gy + 0.003 + 0.1 * u;
      s.opacity = 0.62 * Math.sin(Math.PI * u) ** 0.8;
      s.scale = 0.55 + 0.5 * u;
      s.wave = { amp: 0.007, len: 0.11, phase: T * 0.7 + i * 0.4, pin: 1 };
    });
  }
  // the glass rings on its saucer `tau` seconds after something hits the rail
  function rattle($, tau, amount = 1) {
    if (tau <= 0) return;
    const ring = amount * Math.exp(-tau * 3.2);
    $.glass.rot += 5 * ring * Math.sin(TAU * 6.5 * tau);
    if (tau < 0.12) $.glass.y += 0.012 * amount * Math.sin((Math.PI * tau) / 0.12);
    $.saucer.rot -= 1.3 * ring * Math.sin(TAU * 9 * tau);
  }
  // the gull holds the simit: its rim sits in the beak and the ring swings under it
  function carry($, bird, simit, pose, tau, hang = -72) {
    const [bx, by] = bird.point(...BEAK[pose]);
    simit.rot = hang * M.spring(tau, 0.32, 2.2) + 7 * Math.sin(TAU * 2.4 * tau) * Math.exp(-tau * 0.6);
    simit.z = 2;                                     // in front of the bird and of the hand that wants it back
    simit.put(...RIM, bx, by);
  }

  // ---------------------------------------------------------------- shot 1, the hook: it lands
  const HOOK = { touch: F(22), feet: [-0.6, RAIL], spot: F(32), look: F(50) };
  function hook($, cam, t, T) {
    const g = $.gull, h = twos(t), { touch, feet } = HOOK;
    if (h < touch) {                                 // the dive began before the film did: it is already moving in frame 1
      const k = EASE.outQuad(M.at(h, 0, touch));
      [g.x, g.y] = M.arc(k, -0.92, 0.27, feet[0] - LAND_FEET[0], feet[1] - LAND_FEET[1], -0.2);
      g.frame = h < F(14) ? M.cycle(h, F(8), FLAP) : 'land';
      g.rot = lerp(17, 3, k);
      g.lift = 1 + 6 * (1 - k); g.shadow = 0.35 + 0.65 * k;
    } else {
      const s = M.spring(h - touch, 0.42, 3.4);     // squashes on the rail and springs back
      [g.x, g.y] = feet;
      g.sy = lerp(0.8, 1, s); g.sx = lerp(1.16, 1, s);
      const lean = M.anticipate(M.at(h, HOOK.spot, 0.3), 0.35, 0.4);          // it has seen the simit: a wind-up, then all of it points
      g.rot = -9 * lean; g.x += 0.02 * lean; g.sx *= 1 + 0.05 * Math.max(0, lean);
      if (h >= HOOK.look) {                          // and checks who is watching
        const d = h - HOOK.look;
        g.frame = 'look';
        g.rot = 5 * Math.exp(-d * 9) * Math.cos(d * 24) - 4 * EASE.outBack(M.at(h, HOOK.look + F(8), 0.12));
        g.sy = 1 - 0.07 * Math.exp(-d * 12); g.sx = 1; g.x = feet[0] + 0.02;
      }
    }
    rattle($, t - touch, 1);
    const settle = EASE.outCubic(M.at(t, 0, 1));
    cam.focus = 0.82; cam.aperture = 0.2;
    cam.k = lerp(1.36, 1.46, settle);
    cam.x = lerp(-0.57, -0.47, settle) + 0.235 * EASE.inOutCubic(M.at(t, HOOK.spot + 0.07, 0.5));   // the pan finds what it has seen
    cam.y = lerp(0.085, 0.02, EASE.outCubic(M.at(t, 0, 0.8))) - 0.014 * M.pulse(t, touch, 0.04, 0.3);
    cam.shake = 0.4 + 3 * M.pulse(t, touch, 0.03, 0.35);
    deckLife($, T);
  }

  // ---------------------------------------------------------------- shot 3: it sidles up to the simit, a hand arrives
  //       starts on frame  from    to     how high it hops
  const STEPS = [[8, -0.6, -0.505, 1], [18, -0.505, -0.41, 1], [28, -0.41, -0.33, 1], [58, -0.33, -0.24, 0.5], [68, -0.24, -0.165, 0.5]];
  const CREEP = { step: F(8), bump: F(36), stare: [F(38), F(54)], lean: F(80), hand: F(74), meet: F(98), feet: -0.165 };
  const HOVER = { at: [0.385, -0.03], rot: 4 };     // where the hand stops: over the simit, not yet on it
  function creep($, cam, t, T) {
    const g = $.gull, h = twos(t);
    let x = STEPS[0][1], hop = 0, landed = -1;
    for (const [at, a, b, high] of STEPS) {
      const k = M.at(h, F(at), CREEP.step);
      if (k > 0) { x = lerp(a, b, EASE.inOutSine(k)); hop = high * Math.sin(Math.PI * k); landed = F(at) + CREEP.step; }
    }
    g.x = x; g.y = RAIL + 0.022 * hop; g.rot = -5 * hop;
    g.sy = 1 - 0.06 * M.pulse(h, landed, 0.02, 0.2);                           // every step lands
    if (h >= CREEP.stare[0] && h < CREEP.stare[1]) {                           // it stepped on the saucer, and freezes
      g.frame = 'look'; g.rot = 0;
      g.sy = 0.95 + 0.05 * M.at(h, CREEP.stare[0], 0.3);
    }
    rattle($, t - CREEP.bump, 1.3);
    const met = M.pulse(h, CREEP.meet, 0.07, 0.5);  // the moment each sees the other
    if (h >= CREEP.lean) {                           // the neck goes out toward the simit
      g.frame = 'grab';
      g.x = CREEP.feet - 0.03 * (1 - EASE.outCubic(M.at(h, CREEP.lean, 0.4))) - 0.02 * met;
      g.rot = 3 * met;
    }
    const hand = $.hand, reach = EASE.outCubic(M.at(h, CREEP.hand, F(24)));
    hand.visible = t >= CREEP.hand;
    hand.rot = lerp(9, HOVER.rot, reach) + 0.8 * Math.sin(TAU * h * 0.9) * (1 - M.at(h, CREEP.meet, 0.1)) - 2 * met;
    hand.put(...GRASP, lerp(1.1, HOVER.at[0], reach) + 0.02 * met, lerp(0.09, HOVER.at[1], reach) + 0.012 * met);
    cam.focus = 0.82; cam.aperture = 0.1;
    cam.k = lerp(1.1, 1.24, EASE.inOutSine(M.at(t, 0, 4.2)));
    cam.x = lerp(-0.2, 0.01, EASE.inOutSine(M.at(t, 0.2, 2.8)));
    cam.y = -0.01;
    cam.shake = 0.4 + 2 * M.pulse(t, CREEP.bump, 0.03, 0.3);
    deckLife($, T);
  }

  // ---------------------------------------------------------------- shot 4, the turn: both go for it, the gull is faster
  const SNATCH = { go: F(22), take: F(24), slap: F(26), up: F(28), swipe: F(32), drop: F(40), feet: CREEP.feet };
  const FLIGHT = [[-0.13, 0.05], [-0.18, 0.2], [-0.1, 0.33], [0.12, 0.42], [0.5, 0.5], [1.1, 0.6]];
  const SEEDS = Object.keys(seeds);
  // the seeds jump when the hand comes down: each one flies its own arc, bounces once on the rail and lies still
  function scatter($, tau) {
    if (tau <= 0) return;
    SEEDS.flatMap((n) => $[n]).forEach((s, i) => {
      const vx = lerp(-0.5, 0.7, rnd(i, 1)), vy = lerp(0.45, 1.2, rnd(i, 2)), G = 3.2, floor = RAIL + lerp(-0.035, 0.03, rnd(i, 3));
      const x0 = 0.2 + lerp(-0.08, 0.08, rnd(i, 4)), y0 = -0.11, air = (vy + Math.sqrt(vy * vy + 2 * G * (y0 - floor))) / G;
      const up = 0.3 * (G * air - vy), hopT = (2 * up) / G, d = tau - air;
      s.visible = true;
      s.rot = 720 * (rnd(i, 5) - 0.5) * Math.min(tau, air + hopT);
      if (d < 0) { s.x = x0 + vx * tau; s.y = y0 + vy * tau - 0.5 * G * tau * tau; }
      else { const b = Math.min(d, hopT); s.x = x0 + vx * air + 0.35 * vx * b; s.y = floor + up * b - 0.5 * G * b * b; }
    });
  }
  // where the hand ends up: flat on the empty paper
  const slapped = (hand, paper) => {
    paper.rot = 2.5; paper.x += 0.012;
    hand.rot = 9; hand.put(...GRASP, 0.25, -0.105);
  };
  function snatch($, cam, t, T) {
    const g = $.gull, h = twos(t), hand = $.hand, { go, take, slap, up } = SNATCH;
    hand.visible = true;
    if (h < up) {                                    // nobody moves, then both do
      const dart = M.at(h, go, F(2)), pull = EASE.outCubic(M.at(h, take, F(4)));
      g.frame = 'grab';
      g.x = SNATCH.feet + 0.012 * M.at(h, 0, go) + 0.04 * dart - 0.07 * pull;   // inches in, darts, and hauls it back
      g.rot = -4 * dart + 13 * pull;
      g.sy = 1 - 0.08 * M.at(h, slap, F(2));         // and gathers itself to jump
      if (h >= take) carry($, g, $.simit, 'grab', h - take);
    } else {                                         // straight up out of reach, then away over the hand
      const k = M.at(h, up, F(34)), p = M.along(FLIGHT, 0.45 * k + 0.55 * EASE.inQuad(k));
      g.frame = h < up + F(2) ? 'up' : M.cycle(h - up - F(2), F(8), ['down', 'mid', 'up', 'mid']);
      g.x = p.x; g.y = p.y; g.rot = lerp(40, 8, EASE.outCubic(k));
      g.lift = 1 + 5 * k; g.z = 1;
      carry($, g, $.simit, g.frame, h - take);
    }
    scatter($, t - slap);
    rattle($, t - slap, 2.2);
    const wash = M.pulse(t, up, 0.1, 1.1);          // the wash of the wings lifts the paper
    $.paper.wave = { amp: 0.011 * wash, len: 0.3, phase: t * 3.2, pin: 1 };
    // the hand: the fingers lift a little, the strike, too late; a swipe after the bird, and it falls back
    const wind = M.at(h, F(12), F(8)), strike = EASE.inCubic(M.at(h, go, slap - go));
    hand.rot = lerp(HOVER.rot - 3 * wind, 9, strike);
    hand.put(...GRASP, lerp(HOVER.at[0] - 0.012 * M.at(h, 0, go), 0.25, strike), lerp(HOVER.at[1] + 0.018 * wind, -0.105, strike));
    if (h >= slap) {
      slapped(hand, $.paper);
      const swipe = EASE.outCubic(M.at(h, SNATCH.swipe, F(6))), fall = EASE.inQuad(M.at(h, SNATCH.drop, F(8)));
      hand.rot -= 24 * (swipe - fall);
      hand.sy = 1 - 0.1 * M.pulse(h, slap, 0.02, 0.25) - 0.08 * M.pulse(h, SNATCH.drop + F(8), 0.02, 0.2);
    }
    const tight = EASE.inOutSine(M.at(t, 0, go)), out = EASE.inOutCubic(M.at(t, up - 0.05, 0.75));
    cam.focus = 0.82; cam.aperture = 0.14;
    cam.k = lerp(2.0, 2.25, tight) - 1.0 * out + 0.08 * M.pulse(t, go, 0.06, 0.2);   // creeps in on the stand-off, then lets the bird go
    cam.x = lerp(0.19, 0.17, tight) + 0.05 * out; cam.y = lerp(-0.07, -0.075, tight) + 0.275 * out;
    cam.shake = 0.5 + 3 * M.pulse(t, take, 0.03, 0.3) + 4 * M.pulse(t, slap, 0.03, 0.4);
    deckLife($, T);
  }

  // ---------------------------------------------------------------- shot 5: what is left is the tea
  const TEA = { drum: F(4), slide: F(12), grip: F(26), lift: F(30), gone: F(58), rot: 16, off: [0.03, 0.005] };
  const TEA_AT = (() => { const [x, y] = spot(deckArt, 'glass', ...WAIST); return [x + TEA.off[0], y + TEA.off[1]]; })();
  function after($, cam, t, T) {
    const since = T - CUT.snatch, h = twos(t), hand = $.hand, glass = $.glass;
    $.gull.visible = false; $.simit.visible = false;
    scatter($, since - SNATCH.slap);
    hand.visible = true;
    slapped(hand, $.paper);
    const [px, py] = hand.point(...PALM);
    const go = EASE.inOutCubic(M.at(h, TEA.slide, TEA.grip - TEA.slide)), up = EASE.inQuad(M.at(h, TEA.lift, TEA.gone - TEA.lift));
    if (go <= 0) hand.rot += 3 * M.pulse(h, TEA.drum, F(2), F(6));              // one tap of defeat on the empty paper
    else {                                           // then over to the glass, around it, and away with it
      hand.rot = lerp(9, TEA.rot, go) - 10 * up;
      hand.put(...PALM, lerp(px, TEA_AT[0], go) + 1.25 * up, lerp(py, TEA_AT[1], go) + 0.07 * Math.sin(Math.PI * go) + 0.32 * up);
    }
    if (h >= TEA.grip) {
      const [gx, gy] = hand.point(...PALM);
      glass.rot = -8 * up;
      glass.put(...WAIST, gx - TEA.off[0], gy - TEA.off[1]);
      $.saucer.rot = 1.6 * Math.exp(-(h - TEA.lift) * 5) * Math.sin(TAU * 8 * Math.max(0, h - TEA.lift));
    }
    cam.focus = 0.82; cam.aperture = 0.12;
    cam.k = lerp(1.62, 1.52, EASE.inOutSine(M.at(t, 0, 2.1)));
    cam.x = lerp(-0.03, 0.01, EASE.inOutSine(M.at(t, 0, 2.1)));
    cam.y = lerp(-0.07, -0.04, EASE.inOutSine(M.at(t, 0.5, 1.6)));
    cam.shake = 0.35;
    deckLife($, T);
  }

  // ---------------------------------------------------------------- the Bosphorus
  const cream = '#f6efe2';
  const wideSet = { pieces: {
    sky: { ...wide.sky, depth: 0, extend: 'clamp', ...flat },
    clouds: { ...wide.clouds, depth: 0.06, extend: 'mirror' },
    skyline: { ...wide.skyline, depth: 0.16 },
    seaA: { ...wide.seaA, depth: 0.28, extend: 'mirror' },
    seaB: { ...wide.seaB, depth: 0.38, extend: 'mirror' },
    puffS: prop('puffS', { at: [0, 0], h: 0.05, depth: 0.48, copies: 3, visible: false }),
    puffM: prop('puffM', { at: [0, 0], h: 0.075, depth: 0.48, copies: 3, visible: false }),
    blast: prop('puffL', { at: [0, 0], h: 0.12, depth: 0.48, visible: false }),
    ferry: { ...wide.ferry, depth: 0.48, pivot: [0.5, 0.92] },
    flock: { frames: birdFrames, at: [0, 0], h: 0.055, depth: 0.5, copies: 5 },
    thief: { frames: birdFrames, at: [0, 0], h: 0.085, depth: 0.5, visible: false },
    ring: { src: 'art/deck/simit.webp', at: [0, 0], h: 0.036, pivot: RIM, depth: 0.5, visible: false },
    seaC: { ...lower(wide.seaC, 172), depth: 0.58, extend: 'mirror' },
    seaD: { ...lower(wide.seaD, 158), depth: 0.72, extend: 'mirror' },
    seaE: { ...lower(wide.seaE, 300), depth: 0.86, extend: 'mirror' },
    time: { text: '07:42', font: 'Fraunces', weight: 900, fill: cream, at: [0.66, -0.25], h: 0.12, align: 'right', depth: 0.92, visible: false },
    place: { text: 'KADIKÖY VAPURU', font: 'Fraunces', weight: 500, fill: cream, at: [0.655, -0.36], h: 0.04, align: 'right', by: 'word', depth: 0.92, visible: false },
    title: { text: 'cinezhann', font: 'Fraunces', weight: 900, fill: cream, at: [-0.8, -0.03], h: 0.15, align: 'left', depth: 0.9, screen: true, visible: false },
    tag: { text: 'layers in, film out', font: 'Fraunces', weight: 500, italic: true, fill: cream, at: [-0.792, -0.15], h: 0.05, align: 'left', by: 'word', depth: 0.9, screen: true, visible: false },
  } };
  const WAVES = ['seaA', 'seaB', 'seaC', 'seaD', 'seaE'];
  const FUNNEL = [0.475, 0.37];                     // the top of the funnel in the ferry's picture
  // the ferry sails, the sea slides past it, smoke leaves the funnel, gulls wheel above (scare 0..1 drives them apart)
  function strait($, T, scare = 0) {
    const sail = T - CUT.wide;
    WAVES.forEach((n, i) => {
      const s = $[n], near = i / 4;
      s.x += (0.01 + 0.022 * near) * Math.sin((TAU * T) / (6 - 2 * near) + i * 1.9);
      s.y += (0.002 + 0.004 * near) * Math.sin((TAU * T) / (3.1 - near) + i * 2.1);
      s.scroll = -(0.004 + 0.012 * near) * T;
    });
    $.clouds.scroll = 0.0025 * T;
    const f = $.ferry;
    f.x += 0.013 * sail; f.y += 0.004 * Math.sin((TAU * T) / 2.3); f.rot = 0.7 * Math.sin((TAU * T) / 3.1 + 1);
    const [fx, fy] = f.point(...FUNNEL);
    [...$.puffS, ...$.puffM].forEach((p, i) => {    // a puff every 0.7 s, each lives 4 s: born small, drifts back and thins
      const age = (((sail + 0.55 - i * 0.7) % 4.2) + 4.2) % 4.2, k = age / 4.2;
      p.visible = sail + 0.55 - i * 0.7 >= 0;
      p.x = fx - 0.085 * age - 0.012 * Math.sin(age * 2 + i); p.y = fy + 0.012 + 0.05 * Math.sqrt(age) + 0.006 * Math.sin(age * 3 + i * 2);
      p.scale = 0.35 + 0.9 * EASE.outCubic(Math.min(1, age / 1.6)); p.rot = 40 * k * (i % 2 ? 1 : -1);
      p.opacity = Math.min(1, age / 0.15) * (1 - EASE.inQuad(k)) * 0.92;
    });
    $.flock.forEach((b, i) => {
      const a = (TAU * T) / (5.5 + 0.7 * i) + i * 1.3, wide = 1 + 0.8 * scare;
      b.x = -0.3 + 0.13 * i + (0.2 + 0.03 * i) * wide * Math.cos(a); b.y = 0.13 + 0.045 * (i % 3) + 0.06 * wide * Math.sin(a) + 0.06 * scare;
      b.flip = Math.sin(a) > 0;                      // on the far half of its circle it flies left
      b.frame = scare < 0.1 && Math.abs(Math.cos(a)) > 0.92 ? 'glide' : M.cycle(twos(T) + i * 0.17, scare > 0.1 ? F(8) : 0.5, FLAP);
      b.rot = 9 * Math.cos(a) * (b.flip ? -1 : 1); b.scale = 0.85 + 0.2 * Math.sin(a);
    });
  }

  // ---------------------------------------------------------------- shot 2: where we are
  const HORN = F(28);                               // the ferry sounds its horn on the second beat of the shot
  function strand($, cam, t, T) {
    strait($, T, M.pulse(t, HORN + 0.05, 0.12, 1.5));
    const b = t - HORN, jolt = M.pulse(t, HORN, 0.06, 0.45);
    $.ferry.sy = 1 - 0.035 * jolt; $.ferry.sx = 1 + 0.012 * jolt;              // the whole boat feels it
    if (b > 0) {                                     // a jet of steam stands up from the funnel
      const [fx, fy] = $.ferry.point(...FUNNEL), jet = $.blast, rise = EASE.outCubic(M.at(b, 0, 1.4));
      jet.visible = true;
      jet.x = fx - 0.035 * b - 0.03 * rise; jet.y = fy + 0.025 + 0.13 * rise;
      jet.scale = 0.2 + 0.8 * EASE.outCubic(M.at(b, 0, 0.35)) + 0.3 * rise; jet.rot = -30 * rise;
      jet.opacity = 0.95 * (1 - EASE.inQuad(M.at(b, 0.5, 1.2)));
    }
    for (const [name, at] of [['time', HORN], ['place', HORN + 0.3]]) {         // the type lands on the horn
      const s = $[name];
      s.visible = t >= at;
      s.reveal = EASE.outCubic(M.at(t, at, 0.6)) * (1 - EASE.inCubic(M.at(t, 3.5, 0.35)));
    }
    const open = EASE.outCubic(M.at(t, 0, 1.5)), go = EASE.inCubic(M.at(t, 3.8, 0.4));
    cam.focus = 0.48;
    cam.k = lerp(1.42, 1.0, open) + 0.35 * go;
    cam.x = lerp(-0.34, -0.06, open) + 0.012 * t - 0.12 * go;
    cam.y = lerp(-0.1, 0, open) - 0.05 * go;
    cam.shake = 0.25 + 1.5 * jolt;
  }

  // ---------------------------------------------------------------- shot 6: away with it, and how the picture is made
  // Somewhere between the sheets: a place in the set's space ([X, Y, Z], the resting camera at the origin looking
  // down -Z) becomes the depth, place and scale of a piece that was sized for the sheet at depth `home`.
  const afloat = (piece, [X, Y, Z], home = 0.5) => {
    const depth = (RIG.far + Z) / (RIG.far - RIG.near), v = planeHeight(depth);
    piece.depth = depth; piece.x = X / v; piece.y = Y / v; piece.scale *= planeHeight(home) / v;
  };
  // out of the ferry's wake, up over the city, then out of the picture altogether, past the camera
  const OUT = [[-2.6, -0.5, -12], [-1.0, 0.35, -12], [0.9, 1.3, -12], [2.6, 1.75, -11.6], [6, 2.5, -9.4], [11, 3.6, -6.8], [17, 5.2, -4.4]];
  const OUT_XY = OUT.map(([x, y]) => [x, y]), OUT_Z = OUT.map((p) => [p[2], 0]);
  const fleeing = (bird, k, big) => {
    const a = M.along(OUT_XY, k);
    bird.scale = 1 + (big - 1) * EASE.inQuad(M.at(k, 0.5, 0.5));                // it comes at us: larger than life
    afloat(bird, [a.x, a.y, M.along(OUT_Z, k).x]);
    return a.angle;
  };
  function reveal($, cam, t, T) {
    strait($, T);
    const thief = $.thief, k = M.at(t, -0.4, 5.6);
    thief.visible = k < 1;
    thief.frame = M.cycle(twos(T), F(10), FLAP);
    thief.rot = 0.45 * fleeing(thief, k, 2.4) + 2 * Math.sin(TAU * t * 0.8);
    const ring = $.ring;
    ring.visible = thief.visible; ring.depth = thief.depth; ring.scale = thief.scale;
    ring.rot = -70 + 9 * Math.sin(TAU * 2.2 * t);
    ring.put(...RIM, ...thief.point(...BEAK[thief.frame]));
    $.flock.forEach((b, i) => {                      // two of the flock want it too, and follow it out
      if (i > 1) return;
      const q = M.at(t, 0.05 + 0.4 * i, 5.6);
      b.visible = q < 1; b.flip = false;
      b.frame = M.cycle(twos(T) + 0.17 + i * 0.25, F(8), FLAP);
      b.rot = 0.4 * fleeing(b, q, 2.4);
      b.scale *= 1.5;                                // a flock bird is drawn smaller than the thief
      b.y += (i ? -0.035 : 0.03) + 0.01 * Math.sin(TAU * t * 0.7 + i * 2);
    });
    // step back and swing round: the picture is a stack of sheets
    const back = EASE.inOutCubic(M.at(t, 1.3, 2.2)), drift = M.at(t, 3.5, 2.8);
    cam.focus = 0.4;
    cam.k = lerp(1.1, 0.38, back) - 0.015 * drift;
    cam.x = lerp(-0.12, 0, EASE.inOutSine(M.at(t, 0, 1.3))) - 0.45 * back; cam.y = 0.02 * back;
    cam.orbit = 50 * back + 5 * drift; cam.rise = 12 * back + 2 * drift;
    cam.sheets = EASE.inOutSine(M.at(t, 1.15, 1));
    cam.shake = 0.25 * (1 - back);
    $.title.visible = t >= 3.1; $.title.reveal = M.at(t, 3.1, 0.9);
    $.tag.visible = t >= 4.1; $.tag.reveal = M.at(t, 4.1, 0.7);
  }

  return {
    title: 'Simit', size: [1920, 1080], fps: 30,
    fonts: [
      { family: 'Fraunces', src: 'fonts/Fraunces-900.woff2', weight: 900 },
      { family: 'Fraunces', src: 'fonts/Fraunces-500.woff2', weight: 500 },
      { family: 'Fraunces', src: 'fonts/Fraunces-500-italic.woff2', weight: 500, style: 'italic' },
    ],
    look: { backdrop: '#151a21', grain: 0.035, vignette: 0.22, paper: 0.07,
      shadow: { x: 0.007, y: -0.011, blur: 9, opacity: 0.3, color: '#152234' },
      sheet: { ink: '#fff6e6', line: 3, fill: 0.05 } },
    sets: { deck: deckSet, wide: wideSet },
    shots: [
      { id: 'hook', set: 'deck', from: CUT.hook, to: CUT.wide, act: hook },
      { id: 'strait', set: 'wide', from: CUT.wide, to: CUT.creep, act: strand },
      { id: 'creep', set: 'deck', from: CUT.creep, to: CUT.snatch, in: { type: 'whip', dur: 0.3 }, act: creep },
      { id: 'snatch', set: 'deck', from: CUT.snatch, to: CUT.after, act: snatch },
      { id: 'after', set: 'deck', from: CUT.after, to: CUT.reveal, act: after },
      { id: 'reveal', set: 'wide', from: CUT.reveal, to: CUT.end, act: reveal },
    ],
  };
};
