#!/usr/bin/env python3
"""Render a cinezhann project.

  make.py serve  PROJECT [--port 8123]            live preview in a browser: play it with its sound, step, go around one shot;
                                                  a saved change shows at once
  make.py stills PROJECT [--times 0.5,2,4.5 | --every 1.5] [--shots s1]   half-size stills + one contact sheet
  make.py animatic PROJECT [--every 0.5] [--shots s1]   one held pose a beat, each shot named, the film's sound -> renders/animatic-vN.mp4
  make.py draft  PROJECT [--shots s1,s2]          half size, no motion blur, quick encode  -> renders/draft-vN.mp4
  make.py final  PROJECT [--format 9:16] [--shutter 4]   full size, mastered sound, QC -> <project>.mp4 (a scene: <title>.mp4)
  make.py sheets PROJECT [--at 3.5 | --set NAME]  how a film is built: one moment stands still, the camera swings round the
                                                  stack of its sheets and comes back -> renders/sheets-vN.mp4
  make.py doctor                                  is everything there? (Node, ffmpeg, Chrome, Pillow, graphics)

A film project (film.js) plays in engine/film.html and brings its own sound: the film's sound() is rendered with the
picture and mastered (audio.py master). A scene project (scene.json) takes its sound from scene.json's "audio" block
(audio.py mix). Without either the video is silent. --shots renders these shots alone, picture and sound. Motion blur: a
film has the one it asks for (look.shutter in film.js, none without it) or --shutter N; a scene has 4 samples a frame.
"""
import argparse
import functools
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zlib
from pathlib import Path
from urllib.parse import urlencode

KIT = Path(__file__).resolve().parent
SIZES = {"16:9": (1920, 1080), "9:16": (1080, 1920), "1:1": (1080, 1080), "4:5": (1080, 1350), "21:9": (2560, 1080)}


NEEDS = {"node": "Node 22 or newer is needed: https://nodejs.org", "ffmpeg": "ffmpeg is needed: https://ffmpeg.org/download.html"}


def run(cmd, **more):
    """A tool, with a plain word when it is not installed."""
    try:
        return subprocess.run(cmd, **more)
    except FileNotFoundError:
        sys.exit(f"[make] {NEEDS.get(cmd[0], cmd[0] + ' is not installed')}   (make.py doctor checks the rest)")


def is_film(project):
    return (project / "film.js").is_file()


def project_of(a):
    """The project folder of a command, once it is one."""
    project = Path(a.project).expanduser().resolve()
    if not project.is_dir():
        sys.exit(f"[make] there is no folder {project}")
    if not is_film(project) and not (project / "scene.json").is_file():
        sys.exit(f"[make] {project} is no project: it has no film.js (or scene.json). A project folder is made by scripts/init_project.py")
    if not has_kit_engine(project):
        print(f"[make] this project keeps an engine of its own (older than the kit's, or changed). For the kit's: "
              f"python3 {quoted(KIT / 'init_project.py')} {quoted(project)} --update-engine", file=sys.stderr)
    return project


def has_kit_engine(project):
    """Is the project's engine/ the one of this kit? It is copied when the project is made, so that the film stays as it is."""
    engine = KIT.parent / "engine"
    same = lambda f, copy: copy.is_file() and copy.read_bytes() == f.read_bytes()
    return all(same(f, project / "engine" / f.relative_to(engine)) for f in engine.rglob("*") if f.is_file())


def page(project, params):
    """The engine page and its parameters: a film plays its film.js in film.html, a scene plays scene.json."""
    if is_film(project):
        return "engine/film.html", "film=../film.js&" + params
    return "engine/index.html", params


def capture(project, extra, params):
    where, params = page(project, params)
    cmd = ["node", str(KIT / "capture.mjs"), "--root", str(project), "--page", where, "--params", params, *extra]
    if run(cmd).returncode:
        sys.exit("[make] capture failed (see above)")


