// Gölge ("shadow"): a detective stops, his footsteps do not. 7.7 seconds, one alley, one man, one red envelope.
import alleyArt from './art/alley/pieces.json' with { type: 'json' };
import detArt from './art/detective-poses/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, lerp, noise1, layers, poses, keep, orient }) => {
  const BEAT = 0.7;                                         // 86 BPM, a slow walk: every step, cut and flash sits on this grid
  const at = (beat) => beat * BEAT;
  const CUT = { walk: 0, shadow: at(4), reveal: at(7), page: at(9), end: at(11) };
  const HALT = at(3.5);                                     // he stops, and a step later something else does not
  const INK = '#0c0c0c', PAPER = '#e8e2d0', RED = '#c1121f', GROUND = -0.45, TALL = 0.65;
  const twos = (t) => M.hold(t, 15);

  const alley = layers(alleyArt, 'art/alley/');
  // the same man three times: himself, his shadow on the wall, and the red envelope alone (for the flashes)
  const man = (names, more) => ({ frames: poses(detArt, 'art/detective-poses/', Object.fromEntries(names.map((n) => [n, 'foot']))), at: [0, GROUND], h: TALL, shadow: false, ...more });
  const rain = (src, h, depth, opacity) => ({ src, at: [0, 0], h, depth, opacity, extend: 'repeat', copies: 2, shadow: false });
  const lettering = (h, more) => ({ font: 'Bangers', weight: 400, fill: PAPER, stroke: INK, strokeWidth: 0.16, h, at: [0, 0], shadow: false, ...more });

  const set = {
    pieces: {
      alley: { ...alley.alley, depth: 0.14, extend: 'mirror', shadow: false },
      shade: man(['profile', 'stride'], { depth: 0.16, visible: false }),
      rainMid: rain('art/fx/rain_mid.png', 1.45, 0.45, 0.65),
      title: lettering(0.3, { text: 'GÖLGE', fill: RED, strokeWidth: 0.11, depth: 0.5, visible: false }),
      det: man(['profile', 'stride', 'turn'], { depth: 0.68 }),
      red: man(['profile', 'envelope'], { depth: 0.68, visible: false }),
      tak: lettering(0.13, { text: 'TAK!', depth: 0.7, visible: false }),
      rainNear: rain('art/fx/rain_near.png', 2.05, 0.94, 0.72),
    },
  };

  // Two copies of one picture, one above the other, fall along the slant of the streaks. The copy that has left the frame
  // goes back on top where nobody sees it, so the rain never jumps.
  const fall = (copies, h, speed, T) => copies.forEach((p, n) => {
    const down = ((T * speed) / h % 1 - n) * h;
    p.x = -0.164 * down; p.y = -down;
  });
  const weather = ($, T) => { fall($.rainMid, 1.45, 2.4, T); fall($.rainNear, 2.05, 4.1, T); };

  // Steps with feet that hold: on the beat the front heel lands (stride), on the half beat the body passes over that
  // same foot (profile). One step is as long as the two feet of the stride are apart.
  const STEP = 0.143;
  function walk(p, t, x0, y) {
    const half = t / (BEAT / 2), n = Math.floor(half / 2), k = half % 1, stride = Math.floor(half) % 2 === 0;
    p.frame = stride ? 'stride' : 'profile';
    p.rot = lerp(2.5, -2.5, k);
    p.put(stride ? 0.73 : 0.6, 0.98, x0 + n * STEP * p.scale, y);
  }
  // a sound word: it lands on its step with a pop, shivers, and is gone before the next one
  function word(p, t, x, y, size, rot) {
    if (t < 0 || t > 0.5) return;
    Object.assign(p, { visible: true, x, y, rot: rot + 1.5 * noise1(twos(t) * 20, 7), scale: size * lerp(1.7, 1, M.back(M.at(t, 0, 0.13), 2)), opacity: 1 - M.at(t, 0.4, 0.1) });
  }

  // ---------------------------------------------------------------- the light
  // A flash turns the picture into a printed page: paper, ink and one red.
  function light($, T) {
    const page = T >= CUT.page || (T >= CUT.reveal && T < CUT.reveal + 0.09);
    const after = T > CUT.reveal ? 0.5 * (1 - M.at(T, CUT.reveal + 0.09, 0.35)) : 0;                                          // the glow a flash leaves
    const sag = T > at(6) ? 0.32 * (noise1(T * 11, 3) > 0.12 ? 1 : 0) : 0;                                                   // the lamp falters
    $.alley.tint = page ? [PAPER, 0.8] : after > 0 ? [PAPER, after] : [INK, sag];
    if (!page) return;
    const { x, y, rot, scale } = $.det;
    $.det.tint = [INK, 1];
    Object.assign($.red, { visible: true, frame: 'envelope', x, y, rot, scale });                                             // ink all over, but the envelope stays red
    for (const p of [...$.rainMid, ...$.rainNear]) p.tint = [INK, 1];
  }

  const box = (p) => [p.point(0, 0), p.point(1, 1)];

  // ---------------------------------------------------------------- the shots
  function shotWalk($, cam, t, T) {
    const k = EASE.inOutSine(M.at(t, 0, CUT.shadow));
    Object.assign(cam, { focus: 0.68, aperture: 0.4, x: lerp(-0.2, 0.05, k), y: lerp(-0.02, -0.05, k), k: lerp(1.08, 1.3, k), roll: orient(cam, { wide: lerp(-2.2, 1.5, k), tall: 0 }) });
    walk($.det, Math.min(twos(t), HALT + 0.2), -0.46, GROUND);
    weather($, T); light($, T);
    keep(cam, box($.det));
  }

  // He stands still. On the lit wall behind him something takes three more steps, and grows with each.
  function shotShadow($, cam, t, T) {
    const k = M.at(t, 0, CUT.reveal - CUT.shadow), tall = orient(cam, { wide: false, tall: true });          // a tall frame stacks them: the shadow over him
    Object.assign(cam, { focus: 0.5, aperture: 0.14, x: tall ? -0.13 : lerp(-0.08, -0.04, k), y: lerp(0, 0.05, k), k: lerp(1.2, 1.34, EASE.inOutSine(k)) - (tall ? 0.16 : 0), roll: lerp(1.5, -1.5, k) });
    const n = Math.floor(t / BEAT + 1e-6), grow = lerp(0.86, 1.16, EASE.outCubic(M.at(t, 0, at(2.6)))) * (tall ? 0.88 : 1), s = $.shade;
    Object.assign(s, { visible: true, scale: grow, tint: ['#070707', 1], opacity: 0.86, blur: 5 });
    walk(s, twos(t), (tall ? -0.4 : -0.6) + 0.05 * n, tall ? -0.2 : -0.27);
    word($.tak, t - at(n), tall ? -0.24 : s.x + 0.24, (tall ? -0.36 : -0.2) + 0.03 * n, (tall ? 0.7 : 0.8) + 0.25 * n, [8, -7, 6][n]);
    $.det.frame = 'profile';
    $.det.rot = -1.2 * EASE.outCubic(M.at(twos(t), at(1), 0.2)) + 2.6 * EASE.inOutSine(M.at(twos(t), at(2.2), 0.4));              // he stiffens, then begins to turn
    $.det.put(0.6, 0.98, tall ? 0 : 0.3, tall ? -0.46 : -0.5);
    weather($, T); light($, T);
  }

  // The flash, and nobody is there. Then one more step, close by.
  function shotReveal($, cam, t, T) {
    const k = M.at(t, 0, CUT.page - CUT.reveal), hit = M.pulse(t, 0, 0.03, 0.4), c = $.det;
    Object.assign(cam, { focus: 0.68, aperture: 0.62, x: lerp(0.03, 0.01, k), y: lerp(0, 0.03, k), k: lerp(1.5, 1.62, k) + 0.06 * hit, orbit: lerp(0, 4, k), shake: 0.001 + 0.012 * hit,
      roll: orient(cam, { wide: lerp(3.4, 2, k), tall: 0 }) });
    Object.assign(c, { frame: 'turn', scale: 1 + 0.03 * hit, rot: lerp(-2, 1, M.back(M.at(twos(t), 0, 0.3), 2)) + 0.8 * noise1(twos(t) * 1.3, 2) });
    c.put(0.28, 0.98, orient(cam, { wide: 0.06, tall: 0.02 }), -0.46);
    word($.tak, T - at(8), orient(cam, { wide: -0.3, tall: 0 }), orient(cam, { wide: -0.12, tall: -0.32 }), orient(cam, { wide: 1.5, tall: 0.95 }), 9);
    weather($, T); light($, T);
    keep(cam, box(c));
  }

  // The second flash stays: a page in ink, paper and one red, with both of them on it. On the last beat he is a step nearer.
  function shotPage($, cam, t, T) {
    const hit = M.pulse(t, 0, 0.03, 0.4), near = EASE.outCubic(M.at(twos(t), BEAT, 0.12)), c = $.det, s = $.shade;
    Object.assign(cam, { focus: 0.6, y: -0.005, k: lerp(1.1, 1.15, M.at(t, 0, CUT.end - CUT.page)), roll: -1.2, shake: 0.014 * hit });
    Object.assign(c, { frame: 'turn', scale: 0.82 });
    c.put(0.28, 0.98, orient(cam, { wide: 0.22, tall: 0.08 }), -0.455);
    Object.assign(s, { visible: true, frame: near ? 'profile' : 'stride', depth: 0.6, tint: [INK, 1], scale: lerp(0.7, 0.82, near) });
    s.put(0.6, 0.98, orient(cam, { wide: lerp(-0.4, -0.2, near), tall: lerp(-0.15, -0.1, near) }), lerp(-0.44, -0.455, near));
    Object.assign($.title, { visible: true, rot: -3, y: orient(cam, { wide: 0.2, tall: 0.22 }), scale: orient(cam, { wide: 1, tall: 0.66 }) * lerp(1.5, 1, M.back(M.at(t, 0, 0.13), 1.6)) });
    weather($, T); light($, T);
  }

  return {
    title: 'Gölge',
    size: [1920, 1080],
    fps: 30,
    fonts: [{ family: 'Bangers', src: 'fonts/Bangers-Regular.ttf', weight: 400 }],
    look: {
      backdrop: INK, grain: 0.055, vignette: 0.42, paper: 0.14,
      grade: { contrast: 1.16, saturation: 0.92 },
      shadow: { x: 0, y: 0, blur: 0, opacity: 0 },
    },
    sets: { alley: set },
    shots: [
      { id: 'walk', set: 'alley', from: CUT.walk, to: CUT.shadow, size: 'wide', move: 'follow', act: shotWalk },
      { id: 'shadow', set: 'alley', from: CUT.shadow, to: CUT.reveal, size: 'full', move: 'push in', act: shotShadow },
      { id: 'reveal', set: 'alley', from: CUT.reveal, to: CUT.page, size: 'close', move: 'orbit', act: shotReveal },
      { id: 'page', set: 'alley', from: CUT.page, to: CUT.end, size: 'wide', move: 'push in', act: shotPage },
    ],

    // ---------------------------------------------------------------- the sound, on the same beats
    // Bass, brushes and his steps; he halts and the brushes with him, but the steps go on, heavier. Half a beat of nothing,
    // then the flash with its chord. The last flash stops the rain too: a printed page makes no sound.
    sound(S) {
      S.room({ decay: 1.9, tone: 1900, gain: -11, pre: 0.02, seed: 44 });
      S.limit({ ceiling: -2 });
      const end = CUT.end, HUSH = at(6.5);

      S.noise({ at: 0, dur: CUT.page + 0.12, color: 'pink', seed: 202, gain: -18, space: 0.35,
        filter: [{ type: 'highpass', f: 700 }, { type: 'lowpass', f: 4600 }],
        env: [[0, 0.4], [0.4, 1], [HUSH - 0.1, 1], [HUSH + 0.1, 0.4], [CUT.reveal - 0.02, 0.4], [CUT.reveal + 0.05, 1], [CUT.page, 1], [CUT.page + 0.12, 0]] });

      // an upright bass that walks with him, then creeps down with the other steps
      [[0, 'D2'], [1, 'F2'], [2, 'G2'], [3, 'Ab2'], [3.5, 'A2'], [4, 'Ab2'], [5, 'G2'], [6, 'Gb2'], [8, 'A1']].forEach(([b, note], i) => {
        S.pluck({ at: at(b), f: S.hz(note), dur: BEAT * 1.1, ring: 0.94, bright: 0.3, gain: -5.5, space: 0.25, seed: 50 + i });
        S.tone({ at: at(b), dur: BEAT * 0.8, f: S.hz(note), gain: -17, env: [[0, 0], [0.01, 1], [BEAT * 0.8, 0]] });
      });
      [0, 1, 2, 3].forEach((b) => [[0.33, -21], [1 / 3 + 0.33, -17]].forEach(([d, gain], i) => S.noise({ at: at(b + d), dur: 0.16, color: 'white', seed: 400 + 2 * b + i, gain, space: 0.45,
        filter: { type: 'bandpass', f: 3400, q: 1.2 }, env: [[0, 0], [0.02, 1], [0.16, 0]] })));

      // leather on wet stone: `weight` 0 is the detective, 1 the one behind him
      const step = (time, gain, weight, seed) => {
        S.noise({ at: time, dur: 0.05, color: 'white', seed, gain: gain - 6, space: 0.3 + 0.4 * weight, filter: { type: 'bandpass', f: lerp(1500, 900, weight), q: 1.5 }, env: [[0, 1], [0.05, 0]] });
        S.tone({ at: time, dur: 0.16 + 0.14 * weight, f: [[0, lerp(190, 125, weight)], [0.08, lerp(95, 52, weight)]], gain, space: 0.2 + 0.4 * weight, env: [[0, 1], [0.05, 0.6], [0.16 + 0.14 * weight, 0]] });
        S.noise({ at: time + 0.02, dur: 0.12, color: 'white', seed: seed + 1, gain: gain - 18, space: 0.5, filter: { type: 'highpass', f: 2800 }, env: [[0, 0], [0.02, 1], [0.12, 0]] });
      };
      [0, 1, 2, 3].forEach((b) => step(at(b), -7, 0, 500 + 10 * b));
      [4, 5, 6].forEach((b, i) => step(at(b), -8 + 1.5 * i, 1, 600 + 10 * i));
      step(at(8), -4, 1, 640); step(at(10), -5, 1, 650);

      // what grows on the wall
      ['D2', 'Eb2'].forEach((note, i) => S.tone({ at: at(4), dur: HUSH - at(4), f: S.hz(note), wave: 'sawtooth', gain: -19, pan: i ? 0.4 : -0.4, space: 0.5,
        filter: { type: 'lowpass', f: [[0, 160], [HUSH - at(4), 900]] }, env: [[0, 0], [HUSH - at(4) - 0.03, 1], [HUSH - at(4), 0]] }));

      // lightning: a crack, the thunder that rolls after it, and a chord struck low on a piano
      const flash = (time, gain, dur, notes) => {
        S.noise({ at: time, dur: 0.14, color: 'white', seed: 700 + Math.round(time * 30), gain: gain - 3, space: 0.6, filter: { type: 'highpass', f: 1200 }, env: [[0, 1], [0.03, 0.35], [0.14, 0]] });
        S.noise({ at: time, dur, color: 'brown', seed: 710 + Math.round(time * 30), gain: gain + 2, space: 0.5, filter: { type: 'lowpass', f: [[0, 900], [dur, 120]] }, env: [[0, 1], [0.12, 0.45], [0.3, 0.75], [dur, 0]] });
        notes.forEach((note, i) => S.tone({ at: time + 0.012 * i, dur, f: S.hz(note), wave: i < 2 ? 'sawtooth' : 'triangle', gain: gain - (i < 2 ? 3 : 7), pan: (i / (notes.length - 1) - 0.5) * 0.8, space: 0.65,
          filter: { type: 'lowpass', f: [[0, 2600], [0.5, 700], [dur, 300]] }, env: [[0, 0], [0.012, 1], [0.5, 0.45], [dur, 0]] }));
      };
      flash(CUT.reveal, -10, 1.3, ['D2', 'A2', 'F3', 'Ab3']);
      flash(CUT.page, -8.5, end - CUT.page, ['D1', 'D2', 'Ab2', 'F3', 'Db4', 'F4']);
    },
  };
};
