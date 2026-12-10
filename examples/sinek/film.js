// Sinek: a 20-second Karagöz shadow play made with cinezhann. A fly lands on a sleeping boatman's nose; his fussy
// neighbour tiptoes in to swat it with a horsehair whisk, smacks the boatman instead and is head-butted off the
// screen. The fly comes back. Every picture is a Nano Banana 3 layer, pose or prop (art/, art/plan.json); until the
// art is in, art.py stand-ins draws labelled cut-outs in the same places, so this file plays from the first day.
import style from './style.json' with { type: 'json' };   // styles.py show karagoz
import stageArt from './art/iskele/pieces.json' with { type: 'json' };
import boatArt from './art/boatman-poses/pieces.json' with { type: 'json' };
import nbrArt from './art/neighbour-poses/pieces.json' with { type: 'json' };
import propArt from './art/props/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, TAU, lerp, layers, poses, keep, orient }) => {
  // ---------------------------------------------------------------- time: the 9/8 of the style, 2+2+2+3 at 96
  const Q = 60 / 96 / 2;                            // one quaver: 0.3125 s
  const BAR = 9 * Q;                                // 2.8125 s
  const GROUPS = [0, 2, 4, 6];                      // where the four groups of a bar start, in quavers
  const CUT = { hook: 0, wide: BAR, raise: 2 * BAR, smack: 3 * BAR, butt: 3 * BAR + 4 * Q, end: 5 * BAR, out: 7 * BAR + 2 * Q };
  const LAND = 6 * Q;                               // the fly lands on the nose (film time)
  const ENTER = CUT.wide;                           // the neighbour comes on, with the whistle
  const STOP = CUT.wide + 5 * Q;                    // and stops behind the sleeper
  const HIT = CUT.smack + Q;                        // the whisk lands
  const BUTT = 4 * BAR + 2 * Q;                     // the head-butt
  const PLOP = CUT.end + 4 * Q;                     // the turban lands on the mooring post
  const BACK = 5 * BAR + 7 * Q;                     // the fly sets off again
  const RELAND = 6 * BAR + 2 * Q;                   // and lands on the nose again
  const TITLE = 6 * BAR + 6 * Q;

  // ---------------------------------------------------------------- art
  const stage = layers(stageArt, 'art/iskele/');
  const GROUND = -0.43;                             // where feet and seats rest: on the planks, below their far edge
  const BX = -0.16, NX = 0.36;                      // the boatman's seat, the neighbour's mark
  const boat = poses(boatArt, 'art/boatman-poses/', { sleep: 'foot', startle: 'foot', stand: 'foot', butt: 'foot', smug: 'foot' });
  const nbr = poses(nbrArt, 'art/neighbour-poses/', { tiptoe: 'foot', raise: 'foot', swing: 'foot', shrug: 'foot', tumble: [0.5, 0.5] });
  const fly = poses(propArt, 'art/props/', { 'fly-up': [0.5, 0.5], 'fly-down': [0.5, 0.5] });
  const prop = (name, more) => ({ src: `art/props/${propArt.pieces[name].src}`, ...more });
  // points measured on the pictures (u, v from the top left): the nose of each pose, the whisk's tip, the brow
  const NOSE = { sleep: [0.64, 0.37], startle: [0.554, 0.207], stand: [0.913, 0.225], butt: [0.932, 0.249], smug: [0.503, 0.215] };   // the tips, measured on the cut-outs
  const BROW = { butt: [0.92, 0.15] };
  const ON = [-0.008, 0.016];                       // where the fly sits: its feet on the top of the nose
  const TIP = { swing: [0.07, 0.6] };
  const HEAD = -0.1;                                 // where the head-butt lunge takes his feet: his fez meets the belly              // the middle of the whisk's hair
  const POST = [0.554, -0.267];                     // the top of the mooring post (layer post)
  const one = { depth: 0.5 };                       // a shadow play is one plane: everything is pressed on the screen

  const set = { pieces: {
    plate: { ...stage.plate, ...one, z: -3, extend: 'clamp', shadow: false },
    tree: { ...stage.tree, ...one, z: -2 },
    house: { ...stage.house, ...one, z: -2 },
    post: { ...stage.post, ...one, z: -1.5 },
    planks: { ...stage.planks, ...one, z: -1 },
    zzz: prop('zzz', { at: [0, 0], h: 0.055, ...one, z: 1, visible: false }),
    boatman: { frames: boat, at: [BX, GROUND], h: 0.335, ...one },        // sitting; standing he is 0.46
    neighbour: { frames: nbr, at: [1.3, GROUND], h: 0.63, ...one, visible: false },   // on tiptoe; standing 0.6
    turban: prop('turban', { at: [0, 0], h: 0.1, ...one, z: 1, visible: false }),
    fly: { frames: fly, at: [-1, 0.3], h: 0.036, ...one, z: 3 },
    star: prop('star', { at: [0, 0], h: 0.2, ...one, z: 4, visible: false, shadow: false }),
    title: { text: 'Sinek', font: style.type.font, weight: style.type.weight, fill: style.type.color, at: [0, 0.3], h: 0.1,
      align: 'center', by: 'letter', screen: true, depth: 1, visible: false, shadow: false },
    kit: { text: 'cinezhann', font: style.type.font, weight: style.type.weight, fill: style.type.color, at: [0, 0.215], h: 0.03,
      align: 'center', by: 'letter', screen: true, depth: 1, visible: false, shadow: false },
  } };

  // ---------------------------------------------------------------- what runs on through every shot
  // The fly: a buzzing loop between its landings. Its path is a pure function of film time, so the sound reads the same.
  const BUZZ = [[0, LAND], [CUT.wide + 1.2, CUT.wide + 1.55], [HIT, HIT + 0.9], [BACK, RELAND]];
  const flying = (T) => BUZZ.some(([a, b]) => T >= a && T < b);
  function flyAt($, T) {
    const f = $.fly, nose = $.boatman.point(...NOSE[$.boatman.frame || 'sleep']);
    f.frame = M.cycle(T, 1 / 30, ['fly-up', 'fly-down']);
    if (T < LAND) {                                 // already in the air on frame one: two loops and a landing
      const k = EASE.inOutSine(M.at(T, 0, LAND));
      const [x, y] = M.arc(k, -0.62, 0.22, nose[0] + ON[0], nose[1] + ON[1], -0.35);
      f.x = x + 0.07 * Math.sin(TAU * 2 * k) * (1 - k); f.y = y + 0.06 * Math.cos(TAU * 2 * k) * (1 - k);
      f.rot = 10 * Math.sin(T * 17);
    } else if (T < HIT) {                           // on the nose, with one hop in the wide shot
      const hop = M.pulse(T, BUZZ[1][0] + 0.17, 0.17, 0.18);
      f.x = nose[0] + ON[0]; f.y = nose[1] + ON[1] + 0.09 * hop;
      if (!flying(T)) f.frame = 'fly-down';
    } else if (T < BACK) {                          // swatted off: up and away to the left, out of the screen
      const k = EASE.outCubic(M.at(T, HIT, 0.9));
      [f.x, f.y] = M.arc(k, nose[0], nose[1], -1.1, 0.55, 0.4);
      f.rot = -25 + 30 * Math.sin(T * 23);
      f.visible = T < HIT + 0.9;
    } else {                                        // back in from the right, one loop over the tree, down on the nose
      const k = EASE.inOutSine(M.at(T, BACK, RELAND - BACK));
      const [x, y] = M.arc(k, 1.05, 0.35, nose[0] + ON[0], nose[1] + ON[1], 0.3);
      f.x = T < RELAND ? x + 0.05 * Math.sin(TAU * 1.5 * k) * (1 - k) : nose[0] + ON[0];
      f.y = T < RELAND ? y : nose[1] + ON[1];
      if (T >= RELAND) f.frame = 'fly-down';
    }
  }
  // the sleeper breathes on the bar: in for four quavers, out for five, and a puff of snore floats up
  function snore($, T) {
    const b = $.boatman, u = (T % BAR) / BAR;
    const breath = u < 4 / 9 ? EASE.inOutSine(u * 9 / 4) : 1 - EASE.inOutSine((u - 4 / 9) * 9 / 5);
    b.sy = 1 + 0.035 * breath; b.sx = 1 + 0.02 * breath;
    const z = $.zzz, w = ((T - 4 * Q) % BAR + BAR) % BAR / BAR;
    const top = b.point(0.75, 0.05);
    z.visible = true;
    z.x = top[0] + 0.05 + 0.08 * w; z.y = top[1] + 0.02 + 0.12 * w;
    z.opacity = Math.sin(Math.PI * Math.min(1, w * 1.4)) * 0.9; z.scale = 0.6 + 0.6 * w;
  }
  const at = (p, frame, x, y = GROUND) => { p.frame = frame; p.x = x; p.y = y; p.visible = true; };

  // ---------------------------------------------------------------- shot 1, the hook: a fly lands on a sleeping nose
  function hook($, cam, t, T) {
    at($.boatman, 'sleep', BX);
    snore($, T);
    flyAt($, T);
    const twitch = M.pulse(T, LAND + 0.25, 0.05, 0.25);
    $.boatman.rot = 3 * twitch * Math.sin(T * 40);
    const nose = $.boatman.point(...NOSE.sleep), f = $.fly.point(0.5, 0.5);
    // close on the fly from frame one, chasing it along the house front, handing over to the nose as it lands
    const land = EASE.inOutSine(M.at(t, LAND - 0.55, 0.85));
    cam.focus = 0.5;
    cam.k = lerp(2.7, 1.9, land) + 0.25 * EASE.inOutSine(M.at(t, LAND + 0.3, BAR - LAND - 0.3));
    const hw = 0.889 / cam.k, hh = 0.5 / cam.k;
    cam.x = Math.max(-0.889 + hw, lerp(f[0] + 0.04, nose[0] - 0.06, land));
    cam.y = Math.min(0.5 - hh, Math.max(-0.5 + hh, lerp(f[1] - 0.02, nose[1] - 0.06, land)));   // never off the screen
    keep(cam, [f, nose]);
  }

  // ---------------------------------------------------------------- shot 2, the whole screen: the neighbour creeps in
  function wide($, cam, t, T) {
    at($.boatman, 'sleep', BX);
    snore($, T);
    const n = $.neighbour, k = M.at(T, ENTER, STOP - ENTER);
    at(n, 'tiptoe', lerp(1.15, NX, EASE.outSine(k)));
    n.y += 0.025 * Math.abs(Math.sin(Math.PI * (T - ENTER) / Q)) * (1 - M.at(T, STOP - Q, Q));   // a step every quaver
    n.rot = -4 * Math.sin(Math.PI * (T - ENTER) / Q) * (1 - k);
    flyAt($, T);
    cam.focus = 0.5; cam.k = 1;
    keep(cam, [$.boatman.point(0, 0), $.neighbour.point(1, 1)]);
  }

  // ---------------------------------------------------------------- shot 3, close: up goes the whisk
  function raise($, cam, t, T) {
    at($.boatman, 'sleep', BX);
    snore($, T);
    const n = $.neighbour, up = M.anticipate(M.at(t, Q, 4 * Q), 0.25, 0.3);
    at(n, up > 0.05 ? 'raise' : 'tiptoe', NX);
    n.sy = 1 + 0.06 * Math.max(0, up); n.rot = 3 * Math.sin(T * 7) * M.at(t, 5 * Q, 4 * Q);    // on tiptoe, wobbling
    flyAt($, T);
    const head = n.point(0.5, 0.12);
    cam.focus = 0.5; cam.k = 2.2 + 0.35 * EASE.inSine(M.at(t, 0, BAR));
    cam.x = lerp(head[0] - 0.05, head[0] - 0.12, M.at(t, 0, BAR)); cam.y = head[1] - 0.12;
    keep(cam, [n.point(0, 0), n.point(1, 0.4)]);
  }

  // ---------------------------------------------------------------- shot 4, extreme close: SMACK
  function smack($, cam, t, T) {
    const b = $.boatman, woke = T >= HIT;
    at(b, woke ? 'startle' : 'sleep', BX);
    if (!woke) snore($, T);
    const jolt = M.spring(T - HIT, 0.3, 5);
    if (woke) { b.y += 0.05 * (1 - jolt); b.rot = -8 * (1 - jolt); }
    const nose = b.point(...NOSE[woke ? 'startle' : 'sleep']);
    const n = $.neighbour, k = EASE.inCubic(M.at(T, CUT.smack, Q));
    n.visible = true; n.frame = 'swing';
    n.put(...TIP.swing, lerp(nose[0] + 0.25, nose[0] + 0.01, k), lerp(nose[1] + 0.45, nose[1] + 0.02, k));
    if (woke) n.put(...TIP.swing, nose[0] + 0.01 + 0.04 * (1 - jolt), nose[1] + 0.02 + 0.03 * (1 - jolt));
    flyAt($, T);
    const s = $.star, flash = M.pulse(T, HIT, 0.02, 0.3);
    s.visible = flash > 0.01; [s.x, s.y] = nose; s.scale = 0.5 + 0.8 * flash; s.rot = 40 * (T - HIT); s.opacity = flash;
    cam.focus = 0.5; cam.k = 3.4; cam.x = nose[0] - 0.02; cam.y = nose[1] - 0.04;
    cam.shake = 0.03 * M.pulse(T, HIT, 0.01, 0.4);
  }

  // ---------------------------------------------------------------- shot 5, the two of them: the head-butt
  function butt($, cam, t, T) {
    const b = $.boatman, n = $.neighbour;
    const upK = EASE.outBack(M.at(t, 0, 2 * Q));
    at(b, T < CUT.butt + 2 * Q ? 'startle' : 'stand', BX + 0.02 * upK);
    at(n, 'shrug', NX - 0.08);
    n.rot = 4 * Math.sin(T * 6) * M.at(t, 2 * Q, Q);                                   // an innocent sway
    if (T >= BUTT - 2 * Q) {                         // the wind-up, the lunge, the hit
      const lunge = M.anticipate(M.at(T, BUTT - 2 * Q, 2 * Q), 0.3, 0.6);
      b.frame = 'butt'; b.x = lerp(BX, HEAD, Math.max(0, lunge)) - 0.05 * Math.min(0, lunge) * -1;   // his head meets the belly
      b.rot = -6 * Math.max(0, lunge);
      if (T >= BUTT) b.x = lerp(HEAD, BX + 0.05, EASE.inOutSine(M.at(T, BUTT + 3 * Q, 3 * Q)));
      if (T >= BUTT + 2 * Q) {                       // straightens up, slides back on his rod, bobs to the beat, pleased
        b.frame = 'stand';
        const bob = M.pulse(((T - BUTT) % (3 * Q)), 0, 0.03, 0.2);
        b.rot = 2.5 * Math.sin(TAU * (T - BUTT) / (6 * Q)); b.sy = 1 - 0.04 * bob; b.y = GROUND + 0.015 * bob;
      }
    }
    if (T >= BUTT) {                                 // off he goes, head over heels, the turban on its own
      const k = M.at(T, BUTT, 6 * Q);                // a long, slow arc, so the eye can follow him off the screen
      n.frame = 'tumble'; n.visible = k < 1;
      [n.x, n.y] = M.arc(EASE.outSine(k), NX - 0.08, GROUND + 0.28, 1.15, -0.02, 0.16);   // low, so he stays in the frame
      n.rot = -620 * k;
      const tb = $.turban, kt = M.at(T, BUTT, 5 * Q);
      tb.visible = kt < 1; [tb.x, tb.y] = M.arc(EASE.outSine(kt), NX - 0.05, GROUND + 0.55, 0.8, 0.95, 0.25); tb.rot = 360 * kt;
      const s = $.star, flash = M.pulse(T, BUTT, 0.02, 0.25);
      s.visible = flash > 0.01; [s.x, s.y] = b.point(...BROW.butt); s.scale = 0.4 + 0.6 * flash; s.opacity = flash;
    }
    flyAt($, T);
    cam.focus = 0.5; cam.k = 1.55; cam.y = GROUND + 0.27;
    cam.x = lerp(0.02, 0.14, EASE.inOutSine(M.at(t, 0, CUT.end - CUT.butt)));
    cam.shake = 0.02 * M.pulse(T, BUTT, 0.01, 0.35);
    keep(cam, T < BUTT ? [b.point(0, 0), n.point(1, 1)] : [b.point(0, 0), b.point(1, 1)]);   // the two of them, then the winner
  }

  // ---------------------------------------------------------------- shot 6, the whole screen again: peace, then the fly
  function end($, cam, t, T) {
    const b = $.boatman, sit = M.at(t, Q, 2 * Q);
    at(b, sit < 0.5 ? 'stand' : 'smug', BX);
    b.sy = 1 - 0.08 * M.pulse(t, 2 * Q, 0.05, 0.2);                                  // flops down
    const tb = $.turban, fall = M.at(T, PLOP - 0.7, 0.7);
    tb.visible = true; tb.x = POST[0]; tb.y = lerp(0.75, POST[1] + 0.04, EASE.inQuad(fall));
    tb.sy = 1 - 0.25 * M.pulse(T, PLOP, 0.02, 0.25); tb.rot = 6 * Math.sin(T * 3) * M.at(T, PLOP, 1);
    if (T >= RELAND) {                               // it lands again: he jolts awake, frozen, shaking with rage
      const jolt = M.spring(T - RELAND, 0.25, 5);
      b.frame = 'startle'; b.sy = 1; b.y = GROUND + 0.04 * (1 - jolt);
      b.rot = -5 * (1 - jolt) + 1.5 * Math.sin(T * 50) * M.at(T, RELAND + 0.3, 0.2);
    }
    flyAt($, T);
    for (const [p, from] of [[$.title, TITLE], [$.kit, TITLE + 2 * Q]]) {
      p.visible = T >= from; p.reveal = M.at(T, from, 2 * Q);
      p.y = orient(cam, { wide: p.y, tall: p.y - 0.02 });
    }
    // the wide peace pulls out; the landing punches in on the nose; the title pulls back out to the whole screen
    cam.focus = 0.5;
    const wideK = lerp(1.25, 1, EASE.inOutSine(M.at(t, 0, RELAND - CUT.end))), wideY = lerp(-0.05, 0, M.at(t, 0, 3 * BAR));
    const nose = b.point(...NOSE[b.frame]);
    const punch = EASE.outCubic(M.at(T, RELAND, 0.22)) * (1 - EASE.inOutCubic(M.at(T, TITLE - 0.35, 0.6)));
    cam.k = lerp(wideK, 2.3, punch);
    cam.x = lerp(0, nose[0] + 0.05, punch); cam.y = lerp(wideY, Math.max(-0.5 + 0.5 / cam.k, nose[1] - 0.04), punch);
    keep(cam, [b.point(0, 0), b.point(1, 1)]);
  }

  // ---------------------------------------------------------------- sound: def, zil, a reed whistle, saz in hicaz
  function sound(S) {
    const { hz } = S;
    S.room({ decay: 1.6, tone: 3200 });
    S.limit({ ceiling: -2 });
    const hit = (o) => ({ env: [[0, 0], [0.002, 1], [o.dur, 0]], ...o });
    // the theatre: a lamp's soft hiss under it all, a little louder in the wide shots
    S.noise({ at: 0, dur: CUT.out, color: 'pink', seed: 2, gain: -42, filter: [{ type: 'highpass', f: 300 }, { type: 'lowpass', f: 4000 }],
      env: [[0, 1], [CUT.out - 0.5, 1], [CUT.out, 0]] });

    // def (frame drum): düm deep in the skin, tek on the rim
    const dum = (at, g = -9) => {
      S.tone(hit({ at, dur: 0.32, f: [[0, 118], [0.05, 84], [0.32, 70]], gain: g, space: 0.15 }));
      S.noise(hit({ at, dur: 0.06, seed: 7, gain: g - 12, filter: { type: 'lowpass', f: 900 } }));
    };
    const tek = (at, g = -16, seed = 9) => {
      S.noise(hit({ at, dur: 0.07, seed, gain: g, filter: [{ type: 'bandpass', f: 3200, q: 1.3 }], space: 0.2, pan: 0.15 }));
      S.tone(hit({ at, dur: 0.06, f: 620, wave: 'triangle', gain: g - 8, pan: 0.15 }));
    };
    // zil: small cymbals, a cluster of bright inharmonic partials ringing long
    const zil = (at, g = -20, ring = 0.9, pan = -0.25) => [2730, 3920, 5410, 7120, 8650].forEach((f, i) =>
      S.tone({ at, dur: ring, f: f * (1 + 0.003 * i), gain: g - 3 * i, pan, space: 0.35, env: [[0, 0], [0.003, 1], [ring * 0.25, 0.4], [ring, 0]] }));
    // nareke: a buzzy reed whistle with a wide vibrato, sliding up into its note
    const nareke = (at, notes, g = -17) => {
      let t = at;
      for (const [n, d] of notes) {
        const f = hz(n), vib = [];
        for (let u = 0; u <= d + 1e-9; u += 0.02) vib.push([u, f * (u < 0.06 ? 0.9 + 1.7 * u : 1) * (1 + 0.018 * Math.sin(TAU * 6.5 * u))]);
        const v = { at: t, dur: d, f: vib, env: [[0, 0], [0.04, 1], [d - 0.05, 0.85], [d, 0]], space: 0.3, pan: 0.3 };
        S.tone({ ...v, wave: 'square', gain: g, filter: [{ type: 'bandpass', f: 2.2 * f, q: 0.9 }, { type: 'lowpass', f: 5000 }] });
        S.tone({ ...v, wave: 'sine', gain: g - 4 });
        S.noise({ ...v, f: undefined, seed: 17, gain: g - 18, filter: { type: 'bandpass', f: 3 * f, q: 2 } });
        t += d;
      }
    };
    // saz: plucked, in D hicaz (D Eb F# G A Bb C)
    const saz = (at, n, g = -12, ring = 0.9) => S.pluck({ at, f: hz(n), dur: ring, bright: 0.55, gain: g, pan: -0.15, space: 0.25 });
    const LINE = [['D4', 0], ['Eb4', 2], ['F#4', 3], ['G4', 4], ['F#4', 6], ['Eb4', 7], ['D4', 8]];
    const LINE2 = [['A4', 0], ['Bb4', 2], ['A4', 3], ['G4', 4], ['F#4', 6], ['G4', 7], ['A4', 8]];

    // the beat, bar by bar: full in 1-2 and 6-7, thinner as the whisk goes up, nothing in the breath before the hit
    const bars = Math.ceil(CUT.out / BAR);
    for (let k = 0; k < bars; k++) {
      const b0 = k * BAR;
      const quiet = k === 2, gone = k === 3;
      if (gone) continue;
      [[0, 'd'], [2, 't'], [4, 't'], [6, 'd'], [8, 't']].forEach(([q, kind], i) => {
        const at = b0 + q * Q;
        if (at >= CUT.out - 0.05) return;
        if (quiet && q >= 6) return;                // the last group of bar 3 is silent: the whisk is up
        if (kind === 'd') dum(at, quiet ? -11 : -9); else tek(at, quiet ? -18 : -16, 9 + i);
      });
      if (quiet) for (let q = 0; q < 6; q += 0.5) saz(b0 + q * Q, q % 1 ? 'Eb4' : 'D4', -15 + 1.2 * q, 0.4);   // a tremolo that climbs with the whisk
      zil(b0, quiet ? -24 : -22);
      if (k === 0 || k === 1 || k === 5) LINE.forEach(([n, q]) => saz(b0 + q * Q, n, -13));
      if (k === 4 || k === 6) LINE2.forEach(([n, q]) => b0 + q * Q < CUT.out - 0.2 && saz(b0 + q * Q, n, -13));
    }

    // the fly: a sawtooth buzz that gets louder near the nose, panned where the fly is (the same path as the picture)
    for (const [a, b] of BUZZ) {
      const d = b - a, f = [], env = [[0, 0], [0.04, 1], [Math.max(0.05, d - 0.05), 1], [d, 0]];
      for (let u = 0; u <= d + 1e-9; u += 0.03) f.push([u, 205 + 25 * Math.sin(TAU * 3.1 * (a + u)) + 12 * Math.sin(TAU * 11 * (a + u))]);
      S.tone({ at: a, dur: d, f, wave: 'sawtooth', gain: -24, env, filter: [{ type: 'bandpass', f: 1500, q: 0.7 }, { type: 'highpass', f: 220 }], pan: a > 10 ? 0.4 : -0.4 });
      S.tone({ at: a, dur: d, f: f.map(([u, v]) => [u, v * 2.01]), wave: 'square', gain: -36, env, filter: { type: 'bandpass', f: 2600, q: 1 } });
    }
    // the snore: in through the nose, out with a rattle, on the bar, while he sleeps
    for (let T = 0; T < HIT - 0.1; T += BAR) {
      S.noise({ at: T, dur: 4 * Q, seed: 23, color: 'pink', gain: -24, env: [[0, 0], [4 * Q * 0.8, 1], [4 * Q, 0]],
        filter: [{ type: 'bandpass', f: [[0, 500], [4 * Q, 900]], q: 0.8 }] });
      const d = Math.min(5 * Q, HIT - (T + 4 * Q));
      if (d > 0.1) S.tone({ at: T + 4 * Q, dur: d, f: [[0, 74], [d, 60]], wave: 'sawtooth', gain: -21, env: [[0, 0], [0.08, 1], [d * 0.7, 0.6], [d, 0]],
        filter: [{ type: 'lowpass', f: 420 }, { type: 'peaking', f: 180, q: 1.2, gain: 6 }] });
    }
    // the neighbour: his whistle as he comes on, tiptoes on the quavers, the whisk going up
    nareke(ENTER, [['A5', 0.22], ['Bb5', 0.16], ['A5', 0.42]]);
    for (let T = ENTER; T < STOP; T += Q) S.noise(hit({ at: T + 0.02, dur: 0.035, seed: 31, gain: -30, pan: 0.35, filter: { type: 'bandpass', f: 2400, q: 2 } }));
    S.noise({ at: CUT.raise + Q, dur: 4 * Q, seed: 41, gain: -27, env: [[0, 0], [4 * Q, 1]], filter: { type: 'bandpass', f: [[0, 600], [4 * Q, 2400]], q: 1.5 } });
    // SMACK: the swish down, the crack, the zil, his yelp
    S.noise({ at: CUT.smack, dur: Q, seed: 43, gain: -14, env: [[0, 0], [Q, 1]], filter: { type: 'bandpass', f: [[0, 800], [Q, 3500]], q: 1.2 } });
    S.noise(hit({ at: HIT, dur: 0.09, seed: 47, gain: -7, filter: { type: 'highpass', f: 900 }, space: 0.2 }));
    S.tone(hit({ at: HIT, dur: 0.2, f: [[0, 160], [0.2, 60]], gain: -7 }));
    zil(HIT + 0.02, -17, 1.4, 0);
    S.tone({ at: HIT + 0.08, dur: 0.35, f: [[0, 300], [0.1, 520], [0.35, 380]], wave: 'sawtooth', gain: -20, env: [[0, 0], [0.03, 1], [0.35, 0]],
      filter: [{ type: 'bandpass', f: 1200, q: 1 }] });
    // the head-butt: a wind-up creak, the knock, a spring, his whistle falling away
    S.noise({ at: BUTT - 2 * Q, dur: 2 * Q, seed: 53, gain: -26, env: [[0, 0], [2 * Q, 1]], filter: { type: 'bandpass', f: [[0, 300], [2 * Q, 900]], q: 4 } });
    S.tone(hit({ at: BUTT, dur: 0.16, f: [[0, 540], [0.16, 260]], wave: 'triangle', gain: -6, space: 0.3 }));
    S.noise(hit({ at: BUTT, dur: 0.05, seed: 59, gain: -9, filter: { type: 'bandpass', f: 1800, q: 1.4 } }));
    dum(BUTT, -5);
    const boing = [];
    for (let u = 0; u <= 0.7; u += 0.01) boing.push([u, 180 + 140 * Math.exp(-u * 4) * Math.sin(TAU * 9 * u) + 60 * u]);
    S.tone({ at: BUTT + 0.05, dur: 0.7, f: boing, wave: 'sine', gain: -14, env: [[0, 0], [0.01, 1], [0.7, 0]] });
    S.tone({ at: BUTT + 0.1, dur: 0.9, f: [[0, hz('D6')], [0.9, hz('D4')]], wave: 'square', gain: -22, pan: 0.6, env: [[0, 0], [0.05, 1], [0.9, 0]],
      filter: { type: 'bandpass', f: 1800, q: 0.8 }, space: 0.4 });
    // peace: the turban plops on the post; the fly; the title on the last downbeat
    S.tone(hit({ at: PLOP, dur: 0.14, f: [[0, 210], [0.14, 120]], gain: -12 }));
    S.noise(hit({ at: PLOP, dur: 0.08, seed: 61, gain: -20, filter: { type: 'lowpass', f: 1200 } }));
    tek(RELAND, -10, 71); dum(RELAND + 0.02, -10);                                      // the punch-in
    nareke(RELAND + 0.3, [['F#5', 0.18], ['Eb5', 0.5]], -20);                         // the sigh of a man who gave up
    zil(TITLE, -16, 1.6, 0);
    dum(TITLE, -7);
  }

  return {
    title: 'Sinek',
    size: [1920, 1080],
    fps: 30,
    fonts: style.fonts,
    look: style.look,
    sets: { stage: set },
    shots: [
      { id: 'hook', set: 'stage', from: CUT.hook, to: CUT.wide, size: 'medium', move: 'push in', act: hook },
      { id: 'creep', set: 'stage', from: CUT.wide, to: CUT.raise, size: 'wide', move: 'still', act: wide },
      { id: 'raise', set: 'stage', from: CUT.raise, to: CUT.smack, size: 'close', move: 'push in', act: raise },
      { id: 'smack', set: 'stage', from: CUT.smack, to: CUT.butt, size: 'extreme close', move: 'shake', act: smack },
      { id: 'butt', set: 'stage', from: CUT.butt, to: CUT.end, size: 'medium', move: 'pan', act: butt },
      { id: 'end', set: 'stage', from: CUT.end, to: CUT.out, size: 'wide', move: 'pull out', act: end },
    ],
    sound,
  };
};
