"""The style library and the fonts it brings (no network: a local server stands in for Google Fonts)."""
import functools
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

from PIL import Image

KIT = Path(__file__).resolve().parent.parent
STYLES = KIT / "scripts" / "styles.py"
FONTS = KIT / "scripts" / "fonts.py"
FONT_FILE = KIT / "examples" / "simit" / "fonts" / "Fraunces-900.woff2"
ENGINE_LOOK = {"backdrop", "grain", "vignette", "paper", "steps", "grade", "shadow", "sheet"}

METADATA = """name: "Test Serif"
license: "OFL"
category: "SERIF"
fonts {
  name: "Test Serif"
  style: "normal"
  weight: 400
  filename: "TestSerif[wght].woff2"
}
fonts {
  name: "Test Serif"
  style: "italic"
  weight: 400
  filename: "TestSerif-Italic[wght].woff2"
}
subsets: "latin"
subsets: "latin-ext"
axes {
  tag: "wght"
  min_value: 300.0
  max_value: 900.0
}
"""


class FontServer:
    """Google Fonts' GitHub tree, served from a temp folder: ofl/testserif/ with its METADATA.pb, fonts and licence."""

    def __init__(self, metadata=METADATA, slug="testserif"):
        self.root = Path(tempfile.mkdtemp())
        d = self.root / "ofl" / slug
        d.mkdir(parents=True)
        (d / "METADATA.pb").write_text(metadata)
        for m in re.findall(r'filename: "([^"]+)"', metadata):
            shutil.copy(FONT_FILE, d / m)
        name = re.search(r'name: "([^"]+)"', metadata).group(1)
        (d / "OFL.txt").write_text(f"Copyright The {name} Authors\nSIL Open Font License 1.1 (test)\n")
        self.hits = []
        server = self

        class Handler(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                server.hits.append(self.path)
                return super().do_GET()

        self.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(self.root)))
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        shutil.rmtree(self.root, ignore_errors=True)


def run(script, *args, env=None):
    return subprocess.run([sys.executable, str(script), *args], capture_output=True, text=True, env=env)


def every_style():
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted((KIT / "styles").glob("*.json"))]


class Library(unittest.TestCase):
    def test_there_are_thirty_styles_or_more_each_under_its_own_name(self):
        styles = every_style()
        self.assertGreaterEqual(len(styles), 30)
        for p in sorted((KIT / "styles").glob("*.json")):
            self.assertEqual(json.loads(p.read_text(encoding="utf-8"))["id"], p.stem)

    def test_every_style_passes_its_own_check(self):
        r = run(STYLES, "check")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_look_is_one_the_engine_can_wear(self):
        for s in every_style():
            self.assertLessEqual(set(s["look"]), ENGINE_LOOK, s["id"])
            self.assertIn(s["look"].get("steps", 1), (1, 2, 3), s["id"])
            self.assertRegex(s["look"]["backdrop"], r"^#[0-9a-f]{6}$", s["id"])

    def test_the_check_names_what_a_broken_style_is_missing(self):
        with tempfile.TemporaryDirectory() as d:
            good = json.loads((KIT / "styles" / "cut-paper.json").read_text(encoding="utf-8"))
            bad = {k: v for k, v in good.items() if k != "medium"}
            bad["id"] = "broken"
            bad["look"] = {**good["look"], "glow": 1}
            bad["type"] = {**good["type"], "color": "#22282f"}           # nearly the ground of cut-paper
            (Path(d) / "broken.json").write_text(json.dumps(bad))
            r = run(STYLES, "check", env={**os.environ, "CINEZHANN_STYLES": d})
            self.assertEqual(r.returncode, 1)
            self.assertIn('broken: no "medium"', r.stdout)
            self.assertIn('broken: look "glow" is not something the engine reads', r.stdout)
            self.assertRegex(r.stdout, r"broken: type #22282f cannot be read on the backdrop #\w{6} \(contrast 1\.\d, 3 or more is needed\)")

    def test_a_style_is_found_by_a_turkish_name_typed_without_its_letters(self):
        r = run(STYLES, "list", "--q", "golge oyunu")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue(r.stdout.splitlines()[0].startswith("karagoz"), r.stdout)

    def test_show_gives_the_whole_recipe(self):
        r = run(STYLES, "show", "cini")
        self.assertEqual(r.returncode, 0, r.stderr)
        for part in ("palette", "type", "camera", "motion", "sound", "avoid"):
            self.assertIn(part, r.stdout.lower())


