"""The live preview (make.py serve) in a real browser: its keys, its sound, and a saved change that shows by itself.
python3 -m unittest discover -s tests   (needs Chrome; no network)"""
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
FILM = """export default {
  title: 'Three seconds', size: [320, 180], fps: 10, look: { grain: 0, vignette: 0, paper: 0, backdrop: '#c0392b' },
  sets: { s: {} },
  shots: [{ id: 'one', set: 's', from: 0, to: 1 }, { id: 'two', set: 's', from: 1, to: 2 }, { id: 'three', set: 's', from: 2, to: 3 }],
  sound(S) { S.tone({ at: 0, dur: 3, f: 440, gain: -12 }); },
};
"""
# what a page's sound does, written down: [when in the sound it starts] for every start, "stop" for every stop
LISTEN = """(() => { const said = window.SAID = [], P = AudioBufferSourceNode.prototype, { start } = P, { stop } = AudioScheduledSourceNode.prototype;
  P.start = function (w, at) { said.push(+at.toFixed(2)); return start.call(this, w, at); };
  AudioScheduledSourceNode.prototype.stop = function () { said.push('stop'); return stop.call(this); }; })()"""


class Preview(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.proj = Path(tmp.name) / "p"
        shutil.copytree(KIT / "engine", self.proj / "engine")
        self.write(FILM)
        self.open(self.proj)

    def open(self, proj):
        srv = self.program([sys.executable, str(KIT / "scripts/make.py"), "serve", str(proj), "--port", "8300"])
        url = re.search(r"http://\S+", srv.stdout.readline()).group()
        self.page = self.program(["node", str(KIT / "tests/page.mjs"), url])
        self.ask(until="document.querySelector('#time')?.textContent.length > 0")

    def program(self, cmd):
        p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, encoding="utf-8")

        def stop():
            p.terminate(); p.communicate()
        self.addCleanup(stop)
        return p

    def write(self, film):
        (self.proj / "film.js").write_text(film, encoding="utf-8")

    def ask(self, **what):
        self.page.stdin.write(json.dumps(what) + "\n"); self.page.stdin.flush()
        said = json.loads(self.page.stdout.readline())
        self.assertNotIn("error", said, what)
        return said["ok"]

    def press(self, *keys):
        for k in keys:
            self.ask(key=k)

    def time(self):
        return float(self.ask(js="document.querySelector('#time').textContent").split(" ")[0])

    def test_the_keys_step_through_frames_and_shots(self):
        self.assertEqual(self.ask(js="[...document.querySelectorAll('#shots span')].map((s) => s.textContent)"), ["one", "two", "three"])
        self.press("ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft")
        self.assertEqual(self.time(), 0.2)
        self.press("ArrowDown")
        self.assertEqual(self.time(), 1.0)
        self.assertEqual(self.ask(js="document.querySelector('#shots .on').textContent"), "two")
        self.press("ArrowDown", "ArrowDown", "ArrowUp")
        self.assertEqual(self.time(), 1.0, "there is no shot after the last one")

    def test_it_plays_with_the_film_s_sound(self):
        self.ask(until="document.querySelector('#sound').dataset.state === 'ready'")
        self.ask(js=LISTEN)
        self.press("ArrowDown", "Space")
        time.sleep(0.6)
        self.press("Space")
        there = self.time()
        self.assertGreater(there, 1.2)
        self.assertLess(there, 2.5)
        self.assertEqual(self.ask(js="window.SAID"), [1, "stop"], "the sound starts where the picture is, and stops with it")
        time.sleep(0.2)
        self.assertEqual(self.time(), there)
        self.press("ArrowRight")
        self.assertAlmostEqual(self.time(), there + 0.1, places=5, msg="one frame on from the one that shows")
        self.press("KeyM", "Space")
        time.sleep(0.2)
        self.assertEqual(self.ask(js="window.SAID"), [1, "stop"], "M: without the sound")

    def test_it_plays_the_frames_the_render_makes(self):
        self.saved(FILM.replace("from: 0, to: 1 }", "from: 0, to: 1, act($, cam, t, T) { (window.DRAWN ??= []).push(T); } }"))
        self.ask(js="window.DRAWN = []")
        self.press("Space")
        self.ask(until="document.querySelector('#shots .on').textContent === 'two'")
        drawn = [t * 10 for t in self.ask(js="window.DRAWN")]
        self.assertTrue(all(abs(f - round(f)) < 1e-6 for f in drawn), f"times between two frames: {drawn}")
        self.assertEqual(len(drawn), len({round(f) for f in drawn}), "and each of them once")

    def test_it_goes_around_one_shot(self):
        self.press("ArrowDown", "KeyL", "Space")
        times = []
        for _ in range(14):
            time.sleep(0.12)
            times.append(self.time())
        self.assertTrue(all(1 <= t < 2 for t in times), times)
        self.assertTrue(any(b < a for a, b in zip(times, times[1:])), "it went around")

    def test_a_saved_change_shows_by_itself_where_the_playhead_was(self):
        self.press("ArrowDown", "ArrowRight")
        self.saved(FILM.replace("#c0392b", "#00ff00"))
        self.assertEqual(self.time(), 1.1)
        px = self.ask(js="(() => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); "
                         "g.drawImage(document.querySelector('canvas'), 0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data]; })()")
        self.assertGreater(px[1], 250)
        self.assertLess(px[0], 5)

    def test_the_picture_comes_back_when_the_graphics_card_went_away(self):
        self.press("ArrowDown", "ArrowRight")
        born = self.ask(js="performance.timeOrigin")
        self.ask(js="document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context')?.loseContext()")
        self.ask(until=f"performance.timeOrigin !== {born} && document.querySelector('#time')?.textContent")
        self.assertEqual(self.time(), 1.1)

    def test_a_scene_has_the_same_preview(self):
        proj = self.proj.parent / "scene"
        shutil.copytree(KIT / "engine", proj / "engine")
        shot = {"duration": 1, "background": "#336699", "layers": []}
        scene = {"title": "S", "width": 320, "height": 180, "fps": 10, "shots": [{"id": "a", **shot}, {"id": "b", "transition": {"type": "cut"}, **shot}]}
        (proj / "scene.json").write_text(json.dumps(scene), encoding="utf-8")
        self.open(proj)
        self.assertEqual(self.ask(js="[...document.querySelectorAll('#shots span')].map((s) => s.textContent)"), ["a", "b"])
        self.press("ArrowDown")
        self.assertEqual(self.time(), 1.0)
        self.write = lambda text: (proj / "scene.json").write_text(text, encoding="utf-8")
        self.saved('{\n "shots": [}\n}')
        self.assertRegex(self.ask(js="document.body.dataset.error || ''"), r"^scene\.json: [^\0]*JSON")

    def saved(self, film):
        """Saves the film and waits until the page has loaded itself again."""
        born = self.ask(js="performance.timeOrigin")
        self.write(film)
        self.ask(until=f"performance.timeOrigin !== {born} && (document.querySelector('#time')?.textContent || document.body.dataset.error)")

    def test_a_mistake_is_said_on_the_page_and_goes_once_it_is_put_right(self):
        wrong = "document.body.dataset.error || ''"
        self.saved(FILM.replace("from: 1, to: 2 }", "from: 1, to: 2, act($, cam, t) { if (t > 0.45) cam.k = nix; } }"))
        self.assertEqual(self.ask(js=wrong), "")
        self.press("ArrowDown", *["ArrowRight"] * 5)
        self.assertRegex(self.ask(js=wrong), r'^shot "two" at 0\.50 s .*film\.js:\d+: nix is not defined$')
        self.press("ArrowLeft")
        self.assertEqual(self.ask(js=wrong), "", "the frame before is fine")
        self.saved("export default { sets: {}, shots: [};")
        self.assertRegex(self.ask(js=wrong), r"^film\.js: Unexpected token")
        self.saved("import a from './art/a.json' with { type: 'json' };\n" + FILM)
        self.assertEqual(self.ask(js=wrong), "film.js: art/a.json is not there")
        self.saved(FILM)
        self.assertEqual(self.ask(js=wrong), "")


if __name__ == "__main__":
    unittest.main()
