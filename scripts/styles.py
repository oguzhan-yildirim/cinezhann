#!/usr/bin/env python3
"""The style library: recipes a film can wear, each one written for Nano Banana 3 and for this engine.

  styles.py list [--q "kağıt gölge"]          one line a style: id, name, family, essence (any word, accents optional)
  styles.py show cini                         the whole recipe
  styles.py board cut-paper linocut cini --out review/styles.jpg     candidates side by side, to choose by eye
  styles.py prompts linocut --place "a harbour at dawn" --character "an old fisherman" \\
                    [--poses "standing,hauling a net,pointing"] [--props "a fish,a coil of rope"] [--out art/PROMPTS.md]
  styles.py apply linocut PROJECT [--place ... --character ... --poses ... --props ...]
  styles.py check                             every recipe complete and wearable

A recipe (KIT/styles/<id>.json) holds what stays true for every film in that style: the medium as Nano Banana 3
should draw it, the palette with its roles, the type (an open-licence Google family), the engine look (grain,
vignette, paper, grade, shadow, and `steps`: 2 holds every pose two frames, the cut-out look), the camera and the
motion grammar, the sound (tempo, metre, a scale in semitones, instruments, room) and what to avoid.

`prompts` turns a recipe into the prompts that worked for the Simit film: a style test frame, the set (an empty
stage), its decomposition into layers, a pose sheet, more poses of exactly the same character, a prop sheet; with
the commands that cut each answer into pieces. `apply` writes them to PROJECT/art/PROMPTS.md, fetches the type
into PROJECT/fonts (fonts.py) and writes PROJECT/style.json, which film.js imports for its look, fonts and colours.
"""
import argparse
import difflib
import json
import os
import sys
import textwrap
import unicodedata
from os.path import expanduser
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
LOOK_KEYS = {"backdrop", "grain", "vignette", "paper", "steps", "grade", "shadow", "sheet"}
FIELDS = ["id", "name", "names", "family", "essence", "fits", "medium", "palette", "type", "look", "camera", "motion", "sound", "avoid"]
ROLES = {"ground", "ink", "accent"}


def folder():
    return Path(os.environ.get("CINEZHANN_STYLES") or KIT / "styles")


def load_all():
    return {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted(folder().glob("*.json"))}


def plain(s):
    """Lower case without accents, so "golge" finds "gölge" and "cini" finds "çini"."""
    s = s.replace("ı", "i").replace("İ", "i").lower()
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def find(styles, sid):
    if sid in styles:
        return styles[sid]
    near = [k for k in styles if sid in k] + difflib.get_close_matches(sid, list(styles), n=4, cutoff=0.5)
    near = list(dict.fromkeys(near))
    sys.exit(f"[styles] no style '{sid}'." + (f" Did you mean: {', '.join(near)}?" if near else " styles.py list shows them all."))


def colours(s):
    return ", ".join(f"{c['name']} {c['hex']}" for c in s["palette"])


def is_hex(v):
    return isinstance(v, str) and len(v) == 7 and v[0] == "#" and all(c in "0123456789abcdef" for c in v[1:])


# ------------------------------------------------------------------ check
def contrast(a, b):
    """How well one colour (#rrggbb) is read on the other: 1 (not at all) to 21, as WCAG counts it."""
    light = [sum(k * (v / 3294.6 if v <= 10 else ((v / 255 + 0.055) / 1.055) ** 2.4) for k, v in zip((0.2126, 0.7152, 0.0722), bytes.fromhex(c[1:]))) for c in (a, b)]
    return (max(light) + 0.05) / (min(light) + 0.05)


