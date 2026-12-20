# Gece

A 7.2-second Neon Night cyberpunk micro-film: in a rain-soaked neon alley, a hooded courier strides past glowing magenta and cyan signs, stops under the rain, and looks up at a tower sign overhead as the camera orbits in.

`film.js` is the whole film: one set (`street`), two layered rain plates (`rain_mid`, `rain_near`), three character poses (`stand`, `stride`, `lookup`), two shots, and a procedural synthwave soundtrack (100 BPM sawtooth/sub bass, shimmering chord pad, gated snare, rain bed, and reverb room). Start a project from it with `init_project.py gece --example gece`.

| t (s) | shot | size | what happens |
|---|---|---|---|
| 0.0 | stride | wide | the courier strides through neon rain as the camera pushes in with handheld micro-drift |
| 3.0 | lookup | close | the camera punches in and orbits (-8°) while the courier stops and looks up into the neon haze |

The cuts and musical cues sit on a 100 BPM grid (1 beat = 0.6 s, 12 beats total = 7.2 s), shared by camera, animation on twos (`M.hold(t, 12)`), and WebAudio synthesis.

## Where everything comes from

- **Pictures**: generated with Nano Banana 3 on 2026-12-16 for the `neon-night` style (`styles/neon-night.json`) — one 16:9 rainy street plate and one 3-pose courier sheet (`stand`, `stride`, `lookup`), cut and packed as WebP with `scripts/pieces.py`. Procedural translucent rain streak overlays (`art/fx/rain_mid.png`, `art/fx/rain_near.png`) were generated with Pillow.
- **Fonts**: Righteous Regular, SIL Open Font License 1.1, `fonts/OFL.txt`.
- **Sound**: all of it is written procedurally in `film.js` (WebAudio oscillators, filtered noise rain, gated snare, shared reverb room); no recordings.
