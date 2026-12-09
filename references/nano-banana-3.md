# Nano Banana 3 for cinelayer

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
| bigger | `ImageConfig(task="upscale")`, `image_size` up to 8K (inline up to 4K here) | upscale layers after the split, not before |

## Things that bite

- **No seed, no temperature** (HTTP 400). Every call is a new roll. `nb3.py` caches by request hash; the render only
  reads saved files.
- **Slow.** Layer decomposition can take minutes; the timeout is 300 s (`CINELAYER_TIMEOUT`).
- **Layer names are not documented** for plain decomposition; order is used as far → near. The SVG route names
  layers. Check the sheet and set `name`/`depth` by hand; `"locked": true` in `layers.json` keeps them on re-analyse.
- **Canvas size.** Layers should share the input's canvas. `layers.py analyze` warns when they do not.
- **Masks** (white = edit) must be lossless PNG at the base image's exact size; the base image must be opaque.
- **Cost.** Paid tier only. Generation at 1K is about $0.03 per image according to secondary sources; check
  https://ai.google.dev/pricing before quoting a price.
- All outputs carry SynthID and C2PA Content Credentials.
