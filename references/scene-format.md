# scene.json (picture mode)

Picture mode moves a camera over the layers of one picture. For a film, see `film-format.md`.

All positions in frame units unless named otherwise. Times in seconds. Paths relative to `scene.json`.

## Top level

| key | default | meaning |
|---|---|---|
| `title` | folder name | names the final file |
| `width`, `height`, `fps` | 1920, 1080, 30 | output; `make.py final --format` overrides the size |
| `fov` | 40 | vertical field of view, degrees |
| `depthFar`, `depthNear` | 20, 4 | world distance of depth 0 and depth 1. A smaller near/far ratio = stronger parallax |
| `shutter` | not set | motion-blur samples per frame. Leave it out: the preview and drafts use 1, `make.py final` uses 4 (`--shutter N` for another number). `shutterAngle` 0.5 = 180° |
| `fadeIn`, `fadeOut` | 0 | seconds the whole video takes to come from black and to go to black |
| `background` | `#000` | clear colour behind everything |
| `grade` | see below | colour finish for the whole video |
| `fx` | `{}` | defaults for every shot (`haze`, `dof`, `particles`) |
| `fonts` | `[]` | `{ "family": "Inter", "src": "fonts/Inter-Bold.woff2", "weight": "700" }` loaded before frame 0 (ttf, otf, woff, woff2). A font that is not listed comes from the machine, or falls back to sans-serif |
| `audio` | `{}` | see `scripts/audio.py` |
| `shots` | `[]` | in order |

`grade`: `exposure` 1, `contrast` 1, `saturation` 1, `vignette` 0.25, `grain` 0.035, `aberration` 0 (0–1),
`temperature` 0 (−1 cool … 1 warm), `lift` [r,g,b] (shadows toward a colour), `gain` [r,g,b].

## Shot

```json
{ "id": "s1", "duration": 6,
  "camera": { "move": "push-in", "amount": 1, "ease": "inOutSine", "shake": 0, "focusDepth": 0.7 },
  "transition": { "type": "crossfade", "dur": 0.6 },
  "reframe": { "9:16": 0.65 },
  "fx": { "haze": { "color": "#a9b8cc", "amount": 0.3 }, "dof": 0.6, "particles": [{ "type": "dust", "depth": 0.7 }] },
  "layers": [ … ] }
```

**camera.move**: `static`, `push-in`, `pull-out`, `pan-left`, `pan-right`, `tilt-up`, `tilt-down`, `crane-up`,
`orbit-left`, `orbit-right` (`focus`: world distance that stays put, default 8), `drift` (`period`), `dolly-zoom`
(`focus`), `keys` (`keys: [{ "t": 0, "x": 0, "y": 0, "z": 0, "yaw": 0, "pitch": 0, "roll": 0, "fov": 40 }, { "t": 3, "z": -1, "ease": "outCubic" }]`).
`amount` scales any preset. `shake` 0–1 adds handheld motion (`shakeFreq`, `seed`).
`keys` are in world units with the camera resting at 0, 0, 0: the background plate is `depthFar` (20) away and
depth 1 is `depthNear` (4) away. `x` right, `y` up, `z` negative = forward; `yaw`, `pitch`, `roll` in radians
(positive `yaw` turns the view left, positive `pitch` up). 0.5 sideways or 1 forward is already a clear move.
`focusDepth` with `fx.dof` blurs layers by their distance from that depth.

**transition** (how this shot comes in): `cut`, `crossfade`, `dip` (through black), `flash` (through white),
`wipe-left`, `wipe-right`, `wipe-up`; `dur`, `ease`. Shots overlap by the transition's length.

**reframe**: horizontal point of the picture (0–1) kept in the middle when the output is narrower than the picture.

## Layer (picture)

```json
{ "name": "tree", "src": "layers/s1/layer_03.png", "depth": 0.76, "anchor": [0.76, 1.0], "edges": "b",
  "opacity": 1, "scale": 1, "blur": 0, "exposure": 1, "x": 0, "y": 0, "cover": false,
  "motion": [ { "type": "sway", "deg": 1.2, "period": 5 } ] }
```

- `depth` 0 = farthest (background plate) … 1 = nearest. Layers draw far to near.
- `anchor`: pivot for rotation and scale, in picture coordinates (bottom centre of a tree, centre of a wheel).
- `edges`: frame edges the layer touches (`l r t b`); the engine keeps those edges covered during the move.
  `cover: true` treats a layer like the background plate.
