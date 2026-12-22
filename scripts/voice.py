#!/usr/bin/env python3
"""Narration for a film: lines become takes through a text-to-speech service, the takes get the film's own
treatment, and the lines become subtitles. Python 3 standard library + ffmpeg.

  voice.py say --lines audio/lines.json --out audio/vo [--engine gemini|elevenlabs] [--voice Kore] [--style "..."]
               [--model M] [--only VO1,VO3] [--force] [--dry-run]
  voice.py audition --voices Kore,Puck,Charon --text "one line of the script" --out audio/audition [--style "..."]
  voice.py treat audio/vo/*.wav --medium close --space room --out audio/vo-t
  voice.py list                                    the media and spaces, with when each fits
  voice.py srt --lines audio/lines.json --vo audio/vo-t --out film.srt
  voice.py captions --lines audio/lines.json --vo audio/vo-t --out audio/captions.json   the same cues, for film.js

lines.json: {"lines": [{"id": "VO1", "at": 2.1, "text": "the words", "style": "how they are said"}, ...]}
  `at` is the film second the line starts; film.js plays it with S.voice({ src: 'audio/vo-t/VO1.wav', at }) and the
  music marked `duck: true` steps back under it. A line's own "style" wins over --style.

Engines
  gemini      GEMINI_API_KEY. Model gemini-3.1-flash-tts-preview by default (--model for another). 30 named voices
              (Kore firm, Puck upbeat, Charon informative, Sulafat warm, Achernar soft, Gacrux mature, ...); the
              delivery is plain words (--style "warm and curious, unhurried"). The language follows the text.
  elevenlabs  ELEVENLABS_API_KEY. --voice <voice_id> from the user's voice library; model eleven_v3 (audio tags such
              as [whispers], [excited] are made from the style) or eleven_multilingual_v2.

Keys come from the environment or from ~/.cinezhann/keys.env (KEY=value lines), are sent only to the service and
are never printed or logged. Every take is kept by its request: the same line, voice and delivery are never asked
for twice (--force asks again). The voice is the user's choice, by ear: audition first, then say.
"""
import argparse
import base64
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from os.path import expanduser
from pathlib import Path

from nb3 import KEYS, filed_key

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
GEMINI_MODEL = "gemini-3.1-flash-tts-preview"
ELEVEN_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128"
ELEVEN_MODEL = "eleven_v3"


# ------------------------------------------------------------------ keys and requests
def key(name):
    return os.environ.get(name) or filed_key(name) or sys.exit(
        f"[voice] no {name}. Put it in the environment, or in {KEYS} as a line {name}=... "
        f"(make the folder, save the file, never paste the key into a chat). --dry-run shows the request without one.")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """A request that carries a key is never followed to another address."""
    def redirect_request(self, *a, **k):
        return None


