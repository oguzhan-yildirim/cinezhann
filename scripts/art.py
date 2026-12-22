#!/usr/bin/env python3
"""A film's art from one plan: every Nano Banana 3 picture it needs, asked in the right order and cut into pieces.

  art.py prompts PROJECT                        art/PROMPTS.md: every prompt in order, each with the command that files its answer
  art.py take PROJECT STEP FILE|FOLDER ...      file one answer saved from the Gemini app and cut it (test, set:NAME,
                                                layers:NAME, sheet:CHARACTER/SHEET, props)
  art.py status PROJECT                         what is done, what comes next
  art.py stand-ins PROJECT                      labelled stand-in cut-outs for every piece not yet drawn, where take puts
                                                the real ones: time the film (make.py animatic) before any art exists
  art.py make PROJECT [--only STEP,...] [--dry-run] [--force]     the same steps through the API (nb3.py, a key)

art/plan.json says what the film needs, in the style of PROJECT/style.json (styles.py):

  {"sets": {"square": {"place": "a village square with a fountain", "layers": ["fountain", "tree"]}},
   "characters": {"barber": {"who": "a sly barber with a long moustache",
                             "sheets": {"stand": {"stand": "standing in profile", "point": "pointing ahead"},
                                        "walk": {"stepL": "a step with the left foot", "stepR": "..."}}}},
   "props": {"razor": "an open straight razor", "towel": "a folded white towel"}}

The steps, in order: a style test (one key frame, to judge the style before anything else), each set and its
decomposition into layers, each character's sheets (the first in the style of the test, the next ones "exactly the
same" character as the first), one prop sheet. Through the API every picture is sent with the pictures it must
match: the sets and first sheets with the style test, later sheets with the character's first sheet, props with
both. Answers become art/<set>/, art/<character>-<sheet>/ and art/props/, each with its pieces.json; names come
from the plan, so film.js reads `layers(squareArt, ...)` and `poses(barberStand, ...)` with the names you wrote.
"""
import argparse
import contextlib
import io
import json
import shutil
import sys
import tempfile
from dataclasses import dataclass, field
from os.path import expanduser
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import styles  # noqa: E402
from make import font_of, quoted  # noqa: E402

KINDS = (".png", ".jpg", ".jpeg", ".webp")


@dataclass
class Step:
    id: str
    kind: str                       # test, set, layers, sheet, props
    name: str = ""                  # the set, or character/sheet
    names: list = field(default_factory=list)       # the pieces it is cut into
    what: list = field(default_factory=list)        # the descriptions of the poses or props


def die(msg):
    print(f"[art] {msg}", file=sys.stderr)
    sys.exit(1)


def steps(plan):
    out = [Step("test", "test")]
    for name, s in plan.get("sets", {}).items():
        out += [Step(f"set:{name}", "set", name), Step(f"layers:{name}", "layers", name, list(s.get("layers", [])))]
    for who, c in plan.get("characters", {}).items():
        for sheet, poses in c.get("sheets", {}).items():
            if not poses:
                die(f"sheet:{who}/{sheet} has no poses: give it {{name: description}} for every pose on the sheet")
            out.append(Step(f"sheet:{who}/{sheet}", "sheet", f"{who}/{sheet}", list(poses), list(poses.values())))
    if plan.get("props"):
        out.append(Step("props", "props", "props", list(plan["props"]), list(plan["props"].values())))
    return out


