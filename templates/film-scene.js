// __TITLE_COMMENT__: a cinezhann film. It plays from the first minute: labelled stand-ins act it until `art.py take` puts
// the real pictures in their place, under the same names. This file is the whole film; change anything in it.
// Look at it:  make.py stills .   Play it with its sound:  make.py serve .   Render:  make.py draft .
import style from './style.json' with { type: 'json' };                 // styles.py show __STYLE__
import placeArt from './art/main/pieces.json' with { type: 'json' };
import heroArt from './art/hero-stand/pieces.json' with { type: 'json' };
import propArt from './art/props/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, lerp, layers, poses, orient }) => {
  const TITLE = __TITLE__;
  // What to set by eye when the real pictures come: where their floor is and how tall the hero stands on it; where the hand
  // pokes and with what, as points of the two pictures, from [0, 0], the top left corner, to [1, 1].
  const GROUND = -0.4, TALL = 0.5, FACE = [0.74, 0.2], FINGER = [0, 0.5];
  // One step of the hero is the grid of the whole film: every cut, hit and note sits on it, in the tempo and scale of the style.
  const { bpm = 96, scale = [0, 2, 4, 7, 9], room = 1 } = style.sound ?? {};
  const STEP = 60 / bpm / (bpm < 100 ? 2 : 1);
  const at = (step) => Math.round(step * STEP * __FPS__) / __FPS__;     // on a frame
  const steps = (secs) => Math.round(secs / STEP);
  const POKE = steps(2.2), TOUCH = POKE + steps(0.75), SLAM = POKE + steps(1.7), END = SLAM + steps(2.6);

  // ---------------------------------------------------------------- the pieces: what stands on which sheet
  // depth 0 is the farthest sheet, 1 the nearest; at is [x, y] with (0, 0) in the middle, y up, the frame 1 high
  const place = Object.entries(layers(placeArt, 'art/main/')).map(([name, p], i, all) =>
    [name, { ...p, depth: 0.1 + (0.4 * i) / all.length, ...(i ? {} : { extend: 'mirror', shadow: false }) }]);
  const prop = (name, more) => ({ src: `art/props/${propArt.pieces[name].src}`, at: [0, 0], depth: 0.6, visible: false, ...more });
  const set = {
    pieces: {
      ...Object.fromEntries(place),
      hero: { frames: poses(heroArt, 'art/hero-stand/', { stand: 'foot', walk: 'foot', react: 'foot' }), at: [0, GROUND], h: TALL, depth: 0.6 },
      dust: prop('dust', { h: 0.08, z: 1, copies: 4, shadow: false }),
      hand: prop('hand', { h: 0.22, z: 1 }),                            // on the sheet of the hero: what touches shares a depth
      title: { text: TITLE, font: style.type.font, weight: style.type.weight, fill: style.type.color, stroke: style.colors.ground, strokeWidth: 0.16,
        at: [0, 0.29], h: 0.3, maxWidth: 0.86, maxHeight: 0.28, depth: 0.9, screen: true, visible: false },
    },
  };

  // ---------------------------------------------------------------- how they move: every pose is a function of time
  // a paper puppet's walk: up on `walk`, down on `stand`, and it only travels while it is in the air
  function walk(p, n, from, to, count) {
    const u = n % 1, air = M.at(u, 0, 0.7), done = Math.min(count, Math.floor(n) + EASE.inOutSine(air));
    p.frame = air < 1 ? 'walk' : 'stand';
    p.x = lerp(from, to, done / count);
    p.y += 0.04 * Math.sin(Math.PI * air);
    p.rot = (Math.floor(n) % 2 ? 5 : -5) * Math.sin(Math.PI * air);
    land(p, (u - 0.7) * STEP, 0.06);
  }
  // the give of a landing, `t` seconds after it
  function land(p, t, amount) {
    if (t < 0) return;
    const give = amount * Math.exp(-t * 12) * Math.cos(t * 30);
    p.sy *= 1 - give; p.sx *= 1 + give;
  }
  // a puff at x, `t` seconds after the foot came down
  function puff(p, t, x, size = 1) {
    if (t < 0 || t > 0.4) return;
    const k = t / 0.4;
    Object.assign(p, { visible: true, x, y: GROUND + 0.03 + 0.03 * k, scale: size * lerp(0.4, 1.3, EASE.outCubic(k)), opacity: 1 - k });
  }
  // a hit goes through the camera too
  const jolt = (cam, t, size) => { if (t > 0) cam.y += size * Math.exp(-t * 9) * Math.sin(t * 28); };

  // ---------------------------------------------------------------- the shots
  // act($, cam, t, T): t is seconds into the shot, T into the film. Every piece starts each frame from its rest.
  // cam.k is the zoom, cam.x and cam.y where it looks; cam.aspect is the frame, so the same film plays in 16:9 and 9:16.
  function arrive($, cam, t) {
    const n = t / STEP, from = -0.42 * cam.aspect;                      // from the left edge to the middle
    walk($.hero, n, from, 0, POKE);
    $.dust.forEach((p, i) => { const step = Math.floor((n - 0.7 - i) / 4) * 4 + i; if (step >= 0) puff(p, (n - 0.7 - step) * STEP, from * (1 - (step + 1) / POKE)); });
    cam.k = lerp(1.1, 1.18, EASE.inOutSine(n / POKE));
    cam.x = -0.35 * cam.aspect * (1 - 1 / cam.k) * (1 - n / POKE);      // at -0.5 the frame meets the side of the picture
    cam.y = -0.03;
  }

  function poke($, cam, t, T) {
    const [x, y] = $.hero.point(...FACE), hit = T - at(TOUCH), jump = M.at(hit, 0, 0.32);
    cam.k = orient(cam, { wide: 2, tall: 1.35 }) * lerp(1, 1.12, M.at(t, 0, at(SLAM) - at(POKE)));
    cam.x = x; cam.y = y - 0.04;
    jolt(cam, hit, 0.05);
    // the hand comes from outside the frame, winds back, pokes, and is gone faster than it came
    const k = hit < 0 ? M.anticipate(M.at(t, 0, at(TOUCH) - at(POKE)), 0.1, 0.5) : 1 - EASE.inCubic(M.at(hit, 0.1, 0.3));
    Object.assign($.hand, { visible: true, rot: 6 * Math.sin(t * 5) * (1 - k) }).put(...FINGER, x + 0.5 * cam.aspect * (1 - k), y + 0.02 * Math.sin(t * 7) * (1 - k));
    // the hero waits, leaning towards it; then every part of them says no
    Object.assign($.hero, { x: -0.03 * jump, frame: hit < 0 ? 'stand' : 'react', rot: hit < 0 ? 2.5 * Math.sin(t * 6) * (1 - k) : 7 * Math.exp(-hit * 4) * Math.sin(hit * 14) });
    $.hero.y += 0.07 * Math.sin(Math.PI * jump);
    land($.hero, hit - 0.32, 0.12);
  }

  function title($, cam, t) {
    const n = t / STEP, hit = t - STEP, rock = n < 2.5 ? 0 : 1;
    cam.k = lerp(1.15, 1.06, EASE.outCubic(M.at(t, 0, at(END) - at(SLAM))));
    cam.y = -0.02;
    jolt(cam, hit, 0.03);
    // it falls into the frame letter by letter; in a tall frame every word has a line of its own
    Object.assign($.title, { visible: hit > -0.2, text: cam.aspect < 1 ? TITLE.replaceAll(' ', '\n') : TITLE, reveal: M.at(hit, -0.2, 0.45),
      scale: lerp(1.9, 1, EASE.inCubic(M.at(hit, -0.2, 0.2))), rot: hit < 0 ? -3 : -3 * Math.exp(-hit * 5) * Math.cos(hit * 18) });
    // the hero jumps when it lands, and then keeps the beat
    Object.assign($.hero, { frame: rock ? 'stand' : 'react', rot: rock * 4 * Math.sin(Math.PI * n) });
    $.hero.y += 0.05 * Math.sin(Math.PI * M.at(hit, 0, 0.3)) + rock * 0.025 * Math.abs(Math.sin(Math.PI * n));
    land($.hero, hit - 0.3, 0.1);
    $.dust.forEach((p, i) => puff(p, hit - 0.3, (i - 1.5) * 0.09, 1.3));
  }

  // ---------------------------------------------------------------- the sound, from the same numbers
  function sound(S) {
    const note = (n) => S.hz('D4') * 2 ** ((scale[((n % scale.length) + scale.length) % scale.length] + 12 * Math.floor(n / scale.length)) / 12);
    const pluck = (step, n, gain = -13) => S.pluck({ at: at(step), f: note(n), dur: 1.2, ring: 0.6, gain, space: 0.35, seed: n + 20 });
    const thud = (when, gain) => {
      S.tone({ at: when, dur: 0.22, f: [[0, 150], [0.12, 52]], gain, env: [[0, 1], [0.22, 0]] });
      S.noise({ at: when, dur: 0.06, color: 'pink', gain: gain - 4, seed: 3, env: [[0, 1], [0.06, 0]], filter: { type: 'lowpass', f: 3200 } });
    };
    S.room({ decay: room });
    S.noise({ at: 0, dur: at(END), color: 'brown', gain: -34, seed: 5, env: [[0, 1], [at(END) - 0.3, 1], [at(END), 0]] });    // the air of the place
    for (let n = 0; n < POKE; n++) { thud(at(n + 0.7), -13); pluck(n, [0, 2, 4, 2, 3, 1][n % 6]); }                              // steps, and a tune on them
    // the hand: a breath in, silence, the poke
    const reach = at(TOUCH) - at(POKE);
    S.noise({ at: at(POKE), dur: reach, color: 'pink', gain: -18, seed: 7, env: [[0, 0], [reach * 0.9, 1], [reach, 0]], filter: { type: 'bandpass', f: [[0, 260], [reach, 1500]], q: 0.9 } });
    S.tone({ at: at(TOUCH), dur: 0.42, f: [[0, note(0)], [0.09, note(scale.length + 2)], [0.42, note(1)]], wave: 'triangle', gain: -14, env: [[0, 1], [0.42, 0]], space: 0.2 });
    thud(at(TOUCH), -12); thud(at(TOUCH) + 0.32, -15);
    // the title: a hit, a chord, and the tune goes on under it
    thud(at(SLAM + 1), -7);
    for (const n of [0, 2, 4]) pluck(SLAM + 1, n, -9);
    for (let n = SLAM + 3; n < END; n++) { thud(at(n), -13); pluck(n, [0, 2, 4, scale.length][(n - SLAM - 3) % 4], -11); }
    S.limit({ ceiling: -2 });
  }

  // size and move name the shot, so that the kit can check the cuts
  return {
    title: TITLE, size: [__W__, __H__], fps: __FPS__, fonts: style.fonts, look: style.look, sets: { main: set },
    shots: [
      { id: 'arrive', set: 'main', from: 0, to: at(POKE), size: 'wide', move: 'follow', act: arrive },
      { id: 'poke', set: 'main', from: at(POKE), to: at(SLAM), size: 'close', move: 'push in', act: poke },
      { id: 'title', set: 'main', from: at(SLAM), to: at(END), size: 'full', move: 'pull out', act: title },
    ],
    sound,
  };
};
