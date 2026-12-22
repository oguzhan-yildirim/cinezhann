"""Tests of scripts/capture.mjs: its options, the video it encodes and what it does when a tool fails.
python3 -m unittest discover -s tests   (needs Chrome and ffmpeg; no network)"""
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

from PIL import Image

KIT = Path(__file__).resolve().parent.parent
CAPTURE = KIT / "scripts" / "capture.mjs"
CHROME = os.environ.get("CHROME_PATH") or ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" if sys.platform == "darwin" else "google-chrome")
W, H, FRAMES = 320, 180, 60
BACKDROP = (192, 57, 43)
# five flat colours that go wrong in different ways when a video is encoded with another matrix than it says
PATCHES = {"red": ((255, 0, 0), -0.6), "green": ((0, 160, 0), -0.3), "blue": ((32, 64, 255), 0.0), "sand": ((236, 214, 170), 0.3), "ink": ((24, 26, 34), 0.6)}
FILM = """
export default {
  title: 'flat', size: [320, 180], fps: 30,
  look: { grain: 0, vignette: 0, paper: 0, backdrop: '#c0392b' },
  sets: { s: { pieces: {
    %s
  } } },
  shots: [{ id: 'a', set: 's', from: 0, to: 2, act($, cam, t) { $.red.y = 0.02 * Math.sin(t * 9); } }],
};
""" % "\n    ".join(f"{n}: {{ src: '{n}.png', at: [{x}, 0], h: 0.24, shadow: false }}," for n, (_, x) in PATCHES.items())


def project(folder, film=FILM):
    shutil.copytree(KIT / "engine", folder / "engine")
    for name, (rgb, _) in PATCHES.items():
        Image.new("RGB", (32, 32), rgb).save(folder / f"{name}.png")
    (folder / "film.js").write_text(film, encoding="utf-8")
    return folder


def capture(proj, *args, env=None, node=(), timeout=120):
    cmd = [shutil.which("node"), *node, str(CAPTURE), "--root", str(proj), "--page", "engine/film.html", "--params", "film=../film.js", *map(str, args)]
    return subprocess.run(cmd, capture_output=True, encoding="utf-8", env={**os.environ, **(env or {})}, timeout=timeout)


# crashes the Chrome that is running with its profile in the folder argv[1], the way argv[2] says, over its own DevTools port
CRASH = """
import { readdirSync, readFileSync } from 'node:fs';
const [, tmp, how] = process.argv;
const pageOf = async (profile) => {
  const port = readFileSync(`${tmp}/${profile}/DevToolsActivePort`, 'utf8').split('\\n')[0].trim();
  return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
};
const pages = await Promise.all(readdirSync(tmp).filter((d) => d.startsWith('cinezhann-chrome-')).map((d) => pageOf(d).catch(() => null)));
const ws = new WebSocket(pages.find(Boolean).webSocketDebuggerUrl);
ws.onopen = () => { ws.send(JSON.stringify({ id: 1, method: how })); setTimeout(() => process.exit(0), 200); };
"""


# takes the graphics process away from the first argv[3] Chromes that come up in the folder argv[1], each one when it has added a few frames to argv[2]
DARKEN = """
import { existsSync, readdirSync, readFileSync } from 'node:fs';
const [, tmp, out, times] = process.argv, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), had = new Set();
const drawn = () => (existsSync(out) ? readdirSync(out).length : 0);
while (had.size < +times) {
  for (const d of readdirSync(tmp).filter((d) => d.startsWith('cinezhann-chrome-') && !had.has(d))) try {
    const port = readFileSync(`${tmp}/${d}/DevToolsActivePort`, 'utf8').split('\\n')[0];
    const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.url.includes('film.html'));
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok) => { ws.onopen = ok; });
    for (const n = drawn(); drawn() < n + 3;) await sleep(5);
    await sleep(7 * had.size);
    ws.send(JSON.stringify({ id: 1, method: 'Browser.crashGpuProcess' }));
    had.add(d);
  } catch { /* it is still starting, or gone */ }
  await sleep(20);
}
process.exit(0);
"""


# what makes a film hang: act() asks the project's server for a file, again and again, until it is gone
STUCK = """
const stuck = () => { const r = new XMLHttpRequest(); r.open('GET', '../stuck.txt', false); r.send(); return r.status === 200; };
"""


def script(path, text):
    path.write_text(text, encoding="utf-8")
    path.chmod(path.stat().st_mode | stat.S_IXUSR)
    return path


def frame_of(video, n=20):
    """Frame n of a video as a player shows it: decoded with the matrix the file is tagged with."""
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-vf", f"select=eq(n\\,{n}),scale=in_color_matrix=bt709:in_range=tv", "-frames:v", "1",
                        "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True)
    return Image.frombytes("RGB", (W, H), r.stdout)


