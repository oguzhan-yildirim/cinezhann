#!/usr/bin/env python3
"""Nano Banana 3 (gemini-nano-banana-3) wrapper: generate, decompose into layers, layered SVG, isolate, clean
plate, depth map, upscale.

Every call is cached on disk: the model takes no seed, so the same request gives a different picture each time.
A finished output is never requested again unless --force is given; the render reads only the saved files.

Auth (first match wins):
  GEMINI_API_KEY / GOOGLE_API_KEY          Gemini Developer API key (aistudio.google.com)
  GOOGLE_CLOUD_PROJECT (+ gcloud ADC)      Gemini Enterprise / Vertex, location "global"
  ~/.cinezhann/keys.env                    a line GEMINI_API_KEY=...  (voice.py reads the same file)

Usage:
  nb3.py generate  --prompt "..." --out shots/s1/source.png [--aspect 16:9] [--size 2K] [--ref style.png ...]
  nb3.py decompose --image shots/s1/source.png --out layers/s1           # background + RGBA object layers
  nb3.py svg       --image shots/s1/source.png --out layers/s1 [--prompt "..."]  # named layers + live text
  nb3.py isolate   --image photo.jpg --subject "the red bicycle" --out layers/s1/bike.png
  nb3.py plate     --image photo.jpg --remove "the woman and the dog" --out layers/s1/layer_00.png
  nb3.py depth     --image layers/s1/layer_00.png --out layers/s1/depth.png   # depth map of the plate: relief
  nb3.py upscale   --image layers/s1/00.png --out layers/s1/00@4k.png [--size 4K]
Then: python3 layers.py analyze layers/s1   (bbox, coverage, suggested depth -> layers.json)
"""
import argparse
import base64
import hashlib
import json
import os
import re
import sys
import time
from os.path import expanduser
from pathlib import Path

MODEL = os.environ.get("CINEZHANN_MODEL", "gemini-nano-banana-3")
TIMEOUT_S = float(os.environ.get("CINEZHANN_TIMEOUT", "300"))   # layer decomposition can take minutes
KEYS = Path.home() / ".cinezhann" / "keys.env"


def die(msg, code=1):
    print(f"[nb3] {msg}", file=sys.stderr)
    sys.exit(code)


def filed_key(name):
    """The key on the line NAME=... of ~/.cinezhann/keys.env, or None."""
    for line in KEYS.read_text(encoding="utf-8").splitlines() if KEYS.is_file() else []:
        k, _, v = line.partition("=")
        if k.strip() == name and v.strip():
            return v.strip().strip('"').strip("'")
    return None


def client():
    try:
        from google import genai
    except ImportError:
        die("google-genai is missing: pip install --upgrade google-genai")
    opts = {"timeout": int(TIMEOUT_S * 1000)}
    key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    project = os.environ.get("GOOGLE_CLOUD_PROJECT")
    if not key and not project:
        key = filed_key("GEMINI_API_KEY") or filed_key("GOOGLE_API_KEY")
    if key:
        return genai.Client(api_key=key, http_options=opts)
    if project:
        return genai.Client(enterprise=True, project=project, location="global", http_options=opts)
    die(f"no credentials: set GEMINI_API_KEY (Gemini API) or GOOGLE_CLOUD_PROJECT (Enterprise/Vertex), or write the key in {KEYS} as a line GEMINI_API_KEY=...")


def ix():
    from google.genai import interactions
    return interactions


def b64file(p):
    return base64.b64encode(Path(p).read_bytes()).decode()


def mime_of(p):
    s = str(p).lower()
    return "image/jpeg" if s.endswith((".jpg", ".jpeg")) else "image/webp" if s.endswith(".webp") else "image/png"


def _fingerprint(v):
    """A file counts by its content, anything else by its text."""
    try:
        if isinstance(v, str) and Path(v).is_file():
            return hashlib.sha256(Path(v).read_bytes()).hexdigest()
    except OSError:                       # a long prompt is not a path ("File name too long")
        pass
    return str(v)


def request_key(kind, **parts):
    h = hashlib.sha256(kind.encode())
    for k in sorted(parts):
        v = parts[k]
        v = "|".join(map(_fingerprint, v)) if isinstance(v, (list, tuple)) else _fingerprint(v)
        h.update(f"{k}={v};".encode())
    return h.hexdigest()[:16]


def cached(meta_path, key, force):
    if force or not meta_path.exists():
        return False
    try:
        return json.loads(meta_path.read_text(encoding="utf-8")).get("key") == key
    except ValueError:
        return False


