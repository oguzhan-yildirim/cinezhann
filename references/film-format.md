# film.js: every field

A film is one ES module in the project folder. `engine/film.html?film=../film.js` draws it with three.js;
`make.py` renders it. `examples/simit/film.js` uses nearly everything below and is the place to copy from.

```js
import gullArt from './art/gull/pieces.json' with { type: 'json' };   // what pieces.py wrote
export default ({ MOTION: M, EASE, lerp, layers, poses }) => ({        // or export default { ... } without helpers
  title: 'Simit', size: [1920, 1080], fps: 30,
  fonts: [{ family: 'Fraunces', src: 'fonts/Fraunces-900.woff2', weight: 900 }],
  look: { backdrop: '#151a21', grain: 0.035, vignette: 0.22, paper: 0.07, shadow: { x: 0.007, y: -0.011, blur: 9, opacity: 0.3 } },
  sets: { deck: { pieces: { ... } } },
  shots: [{ id: 'hook', set: 'deck', from: 0, to: 2.1, act($, cam, t, T) { ... } }],
  sound(S) { ... },
});
```

## Units

- **Time** is seconds. `T` is film time, `t` time inside the shot. Write cues in frames when they have to land on
  a frame: `const F = (n) => n / 30`.
- **Frame units**: (0, 0) is the middle of the frame, y points up, the frame is 1 high. A 16:9 frame runs from
  x = -0.889 to 0.889. Sizes (`h`, `w`) are fractions of the frame height.
- **Depth** 0 is the farthest sheet, 1 the nearest. At rest every sheet fills the frame the same way whatever its
  depth, so the layers of one picture show exactly that picture until the camera moves; then near sheets slide
  past far ones (parallax) and the depth of field softens them.

## The film

| field | meaning |
|---|---|
| `title`, `size: [w, h]`, `fps` | `make.py final` names the file after the project; `size` defaults to 1920x1080, `fps` to 30 |
| `fonts` | `{ family, src, weight, style }`, loaded before the first frame; a font that fails to load stops the render |
| `look` | `backdrop` colour behind everything; `grain`, `vignette`, `paper` (paper texture) 0..1; `shadow` `{ x, y, blur, opacity, color }` cast by every piece (frame units, blur in pixels of a 1080 frame); `grade` `{ exposure, contrast, saturation, temperature, lift, gain }`; `sheet` `{ ink, line, fill }` for the sheet-stack view; `shutter` gives motion blur: every frame of a render is the mean of so many moments (4 to 16; it takes that many times longer), spread over `shutterAngle` of the time to the next frame (0.5); `steps` 2 or 3 holds every pose two or three frames (on twos, the cut-out and stop-motion look; counted from each shot's first frame, the camera stays on ones). A film in a style takes all of it from `style.json` (`look: style.look`) |
| `sets` | name → `{ pieces, backdrop, fov, near, far }`: the pieces that live together, drawn as one stack of sheets |
| `shots` | back to back: each `from` is the previous `to` (checked before the first frame). `--shots a,b` renders these alone, picture and sound |
| `sound(S, KIT)` | schedules the film's sound: `references/sound.md` |
| `captions` | `{ cues: [{ start, end, lines }], font, weight, italic, h, fill, stroke, box, y, by }`: words over the finished frame, after the grade, whatever the camera does; `by: 'word'` (each word as it is spoken) or `'cue'`. `voice.py captions` writes the cues; `make.py ... --no-captions` renders without them |

The default export may be a function: it receives the kit's helpers (`MOTION`, `EASE`, `TAU`, `lerp`, `clamp`,
`noise1`, `layers`, `poses`, `keep`, `orient`, `pin`, `seen`, `planeHeight`, `RIG`, `unitProgress` and the rest of
`engine/motion.js` and `engine/filmcore.js`) and returns the film, so a film needs no import path into the engine.

## Pieces

A piece is one cut-out on one sheet. It needs one of `src`, `frames` or `text`.