def load(project):
    project = Path(project)
    try:
        plan = json.loads((project / "art" / "plan.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        die(f"no {project / 'art' / 'plan.json'}: write the film's sets, characters and props there (art.py -h)")
    sid = json.loads((project / "style.json").read_text(encoding="utf-8")).get("id") if (project / "style.json").is_file() else plan.get("style")
    if not sid:
        die("no style: start the film with init_project.py --style, or run styles.py apply ID PROJECT")
    return project, plan, styles.find(styles.load_all(), sid)


def first_sheet(plan, who):
    return next(iter(plan["characters"][who]["sheets"]))


def prompt(step, plan, style):
    sets, chars = plan.get("sets", {}), plan.get("characters", {})
    if step.kind == "test":
        place = next(iter(sets.values()))["place"] if sets else "the film's main place"
        who = next(iter(chars.values()))["who"] if chars else "the film's main character"
        return styles.test_prompt(style, place, who)
    if step.kind == "set":
        return styles.set_prompt(style, sets[step.name]["place"])
    if step.kind == "layers":
        return styles.LAYERS_PROMPT
    if step.kind == "sheet":
        who, sheet = step.name.split("/")
        if sheet == first_sheet(plan, who):
            return styles.sheet_prompt(style, chars[who]["who"], step.what)
        return styles.more_prompt(style, chars[who]["who"], step.what)
    return styles.props_prompt(style, step.what)


# ------------------------------------------------------------------ where things go
def source_of(project, step):
    """The saved picture of a step, whatever its extension, or None."""
    stem = {"test": project / "art" / "style-test", "set": project / "sources" / step.name,
            "sheet": project / "sources" / step.name.replace("/", "-"), "props": project / "sources" / "props"}.get(step.kind)
    if stem is None:
        return None
    return next((stem.with_suffix(k) for k in KINDS if stem.with_suffix(k).is_file()), None)


def pieces_dir(project, step):
    return project / "art" / {"layers": step.name, "sheet": step.name.replace("/", "-"), "props": "props"}.get(step.kind, "")


def standing_in(project, step):
    """True when the step's pieces are stand-ins, waiting for the real art."""
    f = pieces_dir(project, step) / "pieces.json"
    return step.kind in ("layers", "sheet", "props") and f.is_file() and bool(json.loads(f.read_text(encoding="utf-8")).get("stand_in"))


def done(project, step):
    if step.kind in ("test", "set"):
        return source_of(project, step) is not None
    return (pieces_dir(project, step) / "pieces.json").is_file() and not standing_in(project, step)


def refs(project, plan, step):
    """The pictures a step must match: the style test, and a character's first sheet."""
    test = source_of(project, Step("test", "test"))
    own = []
    if step.kind == "sheet":
        who, sheet = step.name.split("/")
        if sheet != first_sheet(plan, who):
            return [p for p in [source_of(project, Step("", "sheet", f"{who}/{first_sheet(plan, who)}"))] if p]
    if step.kind == "props" and plan.get("characters"):
        who = next(iter(plan["characters"]))
        own = [p for p in [source_of(project, Step("", "sheet", f"{who}/{first_sheet(plan, who)}"))] if p]
    if step.kind in ("set", "sheet", "props") and test:
        return [test] + own
    return own


# ------------------------------------------------------------------ cutting
def has_alpha(path):
    from PIL import Image
    with Image.open(path) as im:
        if im.mode not in ("RGBA", "LA", "PA") and "transparency" not in im.info:
            return False
        a = im.convert("RGBA").getchannel("A").resize((64, 64))
    clear = sum(1 for v in a.tobytes() if v < 16)
    return clear > 64 * 64 * 0.15


@contextlib.contextmanager
def in_place_of(out):
    """A folder to cut into, beside `out`, that takes its place once everything is cut: pictures that cannot be cut cost
    nothing that was there, and a preview that is open never finds half of them."""
    tmp, said = out.with_name(out.name + ".part"), io.StringIO()
    shutil.rmtree(tmp, ignore_errors=True)
    try:
        with contextlib.redirect_stdout(said):
            yield tmp
    except BaseException:
        shutil.rmtree(tmp, ignore_errors=True)
        raise
    shutil.rmtree(out, ignore_errors=True)
    tmp.rename(out)
    print(said.getvalue().replace(str(tmp), str(out)), end="")


def cut_layers(project, step):
    """layers/<set>/layer_* (plate first, far to near) into art/<set>/ named plate + the plan's names."""
    import pieces
    files = sorted(p for p in (project / "layers" / step.name).glob("layer_*") if p.suffix.lower() in KINDS)
    if not files:
        die(f"{step.id}: no layers in layers/{step.name}")
    names = ["plate"] + (step.names if len(step.names) == len(files) - 1 else [f"l{i:02d}" for i in range(1, len(files))])
    if step.names and len(step.names) != len(files) - 1:
        print(f"[art] {step.id}: the plan names {len(step.names)} layers, the answer has {len(files) - 1} besides the "
              "plate: named l01... instead; look at them and rename in the plan, then take again")
    with tempfile.TemporaryDirectory() as tmp:
        for i, (f, n) in enumerate(zip(files, names)):
            shutil.copy(f, Path(tmp) / f"{i:02d}_{n}{f.suffix.lower()}")
        with in_place_of(pieces_dir(project, step)) as out:
            pieces.trim(tmp, out)


def cut_sheet(project, step, src):
    import pieces
    if not has_alpha(src):
        die(f"{step.id}: {Path(src).name} has no transparency (a drawn checkerboard is not transparency). Ask again; the "
            "prompt's last sentence, 'On a fully transparent background (a real alpha channel)', is what makes it real")
    try:
        with in_place_of(pieces_dir(project, step)) as out, contextlib.redirect_stderr(io.StringIO()):
            pieces.split(Path(src), out, step.names)
    except SystemExit as e:
        msg = str(e.code)
        if "figures" in msg:
            found = msg.split("found ")[1].split(" figures")[0]
            die(f"{step.id}: the sheet has {found} figures for {len(step.names)} poses ({', '.join(step.names)}). Figures that "
                "touch count as one: ask again with the poses apart, or split by hand with pieces.py split --join")
        die(f"{step.id}: {msg}")


# ------------------------------------------------------------------ commands
def find_step(plan, sid):
    for s in steps(plan):
        if s.id == sid:
            return s
    die(f"no step '{sid}' in the plan. Its steps: {', '.join(s.id for s in steps(plan))}")


def take(project, sid, files):
    project, plan, style = load(project)
    step = find_step(plan, sid)
    pics = []
    for f in map(Path, files):
        pics += sorted((p for p in f.iterdir() if p.suffix.lower() in KINDS), key=lambda p: p.stat().st_mtime_ns) if f.is_dir() else [f]
    if not pics:
        die(f"{sid}: no pictures in {', '.join(files)}")
    if step.kind == "layers":
        import layers
        dest = project / "layers" / step.name
        args = argparse.Namespace(folder=str(dest), sources=[str(p) for p in pics], order="time", plate=None, depth=None,
                                  source=None, force=True)
        layers.cmd_import(args)
        cut_layers(project, step)
        return
    if len(pics) != 1:
        die(f"{sid} takes one picture, got {len(pics)}")
    pic = pics[0]
    if step.kind in ("sheet", "props"):
        cut_sheet(project, step, pic)
    old = source_of(project, step)
    if old:
        old.unlink()
    stem = {"test": project / "art" / "style-test", "set": project / "sources" / step.name,
            "sheet": project / "sources" / step.name.replace("/", "-"), "props": project / "sources" / "props"}[step.kind]
    stem.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(pic, stem.with_suffix(pic.suffix.lower()))
    print(f"[art] {sid}: {stem.with_suffix(pic.suffix.lower()).relative_to(project)}"
          + (f" -> {pieces_dir(project, step).relative_to(project)}/pieces.json" if step.kind in ("sheet", "props") else ""))


def write_prompts(project):
    project, plan, style = load(project)
    lines = [f"# The art of this film: {style['name']}", "",
             "Send these in one Gemini chat (image tool on, 16:9), in this order. After every answer, save its pictures and",
             "run the command under it: it files them and cuts them into pieces. `art.py status` says what is next.", ""]
    then = {"test": "Look at it with the user before anything else: a wrong style is cheap to fix now.",
            "layers": "Save every picture of the answer, in order, into one empty folder."}
    for n, step in enumerate(steps(plan), 1):
        file = "FOLDER" if step.kind == "layers" else "PICTURE"
        lines += [f"## {n}. {step.id}", "", *styles.textwrap.wrap(prompt(step, plan, style), 116, initial_indent="> ",
                                                                   subsequent_indent="> ", break_on_hyphens=False), ""]
        if step.kind in then:
            lines += [then[step.kind], ""]
        lines += [f"    python3 {quoted(HERE / 'art.py')} take {quoted(project)} {step.id} {file}", ""]
    out = project / "art" / "PROMPTS.md"
    out.write_text("\n".join(lines), encoding="utf-8")
    print(f"[art] {len(steps(plan))} steps: {out}")


def status(project):
    project, plan, style = load(project)
    nxt = None
    for step in steps(plan):
        ok = done(project, step)
        nxt = nxt or (None if ok else step.id)
        print(f"  {'done' if ok else 'stand-in' if standing_in(project, step) else 'todo':8s} {step.id}")
    print(f"[art] next: {nxt}" if nxt else "[art] every picture is in and cut")


# ------------------------------------------------------------------ stand-ins
CANVAS = (2720, 1530)                    # what Nano Banana 3 answers with


def _colours(style):
    """Ground, body and outline of the stand-ins. The body wears the style's ink; where that is lost on the ground (black on
    night), the colour of the palette that is seen best."""
    roles = {"ground": "#d8d2c4", "ink": "#2b2b2b", "accent": "#c0392b", **{c.get("role"): c["hex"] for c in style.get("palette", [])}}
    ground, ink = roles["ground"], roles["ink"]
    body = ink if styles.contrast(ink, ground) >= 4.5 else max(roles.values(), key=lambda c: styles.contrast(c, ground))
    return tuple(tuple(bytes.fromhex(c[1:])) for c in (ground, body, roles["accent"]))


def _label(d, box, text, fill):
    x0, y0, x1, y1 = box
    size = max(12, min(int((x1 - x0) / max(4, len(text)) * 1.5), int((y1 - y0) / 5), 90))
    f = font_of(size)
    w = d.textlength(text, font=f)
    d.text(((x0 + x1 - w) / 2, (y0 + y1) / 2 - size / 2), text, fill=fill, font=f)


def _stand_in(kind, name, w, h, colours, facing=1):
    """A flat labelled cut-out: a block for a layer, a figure with a head and a nose for a pose, a disc for a prop."""
    from PIL import Image, ImageDraw
    ground, body, accent = colours
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    line = max(3, w // 60)
    if kind == "pose":
        r = min(w, h) * 0.22                                  # head
        cx = w / 2 + facing * w * 0.04
        d.rounded_rectangle([w * 0.18, r * 1.8, w * 0.82, h - 1], radius=int(w * 0.15), fill=(*body, 235), outline=(*accent, 255), width=line)
        d.ellipse([cx - r, 2, cx + r, 2 + 2 * r], fill=(*body, 235), outline=(*accent, 255), width=line)
        nose = cx + facing * r * 0.9
        d.polygon([(nose, r * 0.8), (nose + facing * r * 0.75, r * 1.15), (nose, r * 1.4)], fill=(*accent, 255))
        _label(d, (w * 0.18, h * 0.45, w * 0.82, h * 0.75), name, ground)
    elif kind == "prop":
        d.ellipse([line, line, w - line, h - line], fill=(*body, 225), outline=(*accent, 255), width=line)
        _label(d, (0, 0, w, h), name, ground)
    else:
        d.rounded_rectangle([0, 0, w - 1, h - 1], radius=int(min(w, h) * 0.08), fill=(*body, 215), outline=(*accent, 255), width=line)
        _label(d, (0, 0, w, h), name, ground)
    return im


def _plate(colours):
    """The bare backdrop: the style's ground colour, a little brighter in the middle."""
    from PIL import Image, ImageDraw, ImageFilter
    ground = colours[0]
    W, H = CANVAS
    im = Image.new("RGB", CANVAS, tuple(int(c * 0.82) for c in ground))
    ImageDraw.Draw(im).ellipse([W * 0.12, H * 0.05, W * 0.88, H * 0.95], fill=ground)
    return im.filter(ImageFilter.GaussianBlur(W // 12)).convert("RGBA")


def _write(out, pieces, images):
    tmp = out.with_name(out.name + ".part")
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    for name, im in images.items():
        im.save(tmp / f"{name}.png")
    (tmp / "pieces.json").write_text(json.dumps({"canvas": list(CANVAS), "stand_in": True, "pieces": pieces}, indent=1) + "\n", encoding="utf-8")
    shutil.rmtree(out, ignore_errors=True)
    tmp.rename(out)


def stand_ins(project):
    """Stand-ins for every step whose real pieces are not in yet; real art is never touched."""
    project, plan, style = load(project)
    colours = _colours(style)
    W, H = CANVAS
    made = []
    for step in steps(plan):
        if step.kind not in ("layers", "sheet", "props") or done(project, step):
            continue
        pieces, images = {}, {}
        if step.kind == "layers":
            images["plate"], pieces["plate"] = _plate(colours), {"src": "plate.png", "box": [0, 0, W, H]}
            n = len(step.names)
            for i, name in enumerate(step.names):                 # far to near: nearer ones lower and wider
                w, h = int(W / (n + 1) * (1.1 + 0.3 * i / max(1, n))), int(H * (0.42 - 0.08 * i / max(1, n)))
                x = int((i + 0.5) / n * W - w / 2)
                y = int(H * (0.55 + 0.25 * i / max(1, n)) - h / 2)
                x, y = max(0, min(W - w, x)), max(0, min(H - h, y))
                images[name], pieces[name] = _stand_in("layer", name, w, h, colours), {"src": f"{name}.png", "box": [x, y, w, h]}
        else:
            n = len(step.names)
            kind = "pose" if step.kind == "sheet" else "prop"
            for i, (name, what) in enumerate(zip(step.names, step.what)):
                facing = -1 if "facing left" in what.lower() else 1
                w, h = (int(min(W / n * 0.8, H * 0.34)), int(H * 0.75)) if kind == "pose" else (int(min(W / n * 0.7, H * 0.3)),) * 2
                x, y = int((i + 0.5) * W / n - w / 2), int(H * 0.9 - h)
                images[name] = _stand_in(kind, name, w, h, colours, facing)
                pieces[name] = {"src": f"{name}.png", "box": [x, y, w, h], "mid": [0.5, 0.5], "foot": [0.5, 1.0]}
        _write(pieces_dir(project, step), pieces, images)
        made.append(step.id)
    print(f"[art] stand-ins: {', '.join(made) or 'none needed, every piece is real'}")
    if made:
        print("[art] the film plays with them now (make.py animatic); art.py take replaces each with the real art")


def make(project, only=None, dry=False, force=False):
    """The API path: each step not yet done, asked of Nano Banana 3 with its references, then cut."""
    import nb3
    project, plan, style = load(project)
    for step in steps(plan):
        if only and step.id not in only:
            continue
        if done(project, step) and not force:
            print(f"[art] {step.id}: done")
            continue
        text, rs = prompt(step, plan, style), refs(project, plan, step)
        if dry:
            what = "decompose" if step.kind == "layers" else "generate"
            print(f"[art] {step.id}: {what}  {text[:90]}...")
            if what == "generate":
                shown = rs or ([Path("art/style-test.png")] if step.kind in ("set", "sheet", "props") else [])
                print(f"        refs: {', '.join(str(p.relative_to(project)) if p.is_absolute() else str(p) for p in shown) or 'none'}")
            continue
        if step.kind == "layers":
            src = source_of(project, Step(f"set:{step.name}", "set", step.name))
            if not src:
                die(f"{step.id}: the set picture is not there yet (make set:{step.name} first)")
            nb3.cmd_decompose(argparse.Namespace(image=str(src), out=str(project / "layers" / step.name), prompt=text,
                                                 thinking="high", force=force))
            cut_layers(project, step)
            continue
        tmp = project / "sources" / f".{step.id.replace(':', '-').replace('/', '-')}.png"
        tmp.parent.mkdir(parents=True, exist_ok=True)
        nb3.cmd_generate(argparse.Namespace(prompt=text, out=str(tmp), aspect="16:9", size="2K",
                                            background="transparent" if step.kind in ("sheet", "props") else "opaque",
                                            ref=[str(p) for p in rs] or None, force=force))
        take(project, step.id, [str(tmp)])


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("prompts", "status", "stand-ins"):
        sub.add_parser(name).add_argument("project", type=expanduser)
    t = sub.add_parser("take")
    t.add_argument("project", type=expanduser)
    t.add_argument("step")
    t.add_argument("files", type=expanduser, nargs="+")
    m = sub.add_parser("make")
    m.add_argument("project", type=expanduser)
    m.add_argument("--only")
    m.add_argument("--dry-run", action="store_true")
    m.add_argument("--force", action="store_true")
    a = p.parse_args()
    if a.cmd == "prompts":
        write_prompts(a.project)
    elif a.cmd == "status":
        status(a.project)
    elif a.cmd == "stand-ins":
        stand_ins(a.project)
    elif a.cmd == "take":
        take(a.project, a.step, a.files)
    else:
        make(a.project, set(a.only.split(",")) if a.only else None, a.dry_run, a.force)


if __name__ == "__main__":
    main()
