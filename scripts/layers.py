#!/usr/bin/env python3
"""Layer tools: read what Nano Banana 3 returned, measure it, and draft a scene from it.

  layers.py import   layers/s1 ~/Downloads/x   pictures saved from the Gemini app -> plate, layers, depth map, original
  layers.py analyze  layers/s1                 bbox, coverage, anchor, suggested depth -> layers/s1/layers.json
  layers.py svg      layers/s1/source.svg      split a layered SVG into PNG layers + live text -> layers.json
  layers.py sheet    layers/s1 [--out x.jpg]   contact sheet of every layer on a checkerboard (show the user)
  layers.py add      layers/s1 file.png [--name car]   add an isolated object to the manifest
  layers.py groundplane layers/s1 [--horizon 0.5]      draw a simple depth map (flat ground below a horizon)
  layers.py scene    scene.json --shot s1 --layers layers/s1 [--duration 6] [--camera push-in]
                                               add or replace a shot in scene.json from a manifest

Depth: 0 = farthest (the background plate), 1 = nearest. The suggestion uses the order the model returned the
layers in (far to near) and nudges objects that sit lower in the frame closer. With a depth map in the folder
(depth.png, white = near) the plate becomes a relief, an object that stands on the ground gets the point it stands
on ("ground") and the depth found there, and an object with only sky under it is left floating. It is only a
start: the agent or the user sets the final numbers in scene.json.
"""
import argparse
import os
import base64
import io
import json
import re
import sys
import xml.etree.ElementTree as ET
from os.path import expanduser
from pathlib import Path

try:
    from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat
except ImportError:
    sys.exit("[layers] Pillow is missing: pip install pillow")

from make import font_of  # noqa: E402

SVG_NS = "{http://www.w3.org/2000/svg}"
XLINK = "{http://www.w3.org/1999/xlink}href"
IMG_EXT = (".png", ".jpg", ".jpeg", ".webp")
NOT_LAYERS = ("sheet", "preview", "depth", "source")     # other pictures that live in a layers folder
RELIEF = 0.85                                            # the depth a depth map's white stands for (engine default)


def natural(name):
    """Sort key: numbers count as numbers, and "x.png" comes before the browser's "x (1).png"."""
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", Path(name).stem)]


def layer_files(folder):
    """The layer pictures of a folder in order (not the sheet, the depth map or the original)."""
    return sorted((p for p in Path(folder).iterdir()
                   if p.is_file() and p.suffix.lower() in IMG_EXT and not p.name.startswith(NOT_LAYERS)),
                  key=lambda p: natural(p.name))


def load_depth(folder):
    """(file name, picture) of the folder's depth map, small and softened the way the engine reads it, or (None, None)."""
    for ext in IMG_EXT:
        p = Path(folder) / f"depth{ext}"
        if p.exists():
            w = 384
            im = Image.open(p).convert("L")
            im = im.resize((w, max(2, round(w * im.height / im.width))), Image.LANCZOS)
            return p.name, im.filter(ImageFilter.GaussianBlur(0.0064 * w))
    return None, None


def depth_at(dm, x, y):
    """Depth map value (0 far .. 1 near) at picture coordinates x, y in 0..1."""
    return dm.getpixel((min(dm.width - 1, int(x * dm.width)), min(dm.height - 1, int(y * dm.height)))) / 255


def contact_point(path, m):
    """Where a cut-out touches the ground, in picture coordinates: the middle of its lowest rows."""
    x0, y0, x1, y1 = m["bbox"]
    if x1 <= x0 or y1 <= y0:
        return None
    band = max(1, round((y1 - y0) * 0.08))
    alpha = Image.open(path).convert("RGBA").getchannel("A").crop((x0, y1 - band, x1, y1))
    cols = alpha.resize((min(256, alpha.width), 1), Image.BOX).tobytes()          # mean alpha of each column
    total = sum(cols)
    cx = sum((i + 0.5) * v for i, v in enumerate(cols)) / total / len(cols) if total else 0.5
    return [round((x0 + cx * (x1 - x0)) / m["w"], 4), round((y1 - max(1, 0.01 * m["h"])) / m["h"], 4)]