- Every picture layer is a full-canvas image (png, jpg or webp); all layers of a shot share one canvas.

## Relief: a picture with a depth map

```json
{ "name": "plate", "src": "layers/s1/layer_00.jpg", "depth": 0, "depthMap": "layers/s1/depth.png", "relief": 0.85 },
{ "name": "cabin", "src": "layers/s1/layer_03.png", "depth": 0.6, "ground": [0.32, 0.83] }
```

- `depthMap`: a grey picture of the same framing, white = near. The layer stops being a flat card: every point gets
  its own depth, from the layer's `depth` (black) to `relief` (white, default 0.85). When the camera moves, the near
  ground slides more than the far hills inside the one picture. From the camera's rest position the picture looks
  exactly as it did; a relief only shows in a move.
- `relief`: lower is flatter and safer (0.6–0.75 when the foreground stretches). `depthGamma` (1) bends the greys:
  above 1 pushes the middle distance away. `depthInvert: true` for a map where black is near. `depthBlur` (0.006 of
  the width) smooths the map; raise it when an edge in the map tears the picture. `reliefGrid` (256) columns of the mesh.
- `ground: [x, y]` on an object layer: the point of the picture where the object touches the ground (0–1, y down).
  The engine reads the relief's depth at that point and puts the object there, so it does not slide over the
  ground. The first layer of the shot with a `depthMap` is the ground. `depth` is only used when the shot has none.
- Haze and depth of field follow a relief point by point.
- A relief plate and the objects standing on it take no `motion`: they are the ground. Life comes from the camera,
  from what is free (sky, birds, smoke) and from particles.

## Layer (text)

```json
{ "type": "text", "name": "title", "text": "DAĞLARIN ARDINDA", "x": 0.5, "y": 0.3, "size": 0.085,
  "depth": 0.98, "screen": true, "color": "#fff", "font": "Inter", "weight": 800, "align": "center",
  "tracking": 0.12, "lineHeight": 1.15, "maxWidth": 0.9,
  "shadow": { "color": "rgba(0,0,0,.45)", "blur": 0.25 }, "stroke": { "width": 0.04, "color": "#000" },
  "motion": [ { "type": "rise", "at": 0.8, "dur": 1.2 } ] }
```

`x`, `y` frame position of the text's anchor (0–1, y down), `size` letter height as a share of frame height,
`screen: true` = fixed on screen (ignores the camera), `maxWidth` shrinks it to fit narrow formats. `\n` breaks lines.

## Motion types

Offsets in frame heights, rotation in degrees. `at`/`dur` are shot-local seconds; `ease` names below.

| type | fields | use |
|---|---|---|
| `float` | `amp` (number or [x,y]), `period`, `phase` | slow bob: balloons, boats, dust |
| `sway` | `deg`, `period`, `phase` | trees, grass, hanging signs (set `anchor`) |
| `breathe` | `amp`, `period` | barely alive backgrounds |
| `wiggle` | `amp`, `deg`, `freq`, `seed` | nervous, handheld, flames |
| `drift` | `velocity` [x,y] per second | clouds, birds, fog |
| `spin` | `dps` | wheels, fans, planets |
| `zoom` | `from`, `to`, `at`, `dur` | a layer growing on its own |
| `enter` / `exit` | `from`/`to` (`left right top bottom`), `distance`, `at`, `dur` | reveals |
| `fade` | `from`, `to`, `at`, `dur` | in and out |
| `pop` | `at`, `dur` | icons, stickers (outBack) |
| `rise` | `distance`, `at`, `dur` | titles |
| `type` | `at`, `dur` | typewriter (text only) |
| `flicker` | `amount`, `freq` | lamps, neon, fire light |
| `focus` | `from`, `to`, `at`, `dur` | rack focus (blur in mip levels) |
| `keys` | `keys: [{ t, x, y, rot, scale, opacity, ease }]` | anything else |

Eases: `linear inSine outSine inOutSine inQuad outQuad inOutQuad inCubic outCubic inOutCubic outExpo inOutExpo outBack outElastic`.

## Particles

`fx.particles`: `{ "type": "dust" | "snow" | "embers" | "rain" | "fireflies", "depth": 0.7, "count", "size",
"color", "opacity", "vel": [x,y,z], "sway", "seed", "additive": true }`. Drawn between the layers at their depth.
