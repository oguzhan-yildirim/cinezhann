"""sounds.py: CC0 recorded instruments for a film's score (no network: a local server stands in for GitHub)."""
import functools
import http.server
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.parse
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
SOUNDS = KIT / "scripts" / "sounds.py"
sys.path.insert(0, str(KIT / "scripts"))
import sounds  # noqa: E402

DARBUKA = "Membranophones/Struck Membranophones/Darbuka"
XYLO = "Idiophones/Struck Idiophones/Xylophone/Medium Mallets"


def tone(f, secs=3.0, amp=0.4):
    n = int(44100 * secs)
    data = b"".join(struct.pack("<h", int(32767 * amp * math.sin(2 * math.pi * f * i / 44100) * math.exp(-i / 44100))) for i in range(n))
    return b"RIFF" + struct.pack("<I", 36 + len(data)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, 44100, 88200, 2, 16) + \
        b"data" + struct.pack("<I", len(data)) + data


NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


class GitHub:
    """The VCSL repository at its pinned commit: the tree API and raw files, served from memory."""

    def __init__(self):
        self.files = {}
        for v in (1, 2, 3):
            for rr in (1, 2, 3):
                self.files[f"{DARBUKA}/Darbuka_Doum_v{v}_rr{rr}.wav"] = tone(100 + 20 * v + rr, 2.0)
        for midi in range(60, 97):                         # C4 to C7, two dynamics each
            for dyn in ("p", "f"):
                name = f"{NAMES[midi % 12]}{midi // 12 - 1}"
                self.files[f"{XYLO}/Xylo_{name}_{dyn}.wav"] = tone(440 * 2 ** ((midi - 69) / 12), 1.0)
        self.files["Idiophones/README.txt"] = b"not a sound"
        self.hits = []
        gh = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                gh.hits.append(self.path)
                path = urllib.parse.unquote(urllib.parse.urlparse(self.path).path)
                if path.startswith("/api/repos/sgossner/VCSL/git/trees/"):
                    body = json.dumps({"truncated": False, "tree": [{"path": p, "type": "blob"} for p in gh.files]}).encode()
                elif path.startswith(f"/raw/sgossner/VCSL/{sounds.COMMIT}/"):
                    body = gh.files.get(path.split(f"/raw/sgossner/VCSL/{sounds.COMMIT}/", 1)[1])
                else:
                    body = None
                if body is None:
                    self.send_response(404)
                    self.end_headers()
                    return
                self.send_response(200)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        self.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels:format=duration", "-of", "json",
                        str(path)], capture_output=True, text=True, check=True)
    j = json.loads(r.stdout)
    return j["streams"][0], float(j["format"]["duration"])


