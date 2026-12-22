#!/usr/bin/env python3
"""Recorded instruments for a film's score, all CC0, from the Versilian Community Sample Library (VCSL) pinned to one
commit. Nothing is downloaded until a film asks for an instrument; then only a spread of its takes (about a dozen notes
across its range, or two or three hits at each of three loudnesses), and of each only the seconds a score uses, become
small mono FLAC files in the film's audio/samples/, with audio/samples/index.json for S.instrument() and one
LICENSES.csv row a file. A second film takes them from ~/.cinezhann/cache/vcsl without asking the network again.

  python3 scripts/sounds.py list                       # every instrument, its family and its Turkish names
  python3 scripts/sounds.py list --style karagoz       # the instruments a style's sound asks for, best first
  python3 scripts/sounds.py list --q kanun             # find one by any name (kanun finds psaltery)
  python3 scripts/sounds.py get darbuka frame-drum strumstick --project PROJECT

In film.js:
  import samples from './audio/samples/index.json' with { type: 'json' };
  sound(S) { const def = S.instrument(samples['frame-drum']); def(beat(1), { vel: 1 }); ... }

The catalogue's folders come from the VCSL repository (github.com/sgossner/VCSL); cinecode's samples.py
(github.com/sarpstar/cinecode, MIT) catalogued most of them first.
"""
import argparse
import csv
import difflib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from os.path import expanduser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import styles  # noqa: E402

REPO = "sgossner/VCSL"
COMMIT = "c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e"
LICENCE = "CC0 1.0"
API = os.environ.get("CINEZHANN_VCSL_API") or "https://api.github.com"
RAW = os.environ.get("CINEZHANN_VCSL_RAW") or "https://raw.githubusercontent.com"
UA = {"User-Agent": "cinezhann-sounds/1.0"}
MAX_NOTES, LEVELS, TURNS = 12, 3, 3

M, I, C, A, E = ("Membranophones/Struck Membranophones/", "Idiophones/Struck Idiophones/", "Chordophones/",
                 "Aerophones/", "Electrophones/")
