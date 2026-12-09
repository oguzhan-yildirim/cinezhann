#!/usr/bin/env python3
"""Make a project folder: engine copy, empty scene.json, folders for sources, layers, audio and renders.

  init_project.py my-video [--format 16:9|9:16|1:1|4:5] [--fps 30] [--title "My video"]
  init_project.py my-video --example valley       # start from a finished example (examples/ in the kit)
  init_project.py my-video --update-engine        # refresh the engine copy from the kit, keep everything else
"""
import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
SIZES = {"16:9": (1920, 1080), "9:16": (1080, 1920), "1:1": (1080, 1080), "4:5": (1080, 1350), "21:9": (2560, 1080)}


def examples():
    return sorted(d.name for d in (KIT / "examples").iterdir() if (d / "scene.json").is_file())


def main():
    p = argparse.ArgumentParser()
    p.add_argument("folder")
    p.add_argument("--format", default="16:9", choices=SIZES)
    p.add_argument("--fps", type=int, default=30)
    p.add_argument("--title", default=None)
    p.add_argument("--update-engine", action="store_true")
    p.add_argument("--example", help="copy a finished example into the new project: " + ", ".join(examples()))
    a = p.parse_args()
    root = Path(a.folder).resolve()
    if a.example and a.example not in examples():
        sys.exit(f"[init] no example named '{a.example}'. Examples: {', '.join(examples())}")
    if a.update_engine:
        if not (root / "scene.json").exists():
            sys.exit(f"[init] {root} is not a cinezhann project")
        shutil.rmtree(root / "engine", ignore_errors=True)
        shutil.copytree(KIT / "engine", root / "engine")
        print(f"[init] engine refreshed in {root}")
        return
    if (root / "scene.json").exists():
        sys.exit(f"[init] EXISTS: {root} already has a scene.json; open it instead of making a new one")
    for sub in ("sources", "layers", "audio", "renders"):
        (root / sub).mkdir(parents=True, exist_ok=True)
    shutil.copytree(KIT / "engine", root / "engine", dirs_exist_ok=True)
    w, h = SIZES[a.format]
    scene = json.loads((KIT / "templates" / "scene.json").read_text())
    scene.update({"title": a.title or root.name, "width": w, "height": h, "fps": a.fps, "shots": []})
    (root / "scene.json").write_text(json.dumps(scene, indent=2, ensure_ascii=False) + "\n")
    (root / "STATE.md").write_text((KIT / "templates" / "STATE.md").read_text().replace("{title}", scene["title"]))
    if a.example:                                     # the example's scene, layers and sound replace the empty ones
        src = KIT / "examples" / a.example
        shutil.copytree(src, root, dirs_exist_ok=True, ignore=shutil.ignore_patterns("*.py", "README*", "__pycache__"))
        if (src / "make_layers.py").is_file():         # an example may draw its layers instead of shipping them
            subprocess.run([sys.executable, str(src / "make_layers.py"), str(root / "layers")], check=True)
        print(f"[init] example '{a.example}' ready: {root}")
        print(f"  next: python3 {KIT / 'scripts' / 'make.py'} draft {root}")
        return
    print(f"[init] project ready: {root}")
    print("  next: put or generate a picture in sources/, then  nb3.py decompose --image sources/s1.png --out layers/s1")


if __name__ == "__main__":
    main()
