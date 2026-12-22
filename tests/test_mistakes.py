"""What the kit says about a mistake in a film: where it is, and what was meant. python3 -m unittest discover -s tests   (needs Chrome)"""
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
FILM = """export default {
  size: [320, 180], fps: 10,
  sets: { room: { pieces: {
    word: { text: 'A', at: [0, 0], h: 0.3 },
    leaf: { text: 'B', at: [0.2, 0], h: 0.1, copies: 3 },
  } } },
  shots: [
    { id: 'first', set: 'room', from: 0, to: 1 },
    { id: 'turn', set: 'room', from: 1, to: 2, act($, cam, t) {
      LINE
    } },
  ],
};
"""
LINE = FILM[:FILM.index("LINE")].count("\n") + 1


class Mistakes(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.proj = Path(tmp.name) / "p"
        shutil.copytree(KIT / "engine", self.proj / "engine")

    def says(self, line="", film=FILM, frames="0,15", ok=False):
        """The capture's words about a film whose shot "turn" does `line`, with their line breaks as spaces."""
        (self.proj / "film.js").write_text(film.replace("LINE", line), encoding="utf-8")
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(self.proj), "--page", "engine/film.html", "--params", "film=../film.js",
                            "--frames", frames, "--out", str(self.proj / "out"), "--workers", "2"], capture_output=True, encoding="utf-8")
        (self.assertEqual if ok else self.assertNotEqual)(r.returncode, 0, r.stderr[-2000:])
        self.assertNotIn("node:internal", r.stderr)
        self.assertNotIn("/engine/", r.stderr, "the kit's own lines say nothing to the person who wrote the film")
        self.assertNotIn("127.0.0.1", r.stderr)
        return r.stderr

    def test_a_syntax_error_comes_with_its_line(self):
        said = self.says("cam.k = (1;")
        self.assertIn(f"film.js:{LINE}", said)
        self.assertIn("cam.k = (1;", said)
        self.assertEqual(said.count("SyntaxError"), 1, said)

    def test_a_piece_that_is_not_there_is_named_with_the_ones_that_are(self):
        said = self.says("$.wrod.rot = 4;")
        for part in ('shot "turn"', "0.50 s", f"film.js:{LINE}", "word", "leaf"):
            self.assertIn(part, said)

    def test_an_error_in_a_shot_names_the_shot_and_the_line(self):
        said = self.says("cam.k = 1 + tt;")
        for part in ('shot "turn"', f"film.js:{LINE}", "tt is not defined"):
            self.assertIn(part, said)
        self.assertEqual(said.count("tt is not defined"), 1, said)

    def test_a_number_that_is_none_stops_the_render(self):
        self.assertRegex(self.says("cam.k = 1 / undefined;"), r'shot "turn".*cam\.k is NaN')
        self.assertRegex(self.says("$.leaf[1].x = undefined;"), r'shot "turn".*\$\.leaf\[1\]\.x is undefined')

    def test_a_field_nothing_reads_is_said_once_with_the_nearest_one(self):
        said = self.says("cam.zom = 2; $.word.rott = 5; $.word._mine = 1;", frames="0,12,15,18", ok=True)
        self.assertEqual(len(re.findall(r"cam\.zom\b", said)), 1, said)
        self.assertRegex(said, r"cam\.zom\b.*\bzoom\b")
        self.assertRegex(said, r"\$\.word\.rott\b.*\brot\b")
        self.assertNotIn("_mine", said, "a name that starts with _ is the film's own")

    def test_a_picture_that_is_missing_is_named_once_with_its_piece(self):
        said = self.says(film=FILM.replace("word: {", "gull: { src: 'art/gull.webp', at: [0, 0], h: 1 },\n    word: {"))
        self.assertRegex(said, r'piece "gull" of set "room".*art/gull\.webp')
        self.assertEqual(said.count("gull.webp"), 1, said)

    def test_a_file_the_film_imports_is_named_when_it_is_not_there_or_broken(self):
        film = "import a from './art/main/pieces.json' with { type: 'json' };\nimport b from './art/hero/pieces.json' with { type: 'json' };\n" + FILM
        said = self.says(film=film)
        self.assertRegex(said, r"film\.js: art/(main|hero)/pieces\.json, art/(main|hero)/pieces\.json are not there")
        self.assertEqual(said.count("pieces.json"), 2, said)
        for name, text in (("main", '{"pieces": {}}'), ("hero", '{\n  "pieces": {,}\n}')):
            (self.proj / "art" / name).mkdir(parents=True)
            (self.proj / "art" / name / "pieces.json").write_text(text, encoding="utf-8")
        said = self.says(film=film)
        self.assertRegex(said, r"art/hero/pieces\.json: .*JSON.*line 2")
        self.assertNotIn("film.js", said)

    def test_an_error_in_the_sound_names_its_line(self):
        (self.proj / "film.js").write_text(FILM.replace("LINE", "").replace("  shots: [", "  sound(S) {\n    S.tne({ at: 0 });\n  },\n  shots: ["), encoding="utf-8")
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(self.proj), "--page", "engine/film.html", "--params", "film=../film.js",
                            "--audio", str(self.proj / "a.wav")], capture_output=True, encoding="utf-8")
        self.assertNotEqual(r.returncode, 0)
        self.assertRegex(r.stderr.strip().split("\n")[-1], r"^\[capture\] film\.js:8: S\.tne is not a function$")


if __name__ == "__main__":
    unittest.main()
