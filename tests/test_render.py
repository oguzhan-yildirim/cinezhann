"""Rendered-frame tests of the engine. python3 -m unittest discover -s tests   (needs Chrome; no API key, no network)"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw

KIT = Path(__file__).resolve().parent.parent
W, H = 640, 360
GREY = (128, 128, 128)
RED = lambda r, g, b: r > 180 and g < 90 and b < 90
GREEN = lambda r, g, b: g > 150 and r < 90 and b < 90
BLUE = lambda r, g, b: b > 180 and r < 90 and g < 90
YELLOW = lambda r, g, b: r > 180 and g > 180 and b < 90
MAGENTA = lambda r, g, b: r > 200 and g < 80 and b > 200
PAN = {"move": "keys", "keys": [{"t": 0, "x": -0.4}, {"t": 2, "x": 0.4, "ease": "linear"}]}


def project(tmp, shot, pictures, **scene):
    """A throwaway project with one shot. pictures: {path inside the project: PIL image}."""
    proj = Path(tmp) / "p"
    subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj)], check=True, capture_output=True)
    for rel, im in pictures.items():
        (proj / rel).parent.mkdir(parents=True, exist_ok=True)
        im.save(proj / rel)
    doc = {"title": "t", "width": W, "height": H, "fps": 10, "grade": {"vignette": 0, "grain": 0, "contrast": 1},
           "shots": [shot], **scene}
    (proj / "scene.json").write_text(json.dumps(doc))
    return proj


def frames(proj, *idx, params=""):
    """Render the given frame numbers; returns (images, capture log)."""
    out = proj / "out"
    r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/index.html",
                        "--params", params, "--frames", ",".join(map(str, idx)), "--out", str(out)], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr[-3000:]
    shots = []
    for i in idx:
        with Image.open(out / f"f{i:05d}.png") as im:
            shots.append(im.convert("RGB"))
    return shots, r.stderr


def centre_x(im, pick):
    """Mean x of the pixels that pick(r, g, b) accepts."""
    w = im.width
    data = im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()   # Pillow 12 renamed it
    xs = [i % w for i, p in enumerate(data) if pick(*p)]
    assert xs, "marker not found in the frame"
    return sum(xs) / len(xs)


def count(im, pick):
    data = im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()
    return sum(1 for p in data if pick(*p))


def plate_with_bars():
    im = Image.new("RGB", (W, H), GREY)
    d = ImageDraw.Draw(im)
    d.rectangle([300, 60, 339, 119], fill=(255, 0, 0))       # red bar in the far half
    d.rectangle([300, 250, 339, 309], fill=(0, 200, 0))      # green bar in the near half
    return im


def split_depth():
    """Depth map: top half far (black), bottom half near (white)."""
    im = Image.new("L", (W, H), 0)
    ImageDraw.Draw(im).rectangle([0, H // 2, W, H], fill=255)
    return im


def relief_plate(**extra):
    return {"name": "plate", "src": "layers/plate.png", "depth": 0, "depthMap": "layers/depth.png", "relief": 0.75, **extra}


class LostContext(unittest.TestCase):
    def test_a_picture_render_that_loses_its_webgl_context_fails_instead_of_writing_black(self):
        with tempfile.TemporaryDirectory() as d:
            shot = {"id": "s1", "duration": 1, "camera": PAN, "layers": [{"name": "plate", "src": "layers/plate.png", "depth": 0}]}
            proj = project(d, shot, {"layers/plate.png": plate_with_bars()})
            page = proj / "engine/index.html"            # this copy only: lose the context once the page is ready
            page.write_text(page.read_text().replace("</body>", "<script type=\"module\">await window.READY; document.querySelector('canvas')"
                                                     ".getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();</script>\n</body>"))
            out = proj / "out"
            r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/index.html",
                                "--frames", "0", "--out", str(out)], capture_output=True, text=True)
            self.assertNotEqual(r.returncode, 0, r.stderr[-2000:])
            self.assertIn("WebGL context lost", r.stderr)
            self.assertFalse((out / "f00000.png").exists(), "the black frame was written")


class Relief(unittest.TestCase):
    def test_near_ground_moves_more_than_far_sky(self):
        with tempfile.TemporaryDirectory() as d:
            shot = {"id": "s1", "duration": 2, "camera": PAN, "layers": [relief_plate()]}
            proj = project(d, shot, {"layers/plate.png": plate_with_bars(), "layers/depth.png": split_depth()})
            (a, b), _ = frames(proj, 0, 19)
            far = centre_x(a, RED) - centre_x(b, RED)
            near = centre_x(a, GREEN) - centre_x(b, GREEN)
            self.assertGreater(far, 5)                        # the camera goes right, the picture goes left
            # depth 0 is 20 units away and relief 0.75 is 8 units away: the near bar shifts 2.5 times as far
            self.assertAlmostEqual(near / far, 2.5, delta=0.2)

    def test_grounded_object_stays_on_its_spot_of_the_plate(self):
        with tempfile.TemporaryDirectory() as d:
            plate = plate_with_bars()
            ImageDraw.Draw(plate).rectangle([154, 282, 165, 293], fill=(0, 0, 255))            # a spot on the near ground
            thing = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            ImageDraw.Draw(thing).rectangle([152, 262, 167, 277], fill=(255, 255, 0, 255))      # something standing on it
            shot = {"id": "s1", "duration": 2, "camera": PAN, "layers": [
                relief_plate(), {"name": "thing", "src": "layers/thing.png", "depth": 0.3, "ground": [0.25, 0.8]}]}
            proj = project(d, shot, {"layers/plate.png": plate, "layers/depth.png": split_depth(), "layers/thing.png": thing})
            (a, b), _ = frames(proj, 0, 19)
            gap = lambda im: centre_x(im, YELLOW) - centre_x(im, BLUE)
            self.assertGreater(centre_x(a, BLUE) - centre_x(b, BLUE), 20)                       # the ground really moved
            self.assertAlmostEqual(gap(a), gap(b), delta=1.5)                                   # and the thing moved with it

    def test_haze_follows_the_depth_map(self):
        with tempfile.TemporaryDirectory() as d:
            shot = {"id": "s1", "duration": 1, "camera": {"move": "static"},
                    "fx": {"haze": {"color": "#0000ff", "amount": 0.8}}, "layers": [relief_plate(relief=1.0)]}
            proj = project(d, shot, {"layers/plate.png": Image.new("RGB", (W, H), GREY), "layers/depth.png": split_depth()})
            (a,), _ = frames(proj, 0)
            top, bottom = a.getpixel((320, 40)), a.getpixel((320, 320))
            self.assertGreater(top[2] - top[0], 60)           # far half: pulled toward the blue haze
            self.assertLess(bottom[2] - bottom[0], 10)        # near half sits at depth 1: no haze


class Coverage(unittest.TestCase):
    """The clear colour (magenta here) must never show: the picture is scaled just enough to cover the move."""

    def test_frame_stays_covered_when_the_relief_comes_near(self):
        with tempfile.TemporaryDirectory() as d:
            shot = {"id": "s1", "duration": 2, "camera": {"move": "orbit-right", "amount": 1.5, "focus": 14},
                    "background": "#ff00ff", "layers": [relief_plate(relief=0.9)]}
            proj = project(d, shot, {"layers/plate.png": Image.new("RGB", (W, H), GREY), "layers/depth.png": split_depth()})
            ims, _ = frames(proj, 0, 10, 19)
            self.assertEqual([count(im, MAGENTA) for im in ims], [0, 0, 0])

    def test_reframe_uses_only_the_width_the_camera_move_leaves_spare(self):
        with tempfile.TemporaryDirectory() as d:
            shot = {"id": "s1", "duration": 2, "camera": PAN, "background": "#ff00ff", "reframe": 1.0,
                    "layers": [{"name": "plate", "src": "layers/plate.png", "depth": 0}]}
            proj = project(d, shot, {"layers/plate.png": Image.new("RGB", (W, H), GREY)})
            ims, _ = frames(proj, 0, 10, 19, params="w=360&h=640")           # a 16:9 picture in a 9:16 frame
            self.assertEqual(ims[0].size, (360, 640))
            self.assertEqual([count(im, MAGENTA) for im in ims], [0, 0, 0])


class Transitions(unittest.TestCase):
    def test_a_wipe_uncovers_the_next_picture_from_its_side_and_ends_on_it(self):
        flat = lambda c: Image.new("RGB", (W, H), c)
        pictures = {"layers/red.png": flat((230, 0, 0)), "layers/blue.png": flat((0, 0, 230)), "layers/green.png": flat((0, 200, 0)), "layers/yellow.png": flat((230, 230, 0))}
        shot = lambda n, colour, how=None: {"id": f"s{n}", "duration": 3, "layers": [{"src": f"layers/{colour}.png", "depth": 0}],
                                            **({"transition": {"type": how, "dur": 1, "ease": "linear"}} if how else {})}
        shots = [shot(1, "red"), shot(2, "blue", "wipe-left"), shot(3, "green", "wipe-right"), shot(4, "yellow", "wipe-up")]
        with tempfile.TemporaryDirectory() as tmp:
            proj = project(tmp, shots[0], pictures, shots=shots)
            at = {"wipe-left": (20, BLUE, 0), "wipe-right": (40, GREEN, 0), "wipe-up": (60, YELLOW, 1)}      # first frame of the window, the new picture, its axis
            want = sorted(f + k for f, _, _ in at.values() for k in (0, 3, 7, 10))
            got = dict(zip(want, frames(proj, *want)[0]))
        for how, (first, new, axis) in at.items():
            with self.subTest(how=how):
                share = [count(got[first + k], new) / (W * H) for k in (0, 3, 7, 10)]
                for k, (have, asked) in enumerate(zip(share, (0, 0.3, 0.7, 1))):
                    self.assertAlmostEqual(have, asked, delta=0.08, msg=f"the new picture's share of the frame over time: {[round(x, 2) for x in share]}")
                side = [(i % W) / W if axis == 0 else (i // W) / H for i, p in enumerate(got[first + 3].getdata() if not hasattr(got[first + 3], "get_flattened_data") else got[first + 3].get_flattened_data()) if new(*p)]
                where = sum(side) / len(side)                       # wipe-left: the edge travels left, so the new picture starts on the right
                (self.assertLess if how == "wipe-right" else self.assertGreater)(where, 0.5, "it comes in from its own side")

    def test_a_shot_that_is_not_there_is_said(self):
        with tempfile.TemporaryDirectory() as tmp:
            proj = project(tmp, {"id": "s1", "duration": 1, "layers": []}, {})
            r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/index.html", "--params", "shots=s1,s9", "--probe"],
                               capture_output=True, encoding="utf-8")
        self.assertNotEqual(r.returncode, 0)
        self.assertRegex(r.stderr, r'no shot "s9".*s1')


class Finish(unittest.TestCase):
    def test_picture_fades_in_from_black_and_out_to_black(self):
        with tempfile.TemporaryDirectory() as d:
            shot = {"id": "s1", "duration": 2, "camera": {"move": "static"},
                    "layers": [{"name": "plate", "src": "layers/plate.png", "depth": 0}]}
            proj = project(d, shot, {"layers/plate.png": Image.new("RGB", (W, H), GREY)}, fadeIn=0.5, fadeOut=0.5)
            (first, early, mid, last), _ = frames(proj, 0, 2, 10, 19)        # 0 s, 0.2 s, 1 s and 1.9 s of 2 s
            lum = lambda im: im.getpixel((W // 2, H // 2))[1]
            self.assertEqual(lum(first), 0)
            self.assertAlmostEqual(lum(mid), 128, delta=2)
            self.assertTrue(0 < lum(early) < lum(mid), lum(early))
            self.assertTrue(0 < lum(last) < lum(mid), lum(last))


if __name__ == "__main__":
    unittest.main()
