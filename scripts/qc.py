#!/usr/bin/env python3
"""Checks a rendered video: size, length against the scene, black stretches and black frames, frozen stretches, loudness;
with the film's shots also the hook, motion and loudness shot by shot, and one-frame flashes.

  qc.py video.mp4 [--scene scene.json]                        exit 1 when something fails
  qc.py video.mp4 --shots hook:0-2.1,strait:2.1-6.3,...       a film: make.py passes the shots of film.js

FAIL: the first 2 s barely move (the hook rule), black frames, loudness off -14 LUFS, true peak over -1 dBTP.
WARNING (fix it, or keep it and say why in STATE.md): a shot where nothing moves, a shot more than 3 LU from the
median of the shots, a one-frame flash, a black frame alone between two pictures, a still stretch.
"""
import argparse
import json
import re
import subprocess
import sys
from os.path import expanduser
from pathlib import Path


def ff(args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args, "-f", "null", "-"], capture_output=True, encoding="utf-8", errors="replace").stderr


def look_at(video):
    """What ffprobe says about a file: its picture stream, its sound stream or None, its length and kbit/s."""
    if not video.is_file():
        sys.exit(f"[qc] there is no {video}")
    info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(video)],
                                     capture_output=True, encoding="utf-8", errors="replace").stdout or "{}")
    of = lambda kind: next((s for s in info.get("streams", []) if s["codec_type"] == kind), None)
    if not of("video"):
        sys.exit(f"[qc] {video} is no video (ffmpeg finds no picture in it)")
    return of("video"), of("audio"), float(info["format"]["duration"]), int(info["format"].get("bit_rate", 0)) // 1000


def still_stretches(video, longer, end):
    """[start, end] of every stretch where nothing moves; one that lasts to the last frame has no end of its own in ffmpeg's words."""
    err = ff(["-i", str(video), "-vf", f"freezedetect=n=0.0008:d={longer}"])
    out = []
    for what, at in re.findall(r"freeze_(start|end): ([\d.]+)", err):
        if what == "start":
            out.append([float(at), end])
        elif out:
            out[-1][1] = float(at)
    return out


def gray_frames(video, w=64, h=36):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(video), "-vf", f"scale={w}:{h},format=gray", "-f", "rawvideo", "-"],
                         capture_output=True).stdout
    n = w * h
    return [raw[i:i + n] for i in range(0, len(raw) - n + 1, n)]


def diff(a, b, floor=6):
    """How much changed between two small gray frames, ignoring changes under `floor` levels (film grain, codec noise)."""
    return sum(max(0, abs(x - y) - floor) for x, y in zip(a, b)) / len(a)


def lone_black(frames):
    """The frames without a picture between two that have one: what a render leaves when Chrome's graphics go away in it.
    A dip to black has such a frame too, but there the light goes out and comes back over several frames."""
    dark, light, last = [max(f) < 8 for f in frames], [sum(f) for f in frames], len(frames) - 1
    fades = lambda far, near: light[near] < 0.8 * light[min(max(far, 0), last)]
    return [i for i in range(1, last) if dark[i] and not dark[i - 1] and not dark[i + 1]
            and not fades(i - 2, i - 1) and not fades(i + 2, i + 1)]


def parse_shots(text):
    out = []
    for part in text.split(","):
        name, _, span = part.rpartition(":")
        a, b = span.split("-")
        out.append((name, float(a), float(b)))
    return out


