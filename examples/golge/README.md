# Gölge

A 7.0-second Noir Comic detective micro-film: a trench-coated detective walks through a high-contrast black-and-white rainy alley, pauses under a streetlamp, and turns sharply toward the camera revealing a crimson dossier on a low noir piano sting.

`film.js` is the whole film: one set (`alley`), two parallax rain plates (`rain_mid`, `rain_near`), three detective ink poses (`stride`, `profile`, `turn`), two shots, and a procedural D-minor noir soundtrack (plucked walking upright bass, brushed jazz snare, rain bed, and a dramatic low piano chord sting on the reveal). Start a project from it with `init_project.py golge --example golge`.

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | walk | wide | the detective strides down the rain-drenched monochrome alley as the camera pushes in |
| 2.8 | reveal | close | tight close-up orbit as the detective turns sharply, flashing the crimson dossier on the piano sting |

The cuts and cues sit on a 10-beat noir jazz grid (1 beat = 0.70 s, 7.0 s total), shared by animation on twos (`M.hold(t, 12)`) and WebAudio synthesis.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 on 2026-12-16 for the `noir-comic` style (`styles/noir-comic.json`) — one 16:9 high-contrast ink alley plate and one 3-pose detective sheet (`stride`, `profile`, `turn`), cut cleanly with interior white-gap cleanup and packed as WebP. Procedural rain streak overlays (`art/fx/rain_mid.png`, `art/fx/rain_near.png`) were generated with Pillow.
- **Fonts**: Bangers Regular, SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: all of it is written procedurally in `film.js` (Karplus-Strong plucked upright bass, brushed white-noise snare, filtered pink-noise rain, low triangle piano sting, shared reverb room); no recordings.