def write_meta(meta_path, key, kind, args, outputs, started):
    meta = {"key": key, "kind": kind, "model": MODEL, "args": args, "outputs": outputs,
            "seconds": round(time.time() - started, 1), "made_at": time.strftime("%Y-%m-%dT%H:%M:%S")}
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def call(**body):
    t0 = time.time()
    print(f"[nb3] calling {MODEL} (can take up to {int(TIMEOUT_S)} s)…", file=sys.stderr)
    try:
        r = client().interactions.create(model=MODEL, **body)
    except Exception as e:  # the SDK raises many types; the message is what the user needs
        msg = str(e)
        if "seed" in msg or "temperature" in msg:
            msg += "\n(Nano Banana 3 rejects seed/temperature; they are never sent by this tool.)"
        die(f"API call failed: {msg}")
    print(f"[nb3] answered in {time.time() - t0:.0f} s", file=sys.stderr)
    return r


def image_blocks(r):
    """All image blocks of the model's output, in order: (mime_type, bytes)."""
    out = []
    for step in getattr(r, "steps", None) or []:
        if getattr(step, "type", None) != "model_output":
            continue
        for block in getattr(step, "content", None) or []:
            if getattr(block, "type", None) == "image" and getattr(block, "data", None):
                out.append((getattr(block, "mime_type", None) or "image/png", base64.b64decode(block.data)))
    if not out and getattr(r, "output_image", None) is not None and getattr(r.output_image, "data", None):
        out.append((getattr(r.output_image, "mime_type", None) or "image/png", base64.b64decode(r.output_image.data)))
    return out


def text_of(r):
    parts = []
    for step in getattr(r, "steps", None) or []:
        if getattr(step, "type", None) != "model_output":
            continue
        for block in getattr(step, "content", None) or []:
            if getattr(block, "type", None) == "text" and getattr(block, "text", None):
                parts.append(block.text)
    return "\n".join(parts)


# ---------------------------------------------------------------- commands

def cmd_generate(a):
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    meta = out.with_suffix(out.suffix + ".json")
    key = request_key("generate", prompt=a.prompt, aspect=a.aspect, size=a.size, bg=a.background, refs=a.ref or [])
    if cached(meta, key, a.force):
        print(f"[nb3] cached: {out} (use --force to ask the model again)")
        return
    t0 = time.time()
    I = ix()
    inputs = [I.ImageContent(data=b64file(p), mime_type=mime_of(p)) for p in (a.ref or [])]
    inputs.append(I.TextContent(text=a.prompt))
    r = call(input=inputs if a.ref else a.prompt,
             response_format=[I.ImageResponseFormat(aspect_ratio=a.aspect, image_size=a.size,
                                                    background=a.background, mime_type="image/png")])
    imgs = image_blocks(r)
    if not imgs:
        die(f"no image in the answer. Model said: {text_of(r)[:500]}")
    out.write_bytes(imgs[-1][1])
    write_meta(meta, key, "generate", vars(a) | {"func": None}, [str(out)], t0)
    print(f"[nb3] wrote {out}")


def cmd_decompose(a):
    outdir = Path(a.out)
    outdir.mkdir(parents=True, exist_ok=True)
    meta = outdir / "nb3.json"
    prompt = a.prompt or ("Decompose the layers in this image. Return the clean background plate first "
                          "(with the area behind every object filled in), then one transparent RGBA layer per "
                          "foreground object, ordered from farthest to nearest. Keep every layer at the full "
                          "canvas size of the input, aligned to it.")
    key = request_key("decompose", image=a.image, prompt=prompt)
    if cached(meta, key, a.force):
        print(f"[nb3] cached: {outdir} (use --force to ask the model again)")
        return
    t0 = time.time()
    I = ix()
    r = call(input=[I.ImageContent(data=b64file(a.image), mime_type=mime_of(a.image)), I.TextContent(text=prompt)],
             response_format=[I.ImageResponseFormat(mime_type="image/png")],
             generation_config=I.GenerationConfig(thinking_level=a.thinking, thinking_summaries="auto"))
    imgs = image_blocks(r)
    if not imgs:
        die(f"no layers in the answer. Model said: {text_of(r)[:500]}")
    for old in outdir.glob("layer_*.png"):
        old.unlink()
    files = []
    for i, (_, data) in enumerate(imgs):
        p = outdir / f"layer_{i:02d}.png"
        p.write_bytes(data)
        files.append(str(p))
    (outdir / "nb3-notes.txt").write_text(text_of(r), encoding="utf-8")
    write_meta(meta, key, "decompose", {"image": a.image, "prompt": prompt}, files, t0)
    print(f"[nb3] {len(files)} layers -> {outdir}. Next: python3 scripts/layers.py analyze {outdir}")


