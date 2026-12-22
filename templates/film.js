// __TITLE_COMMENT__: a cinezhann film. This file is the whole film: its sets of pieces, its shots, and what every
// piece does in them, written as functions of time. A finished one to learn from: examples/simit/film.js in the kit.
//   pictures  art/    Nano Banana 3 layers and pose sheets, cut with scripts/pieces.py (trim | split)
//   fonts     fonts/  listed in `fonts` below; the type pieces name them by family
// Look at it:  make.py stills .   Play it with its sound:  make.py serve .   Render:  make.py draft .
__STYLE_IMPORT__export default ({ MOTION: M, EASE, lerp }) => ({
  title: __TITLE__,
  size: [__W__, __H__],
  fps: __FPS__,
  fonts: __FONTS__,
  look: __LOOK__,
  sets: {
    open: {
      pieces: {
        // a picture piece: { src: 'art/gull.webp', at: [x, y], h: 0.3, pivot: [0.5, 1], depth: 0.6 }
        // frame units: y up, the frame is 1 high, x runs from -w/2h to +w/2h; maxWidth keeps a long title in any frame
        name: { text: __TITLE__, fill: __INK__, __FONT__at: [0, 0], h: 0.36, maxWidth: 0.8, align: 'center', depth: 0.5 },
      },
    },
  },
  shots: [
    // act($, cam, t, T) runs for every frame: t is seconds into the shot, T into the film. Every piece starts each
    // frame from its rest, so a shot is a pure function of time. Something acts from the first frame.
    // size and move name the shot so the kit can check the cuts (two mediums or two push-ins in a row)
    { id: 'slam', set: 'open', from: 0, to: 1.4, size: 'wide', move: 'push in', act($, cam, t) {
      const shaken = Math.exp(-t * 2.5) * Math.sin(t * 15);
      $.name.reveal = M.at(t, 0, 0.5);              // the letters arrive one by one
      $.name.scale = lerp(2, 1, M.back(M.at(t, 0, 0.45), 2.2));   // the word falls into the frame, a little too far, and back
      $.name.rot = 8 * shaken;                      // and the hit goes through it
      cam.k = 1 + 0.06 * t;                         // the camera leans in a little
    } },
    { id: 'tight', set: 'open', from: 1.4, to: 3, size: 'close', move: 'pan', act($, cam, t) {
      const [first, last] = [0.25, 0.75].map((u) => $.name.point(u, 0.5)[0]);
      cam.k = 2.4;                                  // the cut changes the shot size: wide to close
      cam.x = lerp(first, last, EASE.inOutSine(t / 1.6));         // and the camera reads the word
      $.name.rot = 2 * Math.sin(t * 6);
    } },
  ],
  // the sound is written here too, locked to the same cues: tones, noise, plucks, a room, a limiter
  sound(S) {
    S.room({ decay: __ROOM__ });
    for (const [at, f] of [[0.12, 55], [1.4, 82]]) {              // a hit on the word, and one on the cut
      S.noise({ at, dur: 0.25, color: 'pink', gain: -12, env: [[0, 1], [0.25, 0]], space: 0.3 });
      S.tone({ at, dur: 1.2, f: [[0, 2 * f], [0.3, f]], wave: 'triangle', gain: -8, env: [[0, 1], [1.2, 0]] });
    }
    S.limit({ ceiling: -2 });
  },
});
