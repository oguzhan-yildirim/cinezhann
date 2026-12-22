#!/usr/bin/env python3
"""Sound for a cinezhann video, from the "audio" block of scene.json. ffmpeg only.

  audio.py mix  PROJECT [--length 12.5] [--out audio/mix.wav]   music + voice + timed cues -> master (-14 LUFS)
  audio.py pad  OUT.wav --length 12 [--key A] [--mood warm|dark]  a quiet generated ambient bed (drafts, tests)
  audio.py master RAW.wav OUT.wav [--lufs -14] [--tp -1]    any mix -> -14 LUFS, true peak under -1 dBTP (a film's sound)

scene.json:
  "audio": {
    "music": "audio/track.mp3", "musicGain": 0, "musicStart": 0, "fadeIn": 1.0, "fadeOut": 2.0,
    "voice": "audio/voice.wav", "voiceStart": 0.5, "duck": true,
    "cues": [ { "t": 2.0, "file": "audio/whoosh.wav", "gain": -6 } ],
    "lufs": -14, "truePeak": -1
  }
Paths are relative to the project. Music longer than the video is cut with the fade-out; shorter is looped.
"""
import argparse
import json
import re
import subprocess
import sys
from os.path import expanduser
from pathlib import Path


def run(cmd, capture=False):
    r = subprocess.run(cmd, capture_output=True, encoding="utf-8", errors="replace")
    if r.returncode:
        sys.exit(f"[audio] ffmpeg failed:\n{r.stderr[-2000:]}")
    return r.stderr if capture else None


def scene_length(project):
    S = json.loads((project / "scene.json").read_text(encoding="utf-8"))
    at = 0.0
    for i, s in enumerate(S.get("shots", [])):
        tr = s.get("transition", {}) if i else {}
        d = 0 if tr.get("type", "crossfade") == "cut" or not i else tr.get("dur", 0.6)
        at = max(0.0, at - d) + s["duration"]
    return S, at


def measure_loudness(path):
    err = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "loudnorm=print_format=json", "-f", "null", "-"], capture=True)
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", err, re.S)
    return json.loads(m.group()) if m else None


def cmd_mix(a):
    project = Path(a.project).resolve()
    S, length = scene_length(project)
    if a.length:
        length = a.length
    A = S.get("audio") or {}
    inputs, filters, labels = [], [], []
    n = 0
    if A.get("music"):
        inputs += ["-stream_loop", "-1", "-i", str(project / A["music"])]
        fi, fo = A.get("fadeIn", 0.5), A.get("fadeOut", 2.0)
        filters.append(f"[{n}:a]atrim=start={A.get('musicStart', 0)},asetpts=PTS-STARTPTS,atrim=0:{length:.3f},"
                       f"volume={A.get('musicGain', 0)}dB,afade=t=in:d={fi},afade=t=out:st={max(0, length - fo):.3f}:d={fo},"
                       f"aformat=sample_rates=48000:channel_layouts=stereo[music]")
        n += 1
    if A.get("voice"):
        inputs += ["-i", str(project / A["voice"])]
        ms = int(A.get("voiceStart", 0) * 1000)
        filters.append(f"[{n}:a]adelay={ms}|{ms},volume={A.get('voiceGain', 0)}dB,aformat=sample_rates=48000:channel_layouts=stereo,asplit=2[voice][vkey]")
        n += 1
        if A.get("music") and A.get("duck", True):
            filters.append("[music][vkey]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[mduck]")
            labels.append("[mduck]")
        elif A.get("music"):
            labels.append("[music]")
            filters.append("[vkey]anullsink")
        else:
            filters.append("[vkey]anullsink")
        labels.append("[voice]")
    elif A.get("music"):
        labels.append("[music]")
    for c in A.get("cues", []):
        inputs += ["-i", str(project / c["file"])]
        ms = int(c["t"] * 1000)
        filters.append(f"[{n}:a]adelay={ms}|{ms},volume={c.get('gain', 0)}dB,aformat=sample_rates=48000:channel_layouts=stereo[c{n}]")
        labels.append(f"[c{n}]")
        n += 1
    if not labels:
        sys.exit("[audio] scene.json has no audio (music, voice or cues); the video stays silent")
    filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0:duration=longest,atrim=0:{length:.3f},apad=whole_dur={length:.3f}[mix]")
    out = Path(a.out) if a.out else project / "audio" / "mix.wav"
    out.parent.mkdir(parents=True, exist_ok=True)
    raw = out.with_name(out.stem + ".raw.wav")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *inputs, "-filter_complex", ";".join(filters), "-map", "[mix]",
         "-c:a", "pcm_f32le", "-ar", "48000", str(raw)])
    after = master(raw, out, A.get("lufs", -14), A.get("truePeak", -1))
    raw.unlink(missing_ok=True)
    print(f"[audio] master -> {out}  ({after['input_i'] if after else '?'} LUFS, peak {after['input_tp'] if after else '?'} dBTP, {length:.2f} s)")


