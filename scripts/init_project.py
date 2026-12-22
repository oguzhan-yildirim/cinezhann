#!/usr/bin/env python3
"""Make a project folder with an engine copy and folders for pictures, sound and renders.

  init_project.py my-film --film [--format 16:9|9:16|1:1|4:5] [--fps 30] [--title "My film"]   a film: film.js, art/, fonts/
  init_project.py my-film --film --style karagoz [--place "a village square" --character "a sly barber"]
                                                   a film in a style: style.json, its type in fonts/, art/PROMPTS.md. With a
                                                   place and a character it has a first scene that plays at once, acted by
                                                   labelled stand-ins until art.py takes the real pictures in
  init_project.py my-video [--format ...]          a picture with a camera over its layers: scene.json, sources/, layers/
  init_project.py my-film --film --like golge-oyunu  a film in a saved format (formats.py): its look, type, instruments, frame
  init_project.py my-film --example simit          start from a finished example (examples/ in the kit)
  init_project.py my-film --update-engine          refresh the engine copy from the kit, keep everything else
"""
import argparse
import json
import shutil
import subprocess
import sys
from os.path import expanduser
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KIT / "scripts"))
from make import SIZES, quoted  # noqa: E402


def examples():
    return sorted(d.name for d in (KIT / "examples").iterdir() if (d / "scene.json").is_file() or (d / "film.js").is_file())


