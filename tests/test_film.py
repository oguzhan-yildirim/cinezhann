"""Rendered-frame tests of the film runtime. python3 -m unittest discover -s tests   (needs Chrome; no network)"""
import math
import shutil
import statistics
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
GREYISH = lambda r, g, b: abs(r - g) < 12 and abs(g - b) < 12
MID = lambda r, g, b: GREYISH(r, g, b) and 140 < r < 243              # between the grey backdrop and white: a soft edge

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


COLOURS = {"red": (255, 0, 0), "green": (0, 200, 0), "blue": (0, 0, 255), "yellow": (255, 255, 0), "cyan": (0, 255, 255), "white": (255, 255, 255),
           "magenta": (255, 0, 255)}


def project(proj, film):
    """A project folder: the engine, a film and the flat-colour pictures the fixtures use."""
    shutil.copytree(KIT / "engine", proj / "engine")
    for name, colour in COLOURS.items():
        Image.new("RGBA", (64, 64), (*colour, 255)).save(proj / f"{name}.png")
    strip = Image.new("RGBA", (640, 180), (0, 0, 0, 0))            # clear above row 40, then red | blue
    d = ImageDraw.Draw(strip); d.rectangle([0, 40, 319, 179], fill=(255, 0, 0, 255)); d.rectangle([320, 40, 639, 179], fill=(0, 0, 255, 255))
    strip.save(proj / "strip.png")
    half = Image.new("RGBA", (64, 64), (255, 0, 0, 255))           # red | blue
    ImageDraw.Draw(half).rectangle([32, 0, 63, 63], fill=(0, 0, 255, 255))
    half.save(proj / "half.png")
    Image.new("RGBA", (16, 160), (0, 200, 0, 255)).save(proj / "bar.png")
    Image.new("RGBA", (160, 16), (0, 0, 255, 255)).save(proj / "beam.png")
    (proj / "film.js").write_text(film, encoding="utf-8")
    return proj


def frames_of(proj, want):
    r, out = render(proj, want)
    assert r.returncode == 0, r.stderr[-3000:]
    got = {}
    for i in want:
        with Image.open(out / f"f{i:05d}.png") as im:
            got[i] = im.convert("RGB")
    return got, r.stderr


