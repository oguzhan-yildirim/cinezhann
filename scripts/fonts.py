#!/usr/bin/env python3
"""Open-licence fonts for a film, whole and with their licence, from the Google Fonts collection on GitHub.

  fonts.py get "Fraunces" --out PROJECT/fonts                  every style of the family (a variable font: one file a style)
  fonts.py get "Fraunces" --out PROJECT/fonts --styles normal   only the upright

The whole font comes, not a web subset, so Turkish letters (ğ ş ı İ) are there when the family has them; a family
without the latin-ext subset is named. Writes the files, the licence (OFL.txt, LICENSE.txt or UFL.txt) and
fonts.json ({"family", "licence", "fonts": [{family, src, weight, style}]}) for film.js, and prints the lines to
paste. A second family joins the first in fonts.json and brings its own licence file (OFL-lora.txt): each names its own
authors. Files are cached in ~/.cinezhann/fonts. Source: github.com/google/fonts (CINEZHANN_FONTS_URL to override).
"""
import argparse
import json
import os
import re
import shutil
import sys
import urllib.error
import urllib.request
from os.path import expanduser
from pathlib import Path

BASE = os.environ.get("CINEZHANN_FONTS_URL", "https://raw.githubusercontent.com/google/fonts/main").rstrip("/")
LICENCES = {"ofl": ("OFL", "OFL.txt"), "apache": ("Apache-2.0", "LICENSE.txt"), "ufl": ("UFL", "UFL.txt")}


def slug(family):
    return re.sub(r"[^a-z0-9]", "", family.lower())


def fetch(url):
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def metadata(text):
    """The parts of a METADATA.pb that a film needs: the files with their style and weight, the subsets, the wght axis."""
    fonts = [dict(style=m[0], weight=int(m[1]), filename=m[2])
             for m in re.findall(r'fonts \{[^}]*?style: "(\w+)"[^}]*?weight: (\d+)[^}]*?filename: "([^"]+)"', text, re.S)]
    subsets = re.findall(r'subsets: "([\w-]+)"', text)
    axis = re.search(r'axes \{\s*tag: "wght"\s*min_value: ([\d.]+)\s*max_value: ([\d.]+)', text)
    return fonts, subsets, (int(float(axis[1])), int(float(axis[2]))) if axis else None


def cached(family):
    """The family's folder in the cache, fetched once: its METADATA.pb, font files and licence."""
    home = Path.home() / ".cinezhann" / "fonts" / slug(family)
    if (home / "METADATA.pb").is_file():
        kind = next(k for k, (_, lic) in LICENCES.items() if (home / lic).is_file())
        return home, kind
    for kind, (_, lic) in LICENCES.items():
        meta = fetch(f"{BASE}/{kind}/{slug(family)}/METADATA.pb")
        if meta is None:
            continue
        fonts, _, _ = metadata(meta.decode("utf-8"))
        tmp = home.with_name(home.name + ".part")
        shutil.rmtree(tmp, ignore_errors=True)
        tmp.mkdir(parents=True)
        for f in fonts:
            data = fetch(f"{BASE}/{kind}/{slug(family)}/{urllib.request.quote(f['filename'])}")
            if data is None:
                sys.exit(f'[fonts] "{family}": {f["filename"]} is listed but missing')
            (tmp / f["filename"]).write_bytes(data)
        licence = fetch(f"{BASE}/{kind}/{slug(family)}/{lic}")
        if licence is not None:
            (tmp / lic).write_bytes(licence)
        (tmp / "METADATA.pb").write_bytes(meta)
        shutil.rmtree(home, ignore_errors=True)
        tmp.rename(home)
        return home, kind
    return None, None


def add_licence(src, family, out):
    """The family's licence beside its fonts, under its own name when another family's is there already."""
    dst = out / src.name
    if dst.is_file() and dst.read_bytes() != src.read_bytes():
        dst = out / f"{src.stem}-{slug(family)}{src.suffix}"
    shutil.copy(src, dst)


def add_to_list(listed, family, licence, entries):
    """fonts.json with this family in it, and the ones it had."""
    had = json.loads(listed.read_text(encoding="utf-8")) if listed.is_file() else {"family": "", "licence": "", "fonts": []}
    all_of = lambda key, new: ", ".join(dict.fromkeys([x for x in had[key].split(", ") if x] + [new]))
    listed.write_text(json.dumps({"family": all_of("family", family), "licence": all_of("licence", licence),
                                  "fonts": [f for f in had["fonts"] if f["family"] != family] + entries}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def get(family, out, styles=None):
    home, kind = cached(family)
    if home is None:
        sys.exit(f'[fonts] "{family}" is not in the Google Fonts collection (check the spelling at fonts.google.com)')
    fonts, subsets, axis = metadata((home / "METADATA.pb").read_text(encoding="utf-8"))
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    licence, lic = LICENCES[kind]
    if (home / lic).is_file():
        add_licence(home / lic, family, out)
    entries, seen = [], set()
    for f in fonts:
        if styles and f["style"] not in styles:
            continue
        variable = axis and "wght" in f["filename"]
        if variable and (f["filename"]) in seen:
            continue
        seen.add(f["filename"])
        shutil.copy(home / f["filename"], out / f["filename"])
        entries.append({"family": family, "src": f"fonts/{f['filename']}", "weight": f"{axis[0]} {axis[1]}" if variable else f["weight"],
                        "style": f["style"]})
    add_to_list(out / "fonts.json", family, licence, entries)
    print(f"[fonts] {family} ({licence}): {len(entries)} file(s) in {out}")
    if "latin-ext" not in subsets:
        print(f"[fonts] WARNING {family} has no latin-ext: Turkish letters (ğ ş ı İ) will fall back to another font")
    print("  fonts: [")
    for e in entries:
        style = "" if e["style"] == "normal" else f", style: '{e['style']}'"
        weight = f"'{e['weight']}'" if isinstance(e["weight"], str) else e["weight"]
        print(f"    {{ family: '{family}', src: '{e['src']}', weight: {weight}{style} }},")
    print("  ],")
    return {"family": family, "licence": licence, "fonts": entries}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("get", help="fetch a family into a film's fonts folder")
    g.add_argument("family")
    g.add_argument("--out", type=expanduser, required=True)
    g.add_argument("--styles", help="normal,italic (default: all)")
    a = p.parse_args()
    try:
        get(a.family, a.out, set(a.styles.split(",")) if a.styles else None)
    except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
        why = f"HTTP {e.code}" if isinstance(e, urllib.error.HTTPError) else getattr(e, "reason", e)
        sys.exit(f"[fonts] cannot reach the Google Fonts collection on GitHub ({why}). Nothing was changed; try again online, or put "
                 "a font file and its licence into the film's fonts/ yourself.")


if __name__ == "__main__":
    main()