def post(url, body, headers, secret, tries=4):
    data = json.dumps(body, ensure_ascii=False).encode()
    for attempt in range(tries):
        req = urllib.request.Request(url, data=data, headers={**headers, "Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.build_opener(NoRedirect).open(req, timeout=180) as r:
                return r.read(), r.headers.get("Content-Type", "")
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:600].replace(secret, "<key>")
            if (e.code >= 500 or e.code == 429) and attempt < tries - 1:     # TTS sometimes answers text instead of audio
                wait = 2 ** attempt
                m = re.search(r'"retryDelay":\s*"(\d+)', detail)
                time.sleep(min(60, int(m[1]) + 1) if m and e.code == 429 else wait)
                continue
            raise RuntimeError(f"HTTP {e.code}: {detail}") from None
        except urllib.error.URLError as e:
            raise RuntimeError(f"cannot reach {url.split('?')[0]}: {e.reason}") from None


# ------------------------------------------------------------------ engines
def gemini_body(text, style, voice, model):
    words = text if not style else (f"Read the transcript below aloud. Delivery: {style}. "
                                    f"Say only the transcript, never these notes.\n\nTRANSCRIPT:\n{text}")
    return {"model": model or GEMINI_MODEL, "input": words, "response_format": {"type": "audio"},
            "generation_config": {"speech_config": [{"voice": voice or "Kore"}]}}


def gemini_audio(raw):
    """The last audio block of an Interactions answer: (bytes, mime type)."""
    found = []

    def walk(x):
        if isinstance(x, dict):
            if x.get("type") == "audio" and x.get("data"):
                found.append(x)
            for v in x.values():
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    walk(json.loads(raw))
    if not found:
        raise RuntimeError("the answer holds no audio (the model sometimes answers text: try again)")
    block = found[-1]
    return base64.b64decode(block["data"]), block.get("mime_type") or block.get("mimeType") or ""


TAGS = {"whisper": "whispers", "fısıl": "whispers", "excit": "excited", "heyecan": "excited", "curious": "curious",
        "merak": "curious", "sad": "sad", "üzgün": "sad", "calm": "calm", "sakin": "calm", "warm": "warmly",
        "sıcak": "warmly", "sarcas": "sarcastic", "deadpan": "deadpan", "laugh": "laughs", "shout": "shouting",
        "playful": "playfully", "tired": "tired", "mysteri": "mysteriously", "gizem": "mysteriously"}


def eleven_body(text, style, model):
    model = model or ELEVEN_MODEL
    if style and model.startswith("eleven_v") and model[len("eleven_v"):].isdigit():
        tags = sorted({t for k, t in TAGS.items() if k in style.lower()})[:2]
        text = "".join(f"[{t}] " for t in tags) + text
    return {"text": text, "model_id": model, "voice_settings": {"stability": 0.5, "similarity_boost": 0.75, "style": 0.0, "speed": 1.0}}


def request(engine, text, style, voice, model):
    """(url, body, headers-without-key, key name) of one line."""
    if engine == "gemini":
        return (os.environ.get("CINEZHANN_GEMINI_URL", GEMINI_URL), gemini_body(text, style, voice, model),
                {"Api-Revision": "2026-05-20"}, "GEMINI_API_KEY", "x-goog-api-key")
    if not voice:
        sys.exit("[voice] elevenlabs needs --voice <voice_id> from the user's voice library")
    return (os.environ.get("CINEZHANN_ELEVEN_URL", ELEVEN_URL).replace("{voice}", voice), eleven_body(text, style, model),
            {"Accept": "audio/mpeg"}, "ELEVENLABS_API_KEY", "xi-api-key")


def to_wav(data, mime, dst):
    """Any answer (raw 16-bit PCM, WAV, MP3, OGG) as a 48 kHz mono 24-bit WAV; returns its length in seconds."""
    pcm = re.search(r"L16|pcm", mime, re.I) and not data[:4] in (b"RIFF", b"ID3\x03", b"OggS")
    rate = re.search(r"rate=(\d+)", mime)
    src = ["-f", "s16le", "-ar", rate[1] if rate else "24000", "-ac", "1"] if pcm else []
    p = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *src, "-i", "pipe:0", "-ac", "1", "-ar", "48000",
                        "-c:a", "pcm_s24le", str(dst)], input=data, stderr=subprocess.PIPE)
    if p.returncode:
        raise RuntimeError("ffmpeg could not read the audio: " + p.stderr.decode()[-300:])
    return seconds(dst)


def seconds(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                       capture_output=True, encoding="utf-8", errors="replace")
    return float(r.stdout.strip() or 0)


