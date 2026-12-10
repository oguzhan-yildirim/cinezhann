// __TITLE_COMMENT__: a cinezhann film. This file is the whole film: its sets of pieces, its shots, and what every
// piece does in them, written as functions of time. A finished one to learn from: examples/simit/film.js in the kit.
//   pictures  art/    Nano Banana 3 layers and pose sheets, cut with scripts/pieces.py (trim | split)
//   fonts     fonts/  listed in `fonts` below; the type pieces name them by family
// Look at it:  make.py stills .   Play it with its sound:  make.py serve .   Render:  make.py draft .
export default ({ MOTION: M, EASE }) => ({
  title: __TITLE__,
  size: [__W__, __H__],
  fps: __FPS__,
  fonts: [],                                        // { family, src: 'fonts/x.woff2', weight, style }
  look: { backdrop: '#1d2b3a' },
  sets: {
    open: {
      pieces: {
        // a picture piece: { src: 'art/gull.webp', at: [x, y], h: 0.3, pivot: [0.5, 1], depth: 0.6 }
        // frame units: y up, the frame is 1 high, x runs from -w/2h to +w/2h
        name: { text: __TITLE__, fill: '#f4ead5', at: [0, 0], h: 0.14, align: 'center', depth: 0.5 },
      },
    },
  },
  shots: [
    // act($, cam, t, T) runs for every frame: t is seconds into the shot, T into the film. Every piece starts each
    // frame from its rest, so a shot is a pure function of time. Something acts from the first frame.
    // size and move name the shot so the kit can check the cuts (two mediums or two push-ins in a row)
    { id: 'slam', set: 'open', from: 0, to: 1.4, size: 'wide', move: 'push in', act($, cam, t) {
      $.name.reveal = M.at(t, 0, 0.5);              // the letters arrive one by one
      $.name.scale = 1.6 - 0.6 * M.back(M.at(t, 0, 0.45), 2.2);
      cam.k = 1 + 0.04 * t;                         // the camera leans in a little
    } },
    { id: 'tight', set: 'open', from: 1.4, to: 3, size: 'close', move: 'pull out', act($, cam, t) {
      cam.k = 2.2 - 0.1 * t;                        // the cut changes the shot size: wide to close
      $.name.rot = 4 * Math.sin(t * 9) * Math.exp(-t * 3);   // the hit still shakes it
    } },
  ],
  // the sound is written here too, locked to the same cues: tones, noise, plucks, a room, a limiter
  sound(S) {
    S.room({ decay: 1.2 });
    S.noise({ at: 0, dur: 0.25, color: 'pink', gain: -12, env: [[0, 1], [0.25, 0]], space: 0.3 });
    S.tone({ at: 0.12, dur: 1.2, f: [[0, 110], [0.3, 55]], wave: 'sine', gain: -8, env: [[0, 1], [1.2, 0]] });
    S.noise({ at: 1.4, dur: 0.08, color: 'white', gain: -10, filter: { type: 'highpass', f: 2000 }, env: [[0, 1], [0.08, 0]] });
    S.limit({ ceiling: -2 });
  },
});