def probe_page(project, params):
    """What the page says about itself before a frame is drawn: { frames, fps, width, height, shots: [{ id, start, end, size, move }], ... }"""
    where, params = page(project, params)
    r = run(["node", str(KIT / "capture.mjs"), "--root", str(project), "--page", where, "--probe", "--params", params], capture_output=True, encoding="utf-8")
    if r.returncode:
        sys.exit(r.stderr.strip()[-3000:] or "[make] the page did not load")
    return json.loads(r.stdout)


def check(project, video, extra=(), part=""):
    """qc.py on a render; a film is also checked shot by shot. Prints, never stops the make."""
    args = list(extra)
    if is_film(project):
        shots = probe_page(project, "scale=0.25" + part)["shots"]
        args += ["--shots", ",".join(f"{s['id']}:{s['start']:.4f}-{s['end']:.4f}" for s in shots)]
    run([sys.executable, str(KIT / "qc.py"), str(video), *args])


def load(project):
    """scene.json of a scene project; a film keeps its settings in film.js, so it has none here."""
    if is_film(project):
        return {}
    try:
        return json.loads((project / "scene.json").read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        sys.exit(f"[make] scene.json is not valid JSON: line {e.lineno}, column {e.colno}: {e.msg}")


def slug(s):
    s = s.lower()
    for a, b in zip("çğıöşüâîû", "cgiosuaiu"):
        s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-") or "video"


def next_version(folder, stem):
    n = 1
    while (folder / f"{stem}-v{n}.mp4").exists():
        n += 1
    return folder / f"{stem}-v{n}.mp4"


def mux(video, audio, out):
    # without pns, which puts noise of the encoder's own in the place of noisy sounds: it peaks up to 2 dB over the master
    r = run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(video), "-i", str(audio), "-map", "0:v", "-map", "1:a",
             "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-aac_pns", "0", "-shortest", "-movflags", "+faststart", str(out)])
    if r.returncode:
        sys.exit("[make] mux failed")


def with_sound(project, S, silent, out):
    if is_film(project):
        raw = project / "audio" / "film.raw.wav"
        if not raw.is_file():
            silent.replace(out)
            print("[make] the film has no sound(): the video is silent")
            return
        if run([sys.executable, str(KIT / "audio.py"), "master", str(raw), str(project / "audio" / "film.wav")]).returncode:
            sys.exit(f"[make] the sound was not mastered (see above); the picture alone is {silent}")
        mux(silent, project / "audio" / "film.wav", out)
        silent.unlink(missing_ok=True)
        return
    if not (S.get("audio") or {}).get("music") and not (S.get("audio") or {}).get("voice") and not (S.get("audio") or {}).get("cues"):
        silent.replace(out)
        print("[make] no audio in scene.json: the video is silent")
        return
    if run([sys.executable, str(KIT / "audio.py"), "mix", str(project)]).returncode:
        sys.exit(f"[make] the sound was not mixed (see above); the picture alone is {silent}")
    mux(silent, project / "audio" / "mix.wav", out)
    silent.unlink(missing_ok=True)


def sound_args(project):
    """A film's sound is rendered by the same page as its picture: ask capture for it, after clearing the last one."""
    if not is_film(project):
        return []
    raw = project / "audio" / "film.raw.wav"
    raw.unlink(missing_ok=True)
    return ["--audio", str(raw)]


def size_params(a):
    """The frame size asked for, the shots asked for, and the captions left out when asked (a film burns its captions in otherwise)."""
    out = ""
    if getattr(a, "format", None):
        w, h = SIZES[a.format]
        out += f"&w={w}&h={h}"
    if getattr(a, "shots", None):
        out += "&" + urlencode({"shots": a.shots})
    return out + ("&captions=0" if getattr(a, "no_captions", False) else "")


def seconds_list(text):
    """--times 0.5,2,4.5"""
    try:
        times = [float(x) for x in text.split(",")]
    except ValueError:
        times = [-1]
    if min(times) < 0:
        raise argparse.ArgumentTypeError(f'"{text}": seconds of the video, like 0.5,2,4.5')
    return times