def problems(sid, s):
    out = [f'{sid}: no "{f}"' for f in FIELDS if f not in s]
    if s.get("id", sid) != sid:
        out.append(f"{sid}: its id says {s['id']!r}")
    for c in s.get("palette", []):
        if not is_hex(c.get("hex")) or not c.get("name") or not c.get("role"):
            out.append(f"{sid}: palette entry {c} needs hex (#rrggbb, lower case), name and role")
    roles = {c.get("role") for c in s.get("palette", [])}
    if "palette" in s and not ROLES <= roles:
        out.append(f"{sid}: the palette needs the roles {', '.join(sorted(ROLES - roles))}")
    look = s.get("look", {})
    for k in look:
        if k not in LOOK_KEYS:
            out.append(f'{sid}: look "{k}" is not something the engine reads')
    if "look" in s and not is_hex(look.get("backdrop")):
        out.append(f"{sid}: look.backdrop must be a colour (#rrggbb)")
    for k in ("grain", "vignette", "paper"):
        if k in look and not 0 <= look[k] <= 1:
            out.append(f"{sid}: look.{k} runs 0..1")
    if look.get("steps", 1) not in (1, 2, 3):
        out.append(f"{sid}: look.steps is 1, 2 or 3")
    t = s.get("type", {})
    if "type" in s and not (t.get("family") and isinstance(t.get("weight"), int) and is_hex(t.get("color"))):
        out.append(f"{sid}: type needs family, weight (a number) and color")
    elif "type" in s and is_hex(look.get("backdrop")) and contrast(t["color"], look["backdrop"]) < 3:
        out.append(f"{sid}: type {t['color']} cannot be read on the backdrop {look['backdrop']} (contrast {contrast(t['color'], look['backdrop']):.1f}, 3 or more is needed)")
    snd = s.get("sound", {})
    if "sound" in s:
        if not (40 <= snd.get("bpm", 0) <= 220 and isinstance(snd.get("meter"), str) and snd.get("instruments")):
            out.append(f"{sid}: sound needs bpm (40..220), meter and instruments")
        scale = snd.get("scale", [])
        if not scale or scale[0] != 0 or any(not 0 <= n <= 11 for n in scale) or scale != sorted(set(scale)):
            out.append(f"{sid}: sound.scale is rising semitones from 0, under 12")
        if not 0 < snd.get("room", 0) <= 6:
            out.append(f"{sid}: sound.room is a decay in seconds (0..6)")
    words = json.dumps(s, ensure_ascii=False)
    if "—" in words or "–" in words:
        out.append(f"{sid}: a dash in the words; write it without one")
    if "{" in s.get("medium", ""):
        out.append(f"{sid}: the medium has a brace in it")
    return out


def cmd_check(a):
    styles = load_all()
    bad = [p for sid, s in styles.items() for p in problems(sid, s)]
    for p in bad:
        print(p)
    print(f"[styles] {len(styles)} styles, {len(bad)} problem(s)")
    sys.exit(1 if bad else 0)


# ------------------------------------------------------------------ list, show
def score(s, words):
    fields = [(3, " ".join([s["id"], *s.get("names", [])])), (2, s["name"]),
              (1, " ".join([s.get("family", ""), s.get("essence", ""), *s.get("fits", [])]))]
    total = 0
    for w in words:
        hit = [weight for weight, text in fields if w in plain(text)]
        if not hit:
            return 0
        total += max(hit)
    return total


def cmd_list(a):
    styles = load_all()
    words = plain(a.q).split() if a.q else []
    rows = [(score(s, words) if words else 1, sid, s) for sid, s in styles.items()]
    rows = sorted([r for r in rows if r[0]], key=lambda r: (-r[0], r[1]))
    for _, sid, s in rows:
        print(f"{sid:18s} {s['name']}  ({s['family']}): {s['essence']}")
    if not rows:
        print("[styles] nothing matched; styles.py list shows them all")


def cmd_show(a):
    s = find(load_all(), a.id)
    w = lambda text, lead="  ": textwrap.fill(text, 110, initial_indent=lead, subsequent_indent=lead)
    print(f"{s['name']}  [{s['id']}, {s['family']}]   also called: {', '.join(s['names'])}\n")
    print(w(s["essence"], ""))
    print("\nfits:   " + "; ".join(s["fits"]))
    print("\nmedium (how Nano Banana 3 is asked to draw it):\n" + w(s["medium"]))
    print("\npalette:\n" + "\n".join(f"  {c['hex']}  {c['role']:8s} {c['name']}" for c in s["palette"]))
    t = s["type"]
    print(f"\ntype:   {t['family']} {t['weight']}, {t['color']}" + (f", {t['use']}" if t.get("use") else ""))
    print(f"\nlook:   {json.dumps(s['look'])}")
    print("\ncamera:\n" + w(s["camera"]))
    print("\nmotion:\n" + w(s["motion"]))
    snd = s["sound"]
    print(f"\nsound:  {snd['bpm']} bpm in {snd['meter']}, scale {snd['scale']}, room {snd['room']} s\n" + w(snd["instruments"]) +
          (("\n" + w("signature: " + snd["signature"])) if snd.get("signature") else ""))
    print("\navoid:\n" + "\n".join(w(x, "  - ") for x in s["avoid"]))


# ------------------------------------------------------------------ prompts
LAYERS_PROMPT = ("Decompose the layers in this image. Return the clean background plate first (with the area behind every "
                 "object filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest. "
                 "Keep every layer at the full canvas size of the input, aligned to it, and keep the style of every layer "
                 "exactly as it is in the picture.")
ALPHA = "On a fully transparent background (a real alpha channel), no ground, no shadow, no text."
NO_TEXT = "No text, letters, signs with writing, logos, borders or watermarks."


