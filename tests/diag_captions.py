"""CI diagnosis for FilmCaptions: which frames lose the caption, by order and worker count."""
import subprocess, sys, tempfile
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import test_film as T

d = tempfile.mkdtemp(); p = T.project(Path(d) / "c", T.CAPTIONED)
runs = [("3,6,9,13,18,22,27", 2), ("3,6,9,13,18,22,27", 1), ("9,13", 1), ("6,9,13", 1), ("3,9,13", 1), ("13", 1), ("22", 1), ("6", 1),
        ("3,6,9,13,18,22,27", 2), ("3,6,9,13,18,22,27", 2)]
for frames, w in runs:
    out = p / f"o{abs(hash((frames, w, len(str(d)))))}"
    r = subprocess.run(["node", str(T.KIT / "scripts/capture.mjs"), "--root", str(p), "--page", "engine/film.html", "--params",
                        "film=../film.js", "--frames", frames, "--workers", str(w), "--out", str(out)], capture_output=True, text=True)
    res = []
    for f in frames.split(","):
        with Image.open(out / f"f{int(f):05d}.png") as im:
            rgb = im.convert("RGB")
            res.append((int(f), T.count(rgb.crop((0, 130, 320, 180)), T.WHITE), rgb.getpixel((5, 5)), rgb.getpixel((160, 150))))
    print(f"workers={w} frames={frames} rc={r.returncode}", res, flush=True)
    if 'renderer' not in globals():
        renderer = [l for l in r.stderr.splitlines() if 'renderer' in l or 'error' in l.lower()]
        print(renderer, flush=True)