def measure(path):
    im = Image.open(path)
    w, h = im.size
    if im.mode != "RGBA":
        return {"w": w, "h": h, "bbox": [0, 0, w, h], "coverage": 1.0, "opaque": True}
    a = im.getchannel("A")
    bbox = a.point(lambda v: 255 if v > 8 else 0).getbbox() or (0, 0, 0, 0)
    small = a.resize((max(1, w // 8), max(1, h // 8)))
    hist = small.histogram()
    covered = sum(hist[9:]) / max(1, sum(hist))
    opaque = covered > 0.985
    return {"w": w, "h": h, "bbox": list(bbox), "coverage": round(covered, 4), "opaque": opaque}


def suggest(entries, folder=None, dm=None):
    """Role, depth and anchor for every entry. With a depth map (dm) also the point a grounded object stands on."""
    n = len(entries)
    for i, e in enumerate(entries):
        m = e["measure"]
        if i == 0 or m["opaque"]:
            e["depth"] = 0.0
            e["role"] = "background"
            continue
        x0, y0, x1, y1 = m["bbox"]
        bottom = y1 / max(1, m["h"])                # lower in frame -> closer (ground-plane rule)
        base = i / max(1, n - 1)                     # model order: far -> near
        # pivot for sway/rotation: bottom centre of the object
        e["anchor"] = [round((x0 + x1) / 2 / m["w"], 4), round(y1 / m["h"], 4)]
        fills_bottom = y1 >= m["h"] - 2 and m["coverage"] >= 0.05
        if fills_bottom:                             # framing in front of everything: a slope, leaves, a shoulder
            e["role"], d = "foreground", 0.85 + 0.1 * base
        else:
            e["role"], d = "object", 0.12 + 0.7 * base + 0.12 * (bottom - 0.5) * 2
        e.pop("ground", None)
        if dm is not None and folder is not None:
            g = contact_point(Path(folder) / e["file"], m)
            v = depth_at(dm, *g) if g else 0.0
            if v < 0.06 and not fills_bottom:        # nothing but sky under it: it flies
                e["role"], d = "sky", 0.3 + 0.2 * base
            elif g:
                e["ground"], d = g, RELIEF * v       # the engine puts it at the plate's own distance there
        e["depth"] = round(min(0.95, max(0.05, d)), 2)
    return entries


def write_manifest(folder, entries, extra=None):
    folder = Path(folder)
    doc = {"layers": entries}
    if extra:
        doc.update(extra)
    (folder / "layers.json").write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[layers] {len(entries)} layers -> {folder / 'layers.json'}")
    for e in entries:
        if e.get("type") == "text":
            print(f"  text  {e['name']:<16} \"{e['text'][:40]}\"")
        else:
            m = e["measure"]
            print(f"  {e['role']:<10} {e['name']:<16} depth {e['depth']:<5} cover {m['coverage']:.0%}  bbox {m['bbox']}")


def cmd_analyze(a):
    folder = Path(a.folder)
    files = layer_files(folder) if folder.is_dir() else []
    if not files:
        sys.exit(f"[layers] no layer pictures in {folder}")
    old = {}
    if (folder / "layers.json").exists():
        for e in json.loads((folder / "layers.json").read_text(encoding="utf-8")).get("layers", []):
            old[e.get("file")] = e
    entries = [{"name": p.stem, "file": p.name, "measure": measure(p)} for p in files]
    dname, dm = load_depth(folder)
    suggest(entries, folder, dm)
    if dname:
        entries[0]["depthMap"] = dname                 # the plate carries the relief
    for e in entries:                                 # keep what a person already set
        prev = old.get(e["file"])
        if prev and prev.get("locked"):
            e.pop("ground", None)
            e.update({k: prev[k] for k in ("name", "depth", "role", "anchor", "ground", "locked") if k in prev})
    sizes = {(e["measure"]["w"], e["measure"]["h"]) for e in entries}
    if len(sizes) > 1:
        print(f"[layers] WARNING: layers differ in size {sizes}; they are scaled to the background's frame. "
              "Re-run isolate with 'keep its exact position on the full canvas', or set x/y/scale by hand.")
    source = next((p.name for p in sorted(folder.glob("source.*")) if p.suffix.lower() in IMG_EXT), None)
    write_manifest(folder, entries, {"source": source} if source else None)
    if dname:
        print(f"[layers] depth map {dname}: the plate is a relief; objects on the ground are tied to it")


def is_grey(path):
    """True for a picture without colour (a depth map)."""
    im = Image.open(path).convert("RGB").resize((64, 64))
    r, g, b = im.split()
    spread = ImageChops.subtract(ImageChops.lighter(ImageChops.lighter(r, g), b), ImageChops.darker(ImageChops.darker(r, g), b))
    return spread.getextrema()[1] <= 12              # a little room for JPEG chroma noise


def plate_of(a, b, cutouts):
    """Of two opaque pictures, the clean plate is the one that turns into the other when the cut-outs go on top."""
    size = (256, max(2, round(256 * Image.open(a).height / Image.open(a).width)))
    small = lambda p, mode: Image.open(p).convert(mode).resize(size, Image.BILINEAR)

    def miss(plate, original):
        im = small(plate, "RGB")
        for c in cutouts:
            layer = small(c, "RGBA")
            im.paste(layer, (0, 0), layer)
        return sum(ImageStat.Stat(ImageChops.difference(im, small(original, "RGB"))).mean)
    return (a, b) if miss(a, b) <= miss(b, a) else (b, a)


def cmd_import(a):
    dest = Path(a.folder)
    files = []
    for src in a.sources:
        p = Path(src).expanduser()
        if p.is_dir():
            got = [f for f in p.iterdir() if f.is_file() and f.suffix.lower() in IMG_EXT]
            by_time = lambda f: (f.stat().st_mtime_ns, natural(f.name))           # the order they were saved in
            files += sorted(got, key=(lambda f: natural(f.name)) if a.order == "name" else by_time)
        elif p.is_file():
            files.append(p)
        else:
            sys.exit(f"[layers] not found: {p}")
    if not files:
        sys.exit("[layers] no pictures to import")
    had = [p for p in dest.glob("*") if p.is_file() and (p.name.startswith(("layer_", "depth.", "source.")) or p.name == "layers.json")]
    if had and not a.force:
        sys.exit(f"[layers] EXISTS: {dest} already holds layers ({len(had)} files). Import into a new folder, "
                 "or pass --force to replace them.")
    named = {Path(x).expanduser().resolve() for x in (a.plate, a.depth, a.source) if x}
    info = [(f, measure(f)) for f in files if f.resolve() not in named]
    cutouts = [f for f, m in info if not m["opaque"]]                      # object layers, far to near
    flat = [f for f, m in info if m["opaque"]]                             # plate, perhaps the original and a depth map
    depth = Path(a.depth).expanduser() if a.depth else None
    if depth is None:
        grey = [f for f in flat if is_grey(f)]
        if len(grey) == 1 and len(flat) > 1:                               # one colourless picture among coloured ones
            depth = grey[0]
    flat = [f for f in flat if f != depth]
    plate = Path(a.plate).expanduser() if a.plate else None
    source = Path(a.source).expanduser() if a.source else None
    if plate is None:
        rest = [f for f in flat if f != source]
        if len(rest) == 1:
            plate = rest[0]
        elif len(rest) == 2 and source is None:
            plate, source = plate_of(rest[0], rest[1], cutouts)
        elif rest:
            sys.exit(f"[layers] {len(rest)} opaque pictures and no way to tell which one is the clean background plate: "
                     f"{', '.join(f.name for f in rest)}. Name it with --plate FILE (and the original with --source FILE).")
        else:
            print("[layers] WARNING: no opaque picture, so no background plate; the first layer stands in for it")
    elif source is None and len(flat) == 1:
        source = flat[0]
    dest.mkdir(parents=True, exist_ok=True)
    for old in had:
        old.unlink()
    ext = lambda f: ".jpg" if f.suffix.lower() == ".jpeg" else f.suffix.lower()
    out = []
    for f in ([plate] if plate else []) + cutouts:
        target = dest / f"layer_{len(out):02d}{ext(f)}"
        target.write_bytes(f.read_bytes())                                 # byte for byte: no second compression
        out.append((f, target))
    if depth:
        Image.open(depth).convert("L").save(dest / "depth.png")
    if source:
        (dest / f"source{ext(source)}").write_bytes(source.read_bytes())
    for f, target in out:
        print(f"[layers] {f.name} -> {target.name}")
    if depth:
        print(f"[layers] {depth.name} -> depth.png (depth map)")
    if source:
        print(f"[layers] {source.name} -> source{ext(source)} (the original picture)")
    cmd_analyze(argparse.Namespace(folder=str(dest)))


def cmd_groundplane(a):
    folder = Path(a.folder)
    files = layer_files(folder) if folder.is_dir() else []
    if not files:
        sys.exit(f"[layers] no layer pictures in {folder}")
    name, _ = load_depth(folder)
    if name and not a.force:
        sys.exit(f"[layers] EXISTS: {folder / name}. Pass --force to draw over it.")
    w0, h0 = Image.open(files[0]).size
    w = min(1024, w0)
    h = max(2, round(w * h0 / w0))
    hz = min(0.98, max(0.0, a.horizon))
    column = Image.new("L", (1, h))
    for y in range(h):
        v = y / (h - 1)
        column.putpixel((0, y), 0 if v <= hz else round(255 * (v - hz) / (1 - hz)))
    column.resize((w, h)).save(folder / "depth.png")
    print(f"[layers] ground plane with the horizon at {hz:.2f} -> {folder / 'depth.png'}")
    cmd_analyze(argparse.Namespace(folder=str(folder)))


def _style_of(el):
    st = {}
    for part in (el.get("style") or "").split(";"):
        if ":" in part:
            k, v = part.split(":", 1)
            st[k.strip()] = v.strip()
    for k in ("fill", "font-size", "font-family", "font-weight", "text-anchor", "letter-spacing"):
        if el.get(k):
            st[k] = el.get(k)
    return st


def _num(v, default=0.0):
    m = re.match(r"-?[\d.]+", str(v or ""))
    return float(m.group()) if m else default


def cmd_svg(a):
    src = Path(a.svg)
    folder = Path(a.out) if a.out else src.parent
    folder.mkdir(parents=True, exist_ok=True)
    root = ET.parse(src).getroot()
    vb = [float(x) for x in (root.get("viewBox") or "").replace(",", " ").split()] or \
         [0, 0, _num(root.get("width"), 1920), _num(root.get("height"), 1080)]
    W, H = vb[2], vb[3]
    entries, n = [], 0
    parent = {c: p for p in root.iter() for c in p}

    def label(el):
        cur = el
        while cur is not None:
            for k in ("{http://www.inkscape.org/namespaces/inkscape}label", "data-name", "id", "aria-label"):
                if cur.get(k):
                    return re.sub(r"[^\w-]+", "_", cur.get(k)).strip("_")[:32]
            cur = parent.get(cur)
        return None

    for el in root.iter():
        tag = el.tag.replace(SVG_NS, "")
        if tag == "image":
            href = el.get(XLINK) or el.get("href") or ""
            m = re.match(r"data:image/(\w+);base64,(.*)", href, re.S)
            if not m:
                continue
            im = Image.open(io.BytesIO(base64.b64decode(m.group(2)))).convert("RGBA")
            x, y = _num(el.get("x")), _num(el.get("y"))
            w, h = _num(el.get("width"), im.width), _num(el.get("height"), im.height)
            # place on a full-canvas layer so every layer shares one frame
            scale = im.width / w if w else 1
            canvas = Image.new("RGBA", (round(W * scale), round(H * scale)), (0, 0, 0, 0))
            canvas.paste(im.resize((round(w * scale), round(h * scale))), (round((x - vb[0]) * scale), round((y - vb[1]) * scale)))
            name = label(el) or f"layer_{n:02d}"
            fn = f"{n:02d}_{name}.png"
            canvas.save(folder / fn)
            entries.append({"name": name, "file": fn, "measure": measure(folder / fn)})
            n += 1
        elif tag == "text":
            txt = "".join(el.itertext()).strip()
            if not txt:
                continue
            st = _style_of(el)
            entries.append({
                "type": "text", "name": label(el) or f"text_{n:02d}", "text": txt,
                "x": round((_num(el.get("x")) - vb[0]) / W, 4), "y": round((_num(el.get("y")) - vb[1]) / H, 4),
                "size": round(_num(st.get("font-size"), 48) / H, 4),
                "color": st.get("fill", "#ffffff"), "font": st.get("font-family", "sans-serif").strip("'\""),
                "weight": st.get("font-weight", "700"),
                "align": {"start": "left", "middle": "center", "end": "right"}.get(st.get("text-anchor", "start"), "left"),
            })
            n += 1
    images = [e for e in entries if e.get("type") != "text"]
    suggest(images)
    for e in entries:
        if e.get("type") == "text":
            e["depth"] = 0.98
            e["role"] = "text"
    write_manifest(folder, entries, {"svg": src.name, "viewBox": vb})


def checker(w, h, s=16):
    im = Image.new("RGB", (w, h), (200, 200, 200))
    d = ImageDraw.Draw(im)
    for y in range(0, h, s):
        for x in range((y // s % 2) * s, w, 2 * s):
            d.rectangle([x, y, x + s - 1, y + s - 1], fill=(235, 235, 235))
    return im


def cmd_sheet(a):
    folder = Path(a.folder)
    man = json.loads((folder / "layers.json").read_text(encoding="utf-8"))["layers"]
    tiles = [e for e in man if e.get("type") != "text"]
    if not tiles:
        sys.exit("[layers] nothing to show")
    tiles += [{"file": e["depthMap"], "label": "depth map (white = near)"} for e in tiles if e.get("depthMap")]
    tw = 480
    cols = min(3, len(tiles))
    first = Image.open(folder / tiles[0]["file"])
    th = round(tw * first.height / first.width)
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw + (cols + 1) * 12, rows * (th + 34) + 12), (24, 24, 28))
    d = ImageDraw.Draw(sheet)
    font = font_of(15)
    for i, e in enumerate(tiles):
        im = Image.open(folder / e["file"]).convert("RGBA").resize((tw, th))
        bg = checker(tw, th)
        bg.paste(im, (0, 0), im)
        x = 12 + (i % cols) * (tw + 12)
        y = 12 + (i // cols) * (th + 34)
        sheet.paste(bg, (x, y))
        d.text((x, y + th + 6), e.get("label") or f"{i}. {e['name']}  depth {e.get('depth')}", fill=(230, 230, 230), font=font)
    out = Path(a.out) if a.out else folder / "sheet.jpg"
    sheet.save(out, quality=90)
    print(f"[layers] show the user: {out}")


def cmd_add(a):
    folder = Path(a.folder)
    mpath = folder / "layers.json"
    doc = json.loads(mpath.read_text(encoding="utf-8")) if mpath.exists() else {"layers": []}
    src = Path(a.file)
    dst = folder / src.name
    if src.resolve() != dst.resolve():
        dst.write_bytes(src.read_bytes())
    e = {"name": a.name or src.stem, "file": dst.name, "measure": measure(dst)}
    doc["layers"].append(e)
    suggest(doc["layers"])
    write_manifest(folder, doc["layers"], {k: v for k, v in doc.items() if k != "layers"})


DEFAULT_MOTION = {
    "background": [{"type": "breathe", "amp": 0.01, "period": 9}],
    "object": [{"type": "float", "amp": 0.006, "period": 5}],
    "sky": [{"type": "float", "amp": 0.006, "period": 5}],
    "foreground": [],
    "text": [{"type": "rise", "at": 0.6, "dur": 1.0}],
}


def cmd_scene(a):
    spath = Path(a.scene)
    scene = json.loads(spath.read_text(encoding="utf-8")) if spath.exists() else {"title": "Untitled", "width": 1920, "height": 1080, "fps": 30, "shots": []}
    folder = Path(a.layers)
    man = json.loads((folder / "layers.json").read_text(encoding="utf-8"))["layers"]
    rel = os.path.relpath(folder, spath.parent)
    layers = []
    for e in man:
        L = {"name": e["name"], "depth": e.get("depth", 0.5)}
        if e.get("type") == "text":
            L.update({k: e[k] for k in ("text", "x", "y", "size", "color", "font", "weight", "align") if k in e})
            L["type"] = "text"
        else:
            L["src"] = f"{rel}/{e['file']}".replace("\\", "/")
            if e.get("depthMap"):                            # relief: the depth map moves the plate's own parts apart
                L["depthMap"] = f"{rel}/{e['depthMap']}".replace("\\", "/")
                L["relief"] = RELIEF
            if e.get("ground"):
                L["ground"] = e["ground"]
            if e.get("anchor"):
                L["anchor"] = e["anchor"]
            m = e.get("measure")
            if m and not m.get("opaque"):                    # frame edges the layer touches: keep them covered
                x0, y0, x1, y1 = m["bbox"]
                edges = "".join(c for c, hit in (("l", x0 <= 2), ("r", x1 >= m["w"] - 2), ("t", y0 <= 2), ("b", y1 >= m["h"] - 2)) if hit)
                if edges:
                    L["edges"] = edges
        # what stands on a relief stays put (a plate that breathes or a house that bobs would slide on the ground)
        still = e.get("depthMap") or e.get("ground")
        L["motion"] = [] if still else DEFAULT_MOTION.get(e.get("role", "object"), [])
        layers.append(L)
    shot = {"id": a.shot, "duration": a.duration, "camera": {"move": a.camera, "amount": 1.0, "ease": "inOutSine"},
            "layers": layers, "transition": {"type": "crossfade", "dur": 0.6}}
    scene["shots"] = [s for s in scene["shots"] if s.get("id") != a.shot] + [shot]
    spath.write_text(json.dumps(scene, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[layers] shot {a.shot} ({len(layers)} layers, {a.duration}s, camera {a.camera}) -> {spath}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    x = sub.add_parser("import"); x.add_argument("folder", type=expanduser, help="layers folder of the shot, e.g. layers/s1")
    x.add_argument("sources", type=expanduser, nargs="+", help="downloaded pictures, or the folder they are in")
    x.add_argument("--order", choices=["time", "name"], default="time", help="order of a folder's pictures (default: as saved)")
    x.add_argument("--plate", type=expanduser); x.add_argument("--depth", type=expanduser); x.add_argument("--source", type=expanduser)
    x.add_argument("--force", action="store_true"); x.set_defaults(func=cmd_import)
    x = sub.add_parser("analyze"); x.add_argument("folder", type=expanduser); x.set_defaults(func=cmd_analyze)
    x = sub.add_parser("groundplane"); x.add_argument("folder", type=expanduser); x.add_argument("--horizon", type=float, default=0.5)
    x.add_argument("--force", action="store_true"); x.set_defaults(func=cmd_groundplane)
    x = sub.add_parser("svg"); x.add_argument("svg", type=expanduser); x.add_argument("--out", type=expanduser); x.set_defaults(func=cmd_svg)
    x = sub.add_parser("sheet"); x.add_argument("folder", type=expanduser); x.add_argument("--out", type=expanduser); x.set_defaults(func=cmd_sheet)
    x = sub.add_parser("add"); x.add_argument("folder", type=expanduser); x.add_argument("file", type=expanduser); x.add_argument("--name"); x.set_defaults(func=cmd_add)
    x = sub.add_parser("scene"); x.add_argument("scene", type=expanduser); x.add_argument("--shot", required=True)
    x.add_argument("--layers", type=expanduser, required=True); x.add_argument("--duration", type=float, default=6.0)
    x.add_argument("--camera", default="push-in"); x.set_defaults(func=cmd_scene)
    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
