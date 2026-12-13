# Turna

A 17-second origami film: a paper crane on a desk tries to fly to the open window and falls flat. A paper aeroplane
glides past and out into the city; the crane folds itself into a plane, takes off through the window and, over the
rooftops, unfolds into a crane again.

`film.js` is the whole film: two sets (`masa`, the desk by the window: plate, cup, lamp; `sky`: plate, far hills,
clouds, roofs), a crane with six poses (stand, wings up, wings down, flat, plane, glide), props, six shots and the
sound. Start a project from it with `init_project.py turna --example turna`. `art/plan.json` and `art/PROMPTS.md` are
the art plan and the prompts the pictures were made with (`styles.py show origami` is the style).

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | hook | medium | he hops and flaps on the desk, getting nowhere |
| 2.9 | close | close | flapping hard he gets off the desk, wobbles up, loses it and lands flat |
| 5.7 | wide | wide | back on his feet; a paper plane glides in, past him and out of the window |
| 8.6 | fold | close | an idea: crease, and the crane is a plane |
| 10.7 | launch | medium | down the desk, off the edge, up through the window |
| 12.9 | sky | wide | over the roofs he unfolds into a crane and flies on; the title |

The flapping is counted in whole frames (two up, two down) and the wing poses pivot on the beak, so nothing
flickers. The cues sit on the style's 4/4 at 84 (a bar is 2.86 s): a marimba figure that stops when he falls
and comes back changed when he has his idea, an airy pad that opens up in the sky, paper foley for every flap and
crease.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 in the Gemini app (thinking level high) on 2026-12-13 for this example:
  the style test, the desk and the sky each split into a plate and layers by the model, the crane's pose sheet and a
  prop sheet, cut with `scripts/pieces.py`. They are AI-generated, brought over from the Gemini page as screen
  captures rather than downloads (JPEG-grade, no C2PA credentials of their own), and stored here as WebP.
  `art/style-test.webp` and `sources/*.webp` are half-size copies for reference.
- **Font**: Quicksand, SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: all of it is written in `film.js`; no recordings.
