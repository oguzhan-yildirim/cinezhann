"""Tests of scripts/make.py: what it says when something is missing, the preview it serves, parts of a film, its colours.
python3 -m unittest discover -s tests   (needs Chrome and ffmpeg; no network)"""
import ast
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
MAKE = KIT / "scripts" / "make.py"
sys.path.insert(0, str(KIT / "scripts"))
import make  # noqa: E402

RED = (192, 57, 43)
FILM = """export default {
  title: 'Three shots', size: [320, 180], fps: 10,
  look: { grain: 0, vignette: 0, paper: 0, backdrop: '#c0392b' },
  sets: { s: { pieces: { dot: { text: 'H', font: '700 100px sans-serif', fill: '#ffffff', at: [0, 0], h: 0.2, shadow: false } } } },
  shots: [
    { id: 'one', set: 's', from: 0, to: 1, size: 'wide', act($, cam, t) { $.dot.x = t - 0.5; } },
    { id: 'the turn', set: 's', from: 1, to: 2, size: 'close' },
    { id: 'three', set: 's', from: 2, to: 4, size: 'wide', act($, cam, t) { $.dot.x = 0.5 - t; } },
  ],
};
"""


def project(folder, film=FILM):
    shutil.copytree(KIT / "engine", folder / "engine")
    (folder / "film.js").write_text(film, encoding="utf-8")
    return folder


def run(*args, env=None):
    return subprocess.run([sys.executable, str(MAKE), *map(str, args)], capture_output=True, encoding="utf-8", env=env, timeout=90)


def seconds(video):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)], capture_output=True, encoding="utf-8", check=True)
    return float(r.stdout)


class Folder(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)


class Words(Folder):
    """A command that cannot work says why in a line, before it starts anything."""

    def refused(self, *args, env=None):
        r = run(*args, env=env)
        self.assertNotEqual(r.returncode, 0)
        self.assertNotIn("Traceback", r.stderr)
        return r.stderr

    def test_a_folder_that_is_no_project(self):
        for cmd in ("stills", "draft", "animatic", "final", "sheets", "serve"):
            with self.subTest(cmd):
                said = self.refused(cmd, self.dir)
                self.assertIn("film.js", said)
                self.assertIn("init_project.py", said)
        self.assertIn("there is no folder", self.refused("draft", self.dir / "none"))

    def test_a_scene_json_with_a_mistake_in_it(self):
        (self.dir / "engine").mkdir()
        (self.dir / "scene.json").write_text('{\n  "title": "a",\n  "shots": [}\n}', encoding="utf-8")
        said = self.refused("draft", self.dir)
        self.assertIn("scene.json", said)
        self.assertIn("line 3", said)

    def test_a_computer_without_node(self):
        project(self.dir / "p")
        for cmd in ("stills", "draft"):
            self.assertIn("Node 22", self.refused(cmd, self.dir / "p", env={"PATH": str(self.dir)}))

    def test_times_that_are_none(self):
        project(self.dir / "p")
        for times in ("1,x", "-1", ""):
            with self.subTest(times):
                self.assertIn("--times", self.refused("stills", self.dir / "p", f"--times={times}"))

    def test_every_text_file_is_read_and_written_as_utf_8(self):
        """Windows reads text in its own code page: a film with Turkish letters would come out garbled, or not at all."""
        for f in sorted((KIT / "scripts").glob("*.py")):
            for node in ast.walk(ast.parse(f.read_text(encoding="utf-8"))):
                if not isinstance(node, ast.Call):
                    continue
                name = node.func.attr if isinstance(node.func, ast.Attribute) else getattr(node.func, "id", "")
                keys = {k.arg: k.value for k in node.keywords}
                binary = any(isinstance(a, ast.Constant) and isinstance(a.value, str) and re.fullmatch(r"[rwax]b\+?", a.value) for a in node.args)
                opens = name == "open" and isinstance(node.func, ast.Name)
                text = "text" in keys or "universal_newlines" in keys
                if (name in ("read_text", "write_text") or opens and not binary or name in ("run", "Popen", "check_output") and text) and "encoding" not in keys:
                    self.fail(f"{f.name}:{node.lineno}: {name}() without encoding=\"utf-8\"")


