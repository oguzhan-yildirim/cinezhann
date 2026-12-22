# Gece

*Gece* is Turkish for night. A 7.2-second film in the `neon-night` style: a hooded courier walks down a street of neon in the rain, the power fails, and out of the dark one sign comes back first, letter by letter.

`film.js` is the whole film: one set (`street`), one character sheet with three poses, three shots, and the sound. Start a project from it with `init_project.py gece --example gece`, and render it for a phone with `make.py final gece --format 9:16`.

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | stride | wide | the courier walks in from the left under a dark sign, one step a beat; the camera follows |
| 3.0 | lookup | close | the street's signs falter; at 3.6 everything goes out, and he looks up |
| 4.2 | sign | extreme wide | G, E, C and E catch one by one on the half beats, each with its relay, its buzz and its note of the chord; the sign trips; at 6.0 sign, street and music come back together and he walks on |

Everything sits on a 100 BPM grid: a beat is 0.6 s, 12 beats are the film.

## Worth copying

- **Rain that never jumps**: each rain sheet is two copies of one picture, one above the other, falling along the slant of its streaks. A copy that has left the frame goes back on top.
- **A neon sign out of type**: the letters are text pieces with `fill: 'none'` and a `stroke`; a wide blurred stroke is the glow, a thin pale one the tube. One function (`burns`) says how bright a letter is, and the picture, the reflection in the road, the light on the street and the sound all read the same times.
- **Feet that hold**: `walk()` puts the front heel down on the beat and passes the body over that same foot on the half beat, with `put()`.
- **One film, two frames**: `keep()` holds the courier in a 9:16 frame, and `orient()` turns the sign from GECE in a row into GE over CE. The 16:9 film does not change.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 on 2026-12-16 for the `neon-night` style (`styles/neon-night.json`): one 16:9 street and one sheet with three poses of the courier (`stand`, `stride`, `lookup`), cut and packed as WebP with `scripts/pieces.py`. The rain (`art/fx/rain_mid.png`, `art/fx/rain_near.png`) and the steel the sign hangs on (`art/fx/gantry.webp`) are drawn with Pillow.
- **Font**: Righteous Regular, SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: written in `film.js` (oscillators, seeded noise, one shared room); no recordings.