def quoted(path):
    """A path in a command somebody pastes."""
    return f'"{path}"' if " " in str(path) else str(path)


def font_of(size):
    """A font for labels: DejaVu where there is one (Linux), else the one that comes with Pillow, at the same size."""
    from PIL import ImageFont
    try:
        return ImageFont.truetype("DejaVuSans-Bold.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


def cmd_stills(a):
    project = project_of(a)
    params = "scale=0.5&shutter=1" + size_params(a)
    info = probe_page(project, params)
    frames, fps = info["frames"], info["fps"]
    if a.times:
        times = a.times
    else:
        step = a.every or max(0.5, frames / fps / 8)
        times = [round(i * step, 3) for i in range(int(frames / fps / step) + 1)]
    idx = sorted({min(frames - 1, round(t * fps)) for t in times})
    out = project / "renders" / "stills"
    for old in out.glob("f*.jpg"):
        old.unlink()
    capture(project, ["--frames", ",".join(map(str, idx)), "--out", str(out), "--format", "jpeg"], params)
    files = sorted(out.glob("f*.jpg"))
    sheet = project / "renders" / "stills.jpg"
    contact_sheet(files, [i / fps for i in idx], sheet)
    print(f"[make] show the user: {sheet}  ({len(files)} stills at {', '.join(f'{i / fps:.1f}s' for i in idx)})")


def contact_sheet(files, times, out, tile=640, gap=8):
    from PIL import Image, ImageDraw
    ims = [Image.open(f).convert("RGB") for f in files]
    th = round(tile * ims[0].height / ims[0].width)
    cols = 3 if len(ims) > 4 else len(ims)
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tile + (cols - 1) * gap, rows * th + (rows - 1) * gap), (0, 0, 0))
    font = font_of(20)
    for k, (im, t) in enumerate(zip(ims, times)):
        x, y = (k % cols) * (tile + gap), (k // cols) * (th + gap)
        sheet.paste(im.resize((tile, th)), (x, y))
        d = ImageDraw.Draw(sheet)
        d.rectangle([x, y, x + 74, y + 30], fill=(0, 0, 0))
        d.text((x + 8, y + 4), f"{t:.1f} s", fill=(255, 255, 255), font=font)
    sheet.save(out, quality=88)


def cmd_draft(a):
    project = project_of(a)
    S = load(project)
    out = next_version(project / "renders", "draft")
    silent = out.with_suffix(".silent.mp4")
    params = "scale=0.5&shutter=1" + size_params(a)
    capture(project, ["--video", str(silent), "--format", "jpeg", "--crf", "23", "--maxrate", "4M", "--workers", str(a.workers),
                      "--status", str(project / "renders" / "draft.status.json"), *sound_args(project)], params)
    with_sound(project, S, silent, out)
    if is_film(project):
        check(project, out, part=size_params(a))
    print(f"[make] show the user: {out}")


def beats(shots, frames, fps, every):
    """The frames an animatic holds: each shot's first frame, then one every `every` seconds of the shot, each held
    until the next one. Returns [(frame, frames held, shot)]."""
    idx = {}
    for shot in shots:
        k = 0
        while shot["start"] + k * every < shot["end"] - 1e-6:
            f = min(frames - 1, round((shot["start"] + k * every) * fps))
            idx.setdefault(f, shot)
            k += 1
    keys = sorted(idx) or [0]
    if keys[0] != 0:
        idx[0] = idx[keys[0]]
        keys.insert(0, 0)
    return [(f, (keys[n + 1] if n + 1 < len(keys) else frames) - f, idx.get(f)) for n, f in enumerate(keys)]


def how(shot):
    """How a shot is shot, in the film's own words: "wide, push in"."""
    return ", ".join(x for x in (shot.get("size"), shot.get("move")) if x)


def label(src, dst, shot, t):
    """The shot's name, size and move and the film time, in a dark band along the bottom of a held pose."""
    from PIL import Image, ImageDraw
    im = Image.open(src).convert("RGB")
    h = max(16, round(im.height * 0.08))
    d = ImageDraw.Draw(im)
    d.rectangle([0, im.height - h, im.width, im.height], fill=(12, 12, 14))
    font = font_of(round(h * 0.6))
    name = f"{shot['id']}  {how(shot)}".strip() if shot else ""
    d.text((h * 0.4, im.height - h * 0.82), name, fill=(240, 236, 226), font=font)
    clock = f"{t:5.1f} s"
    d.text((im.width - d.textlength(clock, font=font) - h * 0.4, im.height - h * 0.82), clock, fill=(240, 236, 226), font=font)
    im.save(dst, quality=90)


def encode(pictures, fps, out):
    """JPEG pictures, each held for a number of frames, as a video in the colours capture.mjs encodes with."""
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", f"{fps:g}", "-i", "-",
           "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,"
                  "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709",
           "-c:v", "libx264", "-crf", "23", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
           "-movflags", "+faststart", str(out)]
    if run(cmd, input=b"".join(p.read_bytes() * hold for p, hold in pictures)).returncode:
        sys.exit("[make] the encode failed (see above)")


