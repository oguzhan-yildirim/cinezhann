"""CI diagnosis: some Chrome workers give all-black frames. Count them, with and without the GPU watchdog."""
import subprocess, sys, tempfile
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import test_film as T

d = tempfile.mkdtemp(); p = T.project(Path(d) / "c", T.CAPTIONED)
frames = "3,6,9,13,18,22,27"
for flags in ["", " --disable-gpu-watchdog", ""]:
    bad_runs = 0
    for n in range(10):
        out = p / f"o{n}{len(flags)}"
        cmd = ["node", str(T.KIT / "scripts/capture.mjs"), "--root", str(p), "--page", "engine/film.html", "--params", "film=../film.js",
               "--frames", frames, "--workers", "2", "--out", str(out)] + (["--flags", flags] if flags else [])
        r = subprocess.run(cmd, capture_output=True, text=True)
        black = []
        for f in frames.split(","):
            with Image.open(out / f"f{int(f):05d}.png") as im:
                if im.convert("RGB").getpixel((5, 5)) == (0, 0, 0): black.append(int(f))
        bad_runs += bool(black)
        diag = [l for l in r.stderr.splitlines() if 'DIAG' in l or 'page errors' in l]
        print(f"flags={flags or '-'} run {n}: rc={r.returncode} black={black}", diag, flush=True)
    print(f"== flags={flags or '-'}: {bad_runs}/10 runs had black frames", flush=True)