# name: (folder, file filter or "", seconds kept, family, other names: English and Turkish)
CATALOG = {
    "darbuka":        (M + "Darbuka", "", 1, "percussion", ["goblet drum", "dümbelek", "darbuka", "deblek"]),
    "frame-drum":     (M + "Frame Drum", "", 1.5, "percussion", ["frame drum", "def", "bendir", "daf"]),
    "tambourine":     (I + "Tambourine 1", "Hit", 1, "percussion", ["tambourine", "tef", "zilli tef"]),
    "finger-cymbals": (I + "Finger Cymbals", "", 2, "percussion", ["finger cymbals", "small cymbals", "cymbals", "zil",
                                                                     "parmak zili", "çalpara"]),
    "triangle":       (I + "Triangles", "Hit_", 3, "percussion", ["triangle", "üçgen", "zil sesi"]),
    "bongos":         (M + "Bongos", "", 1, "percussion", ["bongos", "bongo"]),
    "conga":          (M + "Conga", "^Conga", 1, "percussion", ["conga", "tumba"]),
    "cajon":          (I + "Cajon", "", 1, "percussion", ["cajon", "kahon", "box drum"]),
    "snare":          (M + "Snare Drum, Modern 1", "HitSN", 1.2, "percussion", ["snare", "trampet", "trampet davul"]),
    "bass-drum":      (M + "Bass Drum 1", "", 2, "percussion", ["bass drum", "davul", "kös", "big drum"]),
    "timpani-roll":   (M + "Timpani 1/Roll", "", 4, "percussion", ["timpani", "timpani roll", "nakkare", "roll"]),
    "tom-high":       (M + "Tom 1/Stick", "", 1.5, "percussion", ["high tom", "tom"]),
    "tom-low":        (M + "Tom 2/Stick", "", 1.5, "percussion", ["low tom", "floor tom"]),
    "claps":          (I + "Claps", "", 1, "percussion", ["claps", "hand claps", "alkış", "el çırpma"]),
    "shaker":         (I + "Shaker, Large", "Hit", 1, "percussion", ["shaker", "maraca", "marakas", "çıngırak"]),
    "claves":         (I + "Claves", "Hit", 1, "percussion", ["claves", "wood block", "tahta", "kaşık"]),
    "cowbell":        (I + "Cowbells", "Hit", 1, "percussion", ["cowbell", "çan", "inek çanı"]),
    "sleigh-bells":   (I + "Sleigh Bells", "", 1.5, "percussion", ["sleigh bells", "bells", "çıngırak", "halhal"]),
    "slit-drum":      (I + "Slit Drum", "", 1, "percussion", ["slit drum", "log drum", "tokmak"]),
    "anvil":          (I + "Anvil", "", 1.5, "percussion", ["anvil", "örs", "demirci", "metal hit"]),
    "gong":           (I + "Gong 1", "", 6, "percussion", ["gong", "tam tam"]),
    "ride":           (I + "Suspended Cymbal 1", "hit_stick", 2.5, "percussion", ["ride cymbal", "suspended cymbal", "büyük zil"]),
    "hihat":          (I + "Hi-Hat Cymbal", "HitC_", 1, "percussion", ["hi-hat", "hihat", "closed hat"]),
    "xylophone":      (I + "Xylophone/Medium Mallets", "", 2, "mallets", ["xylophone", "ksilofon", "tahta kemençe"]),
    "balafon":        (I + "Balafon/Soft Mallet", "", 2, "mallets", ["balafon", "marimba", "wooden keys"]),
    "vibes":          (I + "Vibraphone/Soft Mallets", "", 4, "mallets", ["vibraphone", "vibes", "vibrafon"]),
    "hand-chimes":    (I + "Hand Chimes", "", 4, "mallets", ["hand chimes", "chimes", "çan", "el çanı"]),
    "tubular-bells":  (I + "Tubular Bells 2", "", 4, "mallets", ["tubular bells", "church bells", "kilise çanı", "çanlar"]),
    "psaltery":       (C + "Zithers/Psaltery, Bowed and Plucked/Pluck", "", 3, "plucked",
                       ["psaltery", "kanun", "qanun", "santur", "zither", "plucked zither"]),
    "zither":         (C + "Zithers/Dan Tranh/Normal", "", 3, "plucked", ["zither", "dan tranh", "koto", "çeng"]),
    "strumstick":     (C + "Composite Chordophones/Strumstick/Finger", "", 3, "plucked",
                       ["strumstick", "saz", "bağlama", "cura", "plucked lute", "lute", "ud", "oud"]),
    "folk-harp":      (C + "Composite Chordophones/Folk Harp", "", 4, "plucked", ["folk harp", "harp", "arp"]),
    "concert-harp":   (C + "Composite Chordophones/Concert Harp", "", 4, "plucked", ["concert harp", "harp", "arp"]),
    "mbira":          ("Idiophones/Plucked Idiophones/Mbira Mavembe (Gandanga), Zimbabwe, Low G", "", 3, "plucked",
                       ["mbira", "kalimba", "thumb piano"]),
    "upright":        (C + "Zithers/Upright Piano, Yamaha/Sustains", "", 4, "keys", ["piano", "upright piano", "piyano"]),
    "harpsichord":    (C + "Zithers/Harpsichord, French/Sustains", "", 4, "keys", ["harpsichord", "klavsen"]),
    "organ":          (A + "Edge-blown Aerophones/Pipe Organ/Quiet", "", 4, "keys", ["organ", "pipe organ", "org"]),
    "fm-piano":       (E + "TX81Z/FM Piano", "", 4, "keys", ["electric piano", "fm piano", "elektro piyano"]),
    "recorder":       (A + "Edge-blown Aerophones/Baroque Alto Recorder/SusVib", "", 4, "winds",
                       ["recorder", "whistle", "reed whistle", "ney", "kaval", "düdük", "blok flüt", "nareke"]),
    "ocarina":        (A + "Edge-blown Aerophones/Ocarina, Typical/Sustains/SusVib", "", 4, "winds", ["ocarina", "okarina"]),
    "harmonica":      (A + "Free Aerophones/Harmonica-Hohner-Special20-C/Sustains/Vib", "", 4, "winds",
                       ["harmonica", "mızıka", "armonika"]),
    "sax":            (A + "Reed Aerophones/Tenor Saxophone/Non-Vibrato", "", 4, "winds", ["saxophone", "sax", "saksafon"]),
}

