# Nano Banana 3 for cinezhann

Model `gemini-nano-banana-3` (released 2026-12-08), image in/out, through the Interactions API in `google-genai`
(`pip install --upgrade google-genai`). Checked against the Google Cloud developer guide on 2026-12-09:
https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-nano-banana-3

## What `nb3.py` uses

| need | call | notes |
|---|---|---|
| new picture | `ImageResponseFormat(aspect_ratio, image_size, background, mime_type)` | 14 aspect ratios; 512/1K/2K/4K |
| layers | image + "Decompose the layers in this image." with `thinking_level="high"` | background plate first, then RGBA object layers; read every image block of `model_output` steps |
| layered SVG | `GenerationConfig(image_config=ImageConfig(task="svg_layering"))`, `response_modalities=["text","image"]` | SVG with named layers, live text and embedded PNGs, plus a flat PNG preview |
| one object | `background="transparent"` + "Isolate … keep its exact position" | for a layer the split missed |
| clean plate | edit prompt "Remove … fill in behind" with `background="opaque"` | |
| depth map | the plate + "Generate a depth map of this image … white = nearest" with `background="opaque"` | grey picture, white = near; turns the plate into a relief (`nb3.py depth`) |
| bigger | `ImageConfig(task="upscale")`, `image_size` up to 8K (inline up to 4K here) | upscale layers after the split, not before |

## Things that bite

- **No seed, no temperature** (HTTP 400). Every call is a new roll. `nb3.py` caches by request hash; the render only
  reads saved files.
- **Slow.** Layer decomposition can take minutes; the timeout is 300 s (`CINEZHANN_TIMEOUT`).
- **Layer names are not documented** for plain decomposition; order is used as far → near, which the default
  prompt asks for and the model followed when tried. The SVG route names layers. Check the sheet and set
  `name`/`depth` by hand; `"locked": true` in `layers.json` keeps them on re-analyse.
- **Canvas size.** Layers should share the input's canvas. `layers.py analyze` warns when they do not.
- **Masks** (white = edit) must be lossless PNG at the base image's exact size; the base image must be opaque.
- **Cost.** Paid tier only. Generation at 1K is about $0.03 per image according to secondary sources; check
  https://ai.google.dev/pricing before quoting a price.
