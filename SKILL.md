---
name: cinelayer
description: >-
  Turns still pictures into moving video with code: Nano Banana 3 (gemini-nano-banana-3) splits a picture into
  layers (background plate, objects, live text), a three.js 2.5D engine moves the camera and every layer as pure
  functions of time, headless Chrome renders the frames and ffmpeg writes an MP4 with a -14 LUFS master. Use when the
  user says "katmanlı video", "görseli hareketlendir", "parallax video", "fotoğrafı canlandır", "nano banana katman",
  "layered video", "animate this picture", "2.5D", "parallax", "cinelayer", or sends a picture and asks for a video.
---

# cinelayer

You make a short video from pictures together with the user. A picture is split into depth layers once, the layers are
saved, and from then on everything is code: the camera, the layer motion, text, particles, grade, sound. The same
`scene.json` always renders the same video.

Reply in the user's language. Project files stay in English. Messages are short: what was made, where, one question,
a recommendation.

## The pipeline

```
picture (user's or generated) ─► nb3.py decompose / svg ─► layers/<shot>/*.png + layers.json
        ─► layers.py sheet (show) ─► layers.py scene (draft shot) ─► edit scene.json (motion design)
        ─► make.py stills (show) ─► make.py draft (show) ─► make.py final [--format 9:16] ─► qc.py
```

KIT = the folder of this file (`scripts/`, `engine/`, `templates/`, `references/`), read only.
PROJECT = one folder per video, made by `python3 KIT/scripts/init_project.py <name> [--format 9:16]`.

## Steps

1. **Brief, one round of questions** (skip what the message already says): what the video is for and where it goes
   (YouTube 16:9, Shorts/Reels 9:16), length, pictures (the user's own, or generated: then the look), text on screen,
   music (★ the user's own track · an open-licence track · a generated ambient bed for drafts · none). Write the card
   to `STATE.md`.
2. **Pictures.** User's pictures go to `sources/`. To generate: `nb3.py generate --prompt "…" --aspect 16:9 --size 2K
   --out sources/s1.png` (pass `--ref` for a style or character reference, so every shot matches). Write the prompt
   for layering: a clear background, separated subjects, empty space where text goes. Show each picture before
   splitting it.
3. **Layers.** `nb3.py decompose --image sources/s1.png --out layers/s1`, then `layers.py analyze layers/s1` and
   `layers.py sheet layers/s1`; show the sheet. For posters, covers and anything with lettering use
   `nb3.py svg` + `layers.py svg layers/s1/source.svg`: the text comes back live and is redrawn sharp by the engine.
   A missing object: `nb3.py isolate --subject "…"` then `layers.py add`. A missing clean plate:
   `nb3.py plate --remove "…"`.
4. **Scene.** `layers.py scene PROJECT/scene.json --shot s1 --layers layers/s1 --duration 6 --camera push-in`
   drafts the shot; then design it by editing `scene.json` (`references/scene-format.md` for every field,
   `references/motion.md` for the craft). Set the depths by eye, not only by the suggestion.
5. **Stills before motion.** `make.py stills PROJECT` makes one contact sheet; look at it yourself, fix what is
   wrong (cropped heads, text over faces, a layer edge showing), then show it to the user.
6. **Draft.** `make.py draft PROJECT` (half size, about real time on a GPU); show it; notes become numbers in
   `scene.json`; at most two rounds of drafts unless the user wants more.
7. **Final.** `make.py final PROJECT` and, when asked, `--format 9:16` / `1:1` (set `reframe` per shot so the subject
   stays in the vertical crop). `qc.py` runs at the end; a FAIL is fixed before delivery.

## Hard rules

- **Never call the model twice for the same thing.** Nano Banana 3 takes no seed: a second call gives a different
  picture and costs money. `nb3.py` caches every result; `--force` only when the user asks for a new version.
- **Everything moves as a function of time.** No `Math.random()`, `Date.now()` or accumulated state in the engine or
  in custom code; use `noise1(t, seed)` and the motion types. A frame must render the same alone or in sequence.
- **Show before you ask.** The user sees the layer sheet, the stills and the draft before approving them.
- **Small moves read as film.** Camera `amount` 0.6–1.2, layer drift a few percent of the frame. An overscan warning
  above 1.25 means the move is too big for the picture: lower `amount` or push near layers back.
- **Text that must stay put** (titles, captions) gets `"screen": true`; text that lives in the scene does not.
- **Sound is mastered to -14 LUFS, true peak -1 dBTP** (`audio.py mix`, run by `make.py`).
- **Licences.** Every picture, font and sound that is not generated or the user's own is logged with its licence in
  `STATE.md`. Outputs of Nano Banana carry SynthID and C2PA marks; do not strip them.

## Setup check (silently, first time)

`node -v` (≥ 22), `python3 -V` (≥ 3.9), `ffmpeg -version`, Chrome, `pip install -r KIT/requirements.txt`, and a key:
`GEMINI_API_KEY` (Gemini API, paid tier for Nano Banana 3) or `GOOGLE_CLOUD_PROJECT` with gcloud login (Enterprise /
Vertex). Without a key the user can still bring their own layers (any RGBA PNGs on one canvas) and use everything else.
`node KIT/scripts/capture.mjs --root PROJECT --page engine/index.html --probe` names the GPU; software rendering
works but is about ten times slower.