class OlderEngine(Folder):
    """A project keeps the engine it was made with, so a film renders as it did; the kit it is rendered with may be newer."""

    def setUp(self):
        super().setUp()
        self.proj = project(self.dir / "p")

    def older(self):
        """The project's engine as it was before it knew ?sheets= and ?shots=."""
        film = self.proj / "engine" / "film.js"
        old = film.read_text(encoding="utf-8")
        for word in ("sheets", "shots"):
            self.assertIn(f"Q.get('{word}')", old)
            old = old.replace(f"Q.get('{word}')", "Q.get('later')")
        film.write_text(old, encoding="utf-8")

    def test_it_is_said_once_and_the_film_still_renders(self):
        self.assertNotIn("--update-engine", run("stills", self.proj, "--times", "0").stderr)
        self.older()
        r = run("stills", self.proj, "--times", "0")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        self.assertEqual(r.stderr.count("--update-engine"), 1, r.stderr)

    def test_what_it_cannot_do_is_not_rendered_as_something_else(self):
        self.older()
        for args in (("sheets",), ("draft", "--shots", "three")):
            with self.subTest(args):
                r = run(args[0], self.proj, *args[1:])
                self.assertNotEqual(r.returncode, 0, "it would have been the whole film")
                self.assertIn("older engine", r.stderr)
                self.assertEqual(list((self.proj / "renders").glob("*.mp4")), [])


class Serve(Folder):
    """make.py serve: the project folder for a browser on this machine."""

    def setUp(self):
        super().setUp()
        self.proj = project(self.dir / "p")

    def serve(self, *args):
        srv = subprocess.Popen([sys.executable, str(MAKE), "serve", str(self.proj), *map(str, args)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, encoding="utf-8")

        def stop():
            srv.terminate(); srv.communicate()
        self.addCleanup(stop)
        self.url = re.search(r"http://127\.0\.0\.1:\d+/\S+", srv.stdout.readline()).group()
        return self.url

    def get(self, path):
        with urllib.request.urlopen("/".join(self.url.split("/")[:3]) + path) as r:
            return r.read(), r.headers, r.url

    def test_a_port_that_is_taken_is_left_alone(self):
        with socket.create_server(("127.0.0.1", 0)) as busy:
            port = busy.getsockname()[1]
            self.assertGreater(int(re.search(r":(\d+)/", self.serve("--port", port)).group(1)), port)
            self.assertEqual(self.get("/film.js")[0].decode("utf-8"), FILM)

    def test_the_bare_address_opens_the_film(self):
        self.serve("--port", 8150)
        self.assertEqual(self.get("/")[2], self.url)
        self.assertIn("engine/film.html?film=../film.js", self.url)

    def test_nothing_is_kept_by_the_browser_and_every_file_has_its_type(self):
        self.serve("--port", 8170)
        for name in ("a.webp", "a.woff2", "a.wav"):
            (self.proj / name).write_bytes(b"x")
        for path, kind in {"/film.js": "text/javascript", "/a.webp": "image/webp", "/a.woff2": "font/woff2", "/a.wav": "audio/wav"}.items():
            _, headers, _ = self.get(path)
            self.assertEqual(headers["Cache-Control"], "no-store", path)
            self.assertEqual(headers.get_content_type(), kind)

    def test_the_stamp_changes_when_the_film_does_and_not_when_a_render_is_written(self):
        self.serve("--port", 8190)
        first = self.get("/__stamp")[0]
        (self.proj / "renders").mkdir()
        (self.proj / "renders" / "stills.jpg").write_bytes(b"x")
        (self.proj / "audio").mkdir()
        (self.proj / "audio" / "film.raw.wav").write_bytes(b"x")
        (self.proj / "p.mp4").write_bytes(b"x")
        (self.proj / "art" / "main.part").mkdir(parents=True)
        (self.proj / "art" / "main.part" / "plate.webp").write_bytes(b"x")       # art.py is still cutting these
        self.assertEqual(self.get("/__stamp")[0], first)
        (self.proj / "film.js").write_text(FILM + "\n", encoding="utf-8")
        second = self.get("/__stamp")[0]
        self.assertNotEqual(second, first)
        (self.proj / "note.json").write_text("{}", encoding="utf-8")
        third = self.get("/__stamp")[0]
        self.assertNotEqual(third, second)
        (self.proj / "note.json").unlink()
        self.assertEqual(self.get("/__stamp")[0], second)

    def test_it_stays_inside_the_folder(self):
        self.serve("--port", 8210)
        (self.dir / "secret.txt").write_text("x", encoding="utf-8")
        with self.assertRaises(urllib.error.HTTPError):
            self.get("/%2e%2e/secret.txt")


class Renders(Folder):
    def setUp(self):
        super().setUp()
        self.proj = project(self.dir / "p")

    def test_a_draft_of_some_shots(self):
        r = run("draft", self.proj, "--shots", "the turn,three")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        self.assertAlmostEqual(seconds(self.proj / "renders" / "draft-v1.mp4"), 3, delta=0.05)
        self.assertIn('nothing moves in shot "the turn" (0.00-1.00 s)', r.stdout, "the check knows where the shots are in the shorter video")
        self.assertNotIn('"one"', r.stdout)

    def test_the_animatic_has_the_colours_of_the_film(self):
        r = run("animatic", self.proj, "--every", "1")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        video = self.proj / "renders" / "animatic-v1.mp4"
        tags = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=color_space,color_transfer,color_primaries,color_range", "-of", "json", str(video)],
                              capture_output=True, encoding="utf-8", check=True)
        self.assertEqual(set(json.loads(tags.stdout)["streams"][0].values()), {"bt709", "tv"})
        px = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-vf", "scale=in_color_matrix=bt709:in_range=tv,crop=4:4:10:10", "-frames:v", "1", "-f", "rawvideo",
                             "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout[:3]
        for got, want in zip(px, RED):
            self.assertAlmostEqual(got, want, delta=4)
        self.assertAlmostEqual(seconds(video), 4, delta=0.05)

    def test_stills_name_their_time(self):
        r = run("stills", self.proj, "--times", "0.5,3.5", "--shots", "one,three")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        self.assertIn("2 stills at 0.5s, 2.9s", r.stdout, "3 s of video: a time past the end is its last frame")


