// Simit: a 21-second cut-paper film made with cinezhann. On a morning Bosphorus ferry a gull steals a passenger's
// simit. Every picture is a Nano Banana 3 layer or pose (art/); this file is the whole film: the sets, six shots
// and what each piece does in them, written as functions of time.
import deckArt from './art/deck/pieces.json' with { type: 'json' };
import wideArt from './art/wide/pieces.json' with { type: 'json' };
import gullArt from './art/gull/pieces.json' with { type: 'json' };
import propArt from './art/props/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, TAU, lerp, layers, poses, planeHeight, RIG, keep, orient, pin }) => {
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

  // ---------------------------------------------------------------- 9:16 from the same film
  // Simit is composed for 16:9. In a narrower frame every shot keeps its actor in the picture (keep() does nothing
  // in the frame the film was composed for) and the type takes the room it has (orient()).
  const box = (p) => [p.point(0, 0), p.point(1, 1)];
  const toward = (a, b, k) => a.map((p, i) => [lerp(p[0], b[i][0], k), lerp(p[1], b[i][1], k)]);

  // ---------------------------------------------------------------- shot 1, the hook: it lands
  const HOOK = { touch: F(21), feet: [-0.6, RAIL], spot: F(35), look: F(49) };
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
    const saw = EASE.inOutCubic(M.at(t, HOOK.spot + 0.07, 0.4)), back = EASE.inOutCubic(M.at(t, HOOK.look, 0.3));
    keep(cam, toward(toward(box(g), box($.simit), saw), box(g), back));     // the gull, what it saw, the gull looking at us
    deckLife($, T);
  }

  // ---------------------------------------------------------------- shot 3: it sidles up to the simit, a hand arrives
  //       starts on frame  from    to     how high it hops (each step lands a quaver later)
  const STEPS = [[7, -0.6, -0.505, 1], [21, -0.505, -0.41, 1], [35, -0.41, -0.33, 1], [63, -0.33, -0.24, 0.5], [77, -0.24, -0.165, 0.5]];
  const CREEP = { step: F(7), bump: F(42), stare: [F(44), F(63)], lean: F(84), hand: F(70), meet: F(98), feet: -0.165 };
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
    keep(cam, [...box(g), $.simit.point(0.5, 0.5)]);
    deckLife($, T);
  }

  // ---------------------------------------------------------------- shot 4, the turn: both go for it, the gull is faster
  const SNATCH = { go: F(24), take: F(26), slap: F(28), up: F(30), swipe: F(35), drop: F(42), fall: F(7), feet: CREEP.feet };
  const FLIGHT = [[-0.13, 0.05], [-0.18, 0.2], [-0.1, 0.33], [0.12, 0.42], [0.5, 0.5], [1.1, 0.6]];
  const SEEDS = Object.keys(seeds);
  // the seeds jump when the hand comes down: each one flies its own arc, bounces once on the rail and lies still
  const seedFlight = (i) => {
    const vx = lerp(-0.5, 0.7, rnd(i, 1)), vy = lerp(0.45, 1.2, rnd(i, 2)), G = 3.2, floor = RAIL + lerp(-0.035, 0.03, rnd(i, 3));
    const x0 = 0.2 + lerp(-0.08, 0.08, rnd(i, 4)), y0 = -0.11, air = (vy + Math.sqrt(vy * vy + 2 * G * (y0 - floor))) / G;
    const up = 0.3 * (G * air - vy);
    return { vx, vy, G, floor, x0, y0, air, up, hopT: (2 * up) / G };
  };
  const SEED_COUNT = 18;                             // six seed pictures, three copies each
  function scatter($, tau) {
    if (tau <= 0) return;
    SEEDS.flatMap((n) => $[n]).forEach((s, i) => {
      const { vx, vy, G, floor, x0, y0, air, up, hopT } = seedFlight(i), d = tau - air;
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
      const swipe = EASE.outCubic(M.at(h, SNATCH.swipe, F(6))), fall = EASE.inQuad(M.at(h, SNATCH.drop, SNATCH.fall));
      hand.rot -= 24 * (swipe - fall);
      hand.sy = 1 - 0.1 * M.pulse(h, slap, 0.02, 0.25) - 0.08 * M.pulse(h, SNATCH.drop + SNATCH.fall, 0.02, 0.2);
    }
    const tight = EASE.inOutSine(M.at(t, 0, go)), out = EASE.inOutCubic(M.at(t, up - 0.05, 0.75));
    cam.focus = 0.82; cam.aperture = 0.14;
    cam.k = lerp(2.0, 2.25, tight) - 1.0 * out + 0.08 * M.pulse(t, go, 0.06, 0.2);   // creeps in on the stand-off, then lets the bird go
    cam.x = lerp(0.19, 0.17, tight) + 0.05 * out; cam.y = lerp(-0.07, -0.075, tight) + 0.275 * out;
    cam.shake = 0.5 + 3 * M.pulse(t, take, 0.03, 0.3) + 4 * M.pulse(t, slap, 0.03, 0.4);
    keep(cam, [...box(g), $.simit.point(0.5, 0.5)]);
    deckLife($, T);
  }

  // ---------------------------------------------------------------- shot 5: what is left is the tea
  const TEA = { drum: F(5), slide: F(14), grip: F(28), lift: F(35), gone: F(63), rot: 16, off: [0.03, 0.005] };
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
    keep(cam, box($.glass));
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
    keep(cam, [$.ferry.point(0.15, 0.5), $.ferry.point(0.85, 0.5)], { margin: 0.04 });
    for (const s of [$.time, $.place]) s.x = orient(cam, { wide: s.x, tall: pin(cam, [0.25, 0], s.depth)[0] });   // the type stays on the right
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
  const SHEETS = F(35), TITLE = F(91), TAG = F(126);  // the sheets appear, the name lands, the line under it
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
    cam.sheets = EASE.inOutSine(M.at(t, SHEETS, 1));
    cam.shake = 0.25 * (1 - back);
    $.title.visible = t >= TITLE; $.title.reveal = M.at(t, TITLE, 0.9);
    $.tag.visible = t >= TAG; $.tag.reveal = M.at(t, TAG, 0.7);
    for (const p of [$.title, $.tag]) { p.x = orient(cam, { wide: p.x, tall: p.x * 0.31 }); p.scale *= orient(cam, { wide: 1, tall: 0.55 }); }
  }

  // ---------------------------------------------------------------- sound
  // Everything the picture does sounds on the frame it happens, and the score is cut to the same 9/8 (2+2+2+3): a
  // quaver is 7 frames, so the cues above fall on its grid. Bars count from 0, each 2.1 s:
  //            0 hook        1-2 strait           3-4 creep                 5 snatch               6 after      7-9 reveal
  //   darbuka  downbeats     the full pattern     ghost notes, then none    stop-down, impact      one tap      full, a roll, the name
  //   bass     D             D                    D                         D on the impact        D            D
  //   saz      an "aha"      theme (bar 2)        a note a step, tremolo    a run down as it goes  the sigh     theme an octave up, cadence
  //   horn     -             bar 1, quaver 4      -                         -                      -            on the name (bar 8)
  // One room for all of it, beds that cross the cuts, every bird and hand sound where the picture puts it.
  const Q = BAR / 9;
  const beat = (bar, q) => bar * BAR + q * Q;
  const lin = (a, b, k) => a + (b - a) * Math.min(1, Math.max(0, k));
  function sound(S) {
    const { hz } = S;
    S.room({ decay: 1.8, tone: 3800 });
    S.limit({ ceiling: -2 });
    const hit = (o) => ({ env: [[0, 0], [0.002, 1], [o.dur, 0]], ...o });

    // ---- places. A bed starts a little before its cut and ends a little after it.
    const bed = (o, [a, b], fade, swell = () => 1) => {
      const env = [];
      for (let t = 0; t <= b - a + 1e-9; t += 0.05) env.push([t, Math.max(0, Math.min(a === 0 ? 1 : t / fade, (b - a - t) / fade, 1)) * swell(a + t)]);
      S.noise({ ...o, at: a, dur: b - a, env });
    };
    const DECK = [[0, CUT.wide + 0.35], [CUT.creep - 0.3, CUT.reveal + 0.35]];
    const WIDE = [[CUT.wide - 0.35, CUT.creep + 0.3], [CUT.reveal - 0.4, CUT.end]];
    const lap = (T) => 0.45 + 0.35 * Math.sin((TAU * T) / 2.9) ** 2 + 0.2 * Math.sin((TAU * T) / 1.7 + 1) ** 2;
    const open = (T) => 0.55 + 0.45 * Math.sin((TAU * T) / 3.6 + 0.5) ** 2;
    DECK.forEach((r, i) => {
      bed({ color: 'pink', seed: 11 + i, gain: -16, filter: [{ type: 'lowpass', f: 1100 }, { type: 'highpass', f: 90 }], pan: -0.1 }, r, 0.35, lap);  // water on the hull
      bed({ color: 'brown', seed: 21 + i, gain: -14, filter: { type: 'lowpass', f: 140 } }, r, 0.35);                                               // the engine below
      bed({ color: 'pink', seed: 31 + i, gain: -32, filter: [{ type: 'highpass', f: 500 }, { type: 'lowpass', f: 3000 }], pan: 0.3 }, r, 0.35,
        (T) => 0.6 + 0.4 * Math.sin((TAU * T) / 4.3) ** 2);                                                                                         // wind
      const len = r[1] - r[0], edge = [[0, r[0] ? 0 : 1], [0.35, 1], [len - 0.35, 1], [len, 0]];
      S.tone({ at: r[0], dur: len, f: 46, gain: -25, env: edge });                                                                                // the diesel's hum,
      S.tone({ at: r[0], dur: len, f: 92, wave: 'triangle', gain: -35, env: edge });                                                              // and what a phone can play of it
    });
    WIDE.forEach((r, i) => {
      bed({ color: 'pink', seed: 41 + i, gain: -21, filter: { type: 'bandpass', f: 600, q: 0.5 }, space: 0.2 }, r, 0.4, open);                    // open water
      bed({ color: 'brown', seed: 51 + i, gain: -29, filter: { type: 'lowpass', f: 260 }, pan: 0.2 }, r, 0.4);                                      // the city across it
      bed({ color: 'pink', seed: 61 + i, gain: -36, filter: { type: 'highpass', f: 2500 }, pan: -0.2 }, r, 0.4, open);                             // spray
    });

    // ---- the gull
    const cry = (at, { p = 1, n = 1, gap = 0.21, len = 0.17, gain = -14, pan = 0, space = 0.25, seed = 1 } = {}) => {
      for (let k = 0; k < n; k++) {
        const t = at + k * gap, P = 830 * p * (1 - 0.04 * k), d = len * (k === n - 1 ? 1.4 : 1);
        const v = { at: t, dur: d, f: [[0, P * 0.72], [0.035, P * 1.06], [d * 0.6, P], [d, P * 0.78]], env: [[0, 0], [0.012, 1], [d * 0.55, 0.75], [d, 0]], pan, space };
        S.tone({ ...v, wave: 'sawtooth', gain, filter: [{ type: 'highpass', f: 600 }, { type: 'peaking', f: 1900, q: 1.4, gain: 9 }, { type: 'peaking', f: 3300, q: 2, gain: 5 }, { type: 'lowpass', f: 5200 }] });
        S.tone({ ...v, wave: 'square', gain: gain - 9, detune: 35, filter: { type: 'bandpass', f: 2400, q: 2 } });
        S.noise({ ...v, f: undefined, seed: seed + k, gain: gain - 14, filter: { type: 'bandpass', f: 2600, q: 1.5 } });
      }
    };
    const flap = (at, { gain = -16, pan = 0, space = 0.1, big = 1, seed = 3 } = {}) => {
      const d = 0.14 * big;
      S.noise({ at, dur: d, seed, gain, pan, space, env: [[0, 0], [0.025, 1], [d, 0]], filter: { type: 'bandpass', f: [[0, 900], [d, 350]], q: 0.9 } });
      S.tone(hit({ at, dur: 0.08, f: [[0, 110], [0.08, 70]], gain: gain - 6, pan }));
    };
    // the down strokes of a wing, read from the same drawings the picture shows
    const downs = (from, to, frameAt) => {
      const out = [];
      let was = null;
      for (let f = Math.round(from * 30); f < Math.round(to * 30); f++) { const now = frameAt(f / 30); if (now === 'down' && was !== 'down') out.push(f / 30); was = now; }
      return out;
    };
    const step = (at, gain = -23, pan = 0) => {
      S.noise(hit({ at, dur: 0.03, seed: 13, gain, pan, filter: { type: 'bandpass', f: 1800, q: 1.6 } }));
      S.tone(hit({ at, dur: 0.04, f: [[0, 320], [0.04, 220]], gain: gain - 4, pan }));
    };
    const thud = (at, gain = -8, pan = 0) => {
      S.tone(hit({ at, dur: 0.12, f: [[0, 150], [0.12, 62]], gain, pan }));
      S.noise(hit({ at, dur: 0.05, seed: 5, gain: gain - 8, pan, filter: [{ type: 'lowpass', f: 2200 }, { type: 'highpass', f: 180 }] }));
    };
    const feathers = (at, gain = -26, pan = 0, d = 0.16) =>
      S.noise({ at, dur: d, seed: 19, gain, pan, env: [[0, 0], [d * 0.3, 1], [d, 0]], filter: { type: 'bandpass', f: 1500, q: 0.8 } });

    // ---- glass, paper, hands, seeds
    const clink = (at, gain = -18, pan = 0, pitch = 1, damp = 0) => {
      [[2380, 1, 0.35], [3910, 0.6, 0.22], [5620, 0.35, 0.14], [7450, 0.2, 0.08]].forEach(([f, a, d]) =>
        S.tone(hit({ at, dur: d * (1 - 0.7 * damp), f: f * pitch, gain: gain + 20 * Math.log10(a), pan, space: 0.15 })));
      S.noise(hit({ at, dur: 0.012, seed: 9, gain: gain - 6, pan, filter: { type: 'highpass', f: 3000 } }));
    };
    const rattle = (at, amount = 1, pan = -0.1) => {                // the glass knocks on its saucer on every swing
      for (let k = 0; k < 6; k++) {
        const a = Math.min(1.6, amount * Math.exp((-3.2 * k) / 13)), g = 20 * Math.log10(a);
        clink(at + k / 13, -23 + g, pan, k % 2 ? 1.02 : 1);
        if (k % 2 === 0) S.tone(hit({ at: at + k / 13, dur: 0.06, f: 1180, gain: -31 + g, pan }));
      }
    };
    const paper = (at, gain = -22, pan = 0, d = 0.08, seed = 23) =>
      S.noise({ at, dur: d, seed, gain, pan, env: [[0, 0], [0.004, 1], [d * 0.4, 0.4], [d, 0]], filter: [{ type: 'highpass', f: 1800 }, { type: 'peaking', f: 4200, q: 1, gain: 4 }] });
    const slap = (at, gain = -6, pan = 0.25) => {
      S.noise({ at, dur: 0.1, seed: 17, gain, pan, space: 0.2, env: [[0, 0], [0.002, 1], [0.025, 0.35], [0.1, 0]], filter: [{ type: 'lowpass', f: 5000 }, { type: 'highpass', f: 250 }] });
      S.tone(hit({ at, dur: 0.14, f: [[0, 130], [0.14, 58]], gain: gain - 2, pan }));
      paper(at + 0.01, gain - 10, pan);
    };
    const crunch = (at, gain = -12, pan = 0) => {
      for (let k = 0; k < 6; k++) S.noise(hit({ at: at + k * 0.011 + (k % 2) * 0.004, dur: 0.012, seed: 70 + k, gain: gain - k * 1.5, pan, filter: { type: 'bandpass', f: 2600 + 500 * (k % 3), q: 1.2 } }));
    };
    const sleeve = (at, d, gain = -27, pan = 0.5) =>
      S.noise({ at, dur: d, seed: 37, color: 'pink', gain, pan, env: [[0, 0], [d * 0.4, 1], [d, 0]], filter: { type: 'bandpass', f: 900, q: 0.6 } });
    const swish = (at, gain = -18, pan = 0.3, d = 0.22) =>
      S.noise({ at, dur: d, seed: 33, gain, pan, env: [[0, 0], [d * 0.45, 1], [d, 0]], filter: { type: 'bandpass', f: [[0, 500], [d * 0.45, 1300], [d, 700]], q: 0.9 } });
    const tick = (at, gain = -26, pan = 0, f = 2500) => {
      S.noise(hit({ at, dur: 0.025, seed: 83, gain, pan, filter: { type: 'bandpass', f, q: 1.5 } }));
      S.tone(hit({ at, dur: 0.02, f: f / 4, gain: gain - 6, pan }));
    };
    // a low swell that peaks on a cut (cinecode's whoosh: body under 150 Hz, air 20 dB down), or air rushing past
    const swell = (peak, { before = 0.45, after = 0.22, gain = -10, pan = 0, air = -22 } = {}) => {
      const at = peak - before, d = before + after, env = [[0, 0], [before * 0.6, 0.35], [before, 1], [d, 0]];
      S.tone({ at, dur: d, f: [[0, 55], [before, 95], [d, 70]], wave: 'sawtooth', gain, pan, env, filter: { type: 'lowpass', f: 240 } });
      S.noise({ at, dur: d, seed: 29, color: 'pink', gain: gain + air, pan, env, filter: { type: 'bandpass', f: [[0, 400], [before, 1600], [d, 700]], q: 0.8 } });
    };
    const horn = (at, len = 1.4, gain = -9, space = 0.6) => {
      for (const [n, g] of [['D3', 0], ['A3', -4], ['D2', -8]]) {
        const f = hz(n);
        S.tone({ at, dur: len, f: [[0, f * 0.97], [0.1, f]], wave: 'sawtooth', gain: gain + g, space, pan: -0.15,
          env: [[0, 0], [0.07, 0.75], [0.16, 1], [len - 0.35, 0.92], [len, 0]], filter: [{ type: 'lowpass', f: 1100, q: 1.2 }, { type: 'peaking', f: 480, q: 1, gain: 5 }] });
      }
    };

    // ---- the band: a darbuka, a saz (doubled strings), an oud-like bass
    const DRUM = {
      D: (at, g = 0) => { S.tone({ at, dur: 0.38, f: [[0, 112], [0.1, 74], [0.38, 68]], gain: -7 + g, space: 0.12, env: [[0, 0], [0.003, 1], [0.38, 0]] });
        S.noise(hit({ at, dur: 0.03, seed: 41, gain: -20 + g, filter: { type: 'lowpass', f: 600 } })); },
      T: (at, g = 0) => { S.noise(hit({ at, dur: 0.06, seed: 43, gain: -13 + g, space: 0.12, filter: { type: 'bandpass', f: 3600, q: 1.1 } }));
        S.tone(hit({ at, dur: 0.05, f: 730, gain: -22 + g })); },
      K: (at, g = 0) => S.noise(hit({ at, dur: 0.045, seed: 47, gain: -17 + g, space: 0.1, filter: { type: 'bandpass', f: 2700, q: 1.3 } })),
    };
    const pattern = (b, g = 0, ghosts = true) => {      // DÜM . TEK . DÜM . TEK KA TEK
      DRUM.D(beat(b, 0), g); DRUM.T(beat(b, 2), g); DRUM.D(beat(b, 4), g - 2); DRUM.T(beat(b, 6), g); DRUM.K(beat(b, 7), g); DRUM.T(beat(b, 8), g - 2);
      if (ghosts) for (const q of [1, 3, 5]) DRUM.K(beat(b, q), g - 10);
    };
    const saz = (at, note, len = 0.6, g = 0, pan = 0.15) => {
      const f = typeof note === 'number' ? note : hz(note);
      S.pluck({ at, f, dur: len, ring: len * 1.3, bright: 0.75, gain: -13 + g, pan, space: 0.22, seed: 61 });
      S.pluck({ at: at + 0.004, f: f * 1.004, dur: len, ring: len * 1.3, bright: 0.65, gain: -16 + g, pan: pan - 0.2, space: 0.22, seed: 67 });
    };
    const bass = (at, g = 0, len = 1.2, note = 'D2') => S.pluck({ at, f: hz(note), dur: len, bright: 0.35, gain: -9 + g, pan: -0.05, space: 0.1, seed: 71 });
    const phrase = (b, line, g = 0, oct = 1) => line.forEach(([q, n, l]) => saz(beat(b, q), hz(n) * oct, l * Q * 1.6 + 0.15, g));
    const THEME = [[0, 'D4', 1], [1, 'Eb4', 1], [2, 'F#4', 2], [4, 'G4', 1], [5, 'F#4', 1], [6, 'Eb4', 1], [7, 'F#4', 1], [8, 'D4', 2]];

    // ---- bar 0, the hook: it calls and dives in from frame 1, lands, sees the simit, looks at us
    const { touch, spot, look } = HOOK;
    cry(0.03, { n: 2, gain: -13, pan: -0.5 });
    downs(0, touch, (T) => (twos(T) < F(14) ? M.cycle(twos(T), F(8), FLAP) : 'land')).forEach((T) => flap(T, { gain: -15, pan: -0.45 }));
    DRUM.D(0); bass(0, -2);
    thud(touch, -6, -0.35); DRUM.D(touch, 1); rattle(touch, 1); feathers(touch + 0.05, -25, -0.35);
    saz(spot, 'Eb4', 0.3, -2); saz(spot + Q / 2, 'D4', 0.4, -4); DRUM.K(spot, -2);
    DRUM.T(look, -1); DRUM.T(beat(0, 8), -3); feathers(look, -30, -0.3, 0.06);

    // ---- bars 1-2, the strait: the ferry's horn, the flock, the theme
    pattern(1); pattern(2);
    bass(beat(1, 0)); bass(beat(2, 0)); bass(beat(2, 4), -3);
    const H = CUT.wide + HORN;
    horn(H);
    S.noise({ at: H + 0.05, dur: 1.4, seed: 53, gain: -27, space: 0.3, pan: -0.15, env: [[0, 0], [0.1, 1], [0.6, 0.6], [1.4, 0]], filter: { type: 'highpass', f: 2500 } });
    cry(2.45, { p: 1.15, n: 2, gain: -27, pan: 0.3, space: 0.6 });
    cry(H + 0.2, { p: 1.2, n: 3, gain: -25, pan: -0.2, space: 0.6, seed: 4 });
    cry(H + 0.45, { p: 1.05, n: 2, gain: -27, pan: 0.4, space: 0.6, seed: 7 });
    cry(5.1, { p: 1.1, n: 2, gain: -28, pan: 0.1, space: 0.6 });
    phrase(2, THEME);
    swell(CUT.creep, { gain: -11 }); paper(CUT.creep - 0.02, -18, 0, 0.12);           // the whip: the paper world turns

    // ---- bars 3-4, the creep: a note a step, the freeze in silence, a hand, the stand-off
    const C0 = CUT.creep, PIZZ = ['D3', 'Eb3', 'F#3', 'G3', 'A3'];
    bass(beat(3, 0), 2); bass(beat(3, 2), -1, 0.5); bass(beat(3, 4), 0, 0.5, 'Eb2');
    for (let q = 0; q < 6; q++) DRUM.K(beat(3, q), q % 2 ? -10 : -5);                    // on tiptoe: only the rim of the drum
    S.tone({ at: beat(3, 0), dur: 6 * Q, f: hz('D3'), wave: 'triangle', gain: -20, env: [[0, 0], [0.3, 1], [6 * Q - 0.05, 1], [6 * Q, 0]], filter: { type: 'lowpass', f: 600 } });
    STEPS.forEach(([start], i) => {
      const T = C0 + F(start) + CREEP.step;
      step(T, -15, -0.3 + 0.1 * i);
      S.pluck({ at: T, f: hz(PIZZ[i]), dur: 0.3, ring: 0.2, bright: 0.6, gain: -5, pan: 0.1, space: 0.15, seed: 61 });
      DRUM.K(T, -5);
    });
    rattle(C0 + CREEP.bump, 1.5);                                                       // it stepped on the saucer: then nothing, while it stares
    bass(beat(4, 0), 1); DRUM.K(beat(4, 0), -5);
    sleeve(C0 + CREEP.hand - 0.1, 0.9, -26, 0.6);
    feathers(C0 + CREEP.lean, -30, -0.1, 0.12);
    const go = CUT.snatch + SNATCH.go;
    for (let T = beat(4, 1), k = 0; T < go - 1e-6; T += Q / 2, k++) {                     // tremolo, climbing to the stop-down
      const u = (T - beat(4, 1)) / (go - beat(4, 1)), note = T < C0 + CREEP.meet ? 'Eb3' : T < beat(5, 0) ? 'F#3' : 'A3';
      S.pluck({ at: T, f: hz(note), dur: 0.2, ring: 0.15, bright: 0.55, gain: lin(-14, -4, u), pan: 0.05, space: 0.15, seed: 61 + (k % 2) });
      if (k % 2 === 0) DRUM.K(T, lin(-9, 2, u) - 3);
    }
    S.tone({ at: beat(4, 1), dur: go - beat(4, 1), f: hz('D2'), gain: -11, env: [[0, 0], [go - beat(4, 1) - 0.05, 1], [go - beat(4, 1), 0]] });
    saz(C0 + CREEP.meet, 'Bb4', 0.4, -3); saz(C0 + CREEP.meet, 'Eb5', 0.4, -5); DRUM.T(C0 + CREEP.meet, 1);   // they see each other

    // ---- bar 5, the snatch: silence for a breath, then all of it at once
    const S0 = CUT.snatch, take = S0 + SNATCH.take, blow = S0 + SNATCH.slap;
    feathers(go, -24, 0, 0.06);
    crunch(take, -11, 0.05);
    slap(blow, -5); DRUM.D(blow, 3); bass(blow, 2, 1.4);
    ['D3', 'A3', 'D4', 'F#4'].forEach((n) => saz(blow, n, 0.9, -2));
    rattle(blow, 2.2);
    for (let i = 0; i < SEED_COUNT; i++) {
      const f = seedFlight(i), pan = Math.max(-1, Math.min(1, (f.x0 + f.vx * f.air - 0.2) * 3));
      tick(blow + f.air, -27, pan, 5200); tick(blow + f.air + f.hopT, -33, pan, 5600);
    }
    downs(S0 + SNATCH.up, CUT.after, (T) => { const h = twos(T - S0); return h < SNATCH.up + F(2) ? 'up' : M.cycle(h - SNATCH.up - F(2), F(8), ['down', 'mid', 'up', 'mid']); })
      .forEach((T, i) => flap(T, { gain: -9 - 3.5 * i, pan: -0.1 + 0.25 * i, big: 1.3, space: 0.15 }));
    swish(S0 + SNATCH.swipe, -17, 0.35);
    slap(S0 + SNATCH.drop + SNATCH.fall, -15, 0.3);
    ['D5', 'C5', 'Bb4', 'A4', 'G4', 'F#4', 'Eb4', 'D4'].forEach((n, i) => saz(beat(5, 5) + (i * Q) / 2, n, 0.25, -4 - i * 0.5));
    [5, 6, 7, 8].forEach((q) => DRUM.T(beat(5, q), -2));

    // ---- bar 6, after: one tap, the sigh, the tea instead
    const A0 = CUT.after;
    DRUM.D(beat(6, 0), 0); bass(beat(6, 0), 2); bass(beat(6, 4), -1, 1.2, 'A1'); DRUM.K(beat(6, 4), -3); DRUM.K(beat(6, 6), -5);
    paper(A0 + TEA.drum + F(2), -17, 0.3, 0.05); tick(A0 + TEA.drum + F(2), -22, 0.3, 1600); DRUM.T(A0 + TEA.drum + F(2), -4);
    cry(12.9, { p: 1.1, n: 3, gain: -29, pan: 0.7, space: 0.7, seed: 9 });
    [[2, 'A3', 2], [4, 'G3', 1], [5, 'F#3', 1], [6, 'Eb3', 2], [8, 'D3', 2]].forEach(([q, n, l]) => saz(beat(6, q), n, l * Q * 1.6 + 0.2, 5));
    sleeve(A0 + TEA.slide, TEA.grip - TEA.slide + 0.1, -22, 0.35);
    clink(A0 + TEA.grip, -22, -0.1, 1, 0.8);
    clink(A0 + TEA.lift, -18, -0.1, 1.03);
    for (let k = 0; k < 5; k++) S.tone(hit({ at: A0 + TEA.lift + k / 16, dur: 0.05, f: 1180, gain: -29 - 3 * k, pan: -0.15 }));
    sleeve(A0 + TEA.lift + 0.1, 0.8, -23, 0.5);

    // ---- bars 7-9, the reveal: the theme again, an octave up; the sheets; the name, with the horn
    const R0 = CUT.reveal;
    pattern(7, 1); bass(beat(7, 0)); bass(beat(7, 4), -3);
    phrase(7, THEME, -1, 2); phrase(7, THEME, -6, 1);
    cry(R0 + 0.25, { p: 1.2, n: 2, gain: -22, pan: -0.3, space: 0.5, seed: 11 });
    cry(R0 + 0.65, { p: 1.05, n: 3, gain: -24, pan: 0, space: 0.5, seed: 13 });
    cry(R0 + 1.6, { p: 1.15, n: 2, gain: -25, pan: 0.3, space: 0.5, seed: 15 });
    for (let i = 0; i < 14; i++) paper(R0 + SHEETS + i * 0.07, -25 + (i % 3), -0.6 + (1.2 * i) / 13, 0.06, 101 + i);
    ['D4', 'F#4', 'A4', 'D5'].forEach((n, i) => saz(beat(7, 5 + i), n, 0.5, -5));
    for (let T = beat(8, 0), k = 0; T < beat(8, 4) - 1e-6; T += Q / 2, k++) DRUM.T(T, lin(-14, -2, k / 8));    // the roll into the name
    const NAME = R0 + TITLE;
    DRUM.D(NAME, 3); bass(NAME, 2, 1.6); horn(NAME, 1.3, -11);
    ['D3', 'A3', 'D4', 'F#4', 'A4'].forEach((n) => saz(NAME, n, 1.1, -3));
    for (let i = 0; i < 9; i++) tick(NAME + 0.0857 * i, -27, -0.75 + 0.05 * i, 2400);
    [[5, 'G4'], [6, 'F#4'], [7, 'Eb4'], [8, 'D4']].forEach(([q, n]) => saz(beat(8, q), n, 0.5, -6));
    for (let i = 0; i < 4; i++) tick(R0 + TAG + 0.127 * i, -31, -0.7 + 0.05 * i, 3000);
    DRUM.D(beat(9, 0), -4); DRUM.K(beat(9, 2), -6); DRUM.K(beat(9, 4), -6);
    downs(R0, R0 + 5.2, (T) => M.cycle(twos(T), F(10), FLAP)).forEach((T) => {
      const k = M.at(T - R0, -0.4, 5.6), near = EASE.inQuad(M.at(k, 0.45, 0.55));
      flap(T, { gain: lin(-34, -8, near), pan: lin(0, 0.85, near), big: lin(1, 1.4, near), space: lin(0.4, 0.1, near) });
    });
    swell(R0 + 5.03, { before: 0.35, after: 0.3, gain: -14, pan: 0.7, air: -6 });          // it goes past the camera
    const END = beat(9, 6);
    DRUM.D(END, 2); bass(END, 1, CUT.end - END);
    ['D3', 'A3', 'D4'].forEach((n) => saz(END, n, CUT.end - END, -3));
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
    sound,
    shots: [
      { id: 'hook', set: 'deck', from: CUT.hook, to: CUT.wide, size: 'medium', move: 'pan', act: hook },
      { id: 'strait', set: 'wide', from: CUT.wide, to: CUT.creep, size: 'wide', move: 'pull out', act: strand },
      { id: 'creep', set: 'deck', from: CUT.creep, to: CUT.snatch, size: 'full', move: 'push in', in: { type: 'whip', dur: 0.3 }, act: creep },
      { id: 'snatch', set: 'deck', from: CUT.snatch, to: CUT.after, size: 'close', move: 'follow', act: snatch },
      { id: 'after', set: 'deck', from: CUT.after, to: CUT.reveal, size: 'medium', move: 'drift', act: after },
      { id: 'reveal', set: 'wide', from: CUT.reveal, to: CUT.end, size: 'extreme wide', move: 'pull out', act: reveal },
    ],
  };
};
