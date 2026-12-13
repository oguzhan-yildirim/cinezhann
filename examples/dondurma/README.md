# Dondurma

A 16-second risograph film: a street ice-cream man teases a girl with the cone on the end of his long paddle, up,
down, away. She jumps and misses, sulks, finally gets it, and pays him by flicking a coin that lands on top of his
fez.

`film.js` is the whole film: one set (`kose`, a street corner: plate, lamp, plant, cart, and the cart's bell cut
out of the cart so that it can swing), the ice-cream man with six poses (offer, flip, low, laugh, reach, gasp), the
girl with six (reach, jump, pout, lick, tease, skip), five props (cone, coin, bell, sweat, sparkle), seven shots and
the sound. Start a project from it with `init_project.py dondurma --example dondurma`. `art/plan.json` and
`art/PROMPTS.md` are the art plan and the prompts the pictures were made with (`styles.py show risograph` is the
style).

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | hook | medium | the bell swings; the cone twirls under her nose, then up, back, down to her shoes, a trick on every beat |
| 2.0 | jump | close | she crouches and jumps for it; he flips it away; she lands in a sulk |
| 4.1 | laugh | medium | he laughs, then offers it again with a grin |
| 6.1 | give | wide | this time she gets it; his palm comes out: pay up |
| 9.2 | toss | close | a wink, a tongue, and she flicks the coin high |
| 11.2 | fez | medium | he gasps; the coin comes down and lands on his fez; sweat drops |
| 13.2 | end | wide | she skips off licking, he laughs with the coin on his head; a strip of yellow ink, the title |

The cues sit on the style's 4/4 at 118 (a bar is 2.03 s): a lo-fi drum machine that drops out for the jump and
lands with her, a detuned saw bass, a pluck lead that answers the gags, whooshes on the paddle tricks, the coin's
spinning whistle and ding, and the style's signature tape stop before the last beat.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 in the Gemini app (thinking level high) on 2026-12-13 for this example:
  the style test, the street corner split into a plate and three layers by the model, a pose sheet for each
  character and a prop sheet, cut with `scripts/pieces.py`. By hand afterwards: the bell cut out of the cart layer
  as its own piece, the cone erased from the offer pose and the coin from the tease pose (the props carry them
  instead). They are AI-generated, brought over from the Gemini page as screen captures rather than downloads
  (JPEG-grade, no C2PA credentials of their own), and stored here as WebP. `art/style-test.webp` and
  `sources/kose.webp` are half-size copies for reference.
- **The yellow ink strip** behind the title (`art/ink/band.webp`) is drawn by a few lines of Python, not by the model.
- **Font**: Space Grotesk, SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: all of it is written in `film.js`; no recordings.
- **Characters**: an original cast in the manner of a Maraş ice-cream seller's street show.