def film_checks(video, frames, shots, fps, has_audio, fails, notes):
    d = [0.0] + [diff(frames[i - 1], frames[i]) for i in range(1, len(frames))]
    hook = d[1:max(2, round(2 * fps) + 1)]
    if hook and sum(hook) / len(hook) < 0.4:
        fails.append(f"hook: the first 2 s barely move (mean change {sum(hook) / len(hook):.2f}); open on an action from frame 1")
    for name, a, b in shots:
        i0, i1 = round(a * fps) + 1, round(b * fps)       # the frame after the cut to the last frame of the shot
        span = d[i0:i1]
        if len(span) >= 3 and sum(span) / len(span) < 0.25:
            notes.append(f'WARNING nothing moves in shot "{name}" ({a:.2f}-{b:.2f} s): a beat needs an actor doing something')
    for i in sorted(set(range(1, len(frames) - 1)) - set(lone_black(frames))):
        d1, d2 = d[i], d[i + 1]
        if d1 > 12 and d2 > 12 and diff(frames[i - 1], frames[i + 1]) < 0.3 * min(d1, d2):
            notes.append(f"WARNING one-frame flash at {i / fps:.2f} s (frame {i}): a frame unlike both its neighbours")
    if has_audio:
        levels = {}
        for name, a, b in shots:
            if b - a < 0.5:
                continue
            err = ff(["-ss", f"{a}", "-t", f"{b - a}", "-i", str(video), "-af", "ebur128", "-vn"])
            I = re.findall(r"I:\s+(-?[\d.]+) LUFS", err)
            if I and float(I[-1]) > -70:
                levels[name] = float(I[-1])
        if len(levels) >= 2:
            vals = sorted(levels.values())
            mid = vals[len(vals) // 2] if len(vals) % 2 else (vals[len(vals) // 2 - 1] + vals[len(vals) // 2]) / 2
            notes.append("shots " + ", ".join(f"{n} {v:.1f}" for n, v in levels.items()) + f" LUFS (median {mid:.1f})")
            for n, v in levels.items():
                if abs(v - mid) > 3:
                    notes.append(f'WARNING shot "{n}" is {abs(v - mid):.1f} LU {"below" if v < mid else "above"} the median of the shots: '
                                 "level it, or name it as an exception in STATE.md")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("video", type=expanduser)
    p.add_argument("--scene", type=expanduser)
    p.add_argument("--freeze", type=float, default=2.5, help="flag stretches with no motion longer than this (s)")
    p.add_argument("--shots", help="the film's shots, id:start-end,... (make.py passes them)")
    a = p.parse_args()
    v = Path(a.video)
    vs, aud, dur, kbits = look_at(v)
    fails, notes = [], []
    notes.append(f"{vs['width']}x{vs['height']} {vs['codec_name']} {vs['r_frame_rate']} fps, {dur:.2f} s, {kbits} kbit/s")
    if a.scene:
        S = json.loads(Path(a.scene).read_text(encoding="utf-8"))
        at = 0.0
        for i, s in enumerate(S.get("shots", [])):
            tr = s.get("transition", {}) if i else {}
            d = 0 if not i or tr.get("type", "crossfade") == "cut" else tr.get("dur", 0.6)
            at = max(0.0, at - d) + s["duration"]
        if abs(at - dur) > 0.15:
            fails.append(f"length {dur:.2f} s, scene says {at:.2f} s")
    err = ff(["-i", str(v), "-vf", "blackdetect=d=0.4:pic_th=0.97"])
    for m in re.finditer(r"black_start:([\d.]+) black_end:([\d.]+)", err):
        s0, s1 = float(m.group(1)), float(m.group(2))
        if s0 > 0.1 and s1 < dur - 0.1:
            fails.append(f"black frames {s0:.1f}-{s1:.1f} s")
    for s0, s1 in still_stretches(v, a.freeze, dur):
        notes.append(f"WARNING still picture {s0:.1f}-{s1:.1f} s (nothing moves; intended?)")
    frames, (num, den) = gray_frames(v), map(float, vs["r_frame_rate"].split("/"))
    for i in lone_black(frames):
        notes.append(f"WARNING one black frame at {i * den / num:.2f} s (frame {i}), alone between two pictures: render again (a "
                     "project with an older engine: init_project.py PROJECT --update-engine)")
    if a.shots:
        film_checks(v, frames, parse_shots(a.shots), num / den, aud is not None, fails, notes)
    if aud:
        err = ff(["-i", str(v), "-af", "ebur128=peak=true", "-vn"])
        I = re.findall(r"I:\s+(-?[\d.]+) LUFS", err)
        P = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", err)
        if I:
            notes.append(f"loudness {I[-1]} LUFS, true peak {P[-1] if P else '?'} dBTP")
            if abs(float(I[-1]) + 14) > 1.0:
                fails.append(f"loudness {I[-1]} LUFS (target -14)")
            if P and float(P[-1]) > -0.5:
                fails.append(f"true peak {P[-1]} dBTP (ceiling -1)")
    else:
        notes.append("no audio track")
    for n in notes:
        print(f"[qc] {n}")
    for f in fails:
        print(f"[qc] FAIL {f}")
    print("[qc] passed" if not fails else f"[qc] {len(fails)} problem(s)")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
