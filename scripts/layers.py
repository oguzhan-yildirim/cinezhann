#!/usr/bin/env python3
"""Layer tools: read what Nano Banana 3 returned, measure it, and draft a scene from it.

  layers.py analyze  layers/s1                 bbox, coverage, anchor, suggested depth -> layers/s1/layers.json
  layers.py svg      layers/s1/source.svg      split a layered SVG into PNG layers + live text -> layers.json
  layers.py sheet    layers/s1 [--out x.jpg]   contact sheet of every layer on a checkerboard (show the user)
  layers.py add      layers/s1 file.png [--name car]   add an isolated object to the manifest
  layers.py scene    scene.json --shot s1 --layers layers/s1 [--duration 6] [--camera push-in]
                                               add or replace a shot in scene.json from a manifest

Depth: 0 = farthest (the background plate), 1 = nearest. The suggestion uses the order the model returned the
layers in (far to near) and nudges objects that sit lower in the frame or cover more of it closer. It is only a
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
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    sys.exit("[layers] Pillow is missing: pip install pillow")

SVG_NS = "{http://www.w3.org/2000/svg}"
XLINK = "{http://www.w3.org/1999/xlink}href"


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


def suggest(entries):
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
        d = 0.12 + 0.7 * base + 0.12 * (bottom - 0.5) * 2
        e["depth"] = round(min(0.95, max(0.05, d)), 2)
        e["role"] = "object"
        # pivot for sway/rotation: bottom centre of the object
        e["anchor"] = [round((x0 + x1) / 2 / m["w"], 4), round(y1 / m["h"], 4)]
    return entries


def write_manifest(folder, entries, extra=None):
    folder = Path(folder)
    doc = {"layers": entries}
    if extra:
        doc.update(extra)
    (folder / "layers.json").write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
    print(f"[layers] {len(entries)} layers -> {folder / 'layers.json'}")
    for e in entries:
        if e.get("type") == "text":
            print(f"  text  {e['name']:<16} \"{e['text'][:40]}\"")
        else:
            m = e["measure"]
            print(f"  {e['role']:<10} {e['name']:<16} depth {e['depth']:<5} cover {m['coverage']:.0%}  bbox {m['bbox']}")


def cmd_analyze(a):
    folder = Path(a.folder)
    files = sorted(p for p in folder.glob("*.png") if not p.name.startswith(("sheet", "preview")))
    if not files:
        sys.exit(f"[layers] no PNG layers in {folder}")
    old = {}
    if (folder / "layers.json").exists():
        for e in json.loads((folder / "layers.json").read_text()).get("layers", []):
            old[e.get("file")] = e
    entries = []
    for p in files:
        e = {"name": p.stem, "file": p.name, "measure": measure(p)}
        entries.append(e)
    suggest(entries)
    for e in entries:                                 # keep names / depths a person already set
        prev = old.get(e["file"])
        if prev and prev.get("locked"):
            e.update({k: prev[k] for k in ("name", "depth", "role", "anchor", "locked") if k in prev})
    sizes = {(e["measure"]["w"], e["measure"]["h"]) for e in entries}
    if len(sizes) > 1:
        print(f"[layers] WARNING: layers differ in size {sizes}; they are scaled to the background's frame. "
              "Re-run isolate with 'keep its exact position on the full canvas', or set x/y/scale by hand.")
    write_manifest(folder, entries)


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
    man = json.loads((folder / "layers.json").read_text())["layers"]
    tiles = [e for e in man if e.get("type") != "text"]
    if not tiles:
        sys.exit("[layers] nothing to show")
    tw = 480
    cols = min(3, len(tiles))
    first = Image.open(folder / tiles[0]["file"])
    th = round(tw * first.height / first.width)
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw + (cols + 1) * 12, rows * (th + 34) + 12), (24, 24, 28))
    d = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("DejaVuSans.ttf", 16)
    except OSError:
        font = ImageFont.load_default()
    for i, e in enumerate(tiles):
        im = Image.open(folder / e["file"]).convert("RGBA").resize((tw, th))
        bg = checker(tw, th)
        bg.paste(im, (0, 0), im)
        x = 12 + (i % cols) * (tw + 12)
        y = 12 + (i // cols) * (th + 34)
        sheet.paste(bg, (x, y))
        d.text((x, y + th + 6), f"{i}. {e['name']}  depth {e.get('depth')}", fill=(230, 230, 230), font=font)
    out = Path(a.out) if a.out else folder / "sheet.jpg"
    sheet.save(out, quality=90)
    print(f"[layers] show the user: {out}")


def cmd_add(a):
    folder = Path(a.folder)
    mpath = folder / "layers.json"
    doc = json.loads(mpath.read_text()) if mpath.exists() else {"layers": []}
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
    "text": [{"type": "rise", "at": 0.6, "dur": 1.0}],
}


def cmd_scene(a):
    spath = Path(a.scene)
    scene = json.loads(spath.read_text()) if spath.exists() else {"title": "Untitled", "width": 1920, "height": 1080, "fps": 30, "shots": []}
    folder = Path(a.layers)
    man = json.loads((folder / "layers.json").read_text())["layers"]
    rel = os.path.relpath(folder, spath.parent)
    layers = []
    for e in man:
        L = {"name": e["name"], "depth": e.get("depth", 0.5)}
        if e.get("type") == "text":
            L.update({k: e[k] for k in ("text", "x", "y", "size", "color", "font", "weight", "align") if k in e})
            L["type"] = "text"
        else:
            L["src"] = f"{rel}/{e['file']}".replace("\\", "/")
            if e.get("anchor"):
                L["anchor"] = e["anchor"]
            m = e.get("measure")
            if m and not m.get("opaque"):                    # frame edges the layer touches: keep them covered
                x0, y0, x1, y1 = m["bbox"]
                edges = "".join(c for c, hit in (("l", x0 <= 2), ("r", x1 >= m["w"] - 2), ("t", y0 <= 2), ("b", y1 >= m["h"] - 2)) if hit)
                if edges:
                    L["edges"] = edges
        L["motion"] = DEFAULT_MOTION.get(e.get("role", "object"), [])
        layers.append(L)
    shot = {"id": a.shot, "duration": a.duration, "camera": {"move": a.camera, "amount": 1.0, "ease": "inOutSine"},
            "layers": layers, "transition": {"type": "crossfade", "dur": 0.6}}
    scene["shots"] = [s for s in scene["shots"] if s.get("id") != a.shot] + [shot]
    spath.write_text(json.dumps(scene, indent=2, ensure_ascii=False) + "\n")
    print(f"[layers] shot {a.shot} ({len(layers)} layers, {a.duration}s, camera {a.camera}) -> {spath}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    x = sub.add_parser("analyze"); x.add_argument("folder"); x.set_defaults(func=cmd_analyze)
    x = sub.add_parser("svg"); x.add_argument("svg"); x.add_argument("--out"); x.set_defaults(func=cmd_svg)
    x = sub.add_parser("sheet"); x.add_argument("folder"); x.add_argument("--out"); x.set_defaults(func=cmd_sheet)
    x = sub.add_parser("add"); x.add_argument("folder"); x.add_argument("file"); x.add_argument("--name"); x.set_defaults(func=cmd_add)
    x = sub.add_parser("scene"); x.add_argument("scene"); x.add_argument("--shot", required=True)
    x.add_argument("--layers", required=True); x.add_argument("--duration", type=float, default=6.0)
    x.add_argument("--camera", default="push-in"); x.set_defaults(func=cmd_scene)
    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
