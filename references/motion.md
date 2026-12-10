# Motion craft for layered pictures (picture mode)

For characters, cuts and acting in a film, see `film-craft.md`; this page is about one picture's layers.

A layered still lives or dies on restraint. The eye accepts a photograph that moves a little; it rejects cardboard
cut-outs sliding around. These defaults are where to start; change them by looking at stills and drafts.

## Depth

- Background plate at 0. Far scenery 0.1–0.35, the subject 0.5–0.75, foreground framing (leaves, a window frame,
  a shoulder) 0.85–0.95. Text above everything at 0.98, or `screen: true`.
- Things lower in the frame are usually nearer (ground plane). Things that are big in the frame are usually nearer.
- Two layers that touch in the picture (a person and their shadow, a cup and its saucer) get the same depth, or
  their seam opens up when the camera moves.

## Relief: depth inside one picture

A landscape, a street, a room: wherever the ground runs from the viewer's feet to the horizon inside one layer,
that layer as a flat card makes the whole move read as a sliding poster. Give the plate a depth map
(`nb3.py depth`, or ask for it in the Gemini app; `layers.py groundplane` draws a flat stand-in) and it becomes a
relief: `references/scene-format.md`, "Relief".

- **The map**: white = near, smooth, no texture, same framing as the plate. Look at it on the sheet: the sky must be
  black and the ground a clean ramp. A map with hard steps tears the picture; raise `depthBlur` or ask again.
- **Moves that show it**: a sideways slide with a slight push (`keys`: `x` −0.5 → 0.5, `z` 0 → −0.8, a touch of
  `yaw` toward the subject), `orbit-left/right`, `crane-up`. A straight `push-in` shows it least.
- **What stands on the ground gets `ground`**, not a guessed depth. `layers.py` puts the point at the lowest part
  of the cut-out; check it by eye on anything with an overhang (the foot of a trunk, not the lowest branch).
- **What is free stays free**: sky objects keep their own depth and carry the layer motion (`float`, `drift`).
- **Nothing on the ground moves by itself.** No `motion` on the plate or on grounded objects.
- **Strength**: start at `relief` 0.85. Stretching at the bottom edge or a foreground that smears: 0.6–0.75.
- **A second shot from the same picture**: move the camera close with `keys` (`x`, `y`, `z`) and the same layers
  give a new framing. Join the two with a `cut`; a crossfade between two framings of one picture ghosts.

## Camera by intent

| intent | move | amount | duration |
|---|---|---|---|
| calm opening, establish a place | `drift` or `push-in` | 0.5–0.8 | 6–10 s |
| draw attention to the subject | `push-in` with `focusDepth` on the subject, `dof` 0.4–0.8 | 0.8–1.2 | 4–6 s |
| reveal | `pull-out` or `crane-up` | 0.8–1.0 | 5–8 s |
| scale, awe | `tilt-up` slow, or `dolly-zoom` (sparingly) | 0.6–1.0 | 6+ s |
| 3D feel, "the photo has depth" | `orbit-left/right`, `focus` = subject distance | 0.6–1.0 | 5–7 s |
| tension | `push-in` + `shake` 0.2–0.4 | 0.6 | 3–5 s |

One camera move per shot. Change the move between shots, not inside one.

## Layer life

- Background: nothing, or `breathe` 0.005–0.01.
- Nature: `sway` 0.5–2° with `anchor` at the base; clouds `drift` 0.005–0.02 per second.
- Subjects: `float` 0.003–0.008. People should barely move (a decomposed person who bobs looks fake).
- Water, fire, lights: `wiggle` and `flicker` small; particles do the rest (`embers`, `dust`, `rain`).
- Reveals: one `enter` or `pop` per shot is plenty; stagger by 0.15–0.3 s when several land.

## Timing

- Shots of 4–8 s for YouTube, 2–4 s for Shorts. Hold the last 0.5 s still enough to read.
- Titles: `rise` over 0.8–1.2 s, at least 2 s fully readable, out before the transition.
- Crossfade 0.5–1.0 s between related shots, `cut` on a beat, `dip` for a change of time or place.

## Checks before a draft

- No layer edge shows: run `make.py stills` at the start, middle and end of each move.
- No overscan warning above 1.25 in the capture log. A relief needs more than a flat plate, because its near edge
  is close to the camera: a smaller move or a lower `relief` brings it down.
- Text not over faces or the subject; contrast enough (add `shadow`).
- Vertical: every shot has a `reframe` for 9:16 that keeps the subject in the middle third.