class Options(unittest.TestCase):
    """A mistyped command must say so at once, not render for minutes and write nothing. None of these start Chrome."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        (self.dir / "engine").mkdir()
        (self.dir / "engine" / "film.html").write_text("", encoding="utf-8")
        self.seen = self.dir / "chrome-args.txt"
        self.env = {"CHROME_PATH": str(script(self.dir / "chrome", f'#!/bin/sh\nprintf "%s\\n" "$@" > "{self.seen}"\nexit 1\n'))}

    def refused(self, *args):
        r = capture(self.dir, *args, env=self.env, timeout=30)
        self.assertNotEqual(r.returncode, 0)
        self.assertFalse(self.seen.exists(), "Chrome was started for a command that cannot work")
        self.assertNotIn("    at ", r.stderr, "a message, not a stack trace")
        return r.stderr

    def test_an_unknown_option_is_refused_with_the_nearest_one(self):
        said = self.refused("--vidoe", "x.mp4")
        self.assertIn("--vidoe", said)
        self.assertIn("--video", said)

    def test_a_command_that_would_write_nothing_is_refused(self):
        self.assertIn("--video", self.refused())
        self.assertIn("--out", self.refused("--frames", "0,1"))

    def test_an_option_without_its_value_is_refused(self):
        self.assertIn("--video", self.refused("--video"))
        self.assertIn("--video", self.refused("--video", "--crf", "20"))

    def test_a_folder_that_is_no_project_is_said_at_once(self):
        (self.dir / "engine" / "film.html").unlink()                 # used to wait 30 s for a page that could not come
        said = self.refused("--probe")
        self.assertIn("engine/film.html", said)
        self.assertIn("init_project.py", said)

    def test_chrome_flags_reach_chrome(self):
        r = capture(self.dir, "--probe", "--flags", "--use-angle=vulkan --window-size=800,600", env=self.env, timeout=30)
        self.assertIn("Chrome did not start", r.stderr)
        self.assertLessEqual({"--use-angle=vulkan", "--window-size=800,600"}, set(self.seen.read_text(encoding="utf-8").split("\n")))

    def test_a_missing_ffmpeg_is_said_before_anything_is_drawn(self):
        said = self.refused_with(PATH=str(self.dir / "nothing"))
        self.assertIn("ffmpeg", said)

    def test_a_wrong_path_to_chrome_is_named(self):
        r = capture(self.dir, "--probe", env={"CHROME_PATH": str(self.dir / "no-chrome")}, timeout=30)
        self.assertNotEqual(r.returncode, 0)
        self.assertRegex(r.stderr.strip(), r"^\[capture\] Chrome did not start: .*no-chrome")
        self.assertNotIn("    at ", r.stderr, "a message, not a stack trace")

    def refused_with(self, **env):
        self.env.update(env)
        return self.refused("--video", self.dir / "x.mp4")

    def test_an_old_node_is_named(self):
        r = capture(self.dir, "--probe", env=self.env, node=["--no-experimental-websocket"], timeout=30)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("Node 22", r.stderr)


class Video(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.proj = project(Path(cls.tmp.name) / "p")
        jobs = {"png": ["--format", "png", "--crf", "10"], "jpeg": ["--format", "jpeg", "--crf", "10"]}
        cls.runs = {k: capture(cls.proj, "--video", cls.proj / f"{k}.mp4", "--workers", 1, *extra) for k, extra in jobs.items()}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_the_video_keeps_the_colours_of_the_frames(self):
        for kind in ("png", "jpeg"):
            self.assertEqual(self.runs[kind].returncode, 0, self.runs[kind].stderr[-2000:])
            im = frame_of(self.proj / f"{kind}.mp4")
            want = {"backdrop": (BACKDROP, (10, 10)), **{n: (rgb, (round(W / 2 + x * H), H // 2)) for n, (rgb, x) in PATCHES.items()}}
            for name, (rgb, at) in want.items():
                with self.subTest(frames=kind, colour=name):
                    got = im.getpixel(at)
                    self.assertLessEqual(max(abs(a - b) for a, b in zip(got, rgb)), 5, f"{name} is {rgb} in the frame and {got} in the video")

    def test_the_video_says_how_its_colours_are_stored(self):
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=color_space,color_primaries,color_transfer,color_range,nb_frames",
                            "-of", "json", str(self.proj / "png.mp4")], capture_output=True, encoding="utf-8", check=True)
        s = json.loads(r.stdout)["streams"][0]
        self.assertEqual([s["color_space"], s["color_primaries"], s["color_transfer"], s["color_range"]], ["bt709", "bt709", "bt709", "tv"])
        self.assertEqual(int(s["nb_frames"]), FRAMES)

    def test_nothing_is_left_in_the_temporary_folder(self):
        tmp = Path(self.tmp.name) / "tmp"
        tmp.mkdir()
        r = capture(self.proj, "--out", Path(self.tmp.name) / "stills", "--frames", "0,30", "--workers", 2, env={"TMPDIR": str(tmp)})
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        self.assertEqual(sorted(p.name for p in tmp.iterdir()), [])

    def test_frames_of_a_few_hundred_bytes_make_a_video_too(self):
        # a plain first frame (a fade from black, a flat backdrop) is so small that ffmpeg cannot guess its format
        proj = project(Path(self.tmp.name) / "plain", "export default { size: [320, 180], fps: 30, look: { grain: 0, vignette: 0 }, sets: { s: { pieces: {} } }, shots: [{ set: 's', from: 0, to: 0.5 }] };")
        r = capture(proj, "--video", proj / "x.mp4", "--format", "jpeg", "--workers", 1, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        self.assertGreater((proj / "x.mp4").stat().st_size, 500)


    def test_workers_that_wait_for_a_slow_frame_share_the_last_one(self):
        # 27 frames: while frame 1 takes its time the two other workers draw up to 25 and wait, and then only one frame is left for both
        film = FILM.replace("to: 2", "to: 0.9").replace("act($, cam, t) {", "act($, cam, t) { if (Math.round(t * 30) === 1) for (const end = Date.now() + 2500; Date.now() < end;);")
        proj = project(Path(self.tmp.name) / "slow", film)
        r = capture(proj, "--video", proj / "x.mp4", "--workers", 3)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        self.assertIn("done: 27 frames", r.stderr)


class Failures(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        self.proj = project(self.dir / "p")

    def test_an_encoder_that_stops_ends_the_render(self):
        # a full disk, a folder that cannot be written: ffmpeg goes away while the frames are still being drawn
        real = shutil.which("ffmpeg")
        script(self.dir / "ffmpeg", f'#!/bin/sh\n[ "$1" = "-version" ] && exec "{real}" -version\necho "No space left on device" >&2\nexit 1\n')
        r = capture(self.proj, "--video", self.dir / "x.mp4", "--workers", 2, env={"PATH": f"{self.dir}{os.pathsep}{os.environ['PATH']}"}, timeout=60)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("ffmpeg stopped", r.stderr)
        self.assertNotIn("    at ", r.stderr, "a message, not a stack trace")
        self.assertNotIn("done:", r.stderr)

    def test_a_chrome_that_crashes_is_started_again(self):
        # pace frames 3..25 slightly so fast runners cannot finish all 60 frames before CRASH connects to DevTools
        paced = FILM.replace("act($, cam, t) {", "act($, cam, t) { const f = Math.round(t * 30); if (f >= 3 && f <= 25) for (const end = Date.now() + 45; Date.now() < end;);")
        for how in ("Page.crash", "Browser.crash"):                  # the tab alone (out of memory), and the whole browser
            with self.subTest(how=how):
                proj = project(self.dir / how / "p", paced)
                tmp, out = self.dir / how / "tmp", self.dir / how / "out"
                before = tmp / "cinezhann-chrome-000000"              # a Chrome that had to be replaced leaves its folder until the end
                before.mkdir(parents=True)
                (before / "DevToolsActivePort").write_text("1\n", encoding="utf-8")
                run = subprocess.Popen([shutil.which("node"), str(CAPTURE), "--root", str(proj), "--page", "engine/film.html", "--params", "film=../film.js",
                                        "--out", str(out), "--workers", "1"], stderr=subprocess.PIPE, encoding="utf-8", env={**os.environ, "TMPDIR": str(tmp)})
                until = time.time() + 60
                while not (out / "f00002.png").exists() and time.time() < until and run.poll() is None:
                    time.sleep(0.005)
                crash = subprocess.run([shutil.which("node"), "--input-type=module", "-e", CRASH, str(tmp), how], stderr=subprocess.PIPE, encoding="utf-8", timeout=30)
                log = self.said(run)
                self.assertEqual([crash.returncode, run.returncode], [0, 0], f"{crash.stderr[-1000:]}\n{log[-2000:]}")
                # on some machines (GitHub's runners) Chrome never says that its tab has crashed: there the time limit finds it
                self.assertRegex(log, r"(Chrome closed the page \(crash or out of memory\)|no answer in \d+ s) at frame \d+; starting a new Chrome \(\d/3\)")
                self.assertEqual(len(list(out.glob("f*.png"))), FRAMES)

    def test_no_frame_is_black_when_the_graphics_process_dies(self):
        # the page hears of it late: for a moment its canvas reads black while its context still says that all is well
        (self.proj / "film.js").write_text(FILM.replace("size: [320, 180]", "size: [960, 540]").replace("to: 2", "to: 5"), encoding="utf-8")
        frames = lambda out: {p.name: p.read_bytes() for p in out.glob("f*.png")}
        r = capture(self.proj, "--out", self.dir / "quiet")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        tmp = self.dir / "tmp"
        tmp.mkdir()
        run = subprocess.Popen([shutil.which("node"), str(CAPTURE), "--root", str(self.proj), "--page", "engine/film.html", "--params", "film=../film.js",
                                "--out", str(self.dir / "out"), "--workers", "1", "--patience", "5"], stderr=subprocess.PIPE, encoding="utf-8", env={**os.environ, "TMPDIR": str(tmp)})
        dark = subprocess.Popen([shutil.which("node"), "--input-type=module", "-e", DARKEN, str(tmp), str(self.dir / "out"), "5"])
        log = self.said(run)
        dark.terminate(); dark.wait()
        self.assertEqual(run.returncode, 0, log[-2000:])
        self.assertIn("starting a new Chrome", log)
        want, got = frames(self.dir / "quiet"), frames(self.dir / "out")
        self.assertEqual(sorted(got), sorted(want))
        self.assertEqual([n for n in sorted(want) if got[n] != want[n]], [], "frames that are not what they are in a quiet render")

    def without_graphics(self, starts, *args):
        """A render whose Chromes have no WebGL at the starts (1, 2, ...) of that shell pattern."""
        count = self.dir / "starts"
        chrome = script(self.dir / "chrome", f'#!/bin/sh\necho >> "{count}"\ncase $(($(wc -l < "{count}"))) in {starts}) set -- --disable-3d-apis "$@";; esac\nexec "{CHROME}" "$@"\n')
        return capture(self.proj, "--out", self.dir / "out", "--frames", "0,30", *args, env={"CHROME_PATH": str(chrome)})

    def test_a_chrome_that_starts_without_graphics_is_started_again(self):
        # on a machine without a GPU Chrome's GPU process may die while the page loads: the first page, and the one of the second worker
        r = self.without_graphics("1|3", "--workers", 2)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        self.assertGreaterEqual(r.stderr.count("starting a new Chrome"), 2, r.stderr)
        self.assertEqual(sorted(p.name for p in (self.dir / "out").iterdir()), ["f00000.png", "f00030.png"])

    def test_a_machine_without_graphics_is_told_so(self):
        r = self.without_graphics("*")
        self.assertEqual(r.returncode, 1)
        self.assertIn("starting a new Chrome (3/3)", r.stderr)
        self.assertRegex(r.stderr.strip().splitlines()[-1], r"^\[capture\] Chrome has no WebGL here \(.+\): chrome://gpu")

    def said(self, run):
        """The log of a render that has ended. One that does not end is stopped, and fails the test with what it said until then."""
        try:
            return run.communicate(timeout=120)[1]
        except subprocess.TimeoutExpired:
            run.terminate()
            self.fail(f"still running after 120 s:\n{run.communicate()[1][-3000:]}")

    def stuck(self, since, *args):
        """A render of a film that hangs, from that second on, for as long as the project has a file stuck.txt."""
        (self.proj / "film.js").write_text(STUCK + FILM.replace("act($, cam, t) {", f"act($, cam, t) {{ while (t >= {since} && stuck());"), encoding="utf-8")
        (self.proj / "stuck.txt").write_text("", encoding="utf-8")
        return subprocess.Popen([shutil.which("node"), str(CAPTURE), "--root", str(self.proj), "--page", "engine/film.html", "--params", "film=../film.js", "--out", str(self.dir / "out"),
                                 "--workers", "1", *args], stderr=subprocess.PIPE, encoding="utf-8")

    def test_a_chrome_that_stops_answering_is_started_again(self):
        run = self.stuck(0.32, "--patience", "2")
        log = ""
        while "no answer" not in log and (line := run.stderr.readline()):
            log += line
        (self.proj / "stuck.txt").unlink()
        log += self.said(run)
        self.assertRegex(log, r"no answer in \d+ s at frame 10; starting a new Chrome \(\d/3\)")
        self.assertEqual(run.returncode, 0, log[-2000:])
        self.assertEqual(len(list((self.dir / "out").glob("f*.png"))), FRAMES)

    def test_a_frame_that_never_ends_is_named(self):
        run = self.stuck(0, "--patience", "0.5")
        log = self.said(run)
        self.assertEqual(run.returncode, 1, log[-2000:])
        self.assertRegex(log.strip().splitlines()[-1], r"^\[capture\] frame 0 \(shot a\) is never finished: no answer in 3 s\. .*act\(\)")


if __name__ == "__main__":
    unittest.main()