NOTES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
NOTE_RX = re.compile(r"(?:^|[_\- ])([A-G])(#|b|s)?(-?\d)(?=[_\-. ]|$)")
LEVEL_RX = re.compile(r"(?:^|[_\- ])(?:v|vl|vel|dyn)(\d+)(?=[_\-. ]|$)", re.I)
DYNAMIC_RX = re.compile(r"(?:^|[_\- ])(ppp|pp|p|mp|mf|f|ff|fff)(?=[_\-. \d]|$)")
DYNAMICS = ["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff"]
TURN_RX = re.compile(r"(?:rr|RR)(\d+)")


def say(msg):
    print(f"[sounds] {msg}", flush=True)


def home():
    return Path(os.path.expanduser("~")) / ".cinezhann" / "cache" / "vcsl" / COMMIT[:12]


def fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def tree():
    """Every file the pinned commit holds (one API call, then cached for good: a commit never changes)."""
    path = home() / "tree.json"
    if not path.is_file():
        t = json.loads(fetch(f"{API}/repos/{REPO}/git/trees/{COMMIT}?recursive=1"))
        if t.get("truncated"):
            say("warning: GitHub cut the file list short; some instruments may look empty")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.with_suffix(".part").write_text(json.dumps([x["path"] for x in t.get("tree", []) if x.get("type") == "blob"]), encoding="utf-8")
        path.with_suffix(".part").replace(path)
    return json.loads(path.read_text(encoding="utf-8"))


def raw(rel):
    """One recording, cached by its path in the repository."""
    dst = home() / "raw" / rel
    if not dst.is_file() or not dst.stat().st_size:
        dst.parent.mkdir(parents=True, exist_ok=True)
        part = dst.with_name(dst.name + ".part")
        part.write_bytes(fetch(f"{RAW}/{REPO}/{COMMIT}/{urllib.parse.quote(rel)}"))
        part.replace(dst)
    return dst


def parse(rel):
    """(MIDI note or None, loudness level or None, turn) from a take's file name."""
    base = os.path.basename(rel)
    n = NOTE_RX.search(base)
    note = 12 * (int(n[3]) + 1) + NOTES[n[1]] + {"#": 1, "s": 1, "b": -1}.get(n[2] or "", 0) if n else None
    v, d = LEVEL_RX.search(base), DYNAMIC_RX.search(base)
    level = int(v[1]) if v else DYNAMICS.index(d[1]) if d else None
    t = TURN_RX.search(base)
    return note, level, int(t[1]) if t else 1


def spread(items, n):
    """n items evenly over a sorted list, the first and the last always among them."""
    if len(items) <= n:
        return list(items)
    return [items[round(i * (len(items) - 1) / (n - 1))] for i in range(n)]