def extra(s, k):
    return (" " + s[k]) if s.get(k) else ""


def numbered(poses):
    return ", ".join(f"{i}) {p}" for i, p in enumerate(poses, 1))


def test_prompt(s, place, character):
    return (f"Create a 16:9 key frame in this style: {s['medium']} The place: {place}. In it: {character}, in the middle "
            f"of an action. Colours: {colours(s)}. No text, letters, logos, borders or watermarks.")


def set_prompt(s, place):
    return (f"{s['medium']} A wide 16:9 picture of {place}. It is an empty stage: no people and no animals, they will be "
            "added later as separate cut-outs. Build it in clear planes from far to near (the far background, the middle "
            "ground where the action happens, a near foreground edge), with open space in the middle ground for the "
            f"characters. Colours: {colours(s)}.{extra(s, 'set_extra')} {NO_TEXT}")


def sheet_prompt(s, character, poses):
    return (f"A character sheet of {character}, in exactly the same style: {s['medium']} {len(poses)} separate poses side "
            f"by side in one row, the same size and the same light, not touching each other: {numbered(poses)}. Full body, "
            f"nothing cropped, every pose a clean cut-out shape.{extra(s, 'pose_extra')} Colours: {colours(s)}. {ALPHA}")


def more_prompt(s, character, poses):
    return (f"Now exactly the same {character} as in the previous sheet, the same size, style and colours: {len(poses)} more "
            f"separate poses in one row, not touching: {numbered(poses)}. {ALPHA}")


def props_prompt(s, props):
    return (f"A prop sheet in exactly the same style: {', '.join(props)}, each one separate and not touching, at a size "
            f"that matches the character sheet.{extra(s, 'prop_extra')} Colours: {colours(s)}. {ALPHA}")


def prompts(s, place, character, poses=None, props=None):
    """The prompts for one film in this style, in the order they are sent, each with what to do with its answer."""
    poses = [p.strip() for p in (poses or "standing,walking,reacting with surprise").split(",") if p.strip()]
    props = [p.strip() for p in props.split(",")] if props else ["a hand reaching in", "a puff of smoke", "a puff of dust",
                                                                 "a few small crumbs"]
    return [
        ("Style test (a key frame, to judge the style before any set is made)", test_prompt(s, place, character),
         "Look at it with the user. If the style is wrong, change the medium words, not the subject."),
        ("Set (one for each place in the film)", set_prompt(s, place), "Save it into sources/."),
        ("Layers (in the same chat, right after the set)", LAYERS_PROMPT,
         "Save every picture of the answer in order into one empty folder, then: layers.py import layers/SET FOLDER; "
         "pieces.py trim layers/SET art/SET"),
        ("Pose sheet (one for each character)", sheet_prompt(s, character, poses),
         f"pieces.py split sheet.png art/CHARACTER --names {','.join(p.split()[0].lower() for p in poses)}"),
        ("More poses (in the same chat, as many sheets as the film needs)",
         more_prompt(s, character, ["turning to look at the camera", "a step to the left", "a step to the right", "a fall or a jump"]),
         "Change the poses to the ones the beat sheet needs. Sizes can drift between sheets: poses() takes a scale per pose."),
        ("Prop sheet (small things that move on their own)", props_prompt(s, props), "pieces.py split props.png art/props --names ..."),
    ]


def prompts_md(s, place, character, poses=None, props=None):
    lines = [f"# Nano Banana 3 prompts: {s['name']}", "",
             f"Style `{s['id']}` (styles.py show {s['id']}). Send them in one Gemini chat, image tool on, 16:9, in this order.",
             "Every answer is cut into pieces with the command under it.", ""]
    for title, text, then in prompts(s, place, character, poses, props):
        lines += [f"## {title}", "", *textwrap.wrap(text, 116, initial_indent="> ", subsequent_indent="> ", break_on_hyphens=False), "", f"Then: {then}", ""]
    lines += ["## Keep in the film", "", f"- Camera: {s['camera']}", f"- Motion: {s['motion']}",
              f"- Sound: {s['sound']['instruments']} ({s['sound']['bpm']} bpm, {s['sound']['meter']})",
              *[f"- Avoid: {x}" for x in s["avoid"]], ""]
    return "\n".join(lines)


def cmd_prompts(a):
    s = find(load_all(), a.id)
    md = prompts_md(s, a.place, a.character, a.poses, a.props)
    if a.out:
        Path(a.out).parent.mkdir(parents=True, exist_ok=True)
        Path(a.out).write_text(md, encoding="utf-8")
        print(f"[styles] prompts written: {a.out}")
    else:
        print(md)


