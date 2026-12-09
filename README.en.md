# cinezhann

**Open-source kit that turns still pictures into moving video with code.** Nano Banana 3 splits a picture into
layers (background plate, objects, live text) and draws its depth map; a three.js 2.5D engine moves the camera over
that relief and every layer as pure functions of time; headless Chrome captures the frames and ffmpeg writes an MP4
with a -14 LUFS master. Use it as a skill for Claude Code, Gemini CLI or Cursor, or by hand from the command line.

[Türkçe](README.md)

![example video](docs/valley.webp)

This video came from one picture: the clean background plate, four object layers and one depth map that Nano
Banana 3 returned. All of it is in `examples/valley`.

![layers](docs/valley-layers.jpg)

## What it does

- **Layers.** `nb3.py decompose` splits a picture into a background plate (the area behind every object filled in)
  and object layers. `nb3.py svg` gives named layers and **live text** for posters and covers; the engine redraws
  the text sharp.
- **Relief.** Give the plate a depth map and it stops being a flat card: when the camera slides, the near ground
  moves more than the far hills, and haze and depth of field follow the map point by point. Objects that stand on
  the ground (`ground`) are tied to the relief, so they do not slide over the grass.
- **No API key needed.** Make the layers in the Gemini app, save them, and `layers.py import` tells plate, objects
  and depth map apart by what is in the pictures.
- **2.5D scene.** Camera presets (push-in, pan, orbit, crane, dolly-zoom) and keyframes give real parallax; the
  overscan that keeps picture edges out of frame is worked out from the corner rays of every move.
- **Layer motion.** float, sway, drift, wiggle, enter/exit, pop, rise, typewriter, flicker, rack focus and more.
- **Atmosphere.** Haze by depth, depth of field, dust/snow/embers/rain/fireflies, grade, vignette, grain, motion
  blur, fade from and to black.
- **Formats.** 16:9, 9:16, 1:1, 4:5; `reframe` keeps the subject in a vertical crop.
- **Sound.** Music, voice and timed cues, ducking under the voice, -14 LUFS / -1 dBTP master.
- **Checks.** Length, black frames, frozen picture and loudness.
- **Deterministic.** Nano Banana 3 takes no seed, so every result is saved and never asked for twice. A render reads
  only saved files: the same `scene.json` gives the same video every time.

## Try it in a minute

Needs Node 22+, Python 3.9+, ffmpeg and Google Chrome. No API key for this part.

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann && cd cinezhann
pip install -r requirements.txt
python3 scripts/init_project.py ~/valley --example valley    # a finished example project
python3 scripts/make.py draft ~/valley                       # ~/valley/renders/draft-v1.mp4
python3 scripts/make.py final ~/valley --format 9:16         # ~/valley/valley-9x16.mp4
```

Then change a number in `~/valley/scene.json` and render again: the camera `keys`, `relief`, a layer's `motion`.
`python3 scripts/make.py serve ~/valley` opens a live preview in the browser.

## As an agent skill

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann ~/.claude/skills/cinezhann
pip install -r ~/.claude/skills/cinezhann/requirements.txt
```

Tell the agent "split this photo into layers and make an 8 second parallax video". The workflow is in `SKILL.md`.

## Your own picture, with an API key

```bash
export GEMINI_API_KEY=...        # Nano Banana 3 (paid tier), or GOOGLE_CLOUD_PROJECT + gcloud login
K=~/.claude/skills/cinezhann/scripts
python3 $K/init_project.py mountains && cd mountains
python3 $K/nb3.py generate --prompt "misty mountains, a single pine in front, sunset" --out sources/s1.png
python3 $K/nb3.py decompose --image sources/s1.png --out layers/s1
python3 $K/nb3.py depth --image layers/s1/layer_00.png --out layers/s1/depth.png
python3 $K/layers.py analyze layers/s1 && python3 $K/layers.py sheet layers/s1
python3 $K/layers.py scene scene.json --shot s1 --layers layers/s1 --duration 6 --camera push-in
python3 $K/make.py stills . && python3 $K/make.py draft . && python3 $K/make.py final . --format 9:16
```

## Your own picture, without an API key

The same model answers in the Gemini app, and the kit takes in what you save from it:

1. Generate or upload the picture in Gemini.
2. Ask for the layers (the prompt `nb3.py decompose` sends):
   > Decompose the layers in this image. Return the clean background plate first (with the area behind every
   > object filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest.
   > Keep every layer at the full canvas size of the input, aligned to it.
3. Ask for the depth map in the same chat:
   > Generate a depth map of the clean background plate you returned (the first image of your last answer). Same
   > full canvas size and framing, pixel-aligned with it. Grayscale only: white = nearest to the camera, black =
   > farthest (sky). Smooth continuous gradients that follow the terrain from the distant mountains to the near
   > ground, no outlines, no texture detail, no text.
4. Save every picture at full size into one empty folder. The pictures of one answer all get the same file name:
   some browsers number them, others write over the last one, so check that they are all there.
5. Bring them in and draft the scene:

```bash
python3 $K/init_project.py mountains && cd mountains
python3 $K/layers.py import layers/s1 ~/Downloads/gemini-layers
python3 $K/layers.py sheet layers/s1
python3 $K/layers.py scene scene.json --shot s1 --layers layers/s1 --duration 8
python3 $K/make.py stills . && python3 $K/make.py draft .
```

No depth map? `layers.py groundplane layers/s1 --horizon 0.5` draws a flat-ground one. `examples/demo` runs the
same pipeline on drawn layers, with no AI picture at all (`init_project.py try --example demo`).

## Layout

```
SKILL.md            the agent's workflow (Claude Code / Cursor); AGENTS.md, GEMINI.md point to it
scripts/nb3.py      Nano Banana 3: generate, decompose, svg, isolate, plate, depth, upscale (cached)
scripts/layers.py   import (from the Gemini app), analysis, SVG split, contact sheet, scene draft
scripts/capture.mjs deterministic frame capture in headless Chrome → ffmpeg
scripts/make.py     stills / draft / final / serve
scripts/audio.py    mix and -14 LUFS master
scripts/qc.py       checks on the finished file
engine/             the three.js 2.5D engine (copied into each project); motion.js is the pure maths, tested
examples/           valley (real Nano Banana 3 layers), demo (drawn layers)
references/         scene format, motion craft, Nano Banana 3 notes
tests/              python3 -m unittest discover -s tests
```

## About AI pictures

Nano Banana outputs carry an invisible SynthID watermark and C2PA Content Credentials. The tools copy files byte for
byte, so the credentials stay in the layer files. A rendered video is a new file: label a video made from generated
pictures as AI-generated where the platform asks. Where the pictures in `examples/valley` come from is written in
that folder's README.

## Credits

The workflow, the deterministic render contract (`window.READY` / `window.captureFrame`), -14 LUFS mastering and
"show before you ask" are inspired by Sarp Yıldız's [cinecode](https://github.com/sarpstar/cinecode) (MIT).
The code is written for this project. three.js is MIT licensed (`engine/vendor/THREE-LICENSE`). The example's
font is Inter, under the SIL Open Font License 1.1 (`examples/valley/fonts/OFL.txt`).

## License

MIT