class FilmFrames(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        proj = cls.proj = project(Path(cls.tmp.name) / "p", FILM)
        cls.f, cls.log = frames_of(proj, [0, 9, 10, 22, 27, 30, 37, 40, 45])

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_frames_have_the_size_and_count_the_film_asks_for(self):
        self.assertEqual(self.f[0].size, (W, H))
        self.assertIn("50 frames @ 10 fps", self.log)
        self.assertIn("shot move: 0.00-1.00 s", self.log)
        self.assertNotIn("undefined", self.log)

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



FILM2 = """
const sq = (src, at, h, depth = 0.5, more = {}) => ({ src, at, h, depth, shadow: false, ...more });
const wall = (src) => ({ pieces: { wall: { src, at: [0, 0], w: 1.8, depth: 0.5, shadow: false } } });
const mono = (text, fill, at, more = {}) => ({ text, font: '700 100px monospace', fill, at, h: 0.2, shadow: false, ...more });
export default {
  title: 'extras', size: [640, 360], fps: 10,
  look: { grain: 0, vignette: 0, paper: 0, backdrop: '#808080', shadow: { x: 0.05, y: 0, blur: 0, opacity: 1 }, sheet: { line: 6 } },
  sets: {
    pool: { pieces: {
      dots: sq('red.png', [0, 0.3], 0.1, 0.5, { copies: 3 }),
      under: sq('blue.png', [0.5, 0.3], 0.2, 0.5, { z: 1 }),
      over: sq('green.png', [0.5, 0.3], 0.1),
      ghost: sq('yellow.png', [-0.5, -0.3], 0.1),
      hidden: sq('magenta.png', [-0.2, -0.3], 0.1),
      half: sq('half.png', [0.1, -0.3], 0.2),
      spin: sq('white.png', [0.5, -0.3], 0.2),
      tinted: sq('white.png', [0, 0], 0.1),
      mark: sq('cyan.png', [0, 0.1], 0.05),
    } },
    deform: { pieces: {
      reed: { src: 'bar.png', at: [0.3, -0.4], h: 0.6, pivot: [0.5, 1], grid: [1, 24], depth: 0.5, shadow: false },
      ribbon: { src: 'beam.png', at: [0, 0.33], w: 0.8, grid: [32, 1], depth: 0.5, shadow: false },
      flag: { src: 'beam.png', at: [-0.8, -0.3], w: 0.8, pivot: [0, 0.5], grid: [32, 1], depth: 0.5, shadow: false },
    } },
    soft: { pieces: {
      soft: sq('white.png', [0, 0.3], 0.2),
      farCard: sq('white.png', [-0.5, -0.2], 0.2, 0),
      midCard: sq('white.png', [0.5, -0.2], 0.2, 0.5),
    } },
    shade: { pieces: {
      wall: sq('white.png', [0, 0], 0.9, 0.4),
      caster: { src: 'red.png', at: [-0.3, 0.3], h: 0.1, depth: 0.6 },
      flyer: { src: 'red.png', at: [-0.3, 0], h: 0.1, depth: 0.6 },
      softy: { src: 'red.png', at: [-0.3, -0.3], h: 0.1, depth: 0.6, shadow: { x: 0.08, blur: 12 } },
      nocast: sq('red.png', [0.3, 0.3], 0.1, 0.6),
    } },
    type: { pieces: {
      word: mono('HHHH', '#ff00ff', [0, 0.3]),
      pair: mono('HH HH', '#00ffff', [0, 0], { by: 'word' }),
      clock: mono('1', '#ffff00', [0, -0.3]),
      tube: mono('H', 'none', [-0.6, -0.3], { stroke: '#00ff00', strokeWidth: 0.04 }),
      comic: mono('HH', '#ff0000', [0.6, -0.3], { stroke: '#0000ff', strokeWidth: 0.3 }),
      long: mono('H', '#ffffff', [0, 0.3], { maxWidth: 0.5, visible: false }),
      high: mono('H\\nH', '#ffffff', [0, 0], { maxHeight: 0.22, visible: false }),
    } },
    wallR: wall('red.png'), wallB: wall('blue.png'),
    sheets: { pieces: { strip: { src: 'strip.png', box: [0, 180, 640, 180], canvas: [640, 360], depth: 0.5, extend: 'mirror', shadow: false } } },
    still: { pieces: { red: sq('red.png', [0, 0], 0.2) } },
  },
  shots: [
    { id: 'pool', set: 'pool', from: 0, to: 1, act($, cam) {
        $.dots.forEach((d, i) => { d.x = -0.5 + 0.2 * i; });
        $.ghost.opacity = 0.5; $.hidden.visible = false; $.half.flip = true; $.spin.rot = 30;
        $.tinted.tint = ['#ff0000', 1];
        $.mark.x = cam.aspect > 1.7 ? 0.2 : -0.2;
      } },
    { id: 'deform', set: 'deform', from: 1, to: 2, act($) {
        $.reed.bend = 90;
        $.ribbon.wave = { amp: 0.08, len: 0.4, phase: 0 };
        $.flag.wave = { amp: 0.08, len: 0.4, phase: 0.25, pin: 1 };
      } },
    { id: 'soft', set: 'soft', from: 2, to: 3, act($, cam) { $.soft.blur = 12; cam.aperture = 1; } },
    { id: 'shade', set: 'shade', from: 3, to: 4, act($) { $.flyer.lift = 3; } },
    { id: 'type', set: 'type', from: 4, to: 5, act($, cam, t) {
        $.word.reveal = t < 0.5 ? 0.5 : 1;
        $.pair.reveal = t < 0.5 ? 0.15 : 1;
        $.clock.text = t < 0.5 ? '1' : '1111';
      } },
    { id: 'redwall', set: 'wallR', from: 5, to: 6 },
    { id: 'bluewall', set: 'wallB', from: 6, to: 7, in: { type: 'whip', dur: 0.4 } },
    { id: 'sheets', set: 'sheets', from: 7, to: 8, act($, cam, t) { cam.k = 0.5; cam.sheets = t < 0.5 ? 0 : 1; } },
    { id: 'shake', set: 'still', from: 8, to: 9, act($, cam) { cam.shake = 4; } },
    { id: 'room', set: 'type', from: 9, to: 10, act($, cam, t) {
        for (const n of ['word', 'pair', 'clock', 'tube', 'comic']) $[n].visible = false;
        $.long.visible = $.high.visible = true;
        $.long.text = t < 0.5 ? 'HH' : 'HHHHHHHHHHHHHHHHHHHH';
      } },
  ],
};
"""


def around(im, cx, cy, half):
    return im.crop((cx - half, cy - half, cx + half, cy + half))


def cells(im, pick, n):
    """The span of the pixels pick() accepts, cut into n equal columns: [(x0, x1), ...]."""
    xs = [i % im.width for i, p in enumerate(data(im)) if pick(*p)]
    x0, x1 = min(xs), max(xs) + 1
    return [(x0 + (x1 - x0) * k // n, x0 + (x1 - x0) * (k + 1) // n) for k in range(n)]


def column(im, cell):
    return im.crop((cell[0], 0, cell[1], im.height))


class FilmExtras(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.proj = project(Path(cls.tmp.name) / "p", FILM2)
        cls.f, cls.log = frames_of(cls.proj, [5, 15, 25, 35, 42, 47, 57, 60, 63, 72, 77, 81, 84, 87, 92, 97])

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_copies_make_a_pool_of_the_same_piece(self):
        im = self.f[5]
        for x in (140, 212, 284):
            self.assertTrue(RED(*im.getpixel((x, 72))), x)
        self.assertAlmostEqual(count(im.crop((0, 0, 320, 130)), RED), 3 * 36 * 36, delta=300)

    def test_z_puts_a_piece_above_later_ones_on_the_same_sheet(self):
        self.assertTrue(BLUE(*self.f[5].getpixel((500, 72))))
        self.assertEqual(count(self.f[5], GREEN), 0)

    def test_opacity_visible_and_flip(self):
        im = self.f[5]
        for got, want in zip(im.getpixel((140, 288)), (191, 191, 64)):
            self.assertAlmostEqual(got, want, delta=6)
        self.assertEqual(count(im, MAGENTA), 0)
        self.assertTrue(BLUE(*im.getpixel((338, 288))) and RED(*im.getpixel((374, 288))), "flipped: the blue half is on the left now")

    def test_a_turned_piece_has_smooth_edges(self):
        self.assertGreater(count(around(self.f[5], 500, 288, 60), MID), 100)

    def test_tint_and_the_frame_aspect(self):
        self.assertTrue(RED(*self.f[5].getpixel((320, 180))), "a white card tinted red")
        self.assertTrue(CYAN(*self.f[5].getpixel((392, 144))), "act() can read cam.aspect")

    def test_bend_curls_a_piece_around_its_pivot(self):
        im = self.f[15]
        self.assertTrue(GREEN(*im.getpixel((301, 187))), "a quarter turn of bend lays the tip to the left, a quarter circle away")
        self.assertTrue(BACKDROP(*im.getpixel((428, 126))), "where the top of the straight piece would be")
        self.assertTrue(GREEN(*im.getpixel((428, 318))), "the foot stays on the pivot")

    def test_a_wave_runs_along_a_piece_and_can_be_pinned_at_the_pivot(self):
        im = self.f[15]
        self.assertTrue(BLUE(*im.getpixel((356, 32))) and BLUE(*im.getpixel((284, 90))), "crest and trough, a quarter wave from the middle")
        self.assertTrue(BACKDROP(*im.getpixel((356, 61))))
        self.assertTrue(BLUE(*im.getpixel((36, 288))), "the pinned end does not move")
        self.assertTrue(BLUE(*im.getpixel((314, 317))) and BACKDROP(*im.getpixel((314, 282))), "the free end swings the full amount")

    def test_blur_spreads_a_piece_and_keeps_its_middle(self):
        im = self.f[25]
        self.assertGreater(count(around(im, 320, 72, 50), MID), 800)
        self.assertGreater(min(im.getpixel((320, 72))), 240)

    def test_the_aperture_softens_sheets_away_from_the_focus(self):
        im = self.f[25]
        self.assertGreater(count(around(im, 140, 252, 55), MID), 800, "the far card is out of focus")
        self.assertLess(count(around(im, 500, 252, 55), MID), 450, "the card on the focus sheet stays sharp")

    def test_the_look_gives_every_piece_a_shadow_unless_it_opts_out(self):
        im = self.f[35]
        self.assertTrue(DARK(*im.getpixel((239, 72))), "the caster's shadow, thrown 0.05 to the right on the wall")
        self.assertGreater(min(im.getpixel((455, 72))), 240, "shadow: false casts none")

    def test_lift_throws_the_shadow_farther(self):
        im = self.f[35]
        self.assertTrue(DARK(*im.getpixel((266, 180))))
        self.assertGreater(min(im.getpixel((239, 180))), 240, "the wall shows between the lifted piece and its shadow")

    def test_a_shadow_can_be_soft(self):
        im = self.f[35]
        self.assertLess(max(im.getpixel((246, 288))), 110, "the middle of the shadow")
        self.assertGreater(count(im.crop((232, 258, 280, 318)), lambda r, g, b: GREYISH(r, g, b) and 60 < r < 235), 250)

    def test_letters_arrive_one_after_another(self):
        full, part = self.f[47], self.f[42]
        c = cells(full, MAGENTA, 4)
        self.assertGreater(count(column(full, c[3]), MAGENTA), 300)
        self.assertEqual(count(column(part, c[3]), lambda r, g, b: r > 140 and g < 120), 0, "half way through, the last letter has not started")
        self.assertGreater(count(column(part, c[0]), MAGENTA), 0.9 * count(column(full, c[0]), MAGENTA), "and the first one is in")

    def test_words_can_arrive_whole(self):
        full, part = self.f[47], self.f[42]
        c = cells(full, CYAN, 5)                                 # H H _ H H
        self.assertEqual(count(column(part, c[3]), CYAN) + count(column(part, c[4]), CYAN), 0, "the second word has not started")
        y0, y1 = centre(column(part, c[0]), CYAN)[1], centre(column(part, c[1]), CYAN)[1]
        self.assertAlmostEqual(y0, y1, delta=0.75, msg="the letters of a word move together")
        self.assertGreater(y0, centre(column(full, c[0]), CYAN)[1] + 4, "and are still on their way up")

    def test_the_text_of_a_piece_can_change_while_the_film_runs(self):
        self.assertGreater(count(self.f[42], YELLOW), 100)
        self.assertGreater(count(self.f[47], YELLOW), 3 * count(self.f[42], YELLOW))

    def test_letters_can_be_a_line_alone(self):
        tube = self.f[47].crop((60, 240, 148, 336))
        green = [(i % tube.width, i // tube.width) for i, p in enumerate(data(tube)) if p[1] > 170 and p[0] < 110]
        self.assertGreater(len(green), 60, "the outline of the letter")
        bar = [y for x, y in green if x == sum(p[0] for p in green) // len(green)]       # the crossbar of the H, half way across
        self.assertTrue(BACKDROP(*tube.getpixel((sum(p[0] for p in green) // len(green), (min(bar) + max(bar)) // 2))), "and nothing inside it")

    def test_letters_can_wear_an_outline_that_leaves_their_neighbours_alone(self):
        comic = self.f[47].crop((330 + 110, 230, 640, 346))
        red, blue = (sorted(i % comic.width for i, p in enumerate(data(comic)) if pick(*p)) for pick in (RED, BLUE))
        self.assertGreater(len(blue), 200)
        self.assertLess(blue[0], red[0] - 5, "the line goes around the letters")
        self.assertGreater(blue[-1], red[-1] + 5)
        left, right = cells(comic, RED, 2)
        self.assertAlmostEqual(count(column(comic, left), RED), count(column(comic, right), RED), delta=0.08 * count(column(comic, right), RED),
                               msg="the line of the second letter does not run over the first")

    def test_type_that_is_larger_than_its_room_is_set_smaller(self):
        def box(im):
            pts = [(i % im.width, i // im.width) for i, p in enumerate(data(im)) if min(p) > 128]
            return [f(p[k] for p in pts) for k in (0, 1) for f in (min, max)]
        short, long = (box(self.f[i].crop((0, 0, 640, 110))) for i in (92, 97))
        self.assertAlmostEqual(short[1] - short[0], 80, delta=12, msg="two letters have room: they keep their size")
        self.assertAlmostEqual(long[1] - long[0], 0.5 * 640, delta=8, msg="twenty are as wide as maxWidth, half of the frame")
        self.assertAlmostEqual((long[0] + long[1]) / 2, 320, delta=2, msg="and still in their place")
        two = box(self.f[97].crop((0, 110, 640, 360)))
        self.assertLess(two[3] - two[2], 0.22 * 360, "two lines, no higher than maxHeight")
        self.assertGreater(two[3] - two[2], 0.15 * 360)

    def test_a_whip_carries_one_shot_out_and_the_next_one_in(self):
        self.assertTrue(RED(*self.f[57].getpixel((580, 180))), "before the window the old shot is alone")
        mid = self.f[60]
        self.assertTrue(RED(*mid.getpixel((60, 180))) and BLUE(*mid.getpixel((580, 180))), "on the cut the seam crosses the middle of the frame")
        self.assertTrue(BLUE(*self.f[63].getpixel((60, 180))))

    def test_sheets_show_a_layer_as_a_sheet_and_trim_what_reaches_past_it(self):
        off, on = self.f[72], self.f[77]
        self.assertFalse(BACKDROP(*off.getpixel((40, 250))), "pulled back, the extended strip still fills the width")
        self.assertTrue(BACKDROP(*off.getpixel((320, 91))))
        self.assertTrue(BACKDROP(*on.getpixel((40, 250))), "as a sheet it ends where the canvas of its picture ends")
        self.assertTrue(RED(*on.getpixel((300, 250))))
        self.assertGreater(min(on.getpixel((320, 91))), 180, "the outline of the sheet")

    def test_shake_moves_the_frame_a_little_and_differently_over_time(self):
        at = [centre(self.f[i], RED) for i in (81, 84, 87)]
        far = [math.hypot(x - W / 2, y - H / 2) for x, y in at]
        self.assertGreater(max(far), 0.5)
        self.assertLess(max(far), 14)
        self.assertGreater(max(math.dist(a, b) for a in at for b in at), 0.2)


LOOK = """export default { size: [640, 360], fps: 10, look: { backdrop: '#808080', LOOK },
  sets: { s: { pieces: { red: { src: 'red.png', at: [0, 0], h: 0.2, depth: 0.5, shadow: false } } } },
  shots: [{ id: 'a', set: 's', from: 0, to: 1 }] };"""


def levels(im, cx, cy, half=10):
    return [p[1] for p in data(around(im, cx, cy, half))]


class FilmLook(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def film(self, look, frames):
        self.proj = project(Path(self.tmp.name) / "p", LOOK.replace("LOOK", look))
        return frames_of(self.proj, frames)[0]

    def test_vignette_grade_and_paper(self):
        f = self.film("grain: 0, vignette: 0.5, paper: 0.5, grade: { saturation: 0 }", [0, 5])
        flat, corner = levels(f[0], 250, 100), levels(f[0], 10, 10)
        self.assertLess(statistics.mean(corner), statistics.mean(flat) - 30, "the corners are darker")
        self.assertTrue(GREYISH(*f[0].getpixel((320, 180))), "saturation 0 leaves no colour in the red square")
        self.assertGreater(statistics.pstdev(flat), 1.5, "paper has a tooth")
        self.assertEqual(f[0].tobytes(), f[5].tobytes(), "and it stays put from frame to frame")

    def test_grain_changes_every_frame_and_is_still_repeatable(self):
        f = self.film("grain: 0.1, vignette: 0, paper: 0", [0, 5])
        self.assertGreater(statistics.pstdev(levels(f[0], 250, 100)), 2)
        self.assertNotEqual(f[0].tobytes(), f[5].tobytes())
        again = frames_of(self.proj, [5])[0]
        self.assertEqual(again[5].tobytes(), f[5].tobytes())


    def test_on_twos_the_pieces_hold_each_pose_two_frames_and_the_camera_does_not(self):
        film = """export default { size: [640, 360], fps: 10, look: { backdrop: '#808080', grain: 0, vignette: 0, steps: 2 },
  sets: { s: { pieces: {
    red: { src: 'red.png', at: [0, 0], h: 0.1, depth: 0.5, shadow: false },
    green: { src: 'green.png', at: [0, 0.3], h: 0.1, depth: 0.5, shadow: false } } } },
  shots: [{ id: 'a', set: 's', from: 0, to: 1, act($, cam, t) { $.red.x = -0.4 + 0.8 * t; cam.x = 0.3 * t; } }] };"""
        self.proj = project(Path(self.tmp.name) / "p", film)
        f = frames_of(self.proj, [2, 3, 4])[0]
        gap = {i: centre(f[i], RED)[0] - centre(f[i], GREEN)[0] for i in f}
        self.assertAlmostEqual(gap[2], gap[3], delta=0.6, msg="frames 2 and 3 show one pose")
        self.assertGreater(abs(gap[4] - gap[3]), 10, "frame 4 is the next pose")
        self.assertGreater(abs(centre(f[3], GREEN)[0] - centre(f[2], GREEN)[0]), 3, "the camera still moves every frame")

    def test_a_tall_frame_keeps_the_actor_and_the_wide_one_is_untouched(self):
        film = """export default ({ keep }) => ({ size: [640, 360], fps: 10, look: { backdrop: '#808080', grain: 0, vignette: 0 },
  sets: { s: { pieces: { red: { src: 'red.png', at: [0.6, 0], h: 0.1, depth: 0.5, shadow: false },
                         green: { src: 'green.png', at: [-0.6, 0.3], h: 0.1, depth: 0.5, shadow: false } } } },
  shots: [{ id: 'kept', set: 's', from: 0, to: 1, act($, cam) { keep(cam, [$.red.point(0.5, 0.5)]); } },
          { id: 'plain', set: 's', from: 1, to: 2 }] });"""
        proj = project(Path(self.tmp.name) / "p", film)

        def frames(params, want):
            out = proj / ("out" + params.replace("&", "_").replace("=", ""))
            r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html",
                                "--params", "film=../film.js" + params, "--frames", ",".join(map(str, want)), "--out", str(out)],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr[-2000:])
            return {i: Image.open(out / f"f{i:05d}.png").convert("RGB") for i in want}

        tall = frames("&w=180&h=320", [5, 15])
        self.assertGreater(count(tall[5], RED), 100, "the tall frame pans to the red actor")
        self.assertEqual(count(tall[15], RED), 0, "a shot without keep is a plain centre crop")
        wide = frames("", [5, 15])
        self.assertEqual(wide[5].tobytes(), wide[15].tobytes(), "in the frame it was composed for, keep changes nothing")

class FilmChecks(unittest.TestCase):
    def test_a_broken_film_is_refused_with_its_reason(self):
        with tempfile.TemporaryDirectory() as tmp:
            proj = project(Path(tmp) / "p", "export default { size: [64, 36], fps: 10, sets: {}, shots: [{ id: 'a', set: 'nope', from: 0, to: 1 }] };")
            r, _ = render(proj, [0])
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('shot "a" uses set "nope"', r.stderr)

    def refused(self, film, files=()):
        with tempfile.TemporaryDirectory() as tmp:
            proj = project(Path(tmp) / "p", film)
            for src, name in files:
                shutil.copy(proj / src, proj / name)              # a file, or one of the fixtures
            r, out = render(proj, [0])
            return r, (Image.open(out / "f00000.png").convert("RGB") if r.returncode == 0 else None)

    def test_a_pose_the_piece_does_not_have_stops_the_render(self):
        r, _ = self.refused("""export default { size: [64, 36], fps: 10,
          sets: { s: { pieces: { bird: { frames: { a: 'red.png', b: 'blue.png' }, at: [0, 0], h: 0.2 } } } },
          shots: [{ id: 'a', set: 's', from: 0, to: 1, act($) { $.bird.frame = 'nope'; } }] };""")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('piece "bird" has no pose "nope" (it has: a, b)', r.stderr)

    def test_a_film_can_be_a_function_of_the_kit_helpers(self):
        r, im = self.refused("""export default ({ lerp, MOTION, layers }) => {
          const art = layers({ canvas: [640, 360], pieces: { red: { src: 'red.png', box: [288, 148, 64, 64] } } }, '');
          return { size: [640, 360], fps: 10, look: { backdrop: '#808080', grain: 0, vignette: 0 },
            sets: { s: { pieces: { red: { ...art.red, depth: 0.5, shadow: false } } } },
            shots: [{ id: 'a', set: 's', from: 0, to: 1, act($, cam, t) { $.red.x = lerp(-0.2, 0.2, MOTION.at(t, 0, 1)); } }] };
        };""")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        x, y = centre(im, RED)
        self.assertAlmostEqual(x, W / 2 - 0.2 * H, delta=1.5)
        self.assertAlmostEqual(y, H / 2, delta=1.5)

    def test_put_moves_a_piece_so_that_a_point_of_its_picture_lands_where_asked(self):
        r, im = self.refused("""export default { size: [640, 360], fps: 10, look: { backdrop: '#808080', grain: 0, vignette: 0 },
          sets: { s: { pieces: { red: { src: 'red.png', at: [0, 0], h: 0.2, depth: 0.5, shadow: false } } } },
          shots: [{ id: 'a', set: 's', from: 0, to: 1, act($) { $.red.rot = 90; $.red.put(0, 0, 0.3, 0.1); } }] };""")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        x, y = centre(im, RED)                                  # turned a quarter, the picture's top left corner is the lower left one
        self.assertAlmostEqual(x, W / 2 + 0.4 * H, delta=1.5)
        self.assertAlmostEqual(y, H / 2 - 0.2 * H, delta=1.5)

    def test_a_screen_piece_stays_on_the_glass_whatever_the_camera_does(self):
        r, im = self.refused("""export default { size: [640, 360], fps: 10, look: { backdrop: '#808080', grain: 0, vignette: 0 },
          sets: { s: { pieces: {
            label: { src: 'blue.png', at: [0.5, -0.2], h: 0.1, depth: 0.45, screen: true, shadow: false },
            behind: { src: 'cyan.png', at: [-0.5, -0.2], h: 0.1, depth: 0.3, screen: true, shadow: false },
            wall: { src: 'green.png', at: [0, 0], h: 9, depth: 0.4, shadow: false },
            world: { src: 'red.png', at: [0, 0.2], h: 0.1, depth: 0.5, shadow: false } } } },
          shots: [{ id: 'a', set: 's', from: 0, to: 1, act($, cam) { cam.x = 0.3; cam.k = 2; cam.orbit = 25; cam.roll = 10; cam.aperture = 1; } }] };""")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        x, y = centre(im, BLUE)
        self.assertAlmostEqual(x, W / 2 + 0.5 * H, delta=1.5)
        self.assertAlmostEqual(y, H / 2 + 0.2 * H, delta=1.5)
        self.assertAlmostEqual(count(im, BLUE), (0.1 * H) ** 2, delta=150, msg="its size is the frame's, and it stays sharp")
        self.assertGreater(abs(centre(im, RED)[0] - W / 2), 40, "the piece in the world went with the camera")
        self.assertEqual(count(im, CYAN), 0, "depth still orders it: the wall is nearer than this one, so things can pass in front of a title")

    def test_a_picture_may_have_any_name(self):
        names = {"%50 indirim.png": "red.png", "100%.png": "blue.png", "çay #2.png": "yellow.png"}      # %50 is not a P, # ends no address
        r, im = self.refused("export default { size: [640, 360], fps: 10, look: { backdrop: '#808080', grain: 0, vignette: 0 }, sets: { s: { pieces: {"
                             + ", ".join(f"p{i}: {{ src: '{n}', at: [{0.4 * i - 0.4}, 0], h: 0.2, shadow: false }}" for i, n in enumerate(names))
                             + "} } }, shots: [{ id: 'a', set: 's', from: 0, to: 1 }] };", [(src, n) for n, src in names.items()])
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        for colour in (RED, BLUE, YELLOW):
            self.assertAlmostEqual(count(im, colour), (0.2 * H) ** 2, delta=300)

    TYPE = """export default { size: [640, 360], fps: 10, look: { backdrop: '#808080' }, FONTS
      sets: { s: { pieces: {
        ours: { text: 'HHHH', font: 'Film Face', weight: 800, fill: '#ff00ff', at: [0, 0.25], h: 0.2, shadow: false },
        other: { text: 'HHHH', font: 'No Such Face', weight: 800, fill: '#00ffff', at: [0, -0.25], h: 0.2, shadow: false } } } },
      shots: [{ id: 'a', set: 's', from: 0, to: 1 }] };"""

    def test_a_film_brings_its_own_fonts(self):
        font = KIT / "examples" / "valley" / "fonts" / "Inter-ExtraBold.woff2"
        r, im = self.refused(self.TYPE.replace("FONTS", "fonts: [{ family: 'Film Face', src: 'face.woff2', weight: 800 }],"), [(font, "face.woff2")])
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        ours, other = count(im, MAGENTA), count(im, CYAN)
        self.assertGreater(ours, 1500)
        self.assertGreater(abs(ours - other), 0.03 * ours, "the film's face is not the fallback face")

    def test_a_font_that_cannot_be_loaded_stops_the_render(self):
        r, _ = self.refused(self.TYPE.replace("FONTS", "fonts: [{ family: 'Film Face', src: 'fonts/none.woff2' }],"))
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('cannot load the font "Film Face" from fonts/none.woff2', r.stderr)



CAPTIONED = """export default { size: [320, 180], fps: 10, look: { backdrop: '#204060', grain: 0, vignette: 0 },
  captions: { h: 0.09, fill: '#ffffff', stroke: '#000000', y: -0.36, by: 'word',
    cues: [{ start: 0.5, end: 1.5, lines: ['one two three four'] }, { start: 2.0, end: 2.6, lines: ['five'] }] },
  sets: { s: { pieces: {} } },
  shots: [{ id: 'a', set: 's', from: 0, to: 1.0 }, { id: 'b', set: 's', from: 1.0, to: 3.0, act(_, cam, t) { cam.k = 1 + t; } }] };"""
WHITE = lambda r, g, b: r > 200 and g > 200 and b > 200


class FilmCaptions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.proj = project(Path(cls.tmp.name) / "c", CAPTIONED)
        cls.f, _ = frames_of(cls.proj, [3, 6, 9, 13, 18, 22, 27])

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_a_caption_shows_only_while_its_cue_lasts(self):
        bottom = lambda im: count(im.crop((0, 130, 320, 180)), WHITE)
        self.assertEqual(bottom(self.f[3]), 0, "before the first cue")
        self.assertGreater(bottom(self.f[13]), 40, "during it, across a cut")
        self.assertEqual(bottom(self.f[18]), 0, "between cues")
        self.assertGreater(bottom(self.f[22]), 10, "the next cue")
        self.assertEqual(bottom(self.f[27]), 0, "after the last")

    def test_words_arrive_as_they_are_spoken(self):
        early, late = (count(self.f[i].crop((0, 130, 320, 180)), WHITE) for i in (6, 13))
        self.assertGreater(early, 0)
        self.assertLess(early, late * 0.6, "a word at a time, not the whole line at once")

    def test_captions_sit_on_top_of_the_film_and_ignore_the_camera(self):
        a, b = self.f[9].crop((0, 130, 320, 180)), self.f[13].crop((0, 130, 320, 180))
        ca, cb = centre(a, WHITE), centre(b, WHITE)
        self.assertAlmostEqual(ca[1], cb[1], delta=2, msg="the same height before and after the cut and the dolly")
        self.assertLess(count(self.f[13].crop((0, 0, 320, 120)), WHITE), 5, "and only at the bottom")

    def test_the_film_rules_are_said_when_the_film_loads(self):
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(self.proj), "--page", "engine/film.html",
                            "--params", "film=../film.js", "--probe"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        self.assertIn('check: give every shot a size', r.stderr)

    def test_captions_can_be_left_out_of_a_render(self):
        out = self.proj / "nocap"
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(self.proj), "--page", "engine/film.html",
                            "--params", "film=../film.js&captions=0", "--frames", "13", "--out", str(out)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        with Image.open(out / "f00013.png") as im:
            self.assertEqual(count(im.convert("RGB").crop((0, 130, 320, 180)), WHITE), 0)


# A film that loses its WebGL context on every frame of shot b, the way a Chrome whose GPU process failed to start does.
class SomeShots(unittest.TestCase):
    """?shots=poses,dolly: a render of these shots alone, for the shot being worked on."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.proj = project(Path(cls.tmp.name) / "s", FILM.replace("shots: [", "sound(S) { S.tone({ at: 0, dur: 1, f: 300 }); S.tone({ at: 1, dur: 1, f: 900 }); }, shots: [", 1))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_the_shots_asked_for_are_drawn_as_they_are_in_the_film(self):
        whole, _ = frames_of(self.proj, [10, 20, 29])
        r, out = render(self.proj, [0, 10, 19], film="film.js&shots=poses,dolly")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        for n, f in ((0, 10), (10, 20), (19, 29)):
            with Image.open(out / f"f{n:05d}.png") as im:
                self.assertEqual(im.convert("RGB").tobytes(), whole[f].tobytes(), f"frame {n} of the part is frame {f} of the film")
        self.assertIn("20 frames", r.stderr)
        self.assertIn("shot dolly: 0.00-1.00 s", r.stderr)
        self.assertIn("shot poses: 1.00-2.00 s", r.stderr)
        self.assertNotIn("shot sea", r.stderr)

    def test_their_sound_comes_with_them(self):
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(self.proj), "--page", "engine/film.html", "--params", "film=../film.js&shots=dolly",
                            "--audio", str(self.proj / "out.wav")], capture_output=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        rate, _, left, _ = wav(self.proj / "out.wav")
        self.assertEqual(len(left), rate, "one second of the five")
        self.assertAlmostEqual(crossings(window(left, rate, 0.2, 0.8)) / 2 / 0.6, 900, delta=10)

    def test_a_shot_that_is_not_there_is_said(self):
        r, _ = render(self.proj, [0], film="film.js&shots=pozes")
        self.assertNotEqual(r.returncode, 0)
        self.assertRegex(r.stderr, r'no shot "pozes".*move, dolly, poses')


class Shutter(unittest.TestCase):
    """?shutter=8: each frame is the mean of 8 moments while the shutter is open (motion blur)."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.proj = project(Path(cls.tmp.name) / "b", FILM)
        cls.sharp, _ = frames_of(cls.proj, [5, 10])
        r, out = render(cls.proj, [5, 10], film="film.js&shutter=8")
        assert r.returncode == 0, r.stderr[-2000:]
        cls.open = {i: Image.open(out / f"f{i:05d}.png").convert("RGB") for i in (5, 10)}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_what_moves_is_smeared_along_its_way_and_stays_in_its_place(self):
        sharp, smeared = self.sharp[5], self.open[5]
        row = [smeared.getpixel((x, H // 2)) for x in range(W)]
        soft = [x for x, p in enumerate(row) if 20 < 255 - abs(p[0] - 255) - 128 < 110 and p[1] > 14]        # between the red piece and the grey behind it
        self.assertGreater(len(soft), 14, "half a frame of its way (14 px) is spread over both edges")
        full = lambda r, g, b: r > 250 and g < 5                      # red the whole time the shutter is open: 72 px less the 14 of its way
        self.assertEqual(count(sharp, full), 72 * 72)
        self.assertAlmostEqual(count(smeared, full) / 72, 72 - 14, delta=2.5)
        self.assertAlmostEqual(centre(smeared, RED)[0], centre(sharp, RED)[0], delta=1)
        self.assertEqual(count(smeared, GREEN), count(sharp, GREEN), "what stands still stays sharp")

    def test_the_shutter_does_not_look_across_a_cut(self):
        a, b = self.sharp[10], self.open[10]                         # the first frame of the next shot, where nothing moves
        self.assertLessEqual(max(abs(x - y) for x, y in zip(a.tobytes(), b.tobytes())), 2)


LOSES = """export default { size: [320, 180], fps: 10, look: { backdrop: '#204060', grain: 0, vignette: 0 },
  sets: { s: { pieces: {} } },
  shots: [{ id: 'a', set: 's', from: 0, to: 1.0 }, { id: 'b', set: 's', from: 1.0, to: 2.0, act() {
    document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context')?.loseContext(); } }] };"""


class LostContext(unittest.TestCase):
    """A lost WebGL context draws black frames without an error; a render must never ship them."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.proj = project(Path(cls.tmp.name) / "l", LOSES)
        cls.r, cls.out = render(cls.proj, [3, 13])

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_the_render_fails_instead_of_writing_a_black_frame(self):
        self.assertNotEqual(self.r.returncode, 0, self.r.stderr[-2000:])
        self.assertIn("WebGL context lost", self.r.stderr)
        self.assertFalse((self.out / "f00013.png").exists(), "the black frame was written")

    def test_frames_before_the_loss_are_real(self):
        with Image.open(self.out / "f00003.png") as im:
            self.assertEqual(im.convert("RGB").getpixel((5, 5)), (32, 64, 96))

    def test_the_worker_gets_a_new_chrome_before_giving_up(self):
        self.assertIn("starting a new Chrome (1/3)", self.r.stderr)
        self.assertIn("starting a new Chrome (3/3)", self.r.stderr)


def wav(path):
    """(rate, channels, [samples of channel 0], [samples of channel 1]) of a 32-bit float or 16-bit WAV."""
    import struct
    b = Path(path).read_bytes()
    assert b[:4] == b"RIFF" and b[8:12] == b"WAVE", "not a WAV file"
    i, fmt, raw = 12, None, None
    while i < len(b):
        tag, size = b[i:i + 4], struct.unpack("<I", b[i + 4:i + 8])[0]
        if tag == b"fmt ":
            fmt = struct.unpack("<HHIIHH", b[i + 8:i + 24])
        elif tag == b"data":
            raw = b[i + 8:i + 8 + size]
        i += 8 + size + (size & 1)
    kind, ch, rate, _, _, bits = fmt
    vals = struct.unpack(f"<{len(raw) // 4}f", raw) if kind == 3 else [v / 32768 for v in struct.unpack(f"<{len(raw) // 2}h", raw)]
    return rate, ch, list(vals[0::ch]), list(vals[1::ch]) if ch > 1 else list(vals)


def rms(xs):
    return math.sqrt(sum(x * x for x in xs) / max(1, len(xs)))


def window(xs, rate, a, b):
    return xs[int(a * rate):int(b * rate)]


def crossings(xs):
    return sum(1 for x, y in zip(xs, xs[1:]) if (x < 0) != (y < 0))


def pitch(xs, rate, lo=80, hi=2000):
    """The fundamental of a harmonic sound: the lag where the signal best matches itself (autocorrelation)."""
    best, lag = -1e9, None
    for k in range(int(rate / hi), int(rate / lo)):
        c = sum(x * y for x, y in zip(xs, xs[k:])) / (len(xs) - k)
        if c > best:
            best, lag = c, k
    return rate / lag


SOUND = """export default { size: [64, 36], fps: 10, look: { backdrop: '#808080' },
  sets: { s: { pieces: {} } },
  shots: [{ id: 'a', set: 's', from: 0, to: 1 }],
  SOUND };"""


class FilmSound(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.n = 0

    def sound(self, body):
        """Render the sound of a 1 s film whose sound(S) is `body`; returns the WAV's (rate, channels, left, right)."""
        self.n += 1
        proj = project(Path(self.tmp.name) / f"p{self.n}", SOUND.replace("SOUND", f"sound(S) {{ {body} }}"))
        out = proj / "out.wav"
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html", "--params", "film=../film.js",
                            "--audio", str(out)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-3000:])
        self.log = r.stderr
        return (*wav(out), out)

    def test_a_tone_sounds_when_and_as_long_as_the_film_says(self):
        rate, ch, left, right, _ = self.sound("S.tone({ at: 0.5, dur: 0.2, f: 440, gain: -6 });")
        self.assertEqual((rate, ch), (48000, 2))
        self.assertEqual(len(left), 48000, "as long as the film")
        self.assertLess(rms(window(left, rate, 0, 0.48)), 1e-4, "silent before")
        self.assertGreater(rms(window(left, rate, 0.55, 0.65)), 0.1, "sounding")
        self.assertLess(rms(window(left, rate, 0.75, 1)), 1e-4, "and silent after")
        self.assertAlmostEqual(crossings(window(left, rate, 0.55, 0.65)) / 2 / 0.1, 440, delta=15)

    def sine(self, name, f, secs=1.0, amp=0.5):
        """A mono 48 kHz 16-bit WAV of a sine, written where the next film will be made."""
        import struct
        n = int(48000 * secs)
        data = b"".join(struct.pack("<h", int(32767 * amp * math.sin(2 * math.pi * f * i / 48000))) for i in range(n))
        self.files = getattr(self, "files", {})
        self.files[name] = b"RIFF" + struct.pack("<I", 36 + len(data)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, 48000, 96000, 2, 16) + \
            b"data" + struct.pack("<I", len(data)) + data

    def test_an_instrument_plays_a_note_from_its_nearest_take(self):
        self.sine("a4.wav", 440)
        self.sine("c4.wav", 261.63)
        orig = project

        def with_takes(proj, film):
            orig(proj, film)
            for name, b in self.files.items():
                (proj / name).write_bytes(b)
            return proj
        globals()["project"] = with_takes
        try:
            rate, _, left, _, _ = self.sound("const sax = S.instrument({ pitched: true, takes: [{ src: 'a4.wav', note: 69 }, { src: 'c4.wav', note: 60 }] });"
                                             "sax(0.1, { note: 'E5', dur: 0.3 }); sax(0.6, { note: 62, dur: 0.3 });")
        finally:
            globals()["project"] = orig
        self.assertAlmostEqual(crossings(window(left, rate, 0.15, 0.35)) / 2 / 0.2, 659.3, delta=12, msg="E5 from the A4 take")
        self.assertAlmostEqual(crossings(window(left, rate, 0.65, 0.85)) / 2 / 0.2, 293.7, delta=8, msg="D4 from the C4 take")
        self.assertLess(rms(window(left, rate, 0.42, 0.58)), 1e-3, "each note as long as asked")

    def test_a_drum_hit_takes_its_loudness_and_turns_among_its_takes(self):
        for name, f in (("soft.wav", 300), ("hardA.wav", 600), ("hardB.wav", 900)):
            self.sine(name, f)
        orig = project

        def with_takes(proj, film):
            orig(proj, film)
            for name, b in self.files.items():
                (proj / name).write_bytes(b)
            return proj
        globals()["project"] = with_takes
        try:
            rate, _, left, _, _ = self.sound("const drum = S.instrument({ pitched: false, takes: [{ src: 'soft.wav', vel: 0.5 },"
                                             " { src: 'hardA.wav', vel: 1 }, { src: 'hardB.wav', vel: 1 }] });"
                                             "drum(0.05, { vel: 0.7, dur: 0.2 }); drum(0.35, { dur: 0.2 }); drum(0.65, { dur: 0.2 });")
        finally:
            globals()["project"] = orig
        hz = lambda a: crossings(window(left, rate, a, a + 0.15)) / 2 / 0.15
        self.assertAlmostEqual(hz(0.07), 300, delta=15, msg="vel 0.7: the soft take")
        self.assertAlmostEqual(hz(0.37), 600, delta=15, msg="full: a hard take")
        self.assertAlmostEqual(hz(0.67), 900, delta=15, msg="and the next one after it")

    def test_a_pitch_can_glide(self):
        rate, _, left, _, _ = self.sound("S.tone({ at: 0, dur: 1, f: [[0, 200], [1, 800]] });")
        self.assertAlmostEqual(crossings(window(left, rate, 0.05, 0.15)) / 2 / 0.1, 260, delta=25)
        self.assertAlmostEqual(crossings(window(left, rate, 0.85, 0.95)) / 2 / 0.1, 740, delta=25)

    def test_pan_puts_a_sound_on_one_side(self):
        rate, _, left, right, _ = self.sound("S.tone({ at: 0, dur: 1, f: 300, pan: -1 });")
        self.assertGreater(rms(window(left, rate, 0.2, 0.8)), 0.1)
        self.assertLess(rms(window(right, rate, 0.2, 0.8)), 1e-3)

    def test_noise_is_seeded_so_the_sound_of_a_film_never_changes(self):
        a = self.sound("S.noise({ at: 0.1, dur: 0.5, seed: 3, color: 'pink' });")[-1].read_bytes()
        b = self.sound("S.noise({ at: 0.1, dur: 0.5, seed: 3, color: 'pink' });")[-1].read_bytes()
        c = self.sound("S.noise({ at: 0.1, dur: 0.5, seed: 4, color: 'pink' });")[-1].read_bytes()
        self.assertEqual(a, b)
        self.assertNotEqual(a, c)

    def test_a_filter_takes_the_highs_out_of_noise(self):
        rate, _, open_, _, _ = self.sound("S.noise({ at: 0, dur: 1, seed: 1 });")
        rate, _, low, _, _ = self.sound("S.noise({ at: 0, dur: 1, seed: 1, filter: { type: 'lowpass', f: 300 } });")
        self.assertLess(crossings(window(low, rate, 0.2, 0.8)), crossings(window(open_, rate, 0.2, 0.8)) / 4)

    def test_a_pluck_rings_at_its_pitch_and_dies_away(self):
        rate, _, left, _, _ = self.sound("S.pluck({ at: 0.1, f: 220, dur: 0.8 });")
        self.assertAlmostEqual(pitch(window(left, rate, 0.2, 0.25), rate), 220, delta=4, msg="a string's tone is rich in harmonics: its pitch is its period")
        self.assertLess(rms(window(left, rate, 0.7, 0.8)), 0.5 * rms(window(left, rate, 0.12, 0.22)))

    def test_space_gives_a_sound_a_tail(self):
        rate, _, dry, _, _ = self.sound("S.noise({ at: 0.2, dur: 0.05, seed: 2 });")
        rate, _, wet, _, _ = self.sound("S.room({ decay: 1 }); S.noise({ at: 0.2, dur: 0.05, seed: 2, space: 1 });")
        self.assertLess(rms(window(dry, rate, 0.4, 0.6)), 1e-4)
        self.assertGreater(rms(window(wet, rate, 0.4, 0.6)), 1e-3)

    def test_envelope_shapes_the_level_over_time(self):
        rate, _, left, _, _ = self.sound("S.tone({ at: 0, dur: 1, f: 300, env: [[0, 0], [0.5, 1], [1, 0]] });")
        self.assertLess(rms(window(left, rate, 0.0, 0.1)), 0.3 * rms(window(left, rate, 0.45, 0.55)))
        self.assertLess(rms(window(left, rate, 0.9, 1.0)), 0.3 * rms(window(left, rate, 0.45, 0.55)))

    def test_a_recording_plays_where_the_film_puts_it(self):
        # a real recording beats synthesis: a 330 Hz take, 0.3 s long, from a file next to film.js, at 0.4 s, only its 0.1 s in
        proj = project(Path(self.tmp.name) / "rec", SOUND.replace(
            "SOUND", "sound(S) { S.sample({ src: 'audio/take.wav', at: 0.4, from: 0.1, dur: 0.3, pan: 1 }); }"))
        (proj / "audio").mkdir()
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "aevalsrc=0.5*sin(2*PI*330*t)*gte(t\\,0.1):d=0.6:s=44100",
                        str(proj / "audio" / "take.wav")], check=True)
        out = proj / "out.wav"
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html", "--params", "film=../film.js",
                            "--audio", str(out)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-3000:])
        rate, _, left, right = wav(out)
        self.assertEqual(rate, 48000, "resampled to the film's rate")
        self.assertLess(rms(window(right, rate, 0, 0.38)), 1e-4, "silent before its cue")
        self.assertAlmostEqual(rms(window(right, rate, 0.45, 0.65)), 0.5 / 2 ** 0.5, delta=0.03, msg="playing at its own level")
        self.assertGreater(rms(window(right, rate, 0.41, 0.45)), 0.3, "from: the take's first 0.1 s (silence) is skipped")
        self.assertAlmostEqual(crossings(window(right, rate, 0.45, 0.65)) / 2 / 0.2, 330, delta=10, msg="at its own pitch")
        self.assertLess(rms(window(right, rate, 0.72, 1)), 1e-4, "stopped after dur")
        self.assertLess(rms(window(left, rate, 0.45, 0.65)), 1e-3, "panned right")

    def with_take(self, name, body, expr="0.5*sin(2*PI*1000*t)", dur=0.25):
        """Render a 1 s film whose sound(S) is `body`, with a take audio/<name>.wav (expr, dur s) next to film.js."""
        self.n += 1
        proj = project(Path(self.tmp.name) / f"t{self.n}", SOUND.replace("SOUND", f"sound(S) {{ {body} }}"))
        (proj / "audio").mkdir()
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"aevalsrc={expr}:d={dur}:s=48000",
                        str(proj / "audio" / f"{name}.wav")], check=True)
        out = proj / "out.wav"
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html", "--params", "film=../film.js",
                            "--audio", str(out)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-3000:])
        return wav(out)

    def test_music_ducks_under_the_voice_and_comes_back(self):
        # the voice on the left, the music on the right, so the right channel is the music alone
        rate, _, left, right = self.with_take("vo1", "S.tone({ at: 0, dur: 1, f: 220, gain: -6, pan: 1, duck: true });"
                                                     "S.voice({ src: 'audio/vo1.wav', at: 0.25, pan: -1 });")
        before, under, after = (rms(window(right, rate, a, b)) for a, b in ((0.05, 0.2), (0.33, 0.47), (0.88, 1.0)))
        self.assertGreater(rms(window(left, rate, 0.3, 0.45)), 0.2, "the voice plays")
        self.assertLess(20 * math.log10(under / before), -6, "the music steps back while the voice speaks")
        self.assertGreater(20 * math.log10(after / before), -1, "and comes back after it")

    def test_the_echo_of_ducked_music_steps_back_with_it(self):
        # the voice line is silent, so what is left is the music in its room (space: 1 is mostly echo)
        rate, _, left, _ = self.with_take("quiet", "S.room({ decay: 0.1, gain: 6 }); S.duck({ depth: -20, attack: 0.05 });"
                                                   "S.tone({ at: 0, dur: 1, f: 440, gain: -12, duck: true, space: 1 }); S.voice({ src: 'audio/quiet.wav', at: 0.3 });",
                                          expr="0", dur=0.6)
        before, under = rms(window(left, rate, 0.12, 0.24)), rms(window(left, rate, 0.6, 0.85))
        self.assertAlmostEqual(20 * math.log10(under / before), -20, delta=1.5, msg="the echo would keep the music up under the voice")

    def test_a_voice_without_ducked_sounds_leaves_the_rest_alone(self):
        rate, _, left, right = self.with_take("vo1", "S.tone({ at: 0, dur: 1, f: 220, gain: -6, pan: 1 });"
                                                     "S.voice({ src: 'audio/vo1.wav', at: 0.25, pan: -1 });")
        before, under = rms(window(right, rate, 0.05, 0.2)), rms(window(right, rate, 0.33, 0.47))
        self.assertAlmostEqual(20 * math.log10(under / before), 0, delta=0.5, msg="a sound not marked duck keeps its level")

    def test_a_missing_recording_stops_the_sound_with_its_name(self):
        proj = project(Path(self.tmp.name) / "gone", SOUND.replace("SOUND", "sound(S) { S.sample({ src: 'audio/horn.wav', at: 0 }); }"))
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html", "--params", "film=../film.js",
                            "--audio", str(proj / "out.wav")], capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("audio/horn.wav", r.stderr)
        self.assertFalse((proj / "out.wav").exists())

    def test_a_film_without_sound_says_so(self):
        proj = project(Path(self.tmp.name) / "quiet", SOUND.replace("SOUND", "title: 'q'"))
        r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html", "--params", "film=../film.js",
                            "--audio", str(proj / "out.wav")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        self.assertIn("the film has no sound", r.stderr)
        self.assertFalse((proj / "out.wav").exists())


if __name__ == "__main__":
    unittest.main()
