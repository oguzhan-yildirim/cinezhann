#!/usr/bin/env python3
"""Cut-out pieces: full-canvas layers and pose sheets become trimmed pictures that remember where they sat.

  pieces.py trim LAYERS_DIR OUT_DIR [--pad 4] [--format webp|png] [--quality 92]
      Every layer of one picture (same canvas size; 01_sky.png, 02_hills.png ... in far-to-near order) is cut
      to the box of what it shows. OUT_DIR/pieces.json lists { name: { src, box: [x, y, w, h] } } and the
      canvas size: paste the entries into a film's `pieces` and each one rests where it was in the picture.

  pieces.py split SHEET.png OUT_DIR --names stand,look,grab [--pad 4] [--join 12] [--format webp|png]
      A sheet of separate figures on a transparent background (the poses of one character, a set of props)
      becomes one picture per figure: rows top to bottom, each row left to right. Loose bits closer than
      --join pixels to a figure stay with it. The boxes share the sheet as their canvas, so the figures keep
      their sizes relative to each other.
"""
import argparse
import json
import re
import sys
from os.path import expanduser
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

KINDS = {".png", ".webp", ".jpg", ".jpeg"}
SOLID = 8  # alpha above this counts as part of the picture


def natural(name):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", name)]


def piece_name(stem):
    return re.sub(r"^\d+[\s_.-]*", "", stem) or stem


def padded(box, pad, size):
    return (max(0, box[0] - pad), max(0, box[1] - pad), min(size[0], box[2] + pad), min(size[1], box[3] + pad))


def save(im, out, name, fmt, quality):
    file = f"{name}.{fmt}"
    if fmt == "webp":
        im.save(out / file, "WEBP", quality=quality, alpha_quality=100, method=6)
    else:
        im.save(out / file, "PNG", optimize=True)
    return file


def write_manifest(out, canvas, pieces):
    (out / "pieces.json").write_text(json.dumps({"canvas": list(canvas), "pieces": pieces}, indent=1) + "\n", encoding="utf-8")
    for name, p in pieces.items():
        print(f"[pieces] {name}: {p['src']}  box {p['box']}")
    print(f"[pieces] wrote {out / 'pieces.json'} ({len(pieces)} pieces, canvas {canvas[0]}x{canvas[1]})")


def trim(src, out, pad=4, fmt="webp", quality=92):
    src, out = Path(src), Path(out)
    files = sorted((f for f in src.iterdir() if f.suffix.lower() in KINDS), key=lambda f: natural(f.name))
    if not files:
        sys.exit(f"[pieces] no layer pictures in {src}")
    out.mkdir(parents=True, exist_ok=True)
    canvas, pieces = None, {}
    for f in files:
        with Image.open(f) as opened:
            im = opened.convert("RGBA")
        canvas = canvas or im.size
        if im.size != canvas:
            sys.exit(f"[pieces] {f.name} is {im.size[0]}x{im.size[1]}, the other layers are {canvas[0]}x{canvas[1]}: layers of one picture share its canvas")
        alpha = im.getchannel("A")
        if alpha.getextrema()[0] == 255:
            box = (0, 0, *canvas)                                   # nothing transparent: a plate, kept whole
        else:
            box = alpha.point(lambda a: 255 if a > SOLID else 0).getbbox()
            if not box:
                print(f"[pieces] {f.name} is empty, skipped")
                continue
            box = padded(box, pad, canvas)
        name = piece_name(f.stem)
        pieces[name] = {"src": save(im.crop(box), out, name, fmt, quality), "box": [box[0], box[1], box[2] - box[0], box[3] - box[1]]}
    write_manifest(out, canvas, pieces)