class Prompts(unittest.TestCase):
    def test_the_prompts_carry_the_place_the_character_and_the_rules_that_work(self):
        r = run(STYLES, "prompts", "linocut", "--place", "a fishing harbour at dawn", "--character", "an old fisherman with a grey cap",
                "--poses", "standing,hauling a net,pointing at the sea", "--props", "a fish,a coil of rope")
        self.assertEqual(r.returncode, 0, r.stderr)
        out = r.stdout
        self.assertNotRegex(out, r"\{\w+\}", "every slot is filled")
        self.assertIn("a fishing harbour at dawn", out)
        self.assertIn("an old fisherman with a grey cap", out)
        self.assertIn("hauling a net", out)
        self.assertIn("a coil of rope", out)
        self.assertIn("real alpha channel", out, "pose and prop sheets ask for true transparency")
        self.assertIn("not touching", out, "or pieces.py cannot split them")
        self.assertIn("Decompose the layers", out)
        self.assertIn("exactly the same", out, "the second sheet keeps the character")
        self.assertNotIn("an old fisherman with a grey cap in a fishing harbour", out,
                         "the key frame names the place and the character in sentences of their own (a long description runs into the next)")
        self.assertIn("The place: a fishing harbour at dawn.", out)
        for hexcode in re.findall(r"#[0-9a-f]{6}", json.dumps(json.loads((KIT / "styles" / "linocut.json").read_text())["palette"])):
            self.assertIn(hexcode, out)

    def test_an_unknown_style_names_the_close_ones(self):
        r = run(STYLES, "prompts", "lino", "--place", "x", "--character", "y")
        self.assertEqual(r.returncode, 1)
        self.assertIn("linocut", r.stderr)


class Fonts(unittest.TestCase):
    def setUp(self):
        self.srv = FontServer()
        self.addCleanup(self.srv.close)
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.env = {**os.environ, "HOME": str(self.tmp), "CINEZHANN_FONTS_URL": self.srv.url}

    def test_a_family_arrives_with_its_licence_and_the_lines_for_film_js(self):
        r = run(FONTS, "get", "Test Serif", "--out", str(self.tmp / "fonts"), env=self.env)
        self.assertEqual(r.returncode, 0, r.stderr)
        got = json.loads((self.tmp / "fonts" / "fonts.json").read_text())
        self.assertEqual(sorted(f["style"] for f in got["fonts"]), ["italic", "normal"])
        self.assertEqual({f["weight"] for f in got["fonts"]}, {"300 900"}, "a variable font covers its whole weight axis")
        self.assertEqual(got["licence"], "OFL")
        for f in got["fonts"]:
            self.assertTrue((self.tmp / f["src"]).is_file(), "src is relative to the project, and the out folder is its fonts/")
        self.assertTrue((self.tmp / "fonts" / "OFL.txt").is_file())
        self.assertIn("{ family: 'Test Serif'", r.stdout)

    def test_a_second_get_comes_from_the_cache(self):
        run(FONTS, "get", "Test Serif", "--out", str(self.tmp / "a"), env=self.env)
        n = len(self.srv.hits)
        r = run(FONTS, "get", "Test Serif", "--out", str(self.tmp / "b"), env=self.env)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(len(self.srv.hits), n)
        self.assertTrue((self.tmp / "b" / "fonts.json").is_file())

    def test_a_family_without_turkish_letters_says_so(self):
        srv = FontServer(METADATA.replace('subsets: "latin-ext"\n', ""), slug="testserif")
        self.addCleanup(srv.close)
        r = run(FONTS, "get", "Test Serif", "--out", str(self.tmp / "f"), env={**self.env, "CINEZHANN_FONTS_URL": srv.url,
                                                                               "HOME": str(self.tmp / "h2")})
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("no latin-ext", r.stdout)

    def test_a_second_family_joins_the_first_and_each_keeps_its_licence(self):
        srv = FontServer(METADATA.replace("Test Serif", "Test Sans").replace("TestSerif", "TestSans"), slug="testsans")
        self.addCleanup(srv.close)
        out = self.tmp / "fonts"
        for family, url in (("Test Serif", self.srv.url), ("Test Sans", srv.url), ("Test Serif", self.srv.url)):       # the first one once more
            r = run(FONTS, "get", family, "--out", str(out), env={**self.env, "CINEZHANN_FONTS_URL": url})
            self.assertEqual(r.returncode, 0, r.stderr)
        got = json.loads((out / "fonts.json").read_text())
        self.assertEqual(sorted((f["family"], f["style"]) for f in got["fonts"]),
                         [("Test Sans", "italic"), ("Test Sans", "normal"), ("Test Serif", "italic"), ("Test Serif", "normal")])
        self.assertEqual(sorted(re.search("The (.*) Authors", f.read_text()).group(1) for f in out.glob("OFL*.txt")), ["Test Sans", "Test Serif"],
                         "each family's licence names its own authors")

    def test_without_a_network_it_says_so_plainly(self):
        r = run(FONTS, "get", "Test Serif", "--out", str(self.tmp / "f"), env={**self.env, "CINEZHANN_FONTS_URL": "http://127.0.0.1:9"})
        self.assertEqual(r.returncode, 1)
        self.assertNotIn("Traceback", r.stderr)
        self.assertIn("cannot reach", r.stderr)
        self.assertFalse((self.tmp / "f").exists())

    def test_a_family_that_is_not_there_is_named(self):
        r = run(FONTS, "get", "No Such Family", "--out", str(self.tmp / "f"), env=self.env)
        self.assertEqual(r.returncode, 1)
        self.assertIn('"No Such Family"', r.stderr)


