#!/usr/bin/env python3
"""Saved formats: a finished film's language, kept so the next film can speak it.

  python3 scripts/formats.py save "Gölge oyunu" --project PROJECT --hook "a slap on the first frame" \\
      --ending "the curtain drops on a joke"          # after the final
  python3 scripts/formats.py list
  python3 scripts/formats.py show golge-oyunu
  python3 scripts/init_project.py NEW --film --like golge-oyunu   # the next film, in that format

A format keeps the language, never the content: the look (style.json), the type with its licences (fonts/), the
recorded instruments with their licence rows (audio/samples/), the frame and the frame rate, the rhythm (each
shot's size, camera move and length, read from the film itself) and the kind of hook and ending. The next film
has its own story, pictures, words and music; the source film.js comes along as research/format-film.js, to look
up how a technique was done. Formats live in ~/.cinezhann/formats (or CINEZHANN_FORMATS), never in a repository.
"""
import argparse
import datetime
import difflib
import json
import os
import shutil
import sys
from os.path import expanduser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import make  # noqa: E402


def root():
    return Path(os.environ.get("CINEZHANN_FORMATS") or Path(os.path.expanduser("~")) / ".cinezhann" / "formats")


def say(msg):
    print(f"[formats] {msg}", flush=True)


def find(name):
    """A saved format by its slug, its name or the start of either."""
    have = {d.name: d for d in sorted(root().glob("*")) if (d / "format.json").is_file()}
    key = make.slug(name)
    if key in have:
        return have[key]
    starts = [k for k in have if k.startswith(key)]
    if len(starts) == 1:
        return have[starts[0]]
    near = starts or difflib.get_close_matches(key, list(have), n=4, cutoff=0.4)
    print(f"[formats] no format '{name}'." + (f" Saved: {', '.join(near or have)}." if have else " None saved yet."), file=sys.stderr)
    sys.exit(1)


def markdown(f):
    style = f.get("style") or {}
    snd = style.get("sound") or {}
    lines = [f"# {f['name']}", "",
             f"Saved {f['saved']} from \"{f['source']}\": {f['length']:g} s, {len(f['rhythm'])} shots, "
             f"{f['frame'][0]}x{f['frame'][1]} at {f['fps']:g} fps.", "",
             "## What the next film keeps", ""]
    if style:
        lines.append(f"- **Look**: {style.get('name', style.get('id'))} (style.json: backdrop, grain, paper, colours, camera, motion).")
        t = style.get("type") or {}
        lines.append(f"- **Type**: {t.get('font', 'the film font')} {t.get('weight', '')}, in {t.get('color', 'the ink colour')} (fonts/ with its licences).")
        if snd:
            lines.append(f"- **Sound palette**: {', '.join(f'{k} {v}' for k, v in snd.items() if k in ('bpm', 'meter', 'room'))}"
                         + (f"; {snd['instruments']}" if snd.get("instruments") else "") + ".")
    if f["instruments"]:
        lines.append(f"- **Recorded instruments**: {', '.join(f['instruments'])} (audio/samples/, CC0, with LICENSES.csv).")
    lines.append(f"- **Hook**: {f['hook'] or '(not written: read the first shot)'}")
    lines.append(f"- **Ending**: {f['ending'] or '(not written: read the last shot)'}")
    if f.get("notes"):
        lines.append(f"- **Notes**: {f['notes']}")
    lines += ["", "## Rhythm", "", "| shot | size, move | seconds |", "|---|---|---|"]
    for i, b in enumerate(f["rhythm"], 1):
        lines.append(f"| {i} | {', '.join(x for x in (b['size'], b['move']) if x) or '?'} | {b['secs']:g} |")
    lines += ["", "## What the next film makes new", "",
              "Its story, its pictures (new NB3 sets, sheets and props in this look), its words, its music (a new piece",
              "for the same players) and its own timing: the rhythm above is where to start, not a template to fill.",
              "research/format-film.js is the source film, to look up how a technique was done.", ""]
    return "\n".join(lines)


