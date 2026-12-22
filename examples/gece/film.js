// Gece ("night"): the power fails in a neon street, and one sign comes back first. 7.2 seconds, one street, one courier,
// four neon letters.
import streetArt from './art/street/pieces.json' with { type: 'json' };
import courierArt from './art/courier-poses/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, lerp, clamp, noise1, layers, poses, keep, orient }) => {
  const BEAT = 0.6;                                         // 100 BPM: every cut, step and light below sits on this grid
  const at = (beat) => beat * BEAT;
  const CUT = { stride: 0, lookup: at(5), sign: at(7), end: at(12) };
  const BLACKOUT = at(6), CATCH = [7.5, 8, 8.5, 9].map(at), TRIP = at(9.5), BACK = at(10);
  const MAGENTA = '#ff2fb1', GROUND = -0.44;
  const twos = (t) => M.hold(t, 15);

  const street = layers(streetArt, 'art/street/');
  const rain = (src, h, depth, opacity) => ({ src, at: [0, 0], h, depth, opacity, extend: 'repeat', copies: 2, shadow: false });
  const letters = (h, more) => ({ text: 'G', font: 'Righteous', weight: 400, h, at: [0, 0], depth: 0.42, copies: 4, fill: 'none', shadow: false, ...more });
  const H = 0.36;                                           // the letters of the sign

  const set = {
    pieces: {
      street: { ...street.street, depth: 0.14, extend: 'mirror', shadow: false },
      wet: letters(H, { stroke: MAGENTA, strokeWidth: 0.12, depth: 0.3, grid: [1, 16] }),            // the sign in the wet road
      gantry: { src: 'art/fx/gantry.webp', at: [0, 0], w: 2.4, depth: 0.42, copies: 2, shadow: false },
      halo: letters(H, { stroke: MAGENTA, strokeWidth: 0.24 }),
      plate: letters(H, { fill: '#0d0a1c', stroke: '#2b2347', strokeWidth: 0.07 }),                 // the dark letters with their unlit tubes
      tube: letters(H, { stroke: MAGENTA, strokeWidth: 0.08 }),
      core: letters(H, { stroke: '#ffe3f4', strokeWidth: 0.03 }),
      rainMid: rain('art/fx/rain_mid.png', 1.55, 0.56, 0.55),
      courier: { frames: poses(courierArt, 'art/courier-poses/', { stand: 'foot', stride: 'foot', lookup: 'foot' }), at: [0, GROUND], h: 0.62, depth: 0.66, shadow: false },
      rainNear: rain('art/fx/rain_near.png', 1.65, 0.74, 0.48),
    },
  };

  // Two copies of one picture, one above the other, fall along the slant of the streaks. The copy that has left the frame
  // goes back on top where nobody sees it, so the rain never jumps.
  const fall = (copies, h, speed, T) => copies.forEach((p, n) => {
    const down = ((T * speed) / h % 1 - n) * h;
    p.x = -0.16 * down; p.y = -down;
  });
  const weather = ($, T) => { fall($.rainMid, 1.55, 2.6, T); fall($.rainNear, 1.65, 3.9, T); };

  // Steps with feet that hold: on the beat the front heel lands (stride), on the half beat the body passes over that
  // same foot (stand). One step is as long as the two feet of the stride are apart.
  const STEP = 0.19;
  function walk(p, t, x0, y = GROUND) {
    const half = t / (BEAT / 2), n = Math.floor(half / 2), k = half % 1, stride = Math.floor(half) % 2 === 0;
    p.frame = stride ? 'stride' : 'stand';
    p.rot = lerp(3, -3, k);
    p.put(stride ? 0.74 : 0.6, 0.98, x0 + n * STEP * p.scale, y);
  }

  // ---------------------------------------------------------------- the light
  // How bright letter n burns, 0..1: it catches with a stutter on its own half beat, trips with the others, and holds.
  const STUTTER = [1, 0.2, 0, 0.9, 0.3, 1];
  const stutter = (t) => STUTTER[Math.floor(t * 30)] ?? 1;
  function burns(n, T) {
    if (T < CATCH[n] || (T >= TRIP && T < BACK)) return T >= TRIP + 0.13 && T < TRIP + 0.2 ? 0.5 : 0;
    return T < BACK ? stutter(T - CATCH[n]) : 0.94 + 0.06 * noise1(T * 9, n);
  }
  // How dark the street is, 0..1
  const dark = (T) => (T < CUT.lookup ? 0 : T < BLACKOUT ? 0.55 * (noise1(T * 14, 5) > 0.05 ? 1 : 0) : T < BACK ? 1 : 1 - stutter(T - BACK));

  function light($, T) {
    const d = dark(T), lit = CATCH.reduce((sum, _, n) => sum + burns(n, T), 0) / 4, glow = T < BACK ? lit : 0.35;
    $.street.tint = [`rgb(${Math.round(5 + 34 * glow)}, 4, ${Math.round(12 + 26 * glow)})`, d * lerp(0.9, 0.66, lit)];
    $.courier.tint = d > 0.5 ? [glow > 0.1 ? '#4a1036' : '#05050a', d * lerp(0.55, 0.3, lit)] : null;
    for (const p of $.gantry) p.tint = [MAGENTA, 0.3 * lit];
  }

  // The sign: four letters in a row over the street, or two over two (GE / CE) in a tall frame.
  function sign($, cam, T) {
    const pitch = orient(cam, { wide: 0.33, tall: 0.23 }), size = orient(cam, { wide: 1, tall: 0.72 }), y0 = orient(cam, { wide: 0.2, tall: 0.165 });
    const spots = orient(cam, { wide: [[-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0]], tall: [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]] });
    spots.forEach(([u, v], n) => {
      const x = u * pitch, y = y0 + v * pitch, b = burns(n, T);
      for (const [name, opacity] of [['halo', 0.8 * b], ['plate', 1], ['tube', b], ['core', b]]) Object.assign($[name][n], { text: 'GECE'[n], x, y, scale: size, opacity });
      $.halo[n].blur = 36;
      Object.assign($.wet[n], { text: 'GECE'[n], x: x * 0.96, y: -0.2 - (y + 0.2) * 0.45, sx: size, sy: -0.42 * size, blur: 11, opacity: 0.4 * b,
        wave: { amp: 0.007, len: 0.045, phase: T * 1.4 + n, axis: 'y' } });
    });
    $.gantry.forEach((g, n) => { g.y = y0 + orient(cam, { wide: [0, 9], tall: [0.5, -0.5] })[n] * pitch; });
  }

  const box = (p) => [p.point(0, 0), p.point(1, 1)];

  // ---------------------------------------------------------------- the shots
  function stride($, cam, t, T) {
    const k = EASE.inOutSine(M.at(t, 0, CUT.lookup)), c = $.courier;
    Object.assign(cam, { focus: 0.66, aperture: 0.38, x: lerp(-0.3, 0.06, k), y: lerp(-0.01, -0.05, k), k: lerp(1.06, 1.3, k), shake: 0.0022 });
    walk(c, Math.min(twos(t), at(4.5) + 0.12), -0.66);
    weather($, T); light($, T); sign($, cam, T);
    keep(cam, box(c));
  }

  function lookup($, cam, t, T) {
    const c = $.courier, k = M.at(t, 0, CUT.sign - CUT.lookup), up = BLACKOUT + 0.14 - CUT.lookup;
    Object.assign(cam, { focus: 0.66, aperture: 0.7, x: lerp(0.1, 0.17, k), y: lerp(-0.03, 0.05, EASE.inOutSine(k)), k: lerp(1.62, 1.8, k), orbit: lerp(0, -5, k), shake: 0.0022 });
    c.frame = twos(t) < up ? 'stand' : 'lookup';
    c.rot = t < up ? 1.6 * EASE.outCubic(M.at(twos(t), up - 0.2, 0.2)) : lerp(-1.5, 2, M.back(M.at(twos(t), up, 0.4), 2));       // a dip, then the head goes up
    c.put(c.frame === 'stand' ? 0.6 : 0.34, 0.98, 0.1, GROUND);
    weather($, T); light($, T); sign($, cam, T);
    keep(cam, box(c));
  }

  function neon($, cam, t, T) {
    const c = $.courier, k = M.at(t, 0, CUT.end - CUT.sign), kick = M.pulse(T, BACK, 0.05, 0.5);
    Object.assign(cam, { focus: 0.42, aperture: 0.16, y: -0.02, k: lerp(1.08, 1.17, EASE.inOutSine(k)) + 0.04 * kick, rise: lerp(-5, -2, k), shake: 0.0018 + 0.012 * kick });
    c.scale = 0.56;
    const x = orient(cam, { wide: -0.3, tall: -0.1 }), go = at(10.5);
    if (T < go) { c.frame = 'lookup'; c.rot = 1.5 + 1.2 * noise1(twos(t) * 1.6, 3); c.put(0.34, 0.98, x, -0.385); }
    else walk(c, twos(T - go), x + STEP * 0.56, -0.385);
    weather($, T); light($, T); sign($, cam, T);
  }

  return {
    title: 'Gece',
    size: [1920, 1080],
    fps: 30,
    fonts: [{ family: 'Righteous', src: 'fonts/Righteous-Regular.ttf', weight: 400 }],
    look: {
      backdrop: '#0b0a1a', grain: 0.04, vignette: 0.36, paper: 0,
      grade: { saturation: 1.15, contrast: 1.1 },
      shadow: { x: 0, y: 0, blur: 0, opacity: 0 },
    },
    sets: { street: set },
    shots: [
      { id: 'stride', set: 'street', from: CUT.stride, to: CUT.lookup, size: 'wide', move: 'follow', act: stride },
      { id: 'lookup', set: 'street', from: CUT.lookup, to: CUT.sign, size: 'close', move: 'orbit', act: lookup },
      { id: 'sign', set: 'street', from: CUT.sign, to: CUT.end, size: 'extreme wide', move: 'push in', act: neon },
    ],

    // ---------------------------------------------------------------- the sound, on the same beats
    // The music runs into the blackout and dies with the street. Rain, then one relay, one buzz and one note of the
    // chord per letter; everything trips; and on beat 10 street, sign and music come back together.
    sound(S) {
      S.room({ decay: 2.0, tone: 2400, gain: -11, pre: 0.02, seed: 11 });
      S.limit({ ceiling: -2 });
      const end = CUT.end, chord = ['C4', 'Eb4', 'G4', 'Bb4'];

      S.noise({ at: 0, dur: end, color: 'pink', seed: 101, gain: -16, space: 0.35,
        filter: [{ type: 'highpass', f: 650 }, { type: 'lowpass', f: 5200 }],
        env: [[0, 0.3], [0.3, 0.62], [BLACKOUT, 0.62], [BLACKOUT + 0.15, 1], [BACK - 0.05, 1], [BACK + 0.1, 0.62], [end - 0.3, 0.62], [end, 0.2]] });

      const bass = (b, note, beats = 1) => {
        const dur = beats * BEAT * 0.92;
        S.tone({ at: at(b), dur, f: S.hz(note), wave: 'sawtooth', gain: -12, space: 0.2, filter: { type: 'lowpass', f: [[0, 820], [0.22, 240]], q: 2.4 },
          env: [[0, 0], [0.015, 1], [dur * 0.8, 0.55], [dur, 0]] });
        S.tone({ at: at(b), dur, f: S.hz(note) / 2, gain: -11, env: [[0, 0], [0.02, 1], [dur * 0.9, 0.4], [dur, 0]] });
      };
      ['C2', 'C2', 'G1', 'Ab1', 'Ab1', 'Bb1'].forEach((note, b) => bass(b, note));
      bass(10, 'C2'); bass(11, 'C2');

      const kick = (b, gain = -9) => S.tone({ at: at(b), dur: 0.24, f: [[0, 130], [0.05, 62], [0.24, 44]], gain, env: [[0, 1], [0.1, 0.7], [0.24, 0]] });
      const snare = (b, gain = -14) => S.noise({ at: at(b), dur: 0.22, color: 'white', seed: 300 + b, gain, space: 0.55, filter: { type: 'bandpass', f: 1800, q: 0.9 }, env: [[0, 1], [0.09, 0.75], [0.22, 0]] });
      [0, 2, 4, 5, 5.5].forEach((b) => kick(b)); [1, 3, 5].forEach((b) => snare(b));
      kick(10, -5); snare(10, -10); kick(11); snare(11);

      const pad = (from, to, gain, env) => chord.forEach((note, i) => S.tone({ at: from, dur: to - from, f: S.hz(note), wave: 'triangle', detune: (i - 1.5) * 6, gain, pan: (i - 1.5) * 0.35, space: 0.7,
        filter: { type: 'lowpass', f: 1650 }, env }));
      pad(0, BLACKOUT, -23, [[0, 0.3], [0.8, 1], [BLACKOUT - 0.03, 1], [BLACKOUT, 0]]);
      pad(BACK, end, -17, [[0, 0], [0.02, 1], [0.7, 0.75], [end - BACK, 0]]);
      chord.forEach((note, i) => S.tone({ at: BACK, dur: 1.1, f: 2 * S.hz(note), wave: 'square', gain: -27, pan: (1.5 - i) * 0.4, space: 0.8, filter: { type: 'lowpass', f: [[0, 4200], [1.1, 700]] }, env: [[0, 0], [0.01, 1], [1.1, 0]] }));

      // steps on wet stone, on the frames where a heel lands
      const step = (time, gain, seed) => {
        S.noise({ at: time, dur: 0.07, color: 'brown', seed, gain, space: 0.4, filter: { type: 'lowpass', f: 700 }, env: [[0, 1], [0.07, 0]] });
        S.noise({ at: time + 0.01, dur: 0.12, color: 'white', seed: seed + 1, gain: gain - 14, space: 0.5, filter: { type: 'highpass', f: 2600 }, env: [[0, 0], [0.02, 1], [0.12, 0]] });
      };
      [0, 1, 2, 3, 4].forEach((b) => step(at(b), -9, 500 + 10 * b));
      [10.5, 11.5].forEach((b) => step(at(b), -14, 600 + 10 * b));

      // the power: contacts, the hum of the tubes, the street winding down
      const relay = (time, gain) => {
        S.noise({ at: time, dur: 0.03, color: 'white', seed: 700 + Math.round(time * 30), gain, space: 0.6, filter: { type: 'highpass', f: 1900 }, env: [[0, 1], [0.03, 0]] });
        S.tone({ at: time, dur: 0.09, f: [[0, 210], [0.09, 70]], gain: gain + 3, space: 0.4, env: [[0, 1], [0.09, 0]] });
      };
      const buzz = (from, to, gain, env) => [100, 200, 300].forEach((f, i) => S.tone({ at: from, dur: to - from, f, wave: 'sawtooth', gain: gain - 5 * i, space: 0.25, filter: { type: 'bandpass', f: 1300, q: 1.4 }, env }));
      const stuttering = (total) => [...STUTTER.flatMap((v, i) => [[i / 30, v], [(i + 0.9) / 30, v]]), [total - 0.01, 0.8], [total, 0]];
      [0.12, 0.33, 0.45].forEach((d) => relay(CUT.lookup + d, -20));                      // the street falters
      relay(BLACKOUT, -8);
      S.tone({ at: BLACKOUT, dur: 0.7, f: [[0, 196], [0.7, 31]], wave: 'sawtooth', gain: -13, space: 0.5, filter: { type: 'lowpass', f: [[0, 1500], [0.7, 140]] }, env: [[0, 1], [0.35, 0.5], [0.7, 0]] });
      CATCH.forEach((time, n) => {
        const dur = TRIP - time;
        relay(time, -11);
        buzz(time, TRIP, -21, stuttering(dur));
        S.tone({ at: time, dur, f: S.hz(chord[n]), wave: 'triangle', gain: -13, pan: (n - 1.5) * 0.45, space: 0.7, env: stuttering(dur) });
      });
      relay(TRIP, -10); relay(TRIP + 0.13, -17); relay(BACK, -8);
      buzz(BACK, end, -25, [[0, 1], [end - BACK - 0.25, 0.7], [end - BACK, 0]]);
    },
  };
};