def cmd_svg(a):
    outdir = Path(a.out)
    outdir.mkdir(parents=True, exist_ok=True)
    meta = outdir / "nb3.json"
    prompt = a.prompt or ("Recreate this image as an editable layered SVG: a background layer, one named layer per "
                          "object, and every piece of text as live SVG text.")
    key = request_key("svg", image=a.image or "", prompt=prompt, aspect=a.aspect, size=a.size)
    if cached(meta, key, a.force):
        print(f"[nb3] cached: {outdir}")
        return
    t0 = time.time()
    I = ix()
    inputs = []
    if a.image:
        inputs.append(I.ImageContent(data=b64file(a.image), mime_type=mime_of(a.image)))
    inputs.append(I.TextContent(text=prompt))
    r = call(input=inputs, response_modalities=["text", "image"],
             generation_config=I.GenerationConfig(
                 image_config=I.ImageConfig(aspect_ratio=a.aspect, image_size=a.size, task="svg_layering"),
                 thinking_level=a.thinking, thinking_summaries="auto"))
    files = []
    for mime, data in image_blocks(r):
        ext = {"image/svg+xml": "svg", "image/jpeg": "jpg"}.get(mime, "png")
        p = outdir / f"source.{ext}"
        p.write_bytes(data)
        files.append(str(p))
    if not any(f.endswith(".svg") for f in files):
        die(f"no SVG in the answer. Model said: {text_of(r)[:500]}")
    write_meta(meta, key, "svg", {"image": a.image, "prompt": prompt}, files, t0)
    print(f"[nb3] wrote {files}. Next: python3 scripts/layers.py svg {outdir}/source.svg")


def cmd_isolate(a):
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    meta = out.with_suffix(out.suffix + ".json")
    prompt = (f"Isolate {a.subject} on a fully transparent background. Keep its exact position, size and pose "
              f"on the full canvas of the input image; remove everything else.")
    key = request_key("isolate", image=a.image, subject=a.subject)
    if cached(meta, key, a.force):
        print(f"[nb3] cached: {out}")
        return
    t0 = time.time()
    I = ix()
    r = call(input=[I.ImageContent(data=b64file(a.image), mime_type=mime_of(a.image)), I.TextContent(text=prompt)],
             response_format=[I.ImageResponseFormat(background="transparent", mime_type="image/png")])
    imgs = image_blocks(r)
    if not imgs:
        die(f"no image in the answer. Model said: {text_of(r)[:500]}")
    out.write_bytes(imgs[-1][1])
    write_meta(meta, key, "isolate", {"image": a.image, "subject": a.subject}, [str(out)], t0)
    print(f"[nb3] wrote {out}")


def cmd_plate(a):
    """Clean background plate: the image with the named objects removed and the area behind them filled in."""
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    meta = out.with_suffix(out.suffix + ".json")
    prompt = (f"Remove {a.remove} from this image and fill in what is behind them so the scene looks complete. "
              f"Change nothing else; keep the framing identical.")
    key = request_key("plate", image=a.image, remove=a.remove)
    if cached(meta, key, a.force):
        print(f"[nb3] cached: {out}")
        return
    t0 = time.time()
    I = ix()
    r = call(input=[I.ImageContent(data=b64file(a.image), mime_type=mime_of(a.image)), I.TextContent(text=prompt)],
             response_format=[I.ImageResponseFormat(background="opaque", mime_type="image/png")])
    imgs = image_blocks(r)
    if not imgs:
        die(f"no image in the answer. Model said: {text_of(r)[:500]}")
    out.write_bytes(imgs[-1][1])
    write_meta(meta, key, "plate", {"image": a.image, "remove": a.remove}, [str(out)], t0)
    print(f"[nb3] wrote {out}")


DEPTH_PROMPT = ("Generate a depth map of this image. Same full canvas size and framing, pixel-aligned with it. "
                "Grayscale only: white = nearest to the camera, black = farthest (sky). Smooth continuous gradients "
                "that follow the surfaces from the far distance to the near ground, no outlines, no texture detail, "
                "no text.")