def is_project(root):
    return (root / "scene.json").exists() or (root / "film.js").exists()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=expanduser)
    p.add_argument("--format", choices=SIZES, help="the frame (default 16:9, or the saved format's with --like)")
    p.add_argument("--fps", type=int, help="frames a second (default 30, or the saved format's with --like)")
    p.add_argument("--title", default=None)
    p.add_argument("--film", action="store_true", help="a film written as code (film.js): pieces, poses, shots, sound")
    p.add_argument("--style", help="a film in a style of the library (styles.py list): its look, type, colours and NB3 prompts")
    p.add_argument("--place", help="with --style: the place, for the NB3 prompts in art/PROMPTS.md")
    p.add_argument("--character", help="with --style: the main character, for the NB3 prompts")
    p.add_argument("--like", help="a film in a saved format (formats.py list): its look, type, instruments, frame and rhythm")
    p.add_argument("--update-engine", action="store_true")
    p.add_argument("--example", help="copy a finished example into the new project: " + ", ".join(examples()))
    a = p.parse_args()
    root = Path(a.folder).resolve()
    if a.example and a.example not in examples():
        sys.exit(f"[init] no example named '{a.example}'. Examples: {', '.join(examples())}")
    dropped = [f"--{o}" for o in ("format", "fps", "title", "style", "like", "place", "character") if getattr(a, o)]
    if a.example and dropped:
        sys.exit(f"[init] an example comes as it is, with its own frame, title and style: leave out {', '.join(dropped)}"
                 + (f". Its video in another frame: make.py draft PROJECT --format {a.format}" if a.format else ""))
    if (a.place or a.character) and not (a.style or a.like):
        sys.exit("[init] --place and --character are for the prompts of a style: add --style ID (styles.py list) or --like FORMAT")
    if a.update_engine:
        if not is_project(root):
            sys.exit(f"[init] {root} is not a cinezhann project")
        shutil.rmtree(root / "engine", ignore_errors=True)
        shutil.copytree(KIT / "engine", root / "engine")
        print(f"[init] engine refreshed in {root}")
        return
    if is_project(root):
        made = "film.js" if (root / "film.js").exists() else "scene.json"
        sys.exit(f"[init] EXISTS: {root} already has a {made}; open it instead of making a new one")
    w, h = SIZES[a.format or "16:9"]
    fps = a.fps or 30
    title = a.title or root.name
    if a.example and (KIT / "examples" / a.example / "film.js").is_file():
        film_project(root, KIT / "examples" / a.example)
        print(f"[init] example '{a.example}' ready: {root}")
        print(f"  next: python3 {quoted(KIT / 'scripts' / 'make.py')} stills {quoted(root)}")
        return
    if (a.style or a.like) and not a.film:
        sys.exit("[init] --style and --like make a film: add --film")
    if a.style and a.like:
        sys.exit("[init] --like brings its own style: leave --style out")
    if a.film:
        film_project(root)
        film = starter = (KIT / "templates" / "film.js").read_text(encoding="utf-8")
        scene = None
        if a.like:                                        # a saved format: its style, type, instruments and frame
            import formats
            f = formats.start(a.like, root)
            if not a.format:
                w, h = f["frame"]
            fps = a.fps or f["fps"]
            rhythm = " | ".join(f"{', '.join(x for x in (b['size'], b['move']) if x)} {b['secs']:g} s" for b in f["rhythm"])
            film = (f"// In the format \"{f['name']}\" (FORMAT.md). Its rhythm, to start from: {rhythm}\n"
                    f"// Its hook: {f['hook'] or 'see FORMAT.md'}. Its ending: {f['ending'] or 'see FORMAT.md'}.\n" + film)
        plain = {"__STYLE_IMPORT__": "", "__FONTS__": "[],                                        // { family, src: 'fonts/x.woff2', weight, style }",
                 "__LOOK__": "{ backdrop: '#1d2b3a' }", "__INK__": "'#f4ead5'", "__FONT__": "", "__ROOM__": "1.2"}
        if a.style:
            import styles
            styles.apply(a.style, root, a.place, a.character)
        if a.style or (root / "style.json").is_file():
            if a.place and a.character:                   # a first plan; art.py prompts turns it into the steps to send
                plan = {"sets": {"main": {"place": a.place}},
                        "characters": {"hero": {"who": a.character, "sheets": {"stand": {
                            "stand": "standing, facing right", "walk": "walking, mid-step", "react": "reacting with surprise"}}}},
                        "props": {"hand": "a hand reaching in from the right, one finger out", "dust": "a small puff of dust"}}
                (root / "art" / "plan.json").write_text(json.dumps(plan, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
                import art
                art.write_prompts(root)
                art.stand_ins(root)                       # the first scene plays with them until the real pictures come
                scene = (KIT / "templates" / "film-scene.js").read_text(encoding="utf-8")
                film = film.replace(starter, scene)
            sid = a.style or json.loads((root / "style.json").read_text(encoding="utf-8")).get("id", "")
            plain = {"__STYLE__": sid, "__STYLE_IMPORT__": "import style from './style.json' with { type: 'json' };   // styles.py show " + sid + "\n",
                     "__FONTS__": "style.fonts", "__LOOK__": "style.look", "__INK__": "style.type.color",
                     "__FONT__": "font: style.type.font, weight: style.type.weight, ", "__ROOM__": "style.sound.room"}
        for key, value in {"__TITLE_COMMENT__": " ".join(title.split()), "__TITLE__": json.dumps(title, ensure_ascii=False),
                           "__W__": str(w), "__H__": str(h), "__FPS__": str(fps), **plain}.items():
            film = film.replace(key, value)
        (root / "film.js").write_text(film, encoding="utf-8")
        (root / "STATE.md").write_text((KIT / "templates" / "FILM_STATE.md").read_text(encoding="utf-8").replace("{title}", title), encoding="utf-8")
        print(f"[init] film ready: {root}")
        print(f"  it plays now:  python3 {quoted(KIT / 'scripts' / 'make.py')} serve {quoted(root)}")
        if scene:
            print(f"  next: the pictures, one by one (python3 {quoted(KIT / 'scripts' / 'art.py')} status {quoted(root)}), and film.js, the whole film")
        else:
            print("  next: write film.js, the whole film; every saved change plays by itself")
        return
    for sub in ("sources", "layers", "audio", "renders"):
        (root / sub).mkdir(parents=True, exist_ok=True)
    shutil.copytree(KIT / "engine", root / "engine", dirs_exist_ok=True)
    scene = json.loads((KIT / "templates" / "scene.json").read_text(encoding="utf-8"))
    scene.update({"title": title, "width": w, "height": h, "fps": fps, "shots": []})
    (root / "scene.json").write_text(json.dumps(scene, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    (root / "STATE.md").write_text((KIT / "templates" / "STATE.md").read_text(encoding="utf-8").replace("{title}", scene["title"]), encoding="utf-8")
    if a.example:                                     # the example's scene, layers and sound replace the empty ones
        src = KIT / "examples" / a.example
        shutil.copytree(src, root, dirs_exist_ok=True, ignore=shutil.ignore_patterns("*.py", "README*", "__pycache__"))
        if (src / "make_layers.py").is_file():         # an example may draw its layers instead of shipping them
            subprocess.run([sys.executable, str(src / "make_layers.py"), str(root / "layers")], check=True)
        print(f"[init] example '{a.example}' ready: {root}")
        print(f"  next: python3 {quoted(KIT / 'scripts' / 'make.py')} draft {quoted(root)}")
        return
    print(f"[init] project ready: {root}")
    print("  next: put or generate a picture in sources/, then  nb3.py decompose --image sources/s1.png --out layers/s1")


def film_project(root, example=None):
    """Folders and engine of a film project; with an example, its film.js, art and fonts."""
    for sub in ("art", "fonts", "audio", "renders"):
        (root / sub).mkdir(parents=True, exist_ok=True)
    shutil.copytree(KIT / "engine", root / "engine", dirs_exist_ok=True)
    if example:
        shutil.copytree(example, root, dirs_exist_ok=True, ignore=shutil.ignore_patterns("*.py", "README*", "__pycache__"))


if __name__ == "__main__":
    main()
