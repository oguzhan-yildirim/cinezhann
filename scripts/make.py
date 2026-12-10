#!/usr/bin/env python3
"""Render a cinezhann project.

  make.py stills PROJECT [--times 0.5,2,4.5 | --every 1.5] [--shots s1]   half-size stills + one contact sheet
  make.py draft  PROJECT [--shots s1,s2]          half size, no motion blur, quick encode  -> renders/draft-vN.mp4
  make.py final  PROJECT [--format 9:16] [--shutter 4]   full size, motion blur, mastered sound, QC -> <title>.mp4
  make.py serve  PROJECT [--port 8123]            live preview in a browser (play / scrub)

A film project (film.js) plays in engine/film.html and brings its own sound: the film's sound() is rendered with the
picture and mastered (audio.py master). A scene project (scene.json) takes its sound from scene.json's "audio" block
(audio.py mix). Without either the video is silent.
"""
import argparse
import http.server
import json
import functools
import re
import subprocess
import sys
from pathlib import Path

KIT = Path(__file__).resolve().parent
SIZES = {"16:9": (1920, 1080), "9:16": (1080, 1920), "1:1": (1080, 1080), "4:5": (1080, 1350), "21:9": (2560, 1080)}


def is_film(project):
    return (project / "film.js").is_file()


def page(project, params):
    """The engine page and its parameters: a film plays its film.js in film.html, a scene plays scene.json."""
    if is_film(project):
        return "engine/film.html", "film=../film.js&" + params
    return "engine/index.html", params


def capture(project, extra, params):
    where, params = page(project, params)
    cmd = ["node", str(KIT / "capture.mjs"), "--root", str(project), "--page", where, "--params", params, *extra]
    r = subprocess.run(cmd)
    if r.returncode:
        sys.exit("[make] capture failed (see above)")


def film_shots(project, a=None):
    """The film's shots as qc.py takes them (id:start-end,...), read from the page itself."""
    where, params = page(project, "scale=0.25")
    r = subprocess.run(["node", str(KIT / "capture.mjs"), "--root", str(project), "--page", where, "--probe", "--params", params],
                       capture_output=True, text=True)
    return ",".join(f"{m[0]}:{m[1]}-{m[2]}" for m in re.findall(r"shot (\S+): ([\d.]+)-([\d.]+) s", r.stderr))


def check(project, video, extra=()):
    """qc.py on a render; a film is also checked shot by shot. Prints, never stops the make."""
    args = list(extra)
    if is_film(project):
        shots = film_shots(project)
        if shots:
            args += ["--shots", shots]
    subprocess.run([sys.executable, str(KIT / "qc.py"), str(video), *args])


def load(project):
    """scene.json of a scene project; a film keeps its settings in film.js, so it has none here."""
    return {} if is_film(project) else json.loads((project / "scene.json").read_text())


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
    r = subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(video), "-i", str(audio), "-map", "0:v", "-map", "1:a",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", str(out)])
    if r.returncode:
        sys.exit("[make] mux failed")


def with_sound(project, S, silent, out):
    if is_film(project):
        raw = project / "audio" / "film.raw.wav"
        if not raw.is_file():
            silent.replace(out)
            print("[make] the film has no sound(): the video is silent")
            return
        subprocess.run([sys.executable, str(KIT / "audio.py"), "master", str(raw), str(project / "audio" / "film.wav")], check=True)
        mux(silent, project / "audio" / "film.wav", out)
        silent.unlink(missing_ok=True)
        return
    if not (S.get("audio") or {}).get("music") and not (S.get("audio") or {}).get("voice") and not (S.get("audio") or {}).get("cues"):
        silent.replace(out)
        print("[make] no audio in scene.json: the video is silent")
        return
    subprocess.run([sys.executable, str(KIT / "audio.py"), "mix", str(project)], check=True)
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
    """The frame size asked for, and the captions left out when asked (a film burns its captions in otherwise)."""
    out = "&captions=0" if getattr(a, "no_captions", False) else ""
    if getattr(a, "format", None):
        w, h = SIZES[a.format]
        return f"&w={w}&h={h}" + out
    return out


def cmd_stills(a):
    project = Path(a.project).resolve()
    where, params = page(project, f"scale=0.5{size_params(a)}{'&shots=' + a.shots if a.shots else ''}")
    probe = subprocess.run(["node", str(KIT / "capture.mjs"), "--root", str(project), "--page", where, "--probe", "--params", params],
                           capture_output=True, text=True)
    m = re.search(r"(\d+) frames @ ([\d.]+) fps", probe.stderr)
    if not m:
        sys.exit(f"[make] probe failed:\n{probe.stderr[-2000:]}")
    frames, fps = int(m.group(1)), float(m.group(2))
    if a.times:
        times = [float(x) for x in a.times.split(",")]
    else:
        step = a.every or max(0.5, frames / fps / 8)
        times = [round(i * step, 3) for i in range(int(frames / fps / step) + 1)]
    idx = sorted({min(frames - 1, round(t * fps)) for t in times})
    out = project / "renders" / "stills"
    for old in out.glob("f*.jpg"):
        old.unlink()
    capture(project, ["--frames", ",".join(map(str, idx)), "--out", str(out), "--format", "jpeg"],
            f"scale=0.5{size_params(a)}{'&shots=' + a.shots if a.shots else ''}")
    files = sorted(out.glob("f*.jpg"))
    sheet = project / "renders" / "stills.jpg"
    contact_sheet(files, [i / fps for i in idx], sheet)
    print(f"[make] show the user: {sheet}  ({len(files)} stills at {', '.join(f'{i / fps:.1f}s' for i in idx)})")


