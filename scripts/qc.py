#!/usr/bin/env python3
"""Checks a rendered video: size, length against the scene, black stretches, frozen stretches, loudness.

  qc.py video.mp4 [--scene scene.json]          exit 1 when something fails
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path


def ff(args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args, "-f", "null", "-"], capture_output=True, text=True).stderr


def main():
    p = argparse.ArgumentParser()
    p.add_argument("video")
    p.add_argument("--scene")
    p.add_argument("--freeze", type=float, default=2.5, help="flag stretches with no motion longer than this (s)")
    a = p.parse_args()
    v = Path(a.video)
    info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(v)],
                                     capture_output=True, text=True).stdout)
    vs = next(s for s in info["streams"] if s["codec_type"] == "video")
    aud = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
    dur = float(info["format"]["duration"])
    fails, notes = [], []
    notes.append(f"{vs['width']}x{vs['height']} {vs['codec_name']} {vs['r_frame_rate']} fps, {dur:.2f} s, {int(info['format']['bit_rate']) // 1000} kbit/s")
    if a.scene:
        S = json.loads(Path(a.scene).read_text())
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
    err = ff(["-i", str(v), "-vf", f"freezedetect=n=0.0008:d={a.freeze}"])
    for m in re.finditer(r"freeze_start: ([\d.]+).*?freeze_end: ([\d.]+)", err, re.S):
        notes.append(f"WARNING still picture {float(m.group(1)):.1f}-{float(m.group(2)):.1f} s (nothing moves; intended?)")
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