class Get(unittest.TestCase):
    def setUp(self):
        self.gh = GitHub()
        self.addCleanup(self.gh.close)
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.proj = self.tmp / "film"
        self.proj.mkdir()
        self.env = {**os.environ, "HOME": str(self.tmp / "home"), "CINEZHANN_VCSL_API": self.gh.url + "/api",
                    "CINEZHANN_VCSL_RAW": self.gh.url + "/raw"}

    def get(self, *names):
        return subprocess.run([sys.executable, str(SOUNDS), "get", *names, "--project", str(self.proj)], capture_output=True,
                              text=True, env=self.env)

    def test_a_pitched_instrument_arrives_as_a_spread_of_notes(self):
        r = self.get("xylophone")
        self.assertEqual(r.returncode, 0, r.stderr)
        index = json.loads((self.proj / "audio" / "samples" / "index.json").read_text())
        x = index["xylophone"]
        self.assertTrue(x["pitched"])
        notes = [t["note"] for t in x["takes"]]
        self.assertLessEqual(len(notes), 12)
        self.assertGreaterEqual(len(notes), 8)
        self.assertEqual(notes, sorted(set(notes)), "one take a note, low to high")
        self.assertEqual((notes[0], notes[-1]), (60, 96), "the whole range")
        self.assertLessEqual(max(b - a for a, b in zip(notes, notes[1:])), 4, "no note re-pitched far")
        stream, secs = probe(self.proj / x["takes"][0]["src"])
        self.assertEqual((stream["codec_name"], stream["sample_rate"], stream["channels"]), ("flac", "48000", 1))
        self.assertLessEqual(secs, sounds.CATALOG["xylophone"][2] + 0.05)

    def test_a_drum_arrives_with_its_loudnesses_and_more_than_one_take_of_each(self):
        r = self.get("darbuka")
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads((self.proj / "audio" / "samples" / "index.json").read_text())["darbuka"]
        self.assertFalse(d["pitched"])
        vels = sorted({t["vel"] for t in d["takes"]})
        self.assertEqual(len(vels), 3)
        self.assertEqual(vels[-1], 1)
        self.assertTrue(all(sum(1 for t in d["takes"] if t["vel"] == v) >= 2 for v in vels), "turns: a roll never repeats one take")

    def test_every_file_has_its_licence_row(self):
        self.get("darbuka", "xylophone")
        rows = (self.proj / "audio" / "samples" / "LICENSES.csv").read_text().splitlines()
        index = json.loads((self.proj / "audio" / "samples" / "index.json").read_text())
        n = sum(len(v["takes"]) for v in index.values())
        self.assertEqual(len(rows), n + 1, "a header and one row a file")
        self.assertIn("CC0", rows[1])
        self.assertIn(sounds.COMMIT, rows[1], "pinned to the commit it came from")

    def test_a_second_film_takes_them_from_the_cache(self):
        self.get("darbuka")
        n = len(self.gh.hits)
        other = self.tmp / "other"
        other.mkdir()
        r = subprocess.run([sys.executable, str(SOUNDS), "get", "darbuka", "--project", str(other)], capture_output=True, text=True,
                           env=self.env)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(len(self.gh.hits), n)
        self.assertTrue((other / "audio" / "samples" / "index.json").is_file())

    def test_without_github_it_says_so_plainly(self):
        self.env["CINEZHANN_VCSL_API"] = self.gh.url + "/closed"
        r = self.get("darbuka")
        self.assertEqual(r.returncode, 1)
        self.assertIn("GitHub", r.stderr)
        self.assertIn("synthes", r.stderr, "the film still has its synthesised voices")
        self.assertNotIn("Traceback", r.stderr)

    def test_an_instrument_missing_from_the_library_says_where_it_looked(self):
        r = self.get("finger-cymbals")
        self.assertEqual(r.returncode, 1)
        self.assertIn(sounds.CATALOG["finger-cymbals"][0], r.stderr)
        self.assertNotIn("Traceback", r.stderr)
        self.assertFalse((self.proj / "audio" / "samples" / "index.json").exists())

    def test_an_unknown_instrument_names_the_close_ones(self):
        r = self.get("darbuk")
        self.assertEqual(r.returncode, 1)
        self.assertIn("darbuka", r.stderr)


class Plays(unittest.TestCase):
    """The whole way: sounds.py writes the takes and their index, film.js imports the index, S.instrument plays a note."""

    def test_a_film_plays_a_note_from_the_takes_sounds_py_wrote(self):
        gh = GitHub()
        self.addCleanup(gh.close)
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tmp, True)
        proj = tmp / "film"
        shutil.copytree(KIT / "engine", proj / "engine")
        env = {**os.environ, "HOME": str(tmp / "home"), "CINEZHANN_VCSL_API": gh.url + "/api", "CINEZHANN_VCSL_RAW": gh.url + "/raw"}
        r = subprocess.run([sys.executable, str(SOUNDS), "get", "xylophone", "--project", str(proj)], capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        (proj / "film.js").write_text(
            "import samples from './audio/samples/index.json' with { type: 'json' };\n"
            "export default { size: [64, 36], fps: 10, sets: { s: { pieces: {} } }, shots: [{ id: 'a', set: 's', from: 0, to: 1 }],\n"
            "  sound(S) { const xylo = S.instrument(samples.xylophone); xylo(0.1, { note: 'A4', dur: 0.4 }); } };\n")
        out = proj / "out.wav"
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html", "--params",
                            "film=../film.js", "--audio", str(out)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-3000:])
        sys.path.insert(0, str(KIT / "tests"))
        from test_film import wav
        rate, _, left, _ = wav(out)
        seg = left[int(0.15 * rate):int(0.35 * rate)]
        flips = sum(1 for a, b in zip(seg, seg[1:]) if (a < 0) != (b < 0))
        self.assertAlmostEqual(flips / 2 / 0.2, 440, delta=10, msg="A4 from the nearest take, re-pitched")
        self.assertLess(max(abs(v) for v in left[int(0.6 * rate):int(0.9 * rate)]), 1e-3, "as long as asked")


class List(unittest.TestCase):
    def test_a_style_names_the_instruments_its_sound_asks_for(self):
        r = subprocess.run([sys.executable, str(SOUNDS), "list", "--style", "karagoz"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        first = [line.split()[0] for line in r.stdout.splitlines() if line.strip()][:4]
        self.assertIn("frame-drum", first)
        self.assertIn("finger-cymbals", first)

    def test_a_turkish_word_finds_its_instrument(self):
        r = subprocess.run([sys.executable, str(SOUNDS), "list", "--q", "kanun"], capture_output=True, text=True)
        self.assertTrue(r.stdout.startswith("psaltery"), r.stdout)


if __name__ == "__main__":
    unittest.main()
