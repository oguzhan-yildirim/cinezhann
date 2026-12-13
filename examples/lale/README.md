# Lale

A 17-second film in the manner of an Ottoman miniature: an old palace gardener waters his one prized tulip until it
opens. While he stands with his eyes shut in delight, a goat tiptoes in and eats it. He chases the goat once round
the fountain and it leaps the wall; he kneels by the bare stem, a tear falls, and a new bud comes up.

`film.js` is the whole film: one set (`bahce`, the garden as a page: plate, trees, kiosk, flowerbeds, fountain,
wall), the gardener with six poses (water, admire, notice, run, kneel, joy), the goat with four (sneak, chew, leap,
trot), the tulip as a piece with three frames (bud, tulip, stem), a sprout, a petal and drops, six shots and the
sound. Start a project from it with `init_project.py lale --example lale`. `art/plan.json` and `art/PROMPTS.md` are
the art plan and the prompts the pictures were made with (`styles.py show minyatur` is the style).

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | water | medium | the eye slides down the page to him watering the bud; it opens; he clasps his hands, eyes shut |
| 3.3 | sneak | close | a goat on tiptoe, from the right, nose to the flower |
| 5.8 | eat | extreme close | chomp: a stem, a falling petal, a goat chewing a tulip |
| 7.5 | notice | medium | he opens his eyes, staggers back and points |
| 9.2 | chase | wide | once round the fountain, behind it and back, and the goat leaps the wall |
| 12.5 | end | close | on his knees by the stem; a tear; a new bud; arms in the air; the title in a ruled panel |

The chase runs on an ellipse round the fountain: further away is higher, smaller and behind the fountain, and the
runners turn when they go left. The cues sit on the style's 4/4 at 72 (a beat is 0.83 s): a drone on G, a kanun
that climbs the rast scale and shimmers as the bud opens, a ney for the garden, the gasp, the grief and the joy, and
a kudüm stroke on every page turn.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 in the Gemini app (thinking level high) on 2026-12-13 for this example:
  the style test, the garden split into a plate and five layers by the model, a pose sheet for each character and a
  prop sheet, cut with `scripts/pieces.py` (one drop cut out of the drops prop for the tear). They are AI-generated,
  brought over from the Gemini page as screen captures rather than downloads (JPEG-grade, no C2PA credentials of
  their own), and stored here as WebP. `art/style-test.webp` and `sources/bahce.webp` are half-size copies for
  reference.
- **The ruled title panel** (`art/ink/panel.webp`) is drawn by a few lines of Python, not by the model.
- **Font**: Cormorant SC, SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: all of it is written in `film.js`; no recordings.
- **Characters**: an original cast made for this film.