def master(raw, out, target=-14.0, tp=-1.0):
    """Two-pass loudness: measure, limit the peaks if the gain would push them over the ceiling, then normalise
    linearly to the target. Returns the measurement of the result."""
    raw, out = Path(raw), Path(out)
    m = measure_loudness(raw)
    if m and m["input_i"] == "-inf":              # silence, or less than the 0.4 s a loudness is measured over
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-ar", "48000", "-c:a", "pcm_s24le", str(out)])
        return {**m, "mode": "nothing to level: silent, or shorter than 0.4 s"}
    src, lim = raw, out.with_name(out.stem + ".limited.wav")
    over = lambda m: float(m["input_tp"]) + target - float(m["input_i"]) - tp        # dB the peaks would end above the ceiling
    extra = 0.8                                   # the limiter holds sample peaks; true peaks sit a little higher
    for _ in range(5):                            # limit the peaks (from the raw mix each time) until one gain fits
        if not m or over(m) <= -0.1:
            break
        ceiling = 10 ** ((tp - extra - (target - float(m["input_i"]))) / 20)
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-af",
             f"alimiter=limit={min(1, max(0.0625, ceiling)):.5f}:attack=3:release=60:level=disabled", "-c:a", "pcm_f32le", str(lim)])
        src, m = lim, measure_loudness(lim)
        extra += 0.5
    lra = min(50, max(11, float(m["input_lra"]) + 1)) if m else 11              # a ceiling only: linear mode keeps the film's own dynamics
    ln = f"loudnorm=I={target}:TP={tp}:LRA={lra:.1f}"
    if m:
        ln += (f":measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
               f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(src), "-af", ln, "-ar", "48000", "-c:a", "pcm_s24le", str(out)])
    lim.unlink(missing_ok=True)
    after = measure_loudness(out)
    if after:                                     # linear when one gain was enough; dynamic means loudnorm had to ride the level
        linear = m and over(m) <= 0.05
        after["mode"] = "linear" if linear else "dynamic (the loudest peaks stand too far above the rest: lower them and master again)"
    return after


def cmd_master(a):
    after = master(a.raw, a.out, a.lufs, a.tp)
    print(f"[audio] master -> {a.out}  ({after['input_i']} LUFS, peak {after['input_tp']} dBTP, {after['mode']})")


MOODS = {"warm": [0, 4, 7, 11], "dark": [0, 3, 7, 10], "open": [0, 7, 14, 16]}
NOTES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def cmd_pad(a):
    root = 55 * 2 ** ((NOTES[a.key] - 9) / 12) * 2
    voices = []
    for i, st in enumerate(MOODS[a.mood]):
        f = root * 2 ** (st / 12)
        voices.append(f"0.18*sin(2*PI*{f:.3f}*t)*(0.6+0.4*sin(2*PI*{0.05 + i * 0.031:.3f}*t+{i}))")
        voices.append(f"0.06*sin(2*PI*{f * 2.003:.3f}*t)")
    expr = "+".join(voices)
    L = a.length
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", f"aevalsrc='{expr}|{expr}':s=48000:d={L}",
         "-af", f"lowpass=f=1800,aecho=0.8:0.7:180|370:0.3|0.2,afade=t=in:d=1.5,afade=t=out:st={max(0, L - 2.5)}:d=2.5,volume=-6dB",
         str(a.out)])
    print(f"[audio] pad -> {a.out}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("mix"); m.add_argument("project", type=expanduser); m.add_argument("--length", type=float); m.add_argument("--out", type=expanduser)
    m.set_defaults(func=cmd_mix)
    d = sub.add_parser("pad"); d.add_argument("out", type=expanduser); d.add_argument("--length", type=float, required=True)
    d.add_argument("--key", default="A", choices=NOTES); d.add_argument("--mood", default="warm", choices=MOODS)
    d.set_defaults(func=cmd_pad)
    s = sub.add_parser("master"); s.add_argument("raw", type=expanduser); s.add_argument("out", type=expanduser); s.add_argument("--lufs", type=float, default=-14)
    s.add_argument("--tp", type=float, default=-1); s.set_defaults(func=cmd_master)
    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
