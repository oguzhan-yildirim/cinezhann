// Dondurma: a 16-second risograph film made with cinezhann. A street ice-cream man teases a girl with the cone on
// the end of his long paddle: up, down, away. She jumps and misses, sulks, finally gets it, and pays him by flicking
// a coin that lands on top of his fez. Every picture is a Nano Banana 3 layer, pose or prop (art/, art/plan.json).
import style from './style.json' with { type: 'json' };   // styles.py show risograph
import streetArt from './art/kose/pieces.json' with { type: 'json' };
import vendorArt from './art/vendor-poses/pieces.json' with { type: 'json' };
import girlArt from './art/girl-poses/pieces.json' with { type: 'json' };
import propArt from './art/props/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, TAU, lerp, layers, poses, keep, orient }) => {
  // ---------------------------------------------------------------- time: the style's 4/4 at 118
  const B = 60 / 118;                               // one beat: 0.508 s
  const BAR = 4 * B;
  const CUT = { hook: 0, girl: BAR, laugh: 2 * BAR, give: 3 * BAR, coin: 4.5 * BAR, catch: 5.5 * BAR, end: 6.5 * BAR, out: 8 * BAR };
  const JUMP = CUT.girl + 1.4 * B;                  // she leaves the ground ...
  const DOWN = JUMP + 0.62;                         // ... and lands, sulking
  const SLY = CUT.laugh + 3 * B;                    // he stops laughing and offers it again, with a grin
  const REACH = CUT.give + B;                       // she tries once more
  const GRAB = CUT.give + 2 * B;                    // and this time he lets her have it
  const PAY = CUT.give + 3 * B;                     // his palm comes out
  const FLICK = CUT.coin + 2 * B;                   // she flicks the coin up
  const SEE = CUT.catch + 0.5 * B;                  // he sees it coming
  const DING = CUT.catch + 1.5 * B;                 // it lands on his fez
  const TITLE = CUT.end + 2 * B;
  const STOP = CUT.out - 2 * B;                     // the tape stop: the music winds down ...
  const LAST = CUT.out - B;                         // ... and the last beat lands on its own

  // ---------------------------------------------------------------- art
  const street = layers(streetArt, 'art/kose/');
  const GROUND = -0.33;                             // the pavement under the cart's wheels
  const VX = 0.1, GX = 0.42;                        // where the ice-cream man and the girl stand
  const vendor = poses(vendorArt, 'art/vendor-poses/', { offer: 'foot', flip: 'foot', low: 'foot', laugh: 'foot', reach: 'foot', gasp: 'foot' });
  const girl = poses(girlArt, 'art/girl-poses/', { reach: 'foot', jump: 'foot', pout: 'foot', lick: 'foot', tease: 'foot', skip: 'foot' });
  const prop = (name, more) => ({ src: `art/props/${propArt.pieces[name].src}`, ...more });
  const VH = 0.5, GH = 0.286, CONE = 0.075, COIN = 0.03;               // heights
  // measured on the cut-outs (u, v of each pose's picture)
  const PADDLE = { offer: [0.85, 0.325], flip: [0.92, 0.035], low: [0.96, 0.75], laugh: [0.06, 0.13] };   // where the cone sticks
  const FEZ = { offer: [0.28, 0.006], laugh: [0.4, 0.006], gasp: [0.467, 0.006], reach: [0.674, 0.004] };
  const PALM = [0.06, 0.33];                        // reach: his open hand (the pose faces left, so he is flipped)
  const HANDS = [0.12, 0.08];                       // girl reach: her fingertips
  const FIST = { lick: [0.115, 0.365], tease: [0.84, 0.6], skip: [0.88, 0.29] };
  const PINCH = [0.183, 0.164];                     // tease: the coin between finger and thumb
  const SCOOP = [0.5, 0.3], WAFER = [0.5, 0.72];    // the cone: stuck on the paddle by the ice cream, held by the wafer
  const near = { depth: 0.5 };
  const unitG = GH / girlArt.pieces.reach.box[3], tz = girlArt.pieces.tease;   // where the coin leaves her fingers
  const PINCH0 = [GX + (PINCH[0] - tz.foot[0]) * tz.box[2] * unitG, GROUND + (1 - PINCH[1]) * tz.box[3] * unitG];
  // the camera never shows past the edge of the focus sheet
  const inside = (cam) => { const lx = 0.889 - 0.889 / cam.k, ly = 0.5 - 0.5 / cam.k;
    cam.x = Math.max(-lx, Math.min(lx, cam.x)); cam.y = Math.max(-ly, Math.min(ly, cam.y)); };

  const set = { pieces: {
    plate: { ...street.plate, depth: 0.2, z: -5, extend: 'mirror', shadow: false },
    lamp: { ...street.lamp, depth: 0.45, z: -3 },
    plant: { ...street.plant, depth: 0.45, z: -3 },
    cart: { ...street.cart, ...near, z: -2 },
    bell: { ...street.bell, pivot: streetArt.pieces.bell.hang, ...near, z: -1.9 },
    vendor: { frames: vendor, at: [VX, GROUND], h: VH, ...near, z: 0 },
    girl: { frames: girl, at: [GX, GROUND], h: GH, ...near, z: 0.2 },
    cone: prop('cone', { at: [0, 0], h: CONE, pivot: SCOOP, ...near, z: 0.5 }),
    coin: prop('coin', { at: [0, 0], h: COIN, pivot: [0.5, 0.5], ...near, z: 0.6, visible: false }),
    sweat: prop('sweat', { at: [0, 0], h: 0.07, pivot: [0.3, 0.7], ...near, z: 1, visible: false, shadow: false }),
    spark: prop('sparkle', { at: [0, 0], h: 0.06, pivot: [0.5, 0.5], ...near, z: 1.1, visible: false, shadow: false, copies: 3 }),
    band: { src: 'art/ink/band.webp', at: [0, 0.385], h: 0.23, pivot: [0.5, 0.5], screen: true, depth: 1, z: 4, visible: false, shadow: false },
    title: { text: 'Dondurma', font: style.type.font, weight: style.type.weight, fill: style.type.color, at: [0, 0.405], h: 0.13,
      align: 'center', by: 'letter', screen: true, depth: 1, z: 5, visible: false,
      shadow: { x: 0.006, y: -0.006, opacity: 0.9, color: style.colors.accent } },
    kit: { text: 'cinezhann', font: style.type.font, weight: 500, fill: style.colors.shade, at: [0, 0.305], h: 0.05, z: 5,
      align: 'center', by: 'letter', screen: true, depth: 1, visible: false, shadow: false },
  } };

  // ---------------------------------------------------------------- who does what, as functions of film time
  // the ice-cream man's routine: a pose on every beat, snapped on like a flip-book
  const ROUTINE = [[0, 'offer'], [B, 'flip'], [2 * B, 'offer'], [3 * B, 'low'], [CUT.girl, 'offer'], [JUMP, 'flip'], [CUT.girl + 3 * B, 'offer'],
    [CUT.laugh, 'laugh'], [SLY, 'offer'], [PAY, 'reach'], [SEE, 'gasp'], [CUT.end, 'laugh']];
  const routine = (T) => { let k = 0; while (k + 1 < ROUTINE.length && ROUTINE[k + 1][0] <= T) k++; return ROUTINE[k]; };
  function seller($, T) {
    const v = $.vendor, [since, pose] = routine(T), j = M.spring(T - since, 0.4, 3);
    v.frame = pose; v.x = VX + 0.006 * Math.sin(Math.PI * T / B); v.y = GROUND; v.flip = pose === 'reach';
    v.rot = (pose === 'flip' ? -4 : pose === 'low' ? 3 : -2) * (1 - j) + 1.2 * Math.sin(Math.PI * T / B);   // a snap kick, and a groove
    if (pose === 'laugh') v.sy = 1 + 0.035 * Math.abs(Math.sin(Math.PI * (T - since) / (B / 2)));   // ha, ha, ha
    if (pose === 'reach') v.rot = 1.5 * Math.sin(TAU * 4 * (T - since)) * M.at(T, since + 0.3, 0.2);   // come on, pay up
    if (pose === 'gasp') v.sy = 1 + 0.06 * (1 - j);
    return [since, pose];
  }
  // the girl: on tiptoe, jumping, sulking, licking, teasing, skipping off
  function kid($, T) {
    const g = $.girl;
    g.x = GX; g.y = GROUND; g.frame = 'reach';
    g.y += 0.024 * Math.abs(Math.sin(Math.PI * T / (B / 2)));                       // little hops on every half beat
    g.rot = -5 * Math.sin(Math.PI * T / B);
    if (T >= CUT.girl + B && T < JUMP) {                                           // down she crouches ...
      const k = EASE.outCubic(M.at(T, CUT.girl + B, JUMP - CUT.girl - B));
      g.sy = 1 - 0.12 * k; g.rot = 4 * k; g.y = GROUND;
    }
    if (T >= JUMP && T < DOWN) {                                                   // ... and jumps, arms up
      const k = M.at(T, JUMP, DOWN - JUMP);
      g.frame = 'jump'; g.rot = 0; g.y = GROUND + 0.16 * Math.sin(Math.PI * k);
      g.sy = 1 + 0.08 * (1 - Math.sin(Math.PI * k));
    }
    if (T >= DOWN && T < REACH) {                                                  // lands in a sulk
      const j = M.spring(T - DOWN, 0.35, 3.5);
      g.frame = 'pout'; g.rot = 0; g.y = GROUND; g.sy = 1 - 0.1 * (1 - j); g.sx = 1 + 0.06 * (1 - j);
      if (T > DOWN + 0.6) g.rot = 2 * Math.sin(TAU * (T - DOWN) / (2 * B));        // and a huffy sway
    }
    if (T >= REACH && T < GRAB) { g.frame = 'reach'; g.y = GROUND + 0.015; g.rot = -4; }
    if (T >= GRAB && T < CUT.coin) {                                               // she has it: a lick on every beat
      g.frame = 'lick'; g.rot = 0; g.y = GROUND;
      g.sy = 1 + 0.02 * Math.abs(Math.sin(Math.PI * (T - GRAB) / B));
    }
    if (T >= CUT.coin && T < CUT.end) {                                            // a wink, a tongue, a coin
      const j = M.spring(T - CUT.coin, 0.4, 3);
      g.frame = 'tease'; g.rot = 3 * (1 - j); g.y = GROUND;
      if (T >= FLICK - 0.12) g.rot = -3 * M.pulse(T, FLICK - 0.12, 0.1, 0.4);       // the flick
    }
    if (T >= CUT.end) {                                                            // off she skips, licking as she goes
      const k = M.at(T, CUT.end + 0.5 * B, CUT.out - CUT.end - 0.5 * B), hop = Math.abs(Math.sin(Math.PI * (T - CUT.end) / B));
      g.frame = 'skip'; g.x = lerp(GX, 1.05, k); g.y = GROUND + 0.035 * hop; g.rot = -4 * Math.sin(Math.PI * (T - CUT.end) / B);
    }
  }
  // the cone: on the paddle, then in her hand
  function cone($, T, [since, pose]) {
    const c = $.cone, v = $.vendor, g = $.girl;
    if (T < GRAB) {
      const at = PADDLE[pose] && v.point(...PADDLE[pose]);
      if (!at) { c.visible = false; return; }
      const sway = 1 - M.spring(T - since, 0.3, 2.5);                              // it lags, then wobbles back upright
      c.rot = (pose === 'flip' ? -28 : pose === 'low' ? 24 : 14) * sway;
      c.put(...SCOOP, ...at);
      if (pose === 'offer') { c.x += 0.014 * Math.cos(TAU * 2 * T); c.y += 0.01 * Math.sin(TAU * 2 * T); }   // he twirls it under her nose
      if (T >= GRAB - 0.15) {                                                      // she grabs it off the paddle
        const k = EASE.inOutSine(M.at(T, GRAB - 0.15, 0.15)), hand = g.point(...HANDS);
        c.x = lerp(c.x, hand[0], k); c.y = lerp(c.y, hand[1] - 0.02, k);
      }
      return;
    }
    const f = FIST[g.frame] || FIST.lick, hand = g.point(...f);
    c.rot = g.frame === 'lick' ? -22 + 6 * Math.sin(Math.PI * (T - GRAB) / B) : g.frame === 'skip' ? -10 : 8;
    c.put(...WAFER, ...hand);
  }
  // the coin: between her fingers, up, over, down onto his fez; it stays there
  const TOP = 0.75;                                 // how high the toss goes (frame units, well above the frame)
  function coin($, T) {
    const c = $.coin, v = $.vendor, g = $.girl;
    if (T < CUT.coin) { c.visible = false; return; }
    c.visible = true;
    if (T < FLICK) { c.put(0.5, 0.5, ...g.point(...PINCH)); return; }
    const fez = (pose) => v.point(...(FEZ[pose] || FEZ.gasp));
    if (T < DING) {                                                                 // a high spinning toss
      const k = M.at(T, FLICK, DING - FLICK), a = PINCH0, b = fez('gasp');
      c.x = lerp(a[0], b[0], k);
      c.y = lerp(a[1], b[1] + COIN * 0.5, k) + 4 * (TOP - Math.max(a[1], b[1])) * k * (1 - k);
      c.sx = Math.max(0.12, Math.abs(Math.cos(TAU * 2.2 * (T - FLICK))));
      return;
    }
    const top = fez(v.frame), d = T - DING;                                         // lands standing on its edge, rocks, stays
    const hop = 0.03 * Math.abs(Math.sin(Math.PI * M.at(d, 0, 0.28))) * (d < 0.28 ? 1 : 0);
    c.rot = 14 * Math.sin(TAU * 2.5 * d) * Math.exp(-3 * d);
    c.put(0.5, 0.95, top[0], top[1] + hop);
  }
  // the bell on the cart: swings after a ring
  const RINGS = [0, LAST];
  function bell($, T) {
    const t0 = RINGS.filter((r) => r <= T).pop() ?? -9, d = T - t0;
    $.bell.rot = 22 * Math.sin(TAU * 1.6 * d) * Math.exp(-1.2 * d);
  }
  // a sparkle: pops, turns, shrinks away
  function spark(p, T, at, [x, y], h = 1) {
    const k = M.at(T, at, 0.45);
    p.visible = k > 0 && k < 1; p.x = x; p.y = y;
    p.scale = h * Math.sin(Math.PI * k) * 1.2; p.rot = 90 * k;
  }
  function everyone($, T) {
    const r = seller($, T);
    kid($, T); cone($, T, r); coin($, T); bell($, T);
    return r;
  }

  // ---------------------------------------------------------------- shot 1, medium: up, down, never quite in reach
  function hook($, cam, t, T) {
    everyone($, T);
    cam.focus = 0.5;
    cam.k = lerp(1.75, 1.55, EASE.outCubic(M.at(t, 0, BAR)));
    cam.x = lerp(0.34, 0.2, EASE.outCubic(M.at(t, 0, BAR))); cam.y = lerp(-0.12, -0.08, M.at(t, 0, BAR));   // a slide across the street
    cam.shake = 0.01 * (M.pulse(T, B, 0.01, 0.2) + M.pulse(T, 2 * B, 0.01, 0.2) + M.pulse(T, 3 * B, 0.01, 0.2));
    inside(cam);
    keep(cam, [$.vendor.point(0, 0), $.girl.point(1, 1), $.cone.point(0.5, 0)]);
  }

  // ---------------------------------------------------------------- shot 2, close: she jumps for it, misses, sulks
  function jump($, cam, t, T) {
    everyone($, T);
    const g = $.girl.point(0.5, 0.5);
    cam.focus = 0.5;
    cam.k = 2.45 + 0.15 * EASE.inOutSine(M.at(t, 0, BAR));
    cam.x = 0.4; cam.y = lerp(-0.12, -0.08, Math.sin(Math.PI * M.at(T, JUMP, DOWN - JUMP)));
    cam.shake = 0.01 * M.pulse(T, DOWN, 0.01, 0.25);
    inside(cam);
    keep(cam, [g, $.girl.point(0.5, 1)]);
  }

  // ---------------------------------------------------------------- shot 3, medium on him: he laughs, then offers again
  function laugh($, cam, t, T) {
    everyone($, T);
    cam.focus = 0.5;
    cam.k = lerp(2.0, 1.85, EASE.inOutSine(M.at(T, SLY, B)));
    cam.x = lerp(0.08, 0.18, EASE.inOutSine(M.at(T, SLY, 0.6 * B))); cam.y = -0.06;
    inside(cam);
    keep(cam, [$.vendor.point(0.5, 0), $.vendor.point(0.5, 1)]);
  }

  // ---------------------------------------------------------------- shot 4, wide: she gets it; he wants paying
  function give($, cam, t, T) {
    everyone($, T);
    const s = $.spark[0];
    spark(s, T, GRAB, $.cone.point(0.5, 0.15), 0.8);
    cam.focus = 0.5;
    cam.k = 1.35 + 0.08 * EASE.inOutSine(M.at(t, 0, CUT.coin - CUT.give));
    cam.x = 0.22; cam.y = -0.1;
    inside(cam);
    keep(cam, [$.vendor.point(0, 0), $.girl.point(1, 1)]);
  }

  // ---------------------------------------------------------------- shot 5, close: a wink, and up goes the coin
  function toss($, cam, t, T) {
    everyone($, T);
    spark($.spark[0], T, CUT.coin + 0.6 * B, $.coin.point(0.5, 0.5), 0.6);
    cam.focus = 0.5;
    cam.k = 2.7;
    cam.x = 0.4;
    cam.y = lerp(-0.12, 0.05, EASE.inOutSine(M.at(T, FLICK, 2 * B)));            // the camera looks up after it
    inside(cam);
    keep(cam, [$.girl.point(0.5, 0.3)]);
  }

  // ---------------------------------------------------------------- shot 6, medium: it comes down on his fez
  function fez($, cam, t, T) {
    everyone($, T);
    const head = $.vendor.point(0.55, 0.12);
    spark($.spark[0], T, DING, $.coin.point(0.5, 0.3), 0.7);
    const s = $.sweat, k = M.at(T, DING + 0.15, 0.9);                              // a spray of sweat drops
    s.visible = k > 0 && k < 1; s.x = head[0] + 0.05 + 0.03 * k; s.y = head[1] + 0.02 * k;
    s.scale = EASE.outBack(M.at(k, 0, 0.3)); s.opacity = 1 - EASE.inQuad(M.at(k, 0.6, 0.4));
    cam.focus = 0.5;
    const push = EASE.inOutSine(M.at(T, DING, 2 * B));                         // both in frame, then in on his face
    cam.k = lerp(2.0, 2.45, push);
    cam.x = lerp(0.2, 0.12, push); cam.y = lerp(-0.04, 0.03, push);
    cam.shake = 0.012 * M.pulse(T, DING, 0.01, 0.3);
    inside(cam);
    keep(cam, [$.vendor.point(0.5, 0), $.vendor.point(0.5, 0.6)]);
  }

  // ---------------------------------------------------------------- shot 7, wide: off she skips; he laughs; the title
  function end($, cam, t, T) {
    everyone($, T);
    const band = $.band;                                                            // a strip of yellow ink slaps on ...
    band.visible = T >= TITLE - 0.12; band.sx = M.back(M.at(T, TITLE - 0.12, 0.2), 1.2); band.rot = -1.5;
    for (const [p, from] of [[$.title, TITLE], [$.kit, TITLE + B]]) {             // ... and the title slams onto it
      p.visible = T >= from; p.reveal = M.at(T, from, 0.4 * B);
    }
    for (const p of [band, $.title, $.kit]) p.y = orient(cam, { wide: p.y, tall: p.y - 0.03 });
    band.sx *= orient(cam, { wide: 1, tall: 0.62 });
    $.title.scale = 1.5 - 0.5 * M.back(M.at(T, TITLE, 0.3), 2.2);
    const ts = [[-0.45, 0.2], [0.55, 0.16], [0.6, 0.0]];
    $.spark.forEach((s, i) => spark(s, T, TITLE + 0.1 + i * 0.12, ts[i], 0.9));
    cam.focus = 0.5;
    cam.k = lerp(1.28, 1.08, EASE.inOutSine(M.at(t, 0, CUT.out - CUT.end)));
    cam.x = lerp(0.08, 0.12, M.at(t, 0, CUT.out - CUT.end)); cam.y = 0.03;
    cam.shake = 0.008 * M.pulse(T, TITLE, 0.01, 0.25) + 0.01 * M.pulse(T, LAST, 0.01, 0.3);
    inside(cam);
    keep(cam, [$.vendor.point(0, 0), $.vendor.point(1, 1)]);
  }

  // ---------------------------------------------------------------- sound: lo-fi drum machine, saw bass, pluck lead
  function sound(S) {
    const { hz } = S;
    S.room({ decay: 1.1, tone: 5200 });
    S.limit({ ceiling: -2 });
    const hit = (o) => ({ env: [[0, 0], [0.002, 1], [o.dur, 0]], ...o });
    const music = (at) => at < STOP - 0.01;
    // the street: a little traffic hum and far-off chatter under it all
    S.noise({ at: 0, dur: CUT.out, color: 'brown', seed: 2, gain: -36, filter: { type: 'lowpass', f: 300 },
      env: [[0, 0], [0.2, 1], [CUT.out - 0.5, 1], [CUT.out, 0]] });

    // drums: kick on 1 and 3 (and the "and" of 3), snare on 2 and 4, hats on the eighths, through a tape-y lowpass
    const kick = (at, g = -8) => S.tone(hit({ at, dur: 0.28, f: [[0, 140], [0.08, 55], [0.28, 42]], gain: g }));
    const snare = (at, g = -16) => { S.noise(hit({ at, dur: 0.16, seed: 7, gain: g, filter: [{ type: 'bandpass', f: 2200, q: 0.8 }], space: 0.2 }));
      S.tone(hit({ at, dur: 0.08, f: [[0, 220], [0.08, 160]], wave: 'triangle', gain: g - 4 })); };
    const hat = (at, g = -27) => S.noise(hit({ at, dur: 0.04, seed: 9, gain: g, filter: { type: 'highpass', f: 7000 }, pan: 0.25 }));
    const bars = Math.round(CUT.out / BAR);
    for (let b = 0; b < bars; b++) {
      const b0 = b * BAR;
      if (b === 1) {                                   // bar 2: the drums stop for the jump, and land with her
        hat(b0); hat(b0 + B / 2); kick(b0); snare(b0 + B); kick(DOWN, -7); snare(DOWN, -14); snare(b0 + 3 * B);
        continue;
      }
      if (b === 5) {                                   // bar 6: only hats while the coin is up
        for (let e = 0; e < 8; e++) if (music(b0 + e * B / 2)) hat(b0 + e * B / 2, e % 2 ? -29 : -26);
        kick(b0); kick(b0 + 2 * B, -11);
        continue;
      }
      for (let e = 0; e < 8; e++) { const at = b0 + e * B / 2; if (music(at)) hat(at, e % 2 ? -29 : -25); }
      [0, 2 * B, 2.5 * B].forEach((d) => music(b0 + d) && kick(b0 + d, d === 2.5 * B ? -12 : -8));
      [B, 3 * B].forEach((d) => music(b0 + d) && snare(b0 + d));
    }
    // bass: a detuned saw, a root a bar (A A C G | A D E A), pumping on the eighths
    const ROOTS = ['A1', 'A1', 'C2', 'G1', 'A1', 'D2', 'E2', 'A1'];
    ROOTS.forEach((n, b) => {
      for (let e = 0; e < 8; e++) {
        const at = b * BAR + e * B / 2;
        if (!music(at) || (b === 1 && at > JUMP - 0.05 && at < DOWN)) continue;
        const f = hz(n) * (e === 7 ? 1.5 : 1);
        [-9, 9].forEach((dt) => S.tone({ at, dur: B / 2 - 0.02, f, detune: dt, wave: 'sawtooth', gain: -21, pan: dt / 30,
          env: [[0, 0], [0.006, 1], [B / 2 - 0.06, 0.55], [B / 2 - 0.02, 0]], filter: { type: 'lowpass', f: [[0, 900], [0.12, 380]] } }));
      }
    });
    // lead: a bright pluck riff in A minor pentatonic; it answers what happens on screen
    const lead = (at, n, g = -15, bright = 0.75) => music(at) && S.pluck({ at, f: hz(n), dur: 0.6, bright, gain: g, pan: -0.15, space: 0.35 });
    const riff = (b0, notes) => notes.forEach(([e, n]) => lead(b0 + e * B / 2, n));
    const TEASE = [[0, 'E5'], [1, 'G5'], [2, 'A5'], [4, 'G5'], [5, 'E5'], [6, 'D5']];
    const ANSWER = [[0, 'C5'], [2, 'D5'], [3, 'E5'], [4, 'A4'], [6, 'C5'], [7, 'A4']];
    riff(0, TEASE); riff(BAR, [[0, 'E5'], [1, 'G5'], [2, 'A5']]);
    riff(CUT.laugh, [[0, 'A5'], [1, 'G5'], [2, 'E5'], [3, 'G5'], [4, 'E5'], [5, 'D5']]);         // ha-ha on the lead too
    riff(CUT.give, ANSWER); riff(CUT.give + BAR, [[0, 'E5'], [2, 'G5'], [3, 'A5']]);
    riff(CUT.end, TEASE); riff(CUT.end + BAR, [[0, 'C6'], [1, 'A5']]);
    // a slide up the lead as the cone goes up, down as it goes low
    const slide = (at, from, to, dur = 0.18, g = -22) => S.tone({ at, dur, f: [[0, from], [dur, to]], wave: 'square', gain: g, pan: 0.2,
      env: [[0, 0], [0.01, 1], [dur, 0]], filter: { type: 'lowpass', f: 3000 } });

    // the bell on the cart: ding at the start and on the last beat
    const ding = (at, g = -14, f = 1250) => [[1, 0], [2.42, -8], [4.1, -15], [5.4, -20]].forEach(([m, d]) => S.tone({ at, dur: 1.6,
      f: f * m, gain: g + d, env: [[0, 0], [0.002, 1], [1.6, 0]], space: 0.5, pan: -0.3 }));
    ding(0); ding(LAST, -12);
    // whooshes on the paddle tricks
    const whoosh = (at, up = true, g = -19) => S.noise({ at: at - 0.06, dur: 0.24, seed: 21, color: 'pink', gain: g, env: [[0, 0], [0.08, 1], [0.24, 0]],
      filter: { type: 'bandpass', f: up ? [[0, 700], [0.24, 2600]] : [[0, 2600], [0.24, 600]], q: 1.2 }, pan: 0.3 });
    whoosh(B); whoosh(2 * B, false); whoosh(3 * B, false); slide(B, 600, 1400); slide(3 * B, 900, 300);
    whoosh(JUMP); whoosh(CUT.girl + 3 * B, false); whoosh(SLY, false, -21);
    // the jump: a boing up, a stamp down, a huff
    S.tone({ at: JUMP, dur: 0.45, f: [[0, 180], [0.45, 700]], wave: 'sine', gain: -15, env: [[0, 0], [0.02, 1], [0.45, 0]], detune: 0 });
    S.tone({ at: JUMP, dur: 0.45, f: [[0, 186], [0.45, 720]], wave: 'triangle', gain: -22, env: [[0, 0], [0.02, 1], [0.45, 0]] });
    S.tone(hit({ at: DOWN, dur: 0.2, f: [[0, 120], [0.2, 50]], gain: -9 }));
    S.noise({ at: DOWN + 0.25, dur: 0.3, seed: 25, gain: -24, env: [[0, 0], [0.05, 1], [0.3, 0]], filter: { type: 'bandpass', f: 900, q: 2 } });
    // the laugh: ha-ha-ha as little falling square blips
    for (let i = 0; i < 6; i++) { const at = CUT.laugh + 0.1 + i * B / 2; if (at < SLY - 0.1)
      S.tone({ at, dur: 0.12, f: [[0, 520 - 25 * i], [0.12, 430 - 25 * i]], wave: 'square', gain: -25, env: [[0, 0], [0.01, 1], [0.12, 0]],
        filter: { type: 'lowpass', f: 1800 }, pan: -0.2 }); }
    // the grab: a sparkle glint and a happy slurp
    const glint = (at, g = -21) => [0, 0.06, 0.12].forEach((d, i) => S.tone({ at: at + d, dur: 0.25, f: 3200 + 700 * i, gain: g - 2 * i,
      env: [[0, 0], [0.003, 1], [0.25, 0]], space: 0.5, pan: 0.4 }));
    glint(GRAB);
    S.noise({ at: GRAB + B, dur: 0.22, seed: 27, gain: -24, env: [[0, 0], [0.05, 1], [0.22, 0]], filter: { type: 'bandpass', f: [[0, 1200], [0.22, 2200]], q: 3 } });
    // paying: his fingers tap, a coin glints, she flicks it: a ting and a spinning whistle up and down
    glint(CUT.coin + 0.6 * B, -20);
    S.tone(hit({ at: FLICK, dur: 0.5, f: 2600, gain: -16, space: 0.4 }));
    S.tone({ at: FLICK, dur: DING - FLICK, f: [[0, 900], [(DING - FLICK) / 2, 1700], [DING - FLICK, 800]], gain: -25,
      env: [[0, 0], [0.1, 1], [DING - FLICK - 0.1, 0.8], [DING - FLICK, 0]], pan: [[0, 0.3], [DING - FLICK, -0.3]] });
    // DING on the fez: a bright coin chime, a bonk, three little sweat drips
    ding(DING, -19, 2100);
    S.tone(hit({ at: DING, dur: 0.12, f: [[0, 300], [0.12, 180]], wave: 'triangle', gain: -17 }));
    [0.2, 0.32, 0.42].forEach((d, i) => S.tone(hit({ at: DING + d, dur: 0.07, f: [[0, 1500 - 200 * i], [0.07, 900 - 150 * i]], gain: -22 })));
    // the end: her shoes skip on the beats, the title slams, the tape stops, one last ding
    for (let T = CUT.end + 0.5 * B; T < STOP; T += B) S.noise(hit({ at: T, dur: 0.05, seed: 31, gain: -25, filter: { type: 'bandpass', f: 3000, q: 2 }, pan: 0.4 }));
    kick(TITLE, -6); S.noise(hit({ at: TITLE, dur: 0.35, seed: 33, gain: -16, filter: { type: 'lowpass', f: 3000 }, space: 0.4 }));
    glint(TITLE + 0.1, -22);
    ['A3', 'C4', 'E4', 'A4'].forEach((n) => S.tone({ at: STOP, dur: B + 0.1, f: [[0, hz(n)], [B, hz(n) * 0.3]], wave: 'sawtooth', gain: -24,
      env: [[0, 1], [B, 0.7], [B + 0.1, 0]], filter: { type: 'lowpass', f: [[0, 2500], [B, 300]] } }));
    kick(LAST, -6);
    S.pluck({ at: LAST, f: hz('A4'), dur: 1.0, bright: 0.8, gain: -14, space: 0.5 });
  }

  return {
    title: 'Dondurma',
    size: [1920, 1080],
    fps: 30,
    fonts: style.fonts,
    look: style.look,
    sets: { street: set },
    shots: [
      { id: 'hook', set: 'street', from: CUT.hook, to: CUT.girl, size: 'medium', move: 'push in', act: hook },
      { id: 'jump', set: 'street', from: CUT.girl, to: CUT.laugh, size: 'close', move: 'tilt', act: jump },
      { id: 'laugh', set: 'street', from: CUT.laugh, to: CUT.give, size: 'medium', move: 'pan', act: laugh },
      { id: 'give', set: 'street', from: CUT.give, to: CUT.coin, size: 'wide', move: 'push in', act: give },
      { id: 'toss', set: 'street', from: CUT.coin, to: CUT.catch, size: 'close', move: 'tilt', act: toss },
      { id: 'fez', set: 'street', from: CUT.catch, to: CUT.end, size: 'medium', move: 'push in', act: fez },
      { id: 'end', set: 'street', from: CUT.end, to: CUT.out, size: 'wide', move: 'pull out', act: end },
    ],
    sound,
  };
};