def cmd_depth(a):
    """Depth map of a picture, normally the clean plate (white = near). With it in the layers folder as depth.png,
    layers.py turns the plate into a relief and ties the objects that stand on the ground to it."""
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    meta = out.with_suffix(out.suffix + ".json")
    prompt = a.prompt or DEPTH_PROMPT
    key = request_key("depth", image=a.image, prompt=prompt)
    if cached(meta, key, a.force):
        print(f"[nb3] cached: {out}")
        return
    t0 = time.time()
    I = ix()
    r = call(input=[I.ImageContent(data=b64file(a.image), mime_type=mime_of(a.image)), I.TextContent(text=prompt)],
             response_format=[I.ImageResponseFormat(background="opaque", mime_type="image/png")],
             generation_config=I.GenerationConfig(thinking_level=a.thinking, thinking_summaries="auto"))
    imgs = image_blocks(r)
    if not imgs:
        die(f"no image in the answer. Model said: {text_of(r)[:500]}")
    out.write_bytes(imgs[-1][1])
    write_meta(meta, key, "depth", {"image": a.image, "prompt": prompt}, [str(out)], t0)
    print(f"[nb3] wrote {out}. Next: python3 scripts/layers.py analyze {out.parent}")


def cmd_upscale(a):
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    meta = out.with_suffix(out.suffix + ".json")
    key = request_key("upscale", image=a.image, size=a.size)
    if cached(meta, key, a.force):
        print(f"[nb3] cached: {out}")
        return
    t0 = time.time()
    I = ix()
    r = call(input=[I.ImageContent(data=b64file(a.image), mime_type=mime_of(a.image))],
             response_format=I.ImageResponseFormat(image_size=a.size, mime_type="image/png"),
             generation_config=I.GenerationConfig(image_config=I.ImageConfig(task="upscale")))
    imgs = image_blocks(r)
    if not imgs:
        die("no image in the answer")
    out.write_bytes(imgs[-1][1])
    write_meta(meta, key, "upscale", {"image": a.image, "size": a.size}, [str(out)], t0)
    print(f"[nb3] wrote {out}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    aspects = ["1:1", "3:2", "2:3", "3:4", "4:3", "1:4", "4:1", "4:5", "5:4", "1:8", "8:1", "9:16", "16:9", "21:9"]

    g = sub.add_parser("generate")
    g.add_argument("--prompt", required=True)
    g.add_argument("--out", type=expanduser, required=True)
    g.add_argument("--aspect", default="16:9", choices=aspects)
    g.add_argument("--size", default="2K", choices=["512", "1K", "2K", "4K"])
    g.add_argument("--background", default="opaque", choices=["opaque", "transparent", "auto"])
    g.add_argument("--ref", type=expanduser, action="append", help="reference image (style, character); repeatable")
    g.set_defaults(func=cmd_generate)

    d = sub.add_parser("decompose")
    d.add_argument("--image", type=expanduser, required=True)
    d.add_argument("--out", type=expanduser, required=True)
    d.add_argument("--prompt")
    d.add_argument("--thinking", default="high", choices=["minimal", "low", "medium", "high"])
    d.set_defaults(func=cmd_decompose)

    s = sub.add_parser("svg")
    s.add_argument("--image", type=expanduser)
    s.add_argument("--out", type=expanduser, required=True)
    s.add_argument("--prompt")
    s.add_argument("--aspect", default="16:9", choices=aspects)
    s.add_argument("--size", default="2K", choices=["512", "1K", "2K", "4K"])
    s.add_argument("--thinking", default="high", choices=["minimal", "low", "medium", "high"])
    s.set_defaults(func=cmd_svg)

    i = sub.add_parser("isolate")
    i.add_argument("--image", type=expanduser, required=True)
    i.add_argument("--subject", required=True)
    i.add_argument("--out", type=expanduser, required=True)
    i.set_defaults(func=cmd_isolate)

    pl = sub.add_parser("plate")
    pl.add_argument("--image", type=expanduser, required=True)
    pl.add_argument("--remove", required=True, help='what to take out, e.g. "the woman and the dog"')
    pl.add_argument("--out", type=expanduser, required=True)
    pl.set_defaults(func=cmd_plate)

    dp = sub.add_parser("depth")
    dp.add_argument("--image", type=expanduser, required=True, help="the clean background plate")
    dp.add_argument("--out", type=expanduser, required=True, help="depth.png in the shot's layers folder")
    dp.add_argument("--prompt")
    dp.add_argument("--thinking", default="high", choices=["minimal", "low", "medium", "high"])
    dp.set_defaults(func=cmd_depth)

    u = sub.add_parser("upscale")
    u.add_argument("--image", type=expanduser, required=True)
    u.add_argument("--out", type=expanduser, required=True)
    u.add_argument("--size", default="4K", choices=["2K", "4K", "8K"])
    u.set_defaults(func=cmd_upscale)

    for sp in (g, d, s, i, pl, dp, u):
        sp.add_argument("--force", action="store_true", help="ask the model again even if a cached result exists")
    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