def choose(files):
    """The takes a film gets. Pitched: one take a note (the middle loudness), up to MAX_NOTES spread over the whole range,
    so no note is re-pitched far. Unpitched: up to LEVELS loudnesses (soft, middle, hard) and TURNS takes of each, so a
    roll turns among recordings instead of repeating one. Returns (pitched, [(path, note, vel)])."""
    info = {p: parse(p) for p in files}
    with_note = [p for p in files if info[p][0] is not None]
    if len(with_note) >= 3 and len(with_note) * 2 >= len(files):
        by_note = {}
        for p in with_note:
            by_note.setdefault(info[p][0], []).append(p)
        takes = []
        for note in spread(sorted(by_note), MAX_NOTES):
            ps = by_note[note]
            levels = sorted({info[p][1] or 0 for p in ps})
            mid = levels[(len(levels) - 1) // 2]
            takes.append((min(ps, key=lambda p: (abs((info[p][1] or 0) - mid), info[p][2], p)), note, 1))
        return True, takes
    by_level = {}
    for p in files:
        by_level.setdefault(info[p][1] or 0, []).append(p)
    levels = spread(sorted(by_level), LEVELS)
    takes = []
    for i, level in enumerate(levels):
        vel = round((i + 1) / len(levels), 3)
        for p in sorted(by_level[level], key=lambda p: (info[p][2], p))[:TURNS]:
            takes.append((p, None, vel))
    return False, takes


def trim(src, dst, secs):
    """The first secs seconds, mono, 48 kHz FLAC, with a short fade so a cut take does not click."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    fade = min(0.05, secs / 4)
    part = dst.with_name(dst.stem + ".part.flac")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-t", f"{secs}", "-ac", "1", "-ar", "48000",
                    "-af", f"afade=t=out:st={secs - fade:.3f}:d={fade:.3f}", "-c:a", "flac", str(part)], check=True)
    part.replace(dst)


def unknown(name):
    words = {w: k for k, v in CATALOG.items() for w in [k, *v[4]]}
    near = [k for k in CATALOG if name in k] + [words[w] for w in difflib.get_close_matches(name, list(words), n=5, cutoff=0.6)]
    near = list(dict.fromkeys(near))
    return f"[sounds] no instrument '{name}'." + (f" Did you mean: {', '.join(near)}?" if near else " sounds.py list shows them all.")


def get(names, project):
    bad = [n for n in names if n not in CATALOG]
    if bad:
        for n in bad:
            print(unknown(n), file=sys.stderr)
        return 1
    out = Path(project) / "audio" / "samples"
    index_path = out / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.is_file() else {}
    files = tree()
    for name in names:
        folder, filt, secs, family, _ = CATALOG[name]
        found = [p for p in files if p.startswith(folder + "/") and p.lower().endswith(".wav")
                 and (not filt or re.search(filt, os.path.basename(p)))]
        if not found:
            print(f"[sounds] {name}: VCSL at {COMMIT[:7]} has no recordings under '{folder}'", file=sys.stderr)
            return 1
        pitched, chosen = choose(found)
        takes = []
        for rel, note, vel in chosen:
            stem = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(rel).stem.replace("#", "s"))   # a '#' would end the URL
            cached = home() / "flac" / name / f"{stem}-{secs:g}s.flac"
            if not cached.is_file():
                trim(raw(rel), cached, secs)
            dst = out / name / f"{stem}.flac"
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(cached, dst)
            take = {"src": dst.relative_to(project).as_posix(), "vel": vel, "from": rel}
            if pitched:
                take["note"] = note
            takes.append(take)
        index[name] = {"pitched": pitched, "family": family, "takes": takes}
        say(f"{name}: {len(takes)} takes" + (f", notes {takes[0]['note']} to {takes[-1]['note']}" if pitched else
                                             f", {len({t['vel'] for t in takes})} loudnesses"))
    out.mkdir(parents=True, exist_ok=True)
    index_path.write_text(json.dumps(index, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    with open(out / "LICENSES.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["file", "instrument", "licence", "source", "commit", "original"])
        for name, d in index.items():
            for t in d["takes"]:
                w.writerow([t["src"], name, LICENCE, f"https://github.com/{REPO}", COMMIT, t["from"]])
    say(f"index: {index_path}  (S.instrument(samples['{names[0]}']) in film.js)")
    return 0


def score(entry, text):
    """How many of an instrument's names a text uses, whole words only, accents ignored."""
    name, (_, _, _, _, words) = entry
    t = " " + re.sub(r"[^a-z0-9]+", " ", styles.plain(text)) + " "
    return sum(1 for w in {name.replace("-", " "), *words} if f" {re.sub(r'[^a-z0-9]+', ' ', styles.plain(w)).strip()} " in t)


def cmd_list(args):
    entries = list(CATALOG.items())
    if args.style or args.q:
        text = args.q or ""
        if args.style:
            s = styles.find(styles.load_all(), args.style)
            text = s.get("sound", {}).get("instruments", "")
            print(f"# {s['id']}: {text}")
        hits = sorted(((score(e, text), e) for e in entries), key=lambda x: -x[0])
        entries = [e for n, e in hits if n > 0]
        if not entries:
            print("nothing in the catalogue fits; sounds.py list shows them all", file=sys.stderr)
            return 1
    for name, (folder, _, secs, family, words) in entries:
        print(f"{name:15} {family:11} {', '.join(words)}")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("list", help="the instruments, or those a style or a word asks for")
    p.add_argument("--style")
    p.add_argument("--q", help="a name in English or Turkish")
    p = sub.add_parser("get", help="fetch instruments into a film")
    p.add_argument("names", nargs="+")
    p.add_argument("--project", type=expanduser, default=".")
    args = ap.parse_args(argv)
    if args.cmd == "list":
        return cmd_list(args)
    try:
        return get(args.names, Path(args.project).resolve())
    except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
        why = f"HTTP {e.code}" if isinstance(e, urllib.error.HTTPError) else getattr(e, "reason", e)
        print(f"[sounds] cannot reach GitHub for the VCSL recordings ({why}). Nothing was changed; the film keeps its "
              "synthesised voices (S.pluck, S.noise, S.tone). Try again online, or from another network.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