# ------------------------------------------------------------------ apply
def apply(sid, project, place=None, character=None, poses=None, props=None):
    """style.json, art/PROMPTS.md and the type in fonts/ for a project. Returns the style.json written."""
    s = find(load_all(), sid)
    project = Path(project)
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import fonts as F
    t = s["type"]
    try:
        got = F.get(t["family"], project / "fonts")
        faces = got["fonts"]
    except (OSError, SystemExit) as e:                 # offline, or a family gone from the collection
        print(f"[styles] WARNING the type {t['family']} could not be fetched ({e}); the film falls back to a system font")
        faces = []
    out = {"id": s["id"], "name": s["name"], "look": s["look"], "fonts": faces,
           "type": {**t, "font": f"'{t['family']}'" if faces else "serif"},
           "colors": {c["role"]: c["hex"] for c in s["palette"]}, "palette": s["palette"],
           "sound": s["sound"], "camera": s["camera"], "motion": s["motion"], "avoid": s["avoid"]}
    (project / "style.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    md = prompts_md(s, place or "[the place]", character or "[the character]", poses, props)
    (project / "art").mkdir(parents=True, exist_ok=True)
    (project / "art" / "PROMPTS.md").write_text(md, encoding="utf-8")
    print(f"[styles] {s['name']}: {project / 'style.json'}, {project / 'art' / 'PROMPTS.md'}")
    return out


def cmd_apply(a):
    apply(a.id, a.project, a.place, a.character, a.poses, a.props)
    print("  in film.js:  import style from './style.json' with { type: 'json' };   then  look: style.look, fonts: style.fonts")


# ------------------------------------------------------------------ board
def type_font(family, size):
    from PIL import ImageFont
    import fonts as F
    home = Path.home() / ".cinezhann" / "fonts" / F.slug(family)
    for f in sorted(home.glob("*.ttf")) + sorted(home.glob("*.otf")):
        if "italic" not in f.name.lower():
            try:
                return ImageFont.truetype(str(f), size)
            except OSError:
                pass
    return ImageFont.load_default(size)


def cmd_board(a):
    from PIL import Image, ImageDraw, ImageFont
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    styles = load_all()
    picked = [find(styles, sid) for sid in a.ids]
    tw, th, cols = 640, 400, min(3, len(picked))
    rows = -(-len(picked) // cols)
    board = Image.new("RGB", (tw * cols, th * rows), "#111111")
    small = ImageFont.load_default(17)
    for n, s in enumerate(picked):
        tile = Image.new("RGB", (tw, th), s["look"]["backdrop"])
        d = ImageDraw.Draw(tile)
        role = {c["role"]: c["hex"] for c in s["palette"]}
        ink = s["type"]["color"]
        d.text((28, 22), f"{n + 1}", font=ImageFont.load_default(30), fill=role.get("accent", ink))
        d.text((70, 20), s["name"], font=type_font(s["type"]["family"], 38), fill=ink)
        sw = (tw - 56) // len(s["palette"])
        for i, c in enumerate(s["palette"]):
            d.rectangle([28 + i * sw, 90, 28 + (i + 1) * sw - 6, 170], fill=c["hex"], outline=ink, width=1)
            d.text((32 + i * sw, 176), c["role"], font=small, fill=ink)
        y = 214
        for line in textwrap.wrap(s["essence"], 62)[:6]:
            d.text((28, y), line, font=small, fill=ink)
            y += 24
        d.text((28, th - 34), f"{s['id']}  ·  {s['type']['family']}  ·  steps {s['look'].get('steps', 1)}", font=small, fill=role.get("accent", ink))
        board.paste(tile, ((n % cols) * tw, (n // cols) * th))
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    board.save(a.out, quality=90)
    print(f"[styles] board of {len(picked)}: {a.out}  (show it; the user picks by number)")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check")
    q = sub.add_parser("list")
    q.add_argument("--q")
    q = sub.add_parser("show")
    q.add_argument("id")
    q = sub.add_parser("board")
    q.add_argument("ids", nargs="+")
    q.add_argument("--out", type=expanduser, required=True)
    for name in ("prompts", "apply"):
        q = sub.add_parser(name)
        q.add_argument("id")
        if name == "apply":
            q.add_argument("project", type=expanduser)
        q.add_argument("--place", required=name == "prompts")
        q.add_argument("--character", required=name == "prompts")
        q.add_argument("--poses")
        q.add_argument("--props")
        if name == "prompts":
            q.add_argument("--out", type=expanduser)
    a = p.parse_args()
    {"check": cmd_check, "list": cmd_list, "show": cmd_show, "board": cmd_board, "prompts": cmd_prompts, "apply": cmd_apply}[a.cmd](a)


if __name__ == "__main__":
    main()