class Shutter(unittest.TestCase):
    def test_a_film_has_the_motion_blur_it_asks_for_unless_the_command_says_another(self):
        self.assertNotIn("shutter", make.final_params(None, {}, film=True))
        self.assertIn("shutter=8", make.final_params(8, {}, film=True))
        self.assertIn("shutter=4", make.final_params(None, {}, film=False))
        self.assertIn("shutter=2", make.final_params(None, {"shutter": 2}, film=False))


class Doctor(Folder):
    def test_it_names_what_is_there(self):
        r = run("doctor")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        for part in ("Node", "ffmpeg", "Chrome", "Pillow", "graphics"):
            self.assertRegex(r.stdout, rf"(?m)^\[make\] ok +{part}")

    def test_it_names_what_is_missing_and_where_to_get_it(self):
        r = run("doctor", env={"PATH": str(self.dir), "CHROME_PATH": str(self.dir / "none")})
        self.assertNotEqual(r.returncode, 0)
        self.assertNotIn("Traceback", r.stderr)
        for part, url in {"Node": "nodejs.org", "ffmpeg": "ffmpeg.org", "Chrome": "CHROME_PATH"}.items():
            self.assertRegex(r.stdout, rf"(?m)^\[make\] missing +{part}.*{url}")

    def test_what_an_old_node_cannot_try_is_not_called_missing(self):
        self.node("v18.20.0", "ReferenceError: WebSocket is not defined")
        r = run("doctor", env={"PATH": f"{self.dir}{os.pathsep}{os.environ['PATH']}"})
        self.assertNotIn("Traceback", r.stderr)
        self.assertRegex(r.stdout, r"(?m)^\[make\] missing +Node +v18\.20\.0 +Node 22 or newer")
        self.assertRegex(r.stdout, r"(?m)^\[make\] missing +Chrome +not tried: that takes Node 22")

    def test_a_renderer_that_ends_in_an_unknown_way_is_quoted(self):
        self.node("v22.11.0", "TypeError: something nobody thought of")
        r = run("doctor", env={"PATH": f"{self.dir}{os.pathsep}{os.environ['PATH']}"})
        self.assertNotIn("Traceback", r.stderr)
        self.assertRegex(r.stdout, r"(?m)^\[make\] missing +Chrome +TypeError: something nobody thought of")

    def node(self, version, error):
        """A Node on the PATH that is `version` and fails with `error` whatever it has to run."""
        f = self.dir / "node"
        f.write_text(f'#!/bin/sh\n[ "$1" = --version ] && echo {version} && exit\necho "{error}" >&2\nexit 1\n', encoding="utf-8")
        f.chmod(0o755)


if __name__ == "__main__":
    unittest.main()