class Apply(unittest.TestCase):
    def setUp(self):
        self.srv = FontServer()
        self.addCleanup(self.srv.close)
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.styles = self.tmp / "styles"
        self.styles.mkdir()
        s = json.loads((KIT / "styles" / "risograph.json").read_text(encoding="utf-8"))
        s["type"]["family"] = "Test Serif"                  # served by the local stand-in
        (self.styles / "risograph.json").write_text(json.dumps(s))
        self.style = s
        self.env = {**os.environ, "HOME": str(self.tmp / "home"), "CINEZHANN_FONTS_URL": self.srv.url, "CINEZHANN_STYLES": str(self.styles)}

    def test_a_film_started_in_a_style_wears_its_look_and_type(self):
        proj = self.tmp / "film"
        r = run(KIT / "scripts" / "init_project.py", str(proj), "--film", "--style", "risograph", "--place", "a corner shop at night",
                "--character", "a cat in a raincoat", env=self.env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        style = json.loads((proj / "style.json").read_text())
        self.assertEqual(style["look"], self.style["look"])
        self.assertEqual({f["family"] for f in style["fonts"]}, {"Test Serif"})
        prompts = (proj / "art" / "PROMPTS.md").read_text()
        self.assertIn("a cat in a raincoat", prompts)
        self.assertIn("import style from './style.json'", (proj / "film.js").read_text())
        p = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html",
                            "--params", "film=../film.js&scale=0.25", "--probe"], capture_output=True, text=True)
        self.assertEqual(p.returncode, 0, p.stderr[-2000:])
        self.assertNotIn("check:", p.stderr)
        out = proj / "f"
        p = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html",
                            "--params", "film=../film.js&scale=0.25", "--frames", "40", "--out", str(out)], capture_output=True, text=True)
        self.assertEqual(p.returncode, 0, p.stderr[-2000:])
        with Image.open(out / "f00040.png") as im:
            r_, g_, b_ = im.convert("RGB").getpixel((im.width // 2, im.height // 2))     # the middle of the place, before the hero gets there
        want = tuple(int(self.style["look"]["backdrop"][i:i + 2], 16) for i in (1, 3, 5))
        self.assertLess(max(abs(a - b) for a, b in zip((r_, g_, b_), want)), 40, "the frame is the style's ground")

    def test_a_film_with_a_place_and_a_character_plays_at_once(self):
        """Stand-ins in the style's colours act out a first scene, on the beat of the style, and the kit has nothing to say against it."""
        for size in ("16:9", "9:16"):
            with self.subTest(frame=size):
                proj = self.tmp / size.replace(":", "x")
                r = run(KIT / "scripts" / "init_project.py", str(proj), "--film", "--style", "risograph", "--place", "a corner shop at night",
                        "--character", "a cat in a raincoat", "--format", size, "--title", "The Night Shift", env=self.env)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                r = run(KIT / "scripts" / "make.py", "draft", str(proj), env=self.env)
                said = r.stdout + r.stderr
                self.assertEqual(r.returncode, 0, said[-3000:])
                self.assertIn("[qc] passed", said, said[-3000:])
                self.assertNotIn("WARNING", said)
                self.assertNotIn("check:", said)
                drawn = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html", "--params", "film=../film.js&scale=0.25", "--probe"],
                                       capture_output=True, encoding="utf-8")
                self.assertGreaterEqual(len(json.loads(drawn.stdout)["shots"]), 3)

    def test_board_shows_the_candidates_side_by_side(self):
        out = self.tmp / "board.jpg"
        r = run(STYLES, "board", "cut-paper", "linocut", "cini", "--out", str(out))
        self.assertEqual(r.returncode, 0, r.stderr)
        with Image.open(out) as im:
            self.assertGreater(im.width, im.height)
            colours = im.convert("RGB").resize((60, 20)).getcolors(4096)
            self.assertGreater(len(colours), 30, "palettes, names and words, not a blank sheet")


if __name__ == "__main__":
    unittest.main()