def cmd_save(a):
    project = Path(a.project).resolve()
    if not (project / "film.js").is_file():
        print(f"[formats] {project} has no film.js: a format is saved from a finished film", file=sys.stderr)
        return 1
    dst = root() / make.slug(a.name)
    if dst.exists() and not a.force:
        print(f"[formats] '{a.name}' is saved already ({dst}); --force replaces it", file=sys.stderr)
        return 1
    page = make.probe_page(project, "scale=1")
    frames, fps = page["frames"], page["fps"]
    style = json.loads((project / "style.json").read_text(encoding="utf-8")) if (project / "style.json").is_file() else None
    index = project / "audio" / "samples" / "index.json"
    f = {"name": a.name, "slug": dst.name, "saved": datetime.date.today().isoformat(),
         "source": _title(project) or project.name, "frame": [page["width"], page["height"]], "fps": fps if fps % 1 else int(fps),
         "length": round(frames / fps, 3) if (frames / fps) % 1 else int(frames / fps),
         "rhythm": [{"size": s.get("size") or "", "move": s.get("move") or "", "secs": round(s["end"] - s["start"], 3)} for s in page["shots"]],
         "hook": a.hook or "", "ending": a.ending or "", "notes": a.notes or "", "style": style,
         "instruments": sorted(json.loads(index.read_text(encoding="utf-8"))) if index.is_file() else []}
    tmp = dst.with_name(dst.name + ".part")
    shutil.rmtree(tmp, ignore_errors=True)
    (tmp / "reference").mkdir(parents=True)
    shutil.copy2(project / "film.js", tmp / "reference" / "film.js")
    if style:
        shutil.copy2(project / "style.json", tmp / "style.json")
    if (project / "fonts").is_dir():
        shutil.copytree(project / "fonts", tmp / "fonts")
    if index.is_file():
        shutil.copytree(project / "audio" / "samples", tmp / "audio" / "samples")
    (tmp / "format.json").write_text(json.dumps(f, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    (tmp / "FORMAT.md").write_text(markdown(f), encoding="utf-8")
    shutil.rmtree(dst, ignore_errors=True)
    tmp.replace(dst)
    say(f"saved '{a.name}': {dst}")
    say(f"next film: python3 {make.quoted(make.KIT / 'init_project.py')} NEW --film --like {dst.name}")
    return 0


def _title(project):
    import re
    m = re.search(r"title:\s*(['\"])(.*?)\1", (project / "film.js").read_text(encoding="utf-8"))
    return m.group(2) if m else None


def cmd_list(a):
    found = [json.loads((d / "format.json").read_text(encoding="utf-8")) for d in sorted(root().glob("*")) if (d / "format.json").is_file()]
    if not found:
        say(f"no formats saved yet ({root()})")
    for f in found:
        print(f"{f['slug']:24} {f['name']}  from \"{f['source']}\", {f['length']:g} s, {len(f['rhythm'])} shots, "
              f"{(f.get('style') or {}).get('id', 'no style')}")
    return 0


def cmd_show(a):
    print((find(a.name) / "FORMAT.md").read_text(encoding="utf-8"))
    return 0


def start(name, project):
    """Put a saved format into a new film project; returns its format.json (init_project.py --like)."""
    src = find(name)
    f = json.loads((src / "format.json").read_text(encoding="utf-8"))
    for part in ("style.json", "fonts", "audio/samples"):
        if (src / part).is_dir():
            shutil.copytree(src / part, project / part, dirs_exist_ok=True)
        elif (src / part).is_file():
            shutil.copy2(src / part, project / part)
    (project / "research").mkdir(parents=True, exist_ok=True)
    shutil.copy2(src / "reference" / "film.js", project / "research" / "format-film.js")
    shutil.copy2(src / "FORMAT.md", project / "FORMAT.md")
    return f


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("save")
    p.add_argument("name")
    p.add_argument("--project", type=expanduser, default=".")
    p.add_argument("--hook", help="the kind of opening move, in a line")
    p.add_argument("--ending", help="the kind of ending, in a line")
    p.add_argument("--notes")
    p.add_argument("--force", action="store_true")
    p.set_defaults(func=cmd_save)
    sub.add_parser("list").set_defaults(func=cmd_list)
    p = sub.add_parser("show")
    p.add_argument("name")
    p.set_defaults(func=cmd_show)
    a = ap.parse_args(argv)
    return a.func(a)


if __name__ == "__main__":
    sys.exit(main())