def contact_sheet(files, times, out, tile=640, gap=8):
    from PIL import Image, ImageDraw, ImageFont
    ims = [Image.open(f).convert("RGB") for f in files]
    th = round(tile * ims[0].height / ims[0].width)
    cols = 3 if len(ims) > 4 else len(ims)
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tile + (cols - 1) * gap, rows * th + (rows - 1) * gap), (0, 0, 0))
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", 20)
    except OSError:
        font = ImageFont.load_default()
    for k, (im, t) in enumerate(zip(ims, times)):
        x, y = (k % cols) * (tile + gap), (k // cols) * (th + gap)
        sheet.paste(im.resize((tile, th)), (x, y))
        d = ImageDraw.Draw(sheet)
        d.rectangle([x, y, x + 74, y + 30], fill=(0, 0, 0))
        d.text((x + 8, y + 4), f"{t:.1f} s", fill=(255, 255, 255), font=font)
    sheet.save(out, quality=88)


def cmd_draft(a):
    project = Path(a.project).resolve()
    S = load(project)
    out = next_version(project / "renders", "draft")
    silent = out.with_suffix(".silent.mp4")
    params = "scale=0.5&shutter=1" + size_params(a) + (f"&shots={a.shots}" if a.shots else "")
    capture(project, ["--video", str(silent), "--format", "jpeg", "--crf", "23", "--maxrate", "4M", "--workers", str(a.workers),
                      "--status", str(project / "renders" / "draft.status.json"), *sound_args(project)], params)
    with_sound(project, S, silent, out)
    if is_film(project):
        check(project, out)
    print(f"[make] show the user: {out}")


def final_shutter(S, asked=None):
    """Motion-blur samples per frame of a final render: --shutter, else the scene's own "shutter", else 4."""
    return asked or S.get("shutter") or 4


def cmd_final(a):
    project = Path(a.project).resolve()
    S = load(project)
    shutter = final_shutter(S, a.shutter)
    if is_film(project):                              # a film knows its own size; --format asks for another frame
        params = f"scale=1{size_params(a)}"
    else:
        w, h = SIZES[a.format] if a.format else (S.get("width", 1920), S.get("height", 1080))
        params = f"w={w}&h={h}&shutter={shutter}"
    name = slug(S.get("title", project.name)) + (f"-{a.format.replace(':', 'x')}" if a.format else "") + ("-clean" if a.no_captions else "")
    out = project / f"{name}.mp4"
    silent = project / "renders" / f"{name}.silent.mp4"
    capture(project, ["--video", str(silent), "--crf", "17", "--maxrate", "12M", "--workers", str(a.workers),
                      "--status", str(project / "renders" / "final.status.json"), *sound_args(project)],
            params)
    with_sound(project, S, silent, out)
    check(project, out, [] if is_film(project) else ["--scene", str(project / "scene.json")])
    print(f"[make] final: {out}")


def cmd_serve(a):
    project = Path(a.project).resolve()
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(project))
    with http.server.ThreadingHTTPServer(("127.0.0.1", a.port), handler) as srv:
        where, params = page(project, "scale=0.5")
        print(f"[make] preview: http://127.0.0.1:{a.port}/{where}?{params}   (Ctrl+C to stop)")
        srv.serve_forever()


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("stills"); s.add_argument("project"); s.add_argument("--times"); s.add_argument("--every", type=float)
    s.add_argument("--shots"); s.add_argument("--format", choices=SIZES); s.set_defaults(func=cmd_stills)
    s.add_argument("--no-captions", action="store_true")
    d = sub.add_parser("draft"); d.add_argument("project"); d.add_argument("--shots"); d.add_argument("--workers", type=int, default=3)
    d.add_argument("--format", choices=SIZES); d.set_defaults(func=cmd_draft); d.add_argument("--no-captions", action="store_true")
    f = sub.add_parser("final"); f.add_argument("project"); f.add_argument("--format", choices=SIZES); f.add_argument("--shutter", type=int)
    f.add_argument("--workers", type=int, default=3); f.set_defaults(func=cmd_final); f.add_argument("--no-captions", action="store_true")
    v = sub.add_parser("serve"); v.add_argument("project"); v.add_argument("--port", type=int, default=8123); v.set_defaults(func=cmd_serve)
    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
