"""Rendered-frame tests of the film runtime. python3 -m unittest discover -s tests   (needs Chrome; no network)"""
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw

KIT = Path(__file__).resolve().parent.parent
W, H = 640, 360
RED = lambda r, g, b: r > 180 and g < 90 and b < 90
GREEN = lambda r, g, b: g > 150 and r < 90 and b < 90
BLUE = lambda r, g, b: b > 180 and r < 90 and g < 90
YELLOW = lambda r, g, b: r > 180 and g > 180 and b < 90
MAGENTA = lambda r, g, b: r > 180 and g < 90 and b > 180
CYAN = lambda r, g, b: r < 90 and g > 180 and b > 180
DARK = lambda r, g, b: max(r, g, b) < 100
BACKDROP = lambda r, g, b: abs(r - 128) < 6 and abs(g - 128) < 6 and abs(b - 128) < 6

FILM = """
const sq = (src, at, h, depth, more = {}) => ({ src, at, h, depth, shadow: false, ...more });
export default {
  title: 'fixture', size: [640, 360], fps: 10,
  look: { grain: 0, vignette: 0, paper: 0, backdrop: '#808080' },
  sets: {
    stage: { pieces: {
      far: sq('green.png', [0, 0.3], 0.1, 0),
      red: sq('red.png', [0, 0], 0.2, 0.5),
      near: sq('blue.png', [0, -0.3], 0.1, 1),
    } },
    poses: { pieces: {
      bird: { frames: { a: { src: 'red.png' }, b: { src: 'blue.png', scale: 2 } }, at: [0, 0], h: 0.2, depth: 0.5, shadow: false },
      arm: sq('yellow.png', [0.2, 0], 0.1, 0.5, { parent: 'bird' }),
      tag: sq('cyan.png', [0, 0], 0.05, 0.5),
      word: { text: 'HELLO', font: '700 100px sans-serif', fill: '#ff00ff', at: [0, 0.38], h: 0.2, depth: 0.5, shadow: false },   // clear of the arm
    } },
    sea: { pieces: {
      strip: { src: 'strip.png', box: [0, 180, 640, 180], canvas: [640, 360], depth: 0.5, extend: 'mirror', shadow: false },
      card: { src: 'white.png', at: [0, 0.25], h: 0.2, depth: 0.5, shadow: false },
      dot: { src: 'red.png', at: [0, 0.25], h: 0.08, depth: 0.6, shadow: { x: 0.05, y: 0, blur: 0, opacity: 1 } },
    } },
  },
  shots: [
    { id: 'move', set: 'stage', from: 0, to: 1, act($, cam, t) { $.red.x = -0.4 + 0.8 * t; } },
    { id: 'dolly', set: 'stage', from: 1, to: 2, act($, cam) { cam.x = 0.2; } },
    { id: 'poses', set: 'poses', from: 2, to: 3, act($, cam, t) {
        $.bird.frame = t < 0.5 ? 'a' : 'b';
        $.bird.rot = t < 0.5 ? 0 : 90;
        $.word.reveal = t < 0.5 ? 0 : 1;
        const [x, y] = $.bird.point(0, 0);                      // the top left corner of the bird's picture
        $.tag.x = x; $.tag.y = y;
      } },
    { id: 'sea', set: 'sea', from: 3, to: 4, act($, cam, t) { cam.x = 3 * t; $.strip.scroll = 0.5 * t; } },
    { id: 'mix', set: 'stage', from: 4, to: 5, in: { type: 'dissolve', dur: 0.4 } },
  ],
};
"""


def data(im):
    return im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()   # Pillow 12 renamed it


def centre(im, pick):
    """Mean (x, y) of the pixels that pick(r, g, b) accepts."""
    pts = [(i % im.width, i // im.width) for i, p in enumerate(data(im)) if pick(*p)]
    assert pts, "marker not found in the frame"
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)


def count(im, pick):
    return sum(1 for p in data(im) if pick(*p))


def render(proj, frames, film="film.js"):
    out = proj / "out"
    r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html", "--params", f"film=../{film}",
                        "--frames", ",".join(map(str, frames)), "--out", str(out)], capture_output=True, text=True)
    return r, out