def cmd_animatic(a):
    """A quick look at the whole film's timing: one pose a beat, held, with its sound. Seconds to make, not minutes."""
    project = project_of(a)
    started = time.time()
    params = f"scale={a.scale}&shutter=1{size_params(a)}"
    info = probe_page(project, params)
    fps, shots = info["fps"], info["shots"]
    held = beats(shots, info["frames"], fps, a.every)
    out = next_version(project / "renders", "animatic")
    out.parent.mkdir(exist_ok=True)
    silent = out.with_suffix(".silent.mp4")
    with tempfile.TemporaryDirectory(prefix="cinezhann-animatic-") as work:
        poses = Path(work)
        capture(project, ["--frames", ",".join(str(f) for f, _, _ in held), "--out", str(poses), "--format", "jpeg", *sound_args(project)], params)
        for f, _, shot in held:
            label(poses / f"f{f:05d}.jpg", poses / f"pose{f:05d}.jpg", shot, f / fps)
        encode(((poses / f"pose{f:05d}.jpg", hold) for f, hold, _ in held), fps, silent)
    with_sound(project, {}, silent, out)
    print(f"[make] {len(held)} poses, every {a.every:g} s, over {len(shots)} shots:")
    for s in shots:
        print(f"[make]   {s['id']}  {s['start']:.1f}-{s['end']:.1f} s  {how(s)}".rstrip())
    print(f"[make] show the user: {out}  (made in {time.time() - started:.0f} s)")


def final_params(shutter, S, film):
    """Motion-blur samples per frame of a final render: --shutter; else what the film asks for itself (look.shutter); a scene
    has its own "shutter", or 4."""
    samples = shutter or (None if film else S.get("shutter") or 4)
    return "scale=1" + (f"&shutter={samples}" if samples else "")


def cmd_final(a):
    project = project_of(a)
    S = load(project)
    params = final_params(a.shutter, S, is_film(project)) + size_params(a)      # it knows its own size; --format asks for another frame
    name = slug(S.get("title", project.name)) + (f"-{a.format.replace(':', 'x')}" if a.format else "") + ("-clean" if a.no_captions else "")
    out = project / f"{name}.mp4"
    silent = project / "renders" / f"{name}.silent.mp4"
    capture(project, ["--video", str(silent), "--crf", "17", "--maxrate", "12M", "--workers", str(a.workers),
                      "--status", str(project / "renders" / "final.status.json"), *sound_args(project)],
            params)
    with_sound(project, S, silent, out)
    check(project, out, [] if is_film(project) else ["--scene", str(project / "scene.json")])
    print(f"[make] final: {out}")