def take(engine, text, style, voice, model, dst, cache, force=False):
    """One line spoken into dst, from the cache when the same request was made before. Returns (seconds, hash, new)."""
    url, body, headers, key_name, key_header = request(engine, text, style, voice, model)
    h = hashlib.sha256(json.dumps([engine, body], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
    kept = cache / f"{h}.wav"
    new = force or not kept.is_file()
    if new:
        secret = key(key_name)
        data, ctype = post(url, body, {**headers, key_header: secret}, secret)
        mime = ctype
        if "json" in ctype or data[:1] == b"{":
            data, mime = gemini_audio(data)
        cache.mkdir(parents=True, exist_ok=True)
        to_wav(data, mime, kept)
    shutil.copyfile(kept, dst)
    return seconds(dst), h, new


# ------------------------------------------------------------------ say, audition
def read_lines(path):
    j = json.loads(Path(path).read_text(encoding="utf-8"))
    lines = j["lines"] if isinstance(j, dict) else j
    ids = [L["id"] for L in lines]
    if len(set(ids)) != len(ids):
        sys.exit(f"[voice] {path}: every line needs its own id")
    return lines


# Phrases that make a narration sound machine-written (the same list the film page checks its words with).
GENERATED = [
    (r"\bdeğil,\s", '"X değil, Y"'), (r"\badeta\b", '"adeta"'), (r"fısıld", '"fısıldıyor"'), (r"\bpeki ya\b", '"peki ya"'),
    (r"\bnot just\b", '"not just"'), (r"\bit'?s not\b[^.]*\bit'?s\b", "\"it's not X, it's Y\""), (r"\bdelve", '"delve"'),
    (r"\btapestry\b", '"tapestry"'), (r"\btestament to\b", '"a testament to"'), (r"\bin a world where\b", '"in a world where"'),
]


def word_checks(lines):
    for L in lines:
        text = L["text"]
        for pattern, tell in GENERATED:
            if re.search(pattern, text, re.I):
                print(f"[voice] check: {L['id']} {tell} sounds generated; rewrite it, or keep it and say why")
        if re.search(r"[—–]|--|\s-\s", text):
            print(f"[voice] check: {L['id']} a dash; a voice cannot say one, write the pause as a comma or a full stop")


def timing_checks(lines, log, gap=0.15):
    placed = sorted((L for L in lines if "at" in L and L["id"] in log), key=lambda L: L["at"])
    for L, nxt in zip(placed, placed[1:]):
        end = L["at"] + log[L["id"]]["seconds"]
        if end > nxt["at"] - gap:
            print(f"[voice] check: {L['id']} runs to {end:.2f} s and {nxt['id']} starts at {nxt['at']:.2f} s: "
                  f"move {nxt['id']} later or shorten {L['id']}")


def cmd_say(a):
    lines = read_lines(a.lines)
    word_checks(lines)
    only = set(a.only.split(",")) if a.only else None
    out = Path(a.out)
    if a.dry_run:
        for L in lines:
            if only and L["id"] not in only:
                continue
            url, body, *_ = request(a.engine, L["text"], L.get("style") or a.style, a.voice, a.model)
            print(f"{L['id']}  POST {url.split('?')[0]}\n{json.dumps(body, ensure_ascii=False, indent=2)}")
        return
    out.mkdir(parents=True, exist_ok=True)
    log_path = out / "voice-log.json"
    log = json.loads(log_path.read_text(encoding="utf-8")) if log_path.is_file() else {}
    asked = 0
    for L in lines:
        if only and L["id"] not in only:
            continue
        style = L.get("style") or a.style
        try:
            secs, h, new = take(a.engine, L["text"], style, a.voice, a.model, out / f"{L['id']}.wav", out / ".takes", a.force)
        except RuntimeError as e:
            log_path.write_text(json.dumps(log, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            sys.exit(f"[voice] {L['id']}: {e}")
        asked += new
        log[L["id"]] = {"seconds": round(secs, 3), "engine": a.engine, "voice": a.voice or ("Kore" if a.engine == "gemini" else ""),
                        "model": a.model or (GEMINI_MODEL if a.engine == "gemini" else ELEVEN_MODEL), "style": style or "",
                        "text": L["text"], "take": h}
        print(f"[voice] {L['id']}  {secs:5.2f} s  {'new' if new else 'kept'}  {L['text'][:60]}")
    log_path.write_text(json.dumps(log, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    timing_checks(lines, log)
    print(f"[voice] {asked} asked, {len(log)} lines in {out}. Next: voice.py treat {out}/*.wav --medium ... --space ... --out ...")


def cmd_audition(a):
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for v in a.voices.split(","):
        v = v.strip()
        secs, _, new = take(a.engine, a.text, a.style, v, a.model, out / f"{v}.wav", out / ".takes", a.force)
        print(f"[voice] {v:14s} {secs:5.2f} s  {out / (v + '.wav')}")
    print("[voice] let the user listen and pick by ear; never pick a voice for them")


# ------------------------------------------------------------------ treatment
MEDIA = {
    "clean": ("highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120",
              "a plain, present narrator; documentary, explainer"),
    "close": ("highpass=f=80,equalizer=f=180:t=q:w=1:g=2.5,equalizer=f=3500:t=q:w=1.2:g=2,"
              "acompressor=threshold=-22dB:ratio=3.5:attack=5:release=100",
              "intimate, said into your ear; a story told to one person"),
    "radio": ("highpass=f=320,highpass=f=320,lowpass=f=3400,lowpass=f=3400,equalizer=f=1800:t=q:w=1:g=4,"
              "asoftclip=type=tanh,acompressor=threshold=-24dB:ratio=6:attack=3:release=80",
              "a broadcast, an announcement, the past heard through a set"),
    "phone": ("highpass=f=420,highpass=f=420,lowpass=f=3000,lowpass=f=3000,acrusher=bits=10:mode=log:aa=1,"
              "acompressor=threshold=-24dB:ratio=6",
              "a call, a message, someone far away"),
    "tape": ("highpass=f=60,lowpass=f=8500,vibrato=f=0.7:d=0.04,asoftclip=type=sin,"
             "acompressor=threshold=-20dB:ratio=3",
             "a memory, an old recording, a found diary"),
    "megaphone": ("highpass=f=550,highpass=f=550,lowpass=f=2800,lowpass=f=2800,equalizer=f=1500:t=q:w=0.8:g=6,"
                  "asoftclip=type=hard,acompressor=threshold=-26dB:ratio=8",
                  "a crowd, a street, an order shouted on a ferry"),
}
SPACES = {
    "dry": (0.0, 0.0, "a narrator outside the world of the film"),
    "room": (0.5, 0.22, "inside the film, in a room or a cabin"),
    "hall": (1.8, 0.35, "a big space: a mosque, a station, a dream"),
    "street": (0.9, 0.18, "outside, the open air of the film's place"),
}


def impulse(seconds, path, street=False):
    """A reverb's impulse: pink noise dying away, darker for the street."""
    decay = 6.9 / seconds
    f = f"volume='exp(-{decay:.3f}*t)':eval=frame" + (",lowpass=f=3500" if street else ",lowpass=f=6000")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"anoisesrc=c=pink:d={seconds}:r=48000:seed=11",
                    "-af", f, "-ac", "1", str(path)], check=True)


def treat(src, dst, medium, space, lufs=-20.0):
    chain, _ = MEDIA[medium]
    tail, wet, _ = SPACES[space]
    with tempfile.TemporaryDirectory() as tmp:
        mid = Path(tmp) / "mid.wav"
        if tail:
            ir = Path(tmp) / "ir.wav"
            impulse(tail, ir, space == "street")
            graph = (f"[0:a]{chain},apad=pad_dur={tail},asplit[d][w];[w][1:a]afir=gtype=peak[r];"
                     f"[d][r]amix=inputs=2:weights='1 {wet}':normalize=0[o]")
            cmd = ["-i", str(src), "-i", str(ir), "-filter_complex", graph, "-map", "[o]"]
        else:
            cmd = ["-i", str(src), "-af", chain]
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *cmd, "-ac", "1", "-ar", "48000", "-c:a", "pcm_f32le", str(mid)], check=True)
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(mid), "-af", "apad=whole_dur=0.5,ebur128", "-f", "null", "-"],       # measured over 0.4 s
                           capture_output=True, encoding="utf-8", errors="replace")
        now = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)[-1])
        gain = max(-30.0, min(30.0, lufs - now))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(mid), "-af", f"volume={gain:.2f}dB,alimiter=limit=0.84:level=false",
                        "-ac", "1", "-ar", "48000", "-c:a", "pcm_s24le", str(dst)], check=True)