- **Marks.** Google states that every output carries an invisible SynthID watermark. The files also carry C2PA
  Content Credentials (seen in the app's downloads: a JUMBF `c2pa` box naming Google and `trainedAlgorithmicMedia`).
  `nb3.py` and `layers.py import` write the bytes as they came, so the credentials stay in the layer files (only
  the depth map is rewritten, as a grey PNG). A rendered video is a new file without them: say that it is
  AI-generated where a platform asks.

## Art for a film: sets, pose sheets, prop sheets

A film needs more than one split picture. What `examples/simit` was made from, all in one Gemini chat (Ultra plan,
"4 Neon" model, thinking level high, image tool on, 16:9):

| art | ask for | cut with |
|---|---|---|
| **a set** (one per place: the deck, the wide strait) | the picture of the place, empty of the characters that will act in it, then the decomposition prompt above | `pieces.py trim layers/ art/deck/` |
| **a pose sheet** per character | the character several times on one sheet, each pose separate, on a transparent background | `pieces.py split sheet.png art/gull/ --names stand,look,grab` |
| **a prop sheet** | small things that move on their own (a hand, puffs of smoke, steam, crumbs) | `pieces.py split props.png art/props/ --names hand,puffS,...` |

Prompts in the shape that worked (change the subject, keep the instructions):

> A character sheet of the gull from this picture, in the same cut-paper style: three separate standing poses side
> by side, the same size and the same light, not touching: standing in profile facing right, turning its head
> to look back, leaning forward with its beak open to grab. Full body, nothing cropped. On a fully transparent
> background (a real alpha channel), no ground, no shadow, no text.

> Now exactly the same gull as in the previous sheet, flying: five separate poses in one row, the same size:
> wings up, wings level, wings down, gliding, landing with feet forward. On a fully transparent background (a
> real alpha channel).

What came back and what to do about it:

- **Real alpha** when the prompt says "fully transparent background (a real alpha channel)". A background that
  comes back as a drawn checkerboard is a picture of transparency: ask again rather than keying it out.
- **The same character across sheets** when the second sheet says "exactly the same ... as in the previous sheet".
  Flying poses were still drawn at another size: `poses()` takes a `scale` per pose to match them.
- **Ten pictures at most per answer.** A decomposition with more layers stops at ten and offers the rest on
  "continue".
- **Strips are redrawn**: in the deck's decomposition the sea bands came back taller than they were in the picture.
  `layers()` rests every piece where its box says; move a strip by hand (Simit's `lower()`) when it was redrawn.
- **Separate poses must not touch** on the sheet, or `pieces.py split` keeps them together; `--join` keeps loose
  bits (a feather, a seed) with their figure.
- **Pivots** come from `pieces.py`: `foot` (the middle of the figure's lowest strip, at its bottom) and `mid` (the middle of the figure); anything else (a wing root, a
  wrist) is measured on the picture and written in film.js.
- **Cut-outs are new files.** `pieces.py` writes trimmed WebP, so the C2PA credentials of the downloads are not in
  them: keep the downloads next to the project (`sources/`), log what was generated in `STATE.md`, and label the
  video as AI-generated where a platform asks.

## One plan for all of it: `art.py`

`art/plan.json` lists what the film needs; `art.py` turns it into steps in the order that keeps one film consistent:
a style test, each set and its layers, each character's sheets, one prop sheet.

```json
{"sets": {"deck": {"place": "the open deck of a morning ferry", "layers": ["rail", "bench", "glass"]}},
 "characters": {"gull": {"who": "a scruffy herring gull", "sheets": {
    "stand": {"stand": "standing in profile facing right", "look": "turning its head to look back", "grab": "leaning forward, beak open"},
    "fly": {"up": "wings up", "level": "wings level", "down": "wings down"}}}},
 "props": {"hand": "a hand reaching in from the left", "steam": "a wisp of steam"}}
```

- `art.py prompts PROJECT` writes `art/PROMPTS.md`: every prompt in the film's style, each followed by the command
  that files its answer.
- `art.py take PROJECT sheet:gull/stand ~/Downloads/image.png` files one answer and cuts it: `art/gull-stand/` with
  `stand.webp`, `look.webp`, `grab.webp` and their pivots. A sheet without real transparency is sent back before it
  is cut, and so is one with more or fewer figures than poses. `layers:deck FOLDER` imports the decomposition and
  names the pieces `plate`, `rail`, `bench`, `glass`.
- `art.py make PROJECT` does the same through the API. Each picture goes with the pictures it must match: sets and
  first sheets with the style test, later sheets with the character's first sheet ("exactly the same"), props with
  both. A step that is done is never asked again; `--dry-run` prints the requests.
- `art.py stand-ins PROJECT` draws labelled stand-ins for every layer, pose and prop not in yet, in the files `take`
  writes (`pieces.json` marked `stand_in`): the film can be written, scored and timed before the first picture.
  Poses face the way their description says ("facing left"). `status` shows them as `stand-in`; real art is never
  replaced by one. A film made with `--place` and `--character` has them from the start.

## Without an API key: the Gemini app

The same model answers in the Gemini app (gemini.google.com), and its pictures can be saved and brought in with
`layers.py import`. Tried on 2026-12-10 on an Ultra plan, with the image tool at the highest thinking level:

1. **Picture.** Generate or upload it. A 16:9 picture came back at 2720x1530.
2. **Layers.** Send the decomposition prompt of `nb3.py decompose` as it is:

   > Decompose the layers in this image. Return the clean background plate first (with the area behind every
   > object filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest.
   > Keep every layer at the full canvas size of the input, aligned to it.

   One answer, about a minute and a half: the clean opaque plate first, then one transparent picture per object, far
   to near, every one on the full canvas and aligned, with real transparency.
3. **Depth map.** In the same chat:

   > Generate a depth map of the clean background plate you returned (the first image of your last answer). Same
   > full canvas size and framing, pixel-aligned with it. Grayscale only: white = nearest to the camera, black =
   > farthest (sky). Smooth continuous gradients that follow the terrain from the distant mountains to the near
   > ground, no outlines, no texture detail, no text.
4. **Save** every picture at full size into one empty folder, in the order of the answer. All pictures of one answer
   get the same file name: some browsers number them, others write over the last one, so check that the folder has
   them all. Opaque pictures arrive as JPEG, transparent ones as PNG of 5–7 MB each.
5. **Import.** `layers.py import layers/s1 ~/Downloads/that-folder` tells them apart by what is in them: transparent
   pictures are the object layers (kept in the order they were saved), the grey picture is the depth map, and of two
   opaque colour pictures the plate is the one that turns into the other when the cut-outs are pasted on it. It
   copies the bytes untouched, writes `layers.json` and prints what it took each file for. `--plate`, `--depth`,
   `--source` name a file by hand; `--order name` sorts by file name instead of by time saved.
