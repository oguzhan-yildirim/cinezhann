"""formats.py: a finished film's language (look, type, colours, instruments, rhythm) saved, and the next film started from it."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
FORMATS = KIT / "scripts" / "formats.py"
INIT = KIT / "scripts" / "init_project.py"

FILM = """export default { title: 'Perde', size: [320, 180], fps: 10, look: { backdrop: '#336699' },
  sets: { s: { pieces: {} } },
  shots: [{ id: 'slap', set: 's', from: 0, to: 1.5, size: 'medium', move: 'shake' },
          { id: 'chase', set: 's', from: 1.5, to: 4, size: 'wide', move: 'pan, then hold' }],
  sound(S) { S.tone({ at: 0, dur: 4, f: 220, gain: -20 }); } };"""

STYLE = {"id": "karagoz", "name": "Karagöz", "look": {"backdrop": "#f2e2b8", "grain": 0.03}, "fonts": [],
         "type": {"font": "serif", "weight": 700, "color": "#2a1a10"}, "colors": {"ground": "#f2e2b8"}, "palette": [],
         "sound": {"bpm": 96, "meter": "9/8", "room": 0.7}, "camera": "locked off", "motion": "on twos", "avoid": []}


class Formats(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.env = {**os.environ, "HOME": str(self.tmp / "home")}
        self.src = self.tmp / "perde"
        subprocess.run([sys.executable, str(INIT), str(self.src), "--film"], check=True, capture_output=True, env=self.env)
        (self.src / "film.js").write_text(FILM)
        (self.src / "style.json").write_text(json.dumps(STYLE, ensure_ascii=False))
        (self.src / "fonts" / "Rozha-400.woff2").write_bytes(b"font")
        (self.src / "fonts" / "OFL.txt").write_text("SIL Open Font License")
        samples = self.src / "audio" / "samples"
        (samples / "frame-drum").mkdir(parents=True)
        (samples / "frame-drum" / "hit.flac").write_bytes(b"flac")
        (samples / "index.json").write_text(json.dumps({"frame-drum": {"pitched": False, "takes": [
            {"src": "audio/samples/frame-drum/hit.flac", "vel": 1}]}}))
        (samples / "LICENSES.csv").write_text("file,instrument,licence\naudio/samples/frame-drum/hit.flac,frame-drum,CC0 1.0\n")

    def run_(self, *args, script=FORMATS):
        return subprocess.run([sys.executable, str(script), *map(str, args)], capture_output=True, text=True, env=self.env)

    def save(self, *more):
        return self.run_("save", "Gölge oyunu", "--project", self.src, "--hook", "a slap on the first frame",
                         "--ending", "the curtain drops on a joke", *more)

    def test_save_keeps_the_language_and_the_rhythm(self):
        r = self.save()
        self.assertEqual(r.returncode, 0, r.stderr)
        home = self.tmp / "home" / ".cinezhann" / "formats" / "golge-oyunu"
        f = json.loads((home / "format.json").read_text())
        self.assertEqual(f["name"], "Gölge oyunu")
        self.assertEqual([(b["size"], b["move"], b["secs"]) for b in f["rhythm"]], [("medium", "shake", 1.5), ("wide", "pan, then hold", 2.5)])
        self.assertEqual((f["frame"], f["fps"], f["length"]), ([320, 180], 10, 4))
        self.assertEqual(f["instruments"], ["frame-drum"])
        self.assertEqual(f["style"]["id"], "karagoz")
        self.assertEqual((f["hook"], f["ending"]), ("a slap on the first frame", "the curtain drops on a joke"))
        md = (home / "FORMAT.md").read_text()
        for word in ("Karagöz", "a slap on the first frame", "medium, shake", "frame-drum", "new"):
            self.assertIn(word, md)
        self.assertTrue((home / "reference" / "film.js").is_file(), "the source film, to look up how something was done")
        self.assertTrue((home / "fonts" / "OFL.txt").is_file())
        self.assertTrue((home / "audio" / "samples" / "frame-drum" / "hit.flac").is_file())

    def test_a_saved_format_is_not_overwritten_unless_asked(self):
        self.assertEqual(self.save().returncode, 0)
        r = self.save()
        self.assertEqual(r.returncode, 1)
        self.assertIn("--force", r.stderr)
        self.assertEqual(self.save("--force").returncode, 0)

    def test_list_and_show(self):
        self.save()
        r = self.run_("list")
        self.assertIn("golge-oyunu", r.stdout)
        self.assertIn("Perde", r.stdout, "where it came from")
        r = self.run_("show", "golge")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("a slap on the first frame", r.stdout)
        r = self.run_("show", "nothing-like-it")
        self.assertEqual(r.returncode, 1)
        self.assertIn("golge-oyunu", r.stderr, "names the formats there are")

    def test_a_new_film_starts_in_the_saved_format(self):
        self.save()
        new = self.tmp / "berber"
        r = self.run_(new, "--film", "--like", "golge-oyunu", "--title", "Berber", script=INIT)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads((new / "style.json").read_text())["id"], "karagoz")
        self.assertTrue((new / "fonts" / "Rozha-400.woff2").is_file())
        self.assertEqual(json.loads((new / "audio" / "samples" / "index.json").read_text()).keys(), {"frame-drum"})
        self.assertIn("frame-drum", (new / "audio" / "samples" / "LICENSES.csv").read_text())
        self.assertTrue((new / "research" / "format-film.js").is_file())
        self.assertIn("a slap on the first frame", (new / "FORMAT.md").read_text())
        film = (new / "film.js").read_text()
        self.assertIn("import style from './style.json'", film)
        self.assertIn("size: [320, 180]", film, "the format's frame")
        self.assertIn("fps: 10", film)
        self.assertIn("medium, shake", film, "the rhythm to start from, in a comment")
        r = subprocess.run([sys.executable, str(KIT / "scripts" / "make.py"), "stills", str(new), "--times", "0.2"],
                           capture_output=True, text=True, env=self.env)
        self.assertEqual(r.returncode, 0, (r.stdout + r.stderr)[-2000:])


if __name__ == "__main__":
    unittest.main()