class FilmFrames(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        proj = cls.proj = Path(cls.tmp.name) / "p"
        shutil.copytree(KIT / "engine", proj / "engine")
        for name, colour in {"red": (255, 0, 0), "green": (0, 200, 0), "blue": (0, 0, 255), "yellow": (255, 255, 0), "cyan": (0, 255, 255), "white": (255, 255, 255)}.items():
            Image.new("RGBA", (64, 64), (*colour, 255)).save(proj / f"{name}.png")
        strip = Image.new("RGBA", (640, 180), (0, 0, 0, 0))
        d = ImageDraw.Draw(strip); d.rectangle([0, 40, 319, 179], fill=(255, 0, 0, 255)); d.rectangle([320, 40, 639, 179], fill=(0, 0, 255, 255))
        strip.save(proj / "strip.png")
        (proj / "film.js").write_text(FILM)
        cls.want = [0, 9, 10, 22, 27, 30, 37, 40, 45]
        r, out = render(proj, cls.want)
        assert r.returncode == 0, r.stderr[-3000:]
        cls.log = r.stderr
        cls.f = {}
        for i in cls.want:
            with Image.open(out / f"f{i:05d}.png") as im:
                cls.f[i] = im.convert("RGB")

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_frames_have_the_size_and_count_the_film_asks_for(self):
        self.assertEqual(self.f[0].size, (W, H))
        self.assertIn("50 frames @ 10 fps", self.log)

    def test_a_piece_goes_where_its_shot_puts_it(self):
        self.assertAlmostEqual(centre(self.f[0], RED)[0], W / 2 - 0.4 * H, delta=1.5)
        self.assertAlmostEqual(centre(self.f[9], RED)[0], W / 2 + (-0.4 + 0.8 * 0.9) * H, delta=1.5)
        self.assertAlmostEqual(centre(self.f[0], RED)[1], H / 2, delta=1.5)
        self.assertAlmostEqual(count(self.f[0], RED), (0.2 * H) ** 2, delta=300, msg="a square 0.2 of the frame height")

    def test_pieces_keep_their_place_at_any_depth_until_the_camera_moves(self):
        self.assertAlmostEqual(centre(self.f[0], GREEN)[1], H / 2 - 0.3 * H, delta=1.5)
        self.assertAlmostEqual(centre(self.f[0], BLUE)[1], H / 2 + 0.3 * H, delta=1.5)
        self.assertAlmostEqual(count(self.f[0], GREEN), count(self.f[0], BLUE), delta=200)

    def test_a_cut_starts_the_next_shot_on_its_own_first_frame(self):
        # frame 10 is the first of 'dolly': the camera stands 0.2 to the right, the red square is back in the middle of its sheet
        self.assertAlmostEqual(centre(self.f[10], RED)[0], W / 2 - 0.2 * H, delta=1.5)

    def test_near_sheets_slide_faster_than_far_ones_when_the_camera_travels(self):
        self.assertAlmostEqual(centre(self.f[10], GREEN)[0], W / 2 - 0.2 * H * 12 / 20, delta=1.5)
        self.assertAlmostEqual(centre(self.f[10], BLUE)[0], W / 2 - 0.2 * H * 12 / 4, delta=1.5)

    def test_a_pose_swaps_the_picture_and_keeps_the_pivot(self):
        self.assertGreater(count(self.f[22], RED), 4000)
        self.assertEqual(count(self.f[22], BLUE), 0)
        self.assertEqual(count(self.f[27], RED), 0)
        self.assertAlmostEqual(count(self.f[27], BLUE), (0.4 * H) ** 2, delta=1200, msg="pose b is drawn at twice the size")
        self.assertAlmostEqual(centre(self.f[27], BLUE)[0], W / 2, delta=2)

    def test_a_child_is_carried_by_its_parent(self):
        self.assertAlmostEqual(centre(self.f[22], YELLOW)[0], W / 2 + 0.2 * H, delta=1.5)
        x, y = centre(self.f[27], YELLOW)                      # the bird turned a quarter: the arm is above it now
        self.assertAlmostEqual(x, W / 2, delta=1.5)
        self.assertAlmostEqual(y, H / 2 - 0.2 * H, delta=1.5)

    def test_point_gives_the_frame_position_of_a_picture_point(self):
        x, y = centre(self.f[22], CYAN)
        self.assertAlmostEqual(x, W / 2 - 0.1 * H, delta=1.5)
        self.assertAlmostEqual(y, H / 2 - 0.1 * H, delta=1.5)

    def test_type_is_drawn_and_revealed(self):
        self.assertEqual(count(self.f[22], MAGENTA), 0)
        self.assertGreater(count(self.f[27], MAGENTA), 1500)
        self.assertLess(centre(self.f[27], MAGENTA)[1], H / 2 - 0.2 * H)

    def test_an_extended_strip_reaches_far_beyond_its_picture(self):
        for i in (30, 37):
            row = [self.f[i].getpixel((x, 300)) for x in range(0, W, 8)]
            self.assertFalse(any(BACKDROP(*p) for p in row), f"frame {i}: the strip covers the whole width wherever the camera is")
        self.assertTrue(RED(*self.f[30].getpixel((100, 300))) and BLUE(*self.f[30].getpixel((540, 300))))
        self.assertTrue(BACKDROP(*self.f[30].getpixel((320, 185))), "above the strip's picture nothing is drawn")

    def test_a_piece_casts_its_shadow_on_what_lies_behind(self):
        im = self.f[30]
        self.assertTrue(RED(*im.getpixel((320, 90))))
        self.assertTrue(DARK(*im.getpixel((320 + 22, 90))), "the shadow falls beside the dot, on the white card")
        self.assertTrue(BACKDROP(*im.getpixel((320 + 60, 90))))

    def test_a_dissolve_mixes_both_shots_around_the_cut(self):
        mid = self.f[40].getpixel((320, 180))                  # on the cut: half sea (the grey backdrop here), half stage (the red square)
        for got, want in zip(mid, (191, 64, 64)):
            self.assertAlmostEqual(got, want, delta=12, msg=str(mid))
        self.assertTrue(RED(*self.f[45].getpixel((320, 180))))

    def test_the_same_frame_is_the_same_picture_every_time(self):
        r, out = render(self.proj, [27])
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        with Image.open(out / "f00027.png") as again:
            self.assertEqual(again.convert("RGB").tobytes(), self.f[27].tobytes())


class FilmChecks(unittest.TestCase):
    def test_a_broken_film_is_refused_with_its_reason(self):
        with tempfile.TemporaryDirectory() as tmp:
            proj = Path(tmp) / "p"
            shutil.copytree(KIT / "engine", proj / "engine")
            (proj / "film.js").write_text("export default { size: [64, 36], fps: 10, sets: {}, shots: [{ id: 'a', set: 'nope', from: 0, to: 1 }] };")
            r, _ = render(proj, [0])
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('shot "a" uses set "nope"', r.stderr)


if __name__ == "__main__":
    unittest.main()