def cmd_treat(a):
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    a.takes = [f for take in a.takes for f in sorted(glob.glob(take)) or [take]]
    for f in a.takes:
        dst = out / Path(f).name
        treat(f, dst, a.medium, a.space, a.lufs)
        print(f"[voice] {Path(f).name}: {a.medium}, {a.space} -> {dst}")
    if Path(a.takes[0]).parent.joinpath("voice-log.json").is_file():
        shutil.copyfile(Path(a.takes[0]).parent / "voice-log.json", out / "voice-log.json")
        log = json.loads((out / "voice-log.json").read_text(encoding="utf-8"))
        for f in a.takes:
            vid = Path(f).stem
            if vid in log:
                log[vid]["seconds_treated"] = round(seconds(out / Path(f).name), 3)
        (out / "voice-log.json").write_text(json.dumps(log, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def cmd_list(a):
    print("media (--medium): what the voice comes through")
    for k, (_, when) in MEDIA.items():
        print(f"  {k:10s} {when}")
    print("spaces (--space): where it is heard")
    for k, (_, _, when) in SPACES.items():
        print(f"  {k:10s} {when}")


# ------------------------------------------------------------------ subtitles
def cues(text, width=42, rows=2):
    """The text in subtitle cues: lines of at most `width` characters, at most `rows` lines a cue, breaking after
    punctuation when it can."""
    words, lines, cur = text.split(), [], ""
    for w in words:
        if cur and len(cur) + 1 + len(w) > width:
            lines.append(cur); cur = w
        else:
            cur = f"{cur} {w}".strip()
    if cur:
        lines.append(cur)
    out, i = [], 0
    while i < len(lines):
        take_two = i + 1 < len(lines) and not re.search(r"[.!?…]$", lines[i])
        out.append(lines[i:i + (rows if take_two else 1)])
        i += rows if take_two else 1
    return out


def stamp(t):
    ms = round(t * 1000)
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def subtitle_cues(lines, vo):
    """[(start, end, [text lines])] for every line, the line's length shared by its cues by their characters."""
    vo = Path(vo)
    log = json.loads((vo / "voice-log.json").read_text(encoding="utf-8")) if (vo / "voice-log.json").is_file() else {}
    out = []
    for L in sorted(lines, key=lambda L: L["at"]):
        info = log.get(L["id"], {})
        secs = info.get("seconds")
        if secs is None:
            f = vo / f"{L['id']}.wav"
            if not f.is_file():
                sys.exit(f"[voice] no take for {L['id']} in {vo} (run voice.py say first)")
            secs = seconds(f)
        parts = cues(L["text"])
        total = sum(len(" ".join(p)) for p in parts)
        t = float(L["at"])
        for p in parts:
            d = secs * len(" ".join(p)) / total
            out.append((t, t + d, p))
            t += d
    return out


def cmd_srt(a):
    lines = read_lines(a.lines)
    blocks = [f"{n}\n{stamp(s)} --> {stamp(e)}\n" + "\n".join(p) for n, (s, e, p) in enumerate(subtitle_cues(lines, a.vo), 1)]
    Path(a.out).write_text("\n\n".join(blocks) + "\n", encoding="utf-8")
    print(f"[voice] {len(blocks)} subtitles -> {a.out} (upload it next to the video; timing follows each take's length)")


def cmd_captions(a):
    cues = [{"start": round(s, 3), "end": round(e, 3), "lines": p} for s, e, p in subtitle_cues(read_lines(a.lines), a.vo)]
    Path(a.out).write_text(json.dumps({"cues": cues}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"[voice] {len(cues)} caption cues -> {a.out} (film.js: captions: {{ ...captions, h, fill, stroke, y }})")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)

    def engine(q):
        q.add_argument("--engine", choices=("gemini", "elevenlabs"), default="gemini")
        q.add_argument("--voice"); q.add_argument("--style"); q.add_argument("--model"); q.add_argument("--force", action="store_true")
    s = sub.add_parser("say"); s.add_argument("--lines", type=expanduser, required=True); s.add_argument("--out", type=expanduser, required=True)
    s.add_argument("--only"); s.add_argument("--dry-run", action="store_true"); engine(s); s.set_defaults(func=cmd_say)
    s = sub.add_parser("audition"); s.add_argument("--voices", required=True); s.add_argument("--text", required=True)
    s.add_argument("--out", type=expanduser, required=True); engine(s); s.set_defaults(func=cmd_audition)
    s = sub.add_parser("treat"); s.add_argument("takes", type=expanduser, nargs="+"); s.add_argument("--out", type=expanduser, required=True)
    s.add_argument("--medium", choices=MEDIA, default="close"); s.add_argument("--space", choices=SPACES, default="dry")
    s.add_argument("--lufs", type=float, default=-20.0); s.set_defaults(func=cmd_treat)
    s = sub.add_parser("list"); s.set_defaults(func=cmd_list)
    s = sub.add_parser("srt"); s.add_argument("--lines", type=expanduser, required=True); s.add_argument("--vo", type=expanduser, required=True)
    s.add_argument("--out", type=expanduser, required=True); s.set_defaults(func=cmd_srt)
    s = sub.add_parser("captions"); s.add_argument("--lines", type=expanduser, required=True); s.add_argument("--vo", type=expanduser, required=True)
    s.add_argument("--out", type=expanduser, required=True); s.set_defaults(func=cmd_captions)
    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
