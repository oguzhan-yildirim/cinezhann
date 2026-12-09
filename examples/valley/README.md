# valley

A finished two-shot project made from one picture: a clean background plate with a depth map, four object layers
(birds, balloon, cabin, pine), two captions and a music bed.

```bash
python3 scripts/init_project.py ~/my-valley --example valley
python3 scripts/make.py draft ~/my-valley                    # half size, quick
python3 scripts/make.py final ~/my-valley                    # 1920x1080
python3 scripts/make.py final ~/my-valley --format 9:16      # the same scene, vertical
```

What to look at in `scene.json`:

- The plate has `depthMap` and `relief`: when the camera moves, the near ground slides more than the far hills,
  inside one picture.
- `cabin` and `pine` have `ground`: each sits on the relief at that point of the picture, so it does not slide on
  the grass.
- `birds` and `balloon` are free in the sky and carry the only layer motion.
- Shot `s2` is the same picture with the camera moved close to the cabin. Between two framings of one picture a
  `cut` reads better than a crossfade.
- `reframe` keeps the cabin inside the 9:16 crop. `fonts` loads the lettering from `fonts/`, so the text looks the
  same on every machine.

## Where the files come from

- **Picture, layers, depth map.** Generated with Nano Banana 3 in the Gemini app in December 2026; the same model
  split the picture into layers and drew the depth map of the clean plate (the prompts are in
  `references/nano-banana-3.md`). The files here are WebP copies at the original 2720x1530 size, 1.4 MB instead of
  25 MB. The downloads carried C2PA Content Credentials; a re-encoded copy does not keep them, which is why it is
  written down here. These are AI-generated pictures: say so where a platform asks.
- **Fonts.** Inter by The Inter Project Authors, SIL Open Font License 1.1 (`fonts/OFL.txt`); subsets with Latin
  letters only.
- **Music.** `audio/pad.m4a`, made by `scripts/audio.py pad --key D --mood warm`.
