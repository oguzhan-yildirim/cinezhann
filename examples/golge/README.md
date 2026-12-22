# Gölge

*Gölge* is Turkish for shadow. A 7.7-second film in the `noir-comic` style: a detective with a red envelope stops in a wet alley. His footsteps do not.

`film.js` is the whole film: one set (`alley`), one character sheet with three poses, four shots, and the sound. Start a project from it with `init_project.py golge --example golge`, and render it for a phone with `make.py final golge --format 9:16`.

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | walk | wide | the detective walks under the lamp, one step a beat; at 2.45 he stops |
| 2.8 | shadow | full | three more steps, TAK! TAK! TAK!, and on the lit wall behind him a shadow grows with each |
| 4.9 | reveal | close | lightning: he has turned round, and nobody is there. One more step, close by |
| 6.3 | page | wide | the next flash stays, a printed page in ink, paper and one red: both of them, and the title. On the last beat the other one is a step nearer |

Everything sits on an 86 BPM grid: a beat is 0.7 s, 11 beats are the film.

## Worth copying

- **One sheet, three parts**: the detective, the shadow on the wall and the man on the last page are the same poses; a `tint` of ink turns a pose into a silhouette, `blur` and `opacity` into a shadow.
- **A flash that prints the picture**: for three frames (and for all of the last shot) the alley is tinted to paper and the man to ink, while the envelope, cut out as a piece of its own, stays red.
- **Sound words**: type with a `stroke` around it that lands on its step with a pop.
- **Rain that never jumps** and **feet that hold**: the same two helpers as in `examples/gece`.
- **One film, two frames**: in 9:16 `keep()` holds the detective, and `orient()` puts the shadow over him instead of beside him.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 on 2026-12-16 for the `noir-comic` style (`styles/noir-comic.json`): one 16:9 alley and one sheet with three poses of the detective (`stride`, `profile`, `turn`), cut and packed as WebP. `envelope.webp` is the envelope of the `turn` pose, masked out with Pillow, and the rain (`art/fx/rain_mid.png`, `art/fx/rain_near.png`) is drawn with Pillow.
- **Font**: Bangers Regular, SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: written in `film.js` (plucked strings, oscillators, seeded noise, one shared room); no recordings.
