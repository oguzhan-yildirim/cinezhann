# Kirpi

A 16-second picture-book film in watercolour: an apple drops in front of a small hedgehog. He pushes it along the
path, a gust takes it into the puddle, he rolls after it, a second gust blows it back, and he goes home with the
apple stuck on his spines.

`film.js` is the whole film: one set (`orman`: plate, birches, path, puddle, oak, grass), a hedgehog with five poses
(walk, push, surprised, ball, proud), props (apple, splash, wind, leaves), six shots and the sound. Start a project
from it with `init_project.py kirpi --example kirpi`. `art/plan.json` and `art/PROMPTS.md` are the art plan and the
prompts the pictures were made with (`styles.py show storybook` is the style).

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | hook | medium | he walks along the path; an apple falls from the oak right under his nose; he sits up, spines out |
| 2.3 | close | close | a sniff, then nose to the apple and all his weight behind it |
| 4.6 | push | wide | a shove on every beat; a gust takes the apple; he curls up and rolls after it |
| 8.1 | splash | medium | the apple arcs into the puddle; he stops on the brink |
| 10.4 | back | close | the wind turns; the apple sails back, he curls up and it sticks on his spines |
| 12.7 | end | wide | home with the prize; the title |

The cuts and cues sit on the style's 3/4 at 78 (a bar is 2.31 s), shared by picture and sound: a guitar
arpeggio a bar that holds its breath at the splash, strings, a glockenspiel on the big moments.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 in the Gemini app (thinking level high) on 2026-12-13 for this example:
  the style test, the empty wood split into a plate and five layers by the model, the hedgehog's pose sheet and a prop
  sheet, cut with `scripts/pieces.py`. They are AI-generated, brought over from the Gemini page as screen captures
  rather than downloads (JPEG-grade, no C2PA credentials of their own), and stored here as WebP.
  `art/style-test.webp` and `sources/orman.webp` are half-size copies for reference.
- **Fonts**: Lora, SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: all of it is written in `film.js`; no recordings.
- **Character**: an original hedgehog made for this film.