def label(mask):
    """Connected regions (8-neighbour) of a 0/255 'L' picture: (labels as an 'L' picture, number of regions)."""
    w, h = mask.size
    px = mask.tobytes()
    parent = [0]

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    lab = [0] * (w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            if not px[row + x]:
                continue
            near = []
            if x and lab[row + x - 1]:
                near.append(lab[row + x - 1])
            if y:
                up = row - w
                for dx in (-1, 0, 1):
                    if 0 <= x + dx < w and lab[up + x + dx]:
                        near.append(lab[up + x + dx])
            if not near:
                parent.append(len(parent))
                lab[row + x] = len(parent) - 1
            else:
                roots = {find(n) for n in near}
                keep = min(roots)
                for r in roots:
                    parent[r] = keep
                lab[row + x] = keep
    ids = {}
    out = bytearray(w * h)
    for i, v in enumerate(lab):
        if v:
            out[i] = ids.setdefault(find(v), len(ids) + 1)
    if len(ids) > 255:
        sys.exit(f"[pieces] {len(ids)} separate regions: this is not a sheet of a few figures (is the background transparent?)")
    return Image.frombytes("L", (w, h), bytes(out)), len(ids)


def split(sheet, out, names, pad=4, fmt="webp", quality=92, join=12, speck=64):
    sheet, out = Path(sheet), Path(out)
    with Image.open(sheet) as opened:
        im = opened.convert("RGBA")
    W, H = im.size
    alpha = im.getchannel("A")
    mask = alpha.point(lambda a: 255 if a > SOLID else 0)
    if mask.getextrema()[0] == 255:
        sys.exit(f"[pieces] {sheet.name} has no transparent background: ask for the sheet on a transparent background, or split it into layers first")
    f = max(1, -(-max(W, H) // 640))                               # label on a picture of at most 640 pixels
    small = mask.reduce(f).point(lambda v: 255 if v else 0) if f > 1 else mask
    r = max(1, round(join / 2 / f)) if join else 0
    grown = small.filter(ImageFilter.MaxFilter(2 * r + 1)) if r else small
    lab, n = label(grown)
    full = lab.resize((lab.width * f, lab.height * f), Image.NEAREST).crop((0, 0, W, H)) if f > 1 else lab
    figures = []
    for k in range(1, n + 1):
        own = ImageChops.darker(mask, full.point(lambda v, k=k: 255 if v == k else 0))
        box = own.getbbox()
        if not box:
            continue
        if own.histogram()[255] < speck:
            print(f"[pieces] a speck of {own.histogram()[255]} pixels at {box[:2]} was left out")
            continue
        figures.append((box, own))
    # rows top to bottom (figures whose middles lie within half a figure's height share a row), then left to right
    figures.sort(key=lambda fg: (fg[0][1] + fg[0][3]) / 2)
    rows = []
    for fg in figures:
        cy, hgt = (fg[0][1] + fg[0][3]) / 2, fg[0][3] - fg[0][1]
        row = rows[-1] if rows else None
        if row and abs(cy - sum((b[1] + b[3]) / 2 for b, _ in row) / len(row)) < 0.5 * max(hgt, max(b[3] - b[1] for b, _ in row)):
            row.append(fg)
        else:
            rows.append([fg])
    ordered = [fg for row in rows for fg in sorted(row, key=lambda fg: fg[0][0])]
    if len(ordered) != len(names):
        where = ", ".join(f"({b[0]}, {b[1]}) {b[2] - b[0]}x{b[3] - b[1]}" for b, _ in ordered)
        sys.exit(f"[pieces] found {len(ordered)} figures, {len(names)} names: {where}. Figures that touch count as one; raise --join to keep loose bits with their figure, lower it to part close figures")
    out.mkdir(parents=True, exist_ok=True)
    pieces = {}
    if (out / "pieces.json").exists():                               # a second sheet of the same character adds its figures
        old = json.loads((out / "pieces.json").read_text(encoding="utf-8"))
        if old["canvas"] != [W, H]:
            sys.exit(f"[pieces] {out} holds pieces of a {old['canvas'][0]}x{old['canvas'][1]} sheet, this one is {W}x{H}: give it a folder of its own")
        pieces = old["pieces"]
    for name, (tight, own) in zip(names, ordered):
        box = padded(tight, pad, (W, H))
        cut = im.copy()
        cut.putalpha(ImageChops.darker(alpha, own.filter(ImageFilter.MaxFilter(3))))     # keep the soft rim of the figure's own edge
        bw, bh = box[2] - box[0], box[3] - box[1]
        band = (tight[0], tight[3] - max(1, round(0.04 * (tight[3] - tight[1]))), tight[2], tight[3])
        pieces[name] = {"src": save(cut.crop(box), out, name, fmt, quality), "box": [box[0], box[1], bw, bh],
                        "mid": [round((middle(own, tight, 0) - box[0]) / bw, 4), round((middle(own, tight, 1) - box[1]) / bh, 4)],
                        "foot": [round((middle(own, band, 0) - box[0]) / bw, 4), round((tight[3] - box[1]) / bh, 4)]}
    write_manifest(out, (W, H), pieces)


def middle(mask, box, axis):
    """Where the weight of a mask lies inside a box, along x (axis 0) or y (axis 1), in the pixels of the picture."""
    part = mask.crop(box)
    line = part.resize((part.width, 1) if axis == 0 else (1, part.height), Image.BOX).tobytes()
    total = sum(line)
    return box[axis] + (sum((i + 0.5) * v for i, v in enumerate(line)) / total if total else len(line) / 2)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("trim", "split"):
        x = sub.add_parser(name)
        x.add_argument("source", type=expanduser)
        x.add_argument("out", type=expanduser)
        x.add_argument("--pad", type=int, default=4, help="transparent rim kept around each piece (pixels)")
        x.add_argument("--format", choices=("webp", "png"), default="webp")
        x.add_argument("--quality", type=int, default=92)
        if name == "split":
            x.add_argument("--names", required=True, help="comma separated, in reading order")
            x.add_argument("--join", type=int, default=12, help="loose bits closer than this stay with their figure (pixels)")
    a = p.parse_args()
    if a.cmd == "trim":
        trim(a.source, a.out, a.pad, a.format, a.quality)
    else:
        split(a.source, a.out, [n.strip() for n in a.names.split(",") if n.strip()], a.pad, a.format, a.quality, a.join)


if __name__ == "__main__":
    main()