| field | meaning |
|---|---|
| `src` | a picture (webp or png with alpha), relative to film.js |
| `box`, `canvas` | where the cut-out sat in the picture it came from (pixels); the piece rests exactly there. `layers(art, 'art/deck/')` writes both for every layer of a `pieces.json` |
| `at: [x, y]`, `h` or `w` | for a piece without a box (a prop): where its pivot rests and how tall (or wide) it is |
| `pivot: [u, v]` | the point it turns and scales around, in its picture (0..1, v down). Feet `[0.5, 1]`, a wing root, a wrist |
| `frames` | the poses of a character: `{ name: 'file.webp' \| { src, box, pivot, scale } }`; `poses(art, dir, { stand: 'foot', fly: [0.4, 0.5] })` builds them from a pose sheet cut by `pieces.py split`. Poses cut from one sheet keep their sizes relative to each other; every pose stands on its own pivot, so a swap keeps the feet where they were |
| `depth` | 0..1, which sheet it is on. Pieces that touch in the picture share a depth |
| `z` | order among pieces on the same sheet (higher in front) |
| `parent` | another piece of the set: this one rides on it (a hand on an arm, steam on a glass) and its own pose is added |
| `extend` | `'mirror'`, `'repeat'` or `'clamp'`: the picture runs on past its edges (sky, sea, a railing) so a camera move never finds an edge; `scroll` slides it |
| `grid: [cols, rows]` | a mesh fine enough to bend or wave (paper, steam, a tail) |
| `copies: n` | n of the same piece; `$.name` is then a list of states (seeds, crumbs, a flock) |
| `shadow` | `false` for none (sky, light), or fields that override the look's shadow |
| `screen: true` | drawn on the glass: frame units whatever the camera does, no depth of field, still ordered by depth (titles, a clock) |
| `visible`, `opacity` | the rest state of those fields |
| `text` | a type piece: `font`, `weight`, `italic`, `fill`, `h` (the size of the type: the em of a line), `maxWidth` and `maxHeight` (the room it has, as parts of the frame: a title that is larger is set smaller, in every frame), `align` `left\|center\|right`, `by` `letter\|word\|line\|all` (the units it arrives in), `lineHeight`, `res`. `stroke` draws a line around every letter, `strokeWidth` of the letter size wide (0.1); with `fill: 'none'` the line stands alone (a neon tube) |

## A shot

```js
{ id: 'creep', set: 'deck', from: 6.3, to: 10.5, in: { type: 'whip', dur: 0.3 }, act: creep }
```

`size` and `move` name the shot for the checks: `size` is how much of the actor the frame holds ('extreme wide',
'wide', 'full', 'medium', 'close', 'extreme close', or your own word), `move` what the camera does ('push in',
'pull out', 'pan', 'follow', 'drift', 'still' ...). They change nothing on screen; they let the kit say when two
mediums or two push-ins meet at a cut.

`in` is how the shot arrives: nothing for a cut, `{ type: 'whip' | 'dissolve', dur }` for a window centred on the
cut in which both shots run; a whip takes `dir: 'left' | 'right' | 'up' | 'down'`. `act($, cam, t, T)` runs for every frame of the shot. Every frame starts from rest
(the pieces as defined, the camera at rest), so `act` writes the whole pose as a function of time and nothing
carries over from the last frame. That is what lets any frame render alone, in any order, on any machine.

### `$.name`: what a shot may set on a piece

| field | meaning |
|---|---|
| `x`, `y` | where the pivot is, frame units |
| `rot` | degrees, counter-clockwise |
| `scale`, `sx`, `sy`, `flip` | size, stretch along each side (squash and stretch), mirror |
| `frame` | the pose shown (a name of `frames`) |
| `depth`, `z` | move it to another sheet or in front of a neighbour |
| `visible`, `opacity` | |
| `blur`, `tint` | pixels of a 1080 frame; `['#colour', amount]` |
| `bend` | degrees the far end curls around the pivot (needs `grid`) |
| `wave` | `{ amp, len, phase, pin, axis }`: a sine running along the piece (needs `grid`) |
| `scroll` | slides the picture inside an extended piece, in picture widths |
| `shadow`, `lift` | strength of its shadow 0..1, and how far it is thrown |
| `text`, `reveal` | the words of a type piece, and 0..1 of its entrance, unit by unit |
| `point(u, v)` | where a point of its picture is in the frame, as posed so far |
| `put(u, v, x, y)` | moves it so that this point of its picture lands on (x, y): a beak on a simit, feet on a rail |

### `cam`: the camera

| field | meaning |
|---|---|
| `x`, `y` | the point of the focus sheet the camera centres on |
| `k` | how many times nearer the camera stands to that sheet (a dolly: sheets slide past each other) |
| `zoom` | lens zoom (no parallax) |
| `orbit`, `rise` | degrees the camera swings around that point (to the right, above) |
| `pan`, `tilt`, `roll` | degrees it turns on its own axis |
| `focus` | the depth that `x`, `y`, `k`, `orbit` and `rise` refer to and that stays sharp |
| `aperture` | how fast sheets away from the focus go soft (0: all sharp) |
| `shake` | handheld amount |
| `sheets` | 0..1: every layer drawn as the sheet it is, outlined and trimmed to its canvas: the shot that steps back and shows how the picture is built |