def cmd_sheets(a):
    project = project_of(a)
    if not is_film(project):
        sys.exit("[make] sheets shows how a film is built (film.js); a scene.json has no sets")
    asked = {k: v for k, v in {"sheets": f"{a.seconds:g}", "set": a.set, "at": a.at}.items() if v is not None}
    out = next_version(project / "renders", "sheets")
    capture(project, ["--video", str(out), "--crf", "18", "--workers", str(a.workers)], f"scale={a.scale}&{urlencode(asked)}{size_params(a)}")
    print(f"[make] show the user: {out}")


# ------------------------------------------------------------------ the preview
SEEN = {".js", ".mjs", ".json", ".html", ".css", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".woff2", ".woff", ".ttf", ".otf", ".wav", ".mp3", ".ogg"}
MADE = {"film.raw.wav", "film.wav", "mix.raw.wav", "mix.wav"}         # what a render writes into audio/


def stamp(project):
    """A number that is another one when a file the page can load was changed, added or removed (renders do not count)."""
    seen = []
    for folder, dirs, files in os.walk(project):
        dirs[:] = [d for d in dirs if d not in ("renders", "node_modules") and not d.startswith(".") and not d.endswith(".part")]
        for f in files:
            if Path(f).suffix.lower() in SEEN and f not in MADE:
                try:
                    st = os.stat(os.path.join(folder, f))
                except OSError:                                        # gone since the folder was read
                    continue
                seen.append(f"{folder}/{f} {st.st_mtime_ns} {st.st_size}")
    return zlib.crc32("\n".join(sorted(seen)).encode("utf-8", "surrogateescape"))


class Preview(http.server.SimpleHTTPRequestHandler):
    """The project folder for a browser on this machine. Nothing is kept by the browser, / opens the film, /__stamp says when
    a file changed (the page asks and loads itself again)."""
    start = "/"
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
                      ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf",
                      ".wav": "audio/wav", ".mp3": "audio/mpeg", ".ogg": "audio/ogg"}

    def do_GET(self):
        where = self.path.split("?")[0]
        if where == "/__stamp":
            said = str(stamp(Path(self.directory))).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.send_header("Content-Length", str(len(said)))
            self.end_headers()
            self.wfile.write(said)
        elif where == "/":
            self.send_response(302)
            self.send_header("Location", self.start)
            self.end_headers()
        else:
            super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_request(self, code="-", size="-"):
        if str(code).startswith(("4", "5")) and "favicon" not in self.path:      # what is missing is worth a line, the rest is not
            super().log_request(code, size)


def cmd_serve(a):
    project = project_of(a)
    where, params = page(project, "scale=0.5&shutter=1")
    Preview.start = f"/{where}?{params}"
    handler = functools.partial(Preview, directory=str(project))
    for port in range(a.port, a.port + 50):
        try:
            srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
            break
        except OSError:                                                # in use: another project's preview, say
            continue
    else:
        sys.exit(f"[make] no free port from {a.port} to {a.port + 49}: --port N")
    with srv:
        print(f"[make] preview: http://127.0.0.1:{port}{Preview.start}   (Ctrl+C to stop)\n[make] a saved change shows by itself; the keys are in the "
              "tip under the picture", flush=True)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            print()


# ------------------------------------------------------------------ the setup
def tool_says(*cmd):
    """The first line a tool prints, or None when it is not there."""
    try:
        r = subprocess.run(cmd, capture_output=True, encoding="utf-8", errors="replace")
    except OSError:
        return None
    return (r.stdout + r.stderr).strip().split("\n")[0] if r.returncode == 0 else None


