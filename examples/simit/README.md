# Simit

A 21-second cut-paper film: on a morning Bosphorus ferry a gull lands by a glass of tea, the ferry blows its horn,
the gull creeps up on a passenger's simit, snatches it from under the passenger's hand and flies off; the passenger gives
up and takes the tea; the camera steps back to show the film as a stack of paper sheets.

`film.js` is the whole film: two sets (`deck`, `wide`), six shots, what every piece does in each of them, and the
sound. Start a project from it with `init_project.py simit --example simit`.

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | hook | medium | the gull drops in and lands on the rail by the tea |
| 2.1 | strait | wide | the ferry on the Bosphorus, 07:42; the horn scatters the gulls |
| 6.3 | creep | medium | (whip in) the gull tiptoes to the simit; a hand comes in from the right |
| 10.5 | snatch | close | the gull grabs the simit, the hand slaps the empty paper |
| 12.6 | after | medium | the hand taps the paper, gives up, takes the tea glass away |
| 14.7 | reveal | wide | the strait again; the camera swings back to the sheet stack; the thief and two chasers fly out past the name |

The cuts and cues sit on a 9/8 grid (a bar is 2.1 s, a quaver 7 frames at 30 fps), shared by picture and sound.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 in the Gemini app on 2026-12-10 for this example (the deck and the
  wide strait, each split into layers by the model; a standing and a flying pose sheet of the gull; a sheet of
  props). Cut with `scripts/pieces.py`. They are AI-generated. They were brought over from the Gemini page as
  screen captures rather than downloads, so they are JPEG-grade (characters at full size, backgrounds at half) and
  carry no C2PA credentials of their own. `art/props/arm.webp` is `hand.webp` with its sleeve drawn longer.
- **Fonts**: Fraunces (900, 500, 500 italic), SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: all of it is written in `film.js` (tones, seeded noise, plucked strings, one room); no recordings.