## Helpers (`MOTION`, `EASE`)

| helper | |
|---|---|
| `M.at(t, start, dur)` | 0..1 progress of a window; a follower runs `M.at(t - lag, ...)` |
| `EASE.outCubic(k)` and the rest | `inOutSine`, `outBack`, `inCubic` ... applied to a progress |
| `M.back(k, s)` | ease out past the target and back (s 1: 4 %, 1.7: 10 %, 2.2: 15 %) |
| `M.anticipate(k, amount, share)` | wind back first, then go |
| `M.spring(tau, zeta, f)` | a damped spring `tau` seconds after release |
| `M.pulse(t, at, attack, release)` | 0 to 1 to 0: a flinch, a flash, a recoil |
| `M.hold(t, fps)` | time that only moves `fps` times a second: characters on twos are `M.hold(t, 15)` at 30 fps |
| `M.cycle(t, period, frames)` | the pose of a loop at time t (a wing beat, a walk) |
| `M.along(pts, k)` | a smooth path through points, with its heading in degrees |
| `M.arc(k, ax, ay, bx, by, bend)` | a bowed path from a to b |
| `M.stagger(i, n, spread, order, salt)` | start delays for a crowd; `'random'` is seeded, never `Math.random()` |
| `noise1(x, seed)` | smooth repeatable noise for drift, breath, bob |
| `unitProgress(i, n, k, overlap)` | progress of unit i of n when n things share one entrance |
| `keep(cam, points, { margin, minK, always })` | one film, every frame: in a frame narrower than `size` (9:16 from 16:9) the camera pans just far enough to hold these points (`$.gull.point(0, 0)`, `$.gull.point(1, 1)`), steps back when they do not fit (never wider than k = minK), never past the side of a set. In the frame the film was composed for it does nothing, so the 16:9 film stays byte for byte what it was |
| `orient(cam, { wide, tall, square })` | a value by the shape of the frame: the size and place of type, a pose that reads better tall |
| `pin(cam, [sx, sy], depth)` | the place on a sheet that shows at a point of the frame: type that stays at the right edge of whatever frame it is in |
| `seen(cam, [x, y], depth)` | the other way round: where a point of a sheet shows in the frame, whatever the camera does; `null` behind the camera |

### One film, every frame

Compose for one frame (`size`), then give each shot one `keep()` line with its actor: the gull, then what it saw,
then the gull again; two actors at once; the glass and the hand. Type takes `orient()` and `pin()`. Check with
`make.py stills PROJECT --format 9:16 --times ...` next to the 16:9 stills, then `make.py final PROJECT --format
9:16`. examples/simit does this in eight lines; its 16:9 frames did not change.

## Watching it, and showing how it is made

`make.py serve PROJECT` plays the film with its sound in the browser. Space plays and stops, left and right step one
frame, up and down go to the shot before and after, `L` goes around the shot you are in, `M` turns the sound off. A saved
file shows by itself, at the same second. It draws the same frames the render makes, at half size and without motion blur.

`make.py sheets PROJECT` makes a clip of how the picture is built: one moment stands still while the camera steps back
and swings round the stack of sheets. `--at 3.5` picks the moment, `--set NAME` the set, `--seconds 5` its length.

A project keeps the copy of the engine it was made with. `make.py` says when the kit's is another one;
`init_project.py PROJECT --update-engine` puts the kit's in its place and leaves everything else alone.

## Checks

Before the first frame the runtime refuses a film with a shot on a set that does not exist, shots that do not run
back to back, a piece with neither `src`, `frames` nor `text`, or a `parent` that is not in the same set. A picture
or font that fails to load stops the render with its name; all the missing pictures are listed at once. An error in the
film's own code is said with its shot, second and line (`film.js:28`), and so is a number that is none (`cam.k is NaN`). A
field that nothing reads (`cam.zom`) is named once, with the one that was probably meant. `capture.mjs --probe` loads
everything and prints the size, frames and shots without drawing a frame.

It also states the film's own rules, as `check:` lines that do not stop the render: a shot without a `size`, two
shots of the same size or the same `move` back to back, the same designed transition twice in a row, and words on
screen (type pieces, captions) with a dash or a phrase that reads as machine-written.

`make.py draft` and `final` then run `qc.py --shots` on the video itself. FAIL when the first two seconds barely
move (the hook); a WARNING names a shot where nothing moves, a one-frame flash, a black frame alone between two
pictures, and a shot more than 3 LU off the median loudness of the shots. Motion is measured on 64x36 grey frames
with changes under 6 levels ignored, so the engine's grain does not count as action.
