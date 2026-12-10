# Sinek

A 20-second Karagöz shadow play: a fly lands on a sleeping boatman's nose; his fussy neighbour tiptoes in to swat
it with a horsehair whisk, smacks the boatman instead and is head-butted head over heels off the screen; the
turban drops on the mooring post, and the fly lands on the nose again.

`film.js` is the whole film: one set (`stage`: plate, tree, house, post, planks), two characters of five poses each,
five props, six shots and the sound. Start a project from it with `init_project.py sinek --example sinek`.
`art/plan.json` and `art/PROMPTS.md` are the art plan and the exact prompts the pictures were made with
(`styles.py show karagoz` is the style).

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | hook | close, chasing | the fly buzzes along the house front; the camera chases it to a sleeping nose |
| 2.8 | creep | wide | the neighbour tiptoes in from the right, whisk up, finger on his lips |
| 5.6 | raise | close | the whisk goes up; he wobbles on his toes |
| 8.4 | smack | extreme close | the whisk comes down on the nose: the fly escapes, the boatman wakes |
| 9.7 | butt | medium | he gets up, winds up and head-butts the neighbour off the screen, then bobs, pleased |
| 14.1 | end | wide | he sits down smug; the turban drops on the post; the fly comes back; punch in; the title |

The cuts and cues sit on the style's 9/8 (2+2+2+3 at 96, a bar is 2.81 s), shared by picture and sound. The film
was written against `art.py stand-ins` first and the real pictures replaced them under the same names.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 in the Gemini app on 2026-12-10 for this example: the style test, the
  empty landing stage split into a plate and four layers by the model, a pose sheet for each character and a prop
  sheet. Cut with `scripts/pieces.py` (the flying turban and whisk were erased from the tumble pose, the props were
  split with `--join 30` to keep the three snore puffs together). They are AI-generated. They were brought over from
  the Gemini page as screen captures rather than downloads, so they are JPEG-grade (characters at 0.93 of full size,
  the set at half) and carry no C2PA credentials of their own. `art/style-test.webp` and `sources/iskele.webp` are
  half-size copies for reference.
- **Font**: Rozha One, SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: all of it is written in `film.js` (def, zil, nareke and saz in D hicaz, the fly, the snore, the hits);
  no recordings.
- **Characters**: an original cast in the manner of Karagöz, not Karagöz and Hacivat themselves.