def cmd_doctor(a):
    """Everything the kit needs, one line each. The last line draws a frame: Chrome, and what draws its graphics."""
    lines = []

    def line(name, good, told, get):
        lines.append(bool(good))
        print(f"[make] {'ok     ' if good else 'missing'}  {name:9}{told or ''}{'' if good else ('   ' if told else '') + get}")

    node = tool_says("node", "--version")
    runs = node and int(re.search(r"\d+", node).group()) >= 22
    line("Node", runs, node, "Node 22 or newer: https://nodejs.org")
    ffmpeg = tool_says("ffmpeg", "-version")
    x264 = ffmpeg and "libx264" in subprocess.run(["ffmpeg", "-hide_banner", "-encoders"], capture_output=True, encoding="utf-8", errors="replace").stdout
    line("ffmpeg", x264 and tool_says("ffprobe", "-version"), ffmpeg and ffmpeg.split(" Copyright")[0], "ffmpeg with ffprobe and libx264: https://ffmpeg.org/download.html")
    try:
        import PIL
        line("Pillow", int(PIL.__version__.split(".")[0]) >= 10, PIL.__version__, "Pillow 10 or newer: pip install -r requirements.txt")
    except ImportError:
        line("Pillow", False, None, "pip install -r requirements.txt")
    drawn, said = None, "not tried: that takes Node 22"
    if runs:
        with tempfile.TemporaryDirectory(prefix="cinezhann-doctor-") as d:
            shutil.copytree(KIT.parent / "engine", Path(d) / "engine")
            (Path(d) / "film.js").write_text("export default { size: [64, 36], sets: { s: {} }, shots: [{ id: 'a', set: 's', from: 0, to: 1 }] };", encoding="utf-8")
            r = subprocess.run(["node", str(KIT / "capture.mjs"), "--root", d, "--page", "engine/film.html", "--params", "film=../film.js", "--probe"],
                               capture_output=True, encoding="utf-8", errors="replace")
            drawn = json.loads(r.stdout) if r.returncode == 0 else None
            said = "draws" if drawn else (re.findall(r"^\[capture\] (.*)", r.stderr, re.M) or [r.stderr.strip()])[-1]
    line("Chrome", drawn, said, "Google Chrome (https://www.google.com/chrome), or its path in CHROME_PATH")
    if drawn:
        slow = re.search(r"swiftshader|llvmpipe|software", drawn["renderer"], re.I)
        line("graphics", True, drawn["renderer"] + ("   (software: it works, a render takes much longer than with a GPU)" if slow else ""), "")
    sys.exit(0 if all(lines) else 1)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("stills"); s.add_argument("project"); s.add_argument("--times", type=seconds_list); s.add_argument("--every", type=float)
    s.add_argument("--shots"); s.add_argument("--format", choices=SIZES); s.set_defaults(func=cmd_stills)
    s.add_argument("--no-captions", action="store_true")
    d = sub.add_parser("draft"); d.add_argument("project"); d.add_argument("--shots"); d.add_argument("--workers", type=int, default=3)
    d.add_argument("--format", choices=SIZES); d.set_defaults(func=cmd_draft); d.add_argument("--no-captions", action="store_true")
    m = sub.add_parser("animatic"); m.add_argument("project"); m.add_argument("--every", type=float, default=0.5); m.add_argument("--shots")
    m.add_argument("--scale", type=float, default=0.5); m.add_argument("--format", choices=SIZES); m.add_argument("--no-captions", action="store_true")
    m.set_defaults(func=cmd_animatic)
    f = sub.add_parser("final"); f.add_argument("project"); f.add_argument("--format", choices=SIZES); f.add_argument("--shutter", type=int)
    f.add_argument("--workers", type=int, default=3); f.set_defaults(func=cmd_final); f.add_argument("--no-captions", action="store_true")
    b = sub.add_parser("sheets"); b.add_argument("project"); b.add_argument("--at", type=float); b.add_argument("--set")
    b.add_argument("--seconds", type=float, default=5); b.add_argument("--scale", type=float, default=0.5); b.add_argument("--format", choices=SIZES)
    b.add_argument("--workers", type=int, default=3); b.set_defaults(func=cmd_sheets)
    v = sub.add_parser("serve"); v.add_argument("project"); v.add_argument("--port", type=int, default=8123); v.set_defaults(func=cmd_serve)
    c = sub.add_parser("doctor"); c.set_defaults(func=cmd_doctor)
    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
