"""python3 -m unittest discover -s tests   (no API key, no network)"""
import base64
import contextlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat

KIT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KIT / "scripts"))
import make  # noqa: E402
import nb3  # noqa: E402
import qc  # noqa: E402


def picture(path):
    """A picture read into memory, with its file closed again."""
    with Image.open(path) as im:
        return im.copy()


def png_b64(w, h, color):
    buf = io.BytesIO()
    Image.new("RGBA", (w, h), color).save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


class Nb3Parsing(unittest.TestCase):
    def test_image_blocks_in_order(self):
        blk = lambda d, m="image/png": types.SimpleNamespace(type="image", data=d, mime_type=m)
        r = types.SimpleNamespace(steps=[
            types.SimpleNamespace(type="thought", content=[blk(png_b64(2, 2, (0, 0, 0, 255)))]),
            types.SimpleNamespace(type="model_output", content=[types.SimpleNamespace(type="text", text="hi"),
                                                                 blk(png_b64(4, 4, (255, 0, 0, 255))), blk(png_b64(4, 4, (0, 255, 0, 128)))]),
        ], output_image=None)
        imgs = nb3.image_blocks(r)
        self.assertEqual(len(imgs), 2)                      # thoughts are skipped
        self.assertEqual(Image.open(io.BytesIO(imgs[1][1])).getpixel((0, 0)), (0, 255, 0, 128))
        self.assertEqual(nb3.text_of(r), "hi")

    def test_request_key_follows_file_content(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a.png"
            p.write_bytes(b"one")
            k1 = nb3.request_key("decompose", image=str(p), prompt="x")
            p.write_bytes(b"two")
            self.assertNotEqual(k1, nb3.request_key("decompose", image=str(p), prompt="x"))


class Nb3Cache(unittest.TestCase):
    def test_request_key_takes_a_prompt_longer_than_a_file_name_can_be(self):
        prompt = "Decompose the layers in this image. " * 12            # over 255 characters, like the default prompts
        self.assertNotEqual(nb3.request_key("decompose", prompt=prompt), nb3.request_key("decompose", prompt=prompt + "!"))

    def test_request_key_follows_the_content_of_reference_pictures(self):
        with tempfile.TemporaryDirectory() as d:
            style, hero = Path(d) / "style.png", Path(d) / "hero.png"
            style.write_bytes(b"style")
            hero.write_bytes(b"one")
            k1 = nb3.request_key("generate", prompt="x", refs=[str(style), str(hero)])
            hero.write_bytes(b"two")
            self.assertNotEqual(k1, nb3.request_key("generate", prompt="x", refs=[str(style), str(hero)]))


class Nb3Key(unittest.TestCase):
    def test_the_key_can_stand_in_the_file_that_the_voice_reads(self):
        google = types.ModuleType("google")
        google.genai = types.SimpleNamespace(Client=lambda **o: o)
        with tempfile.TemporaryDirectory() as home, mock.patch.dict(sys.modules, google=google), mock.patch.dict(os.environ, {"HOME": home}), \
                mock.patch.object(nb3, "KEYS", Path(home) / "keys.env"):
            for name in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_CLOUD_PROJECT"):
                os.environ.pop(name, None)
            with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()) as said:
                nb3.client()
            self.assertIn("keys.env", said.getvalue(), "says where a key can go")
            nb3.KEYS.write_text('ELEVENLABS_API_KEY=other\nGEMINI_API_KEY="from the file"\n', encoding="utf-8")
            self.assertEqual(nb3.client()["api_key"], "from the file")
            os.environ["GOOGLE_CLOUD_PROJECT"] = "mine"
            self.assertEqual(nb3.client()["project"], "mine", "what the environment says comes first")
            os.environ["GOOGLE_API_KEY"] = "from the environment"
            self.assertEqual(nb3.client()["api_key"], "from the environment")


class Nb3Depth(unittest.TestCase):
    """The paid API is the one thing replaced here: nb3.call returns a canned answer, everything else is real."""

    def test_depth_map_is_asked_for_once_and_then_read_from_disk(self):
        grey = base64.b64decode(png_b64(64, 36, (128, 128, 128, 255)))
        answer = types.SimpleNamespace(output_image=None, steps=[types.SimpleNamespace(type="model_output", content=[
            types.SimpleNamespace(type="image", data=base64.b64encode(grey).decode(), mime_type="image/png")])])
        sent = []
        tag = lambda kind: (lambda **kw: (kind, kw))
        api = types.SimpleNamespace(ImageContent=tag("image"), TextContent=tag("text"),
                                    ImageResponseFormat=tag("format"), GenerationConfig=tag("config"))
        with tempfile.TemporaryDirectory() as d, mock.patch.object(nb3, "ix", lambda: api), \
                mock.patch.object(nb3, "call", lambda **body: sent.append(body) or answer), \
                contextlib.redirect_stdout(io.StringIO()):
            plate = Path(d) / "layer_00.png"
            Image.new("RGB", (64, 36), (90, 140, 200)).save(plate)
            args = types.SimpleNamespace(image=str(plate), out=str(Path(d) / "depth.png"), prompt=None, thinking="high", force=False)
            nb3.cmd_depth(args)
            self.assertEqual((Path(d) / "depth.png").read_bytes(), grey)
            nb3.cmd_depth(args)                                 # same picture, same prompt
            self.assertEqual(len(sent), 1)
            kinds = [kind for kind, _ in sent[0]["input"]]
            self.assertEqual(kinds, ["image", "text"])
            self.assertIn("white = nearest", sent[0]["input"][1][1]["text"])
            plate.write_bytes(plate.read_bytes() + b" ")         # another picture: ask again
            nb3.cmd_depth(args)
            self.assertEqual(len(sent), 2)


def gemini_download(folder):
    """What a decompose answer looks like once its pictures are saved from the Gemini app: names that say nothing,
    the original and the clean plate as JPEG, the objects as RGBA PNG, a grey depth map. Saved in the order shown."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    w, h = 320, 180
    plate = Image.new("RGB", (w, h), (90, 140, 200))                                  # sky
    ImageDraw.Draw(plate).rectangle([0, 110, w, h], fill=(70, 120, 60))               # ground from y = 110 down
    bird = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(bird).ellipse([60, 30, 80, 40], fill=(20, 20, 20, 255))            # in the sky
    house = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(house).rectangle([200, 100, 249, 149], fill=(150, 80, 40, 255))    # stands on the ground
    original = plate.copy()
    original.paste(bird, (0, 0), bird)
    original.paste(house, (0, 0), house)
    depth = Image.new("L", (w, h), 0)                                                 # black sky, ground rising to white
    for y in range(110, h):
        ImageDraw.Draw(depth).line([0, y, w, y], fill=round(255 * (y - 110) / (h - 1 - 110)))
    saved = [("Gemini_Generated_Image_aaa.jpeg", original), ("Gemini_Generated_Image_bbb.jpeg", plate),
             ("Gemini_Generated_Image_bbb.png", bird), ("Gemini_Generated_Image_bbb (1).png", house),
             ("Gemini_Generated_Image_ccc.png", depth.convert("RGB"))]
    for i, (name, im) in enumerate(saved):
        im.save(folder / name, quality=95)
        os.utime(folder / name, (1_700_000_000 + i * 20, 1_700_000_000 + i * 20))     # one download after the other
    return {name: (folder / name).read_bytes() for name, _ in saved}


class Layers(unittest.TestCase):
    def run_tool(self, *a):
        r = subprocess.run([sys.executable, str(KIT / "scripts" / "layers.py"), *map(str, a)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def imported(self, d):
        files = gemini_download(Path(d) / "downloads")
        dest = Path(d) / "project" / "layers" / "s1"
        self.run_tool("import", dest, Path(d) / "downloads")
        return files, dest, json.loads((dest / "layers.json").read_text())["layers"]

    def test_import_tells_plate_objects_depth_map_and_original_apart(self):
        with tempfile.TemporaryDirectory() as d:
            files, dest, man = self.imported(d)
            self.assertEqual((dest / "layer_00.jpg").read_bytes(), files["Gemini_Generated_Image_bbb.jpeg"])   # the plate, untouched
            self.assertEqual((dest / "layer_01.png").read_bytes(), files["Gemini_Generated_Image_bbb.png"])    # objects in download order
            self.assertEqual((dest / "layer_02.png").read_bytes(), files["Gemini_Generated_Image_bbb (1).png"])
            self.assertEqual((dest / "source.jpg").read_bytes(), files["Gemini_Generated_Image_aaa.jpeg"])     # the original, kept aside
            self.assertEqual(picture(dest / "depth.png").mode, "L")
            self.assertEqual([e["file"] for e in man], ["layer_00.jpg", "layer_01.png", "layer_02.png"])
            self.assertEqual([e["role"] for e in man], ["background", "sky", "object"])
            self.assertEqual(man[0]["depthMap"], "depth.png")

    def test_import_refuses_to_overwrite_layers(self):
        with tempfile.TemporaryDirectory() as d:
            _, dest, _ = self.imported(d)
            r = subprocess.run([sys.executable, str(KIT / "scripts" / "layers.py"), "import", str(dest), str(Path(d) / "downloads")],
                               capture_output=True, text=True)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("--force", r.stderr)
            self.run_tool("import", dest, Path(d) / "downloads", "--force")

    def test_import_asks_which_picture_is_the_plate_when_it_cannot_tell(self):
        with tempfile.TemporaryDirectory() as d:
            gemini_download(Path(d) / "downloads")
            extra = Path(d) / "downloads" / "another_version.jpeg"                       # a third opaque colour picture
            Image.new("RGB", (320, 180), (200, 60, 60)).save(extra)
            dest = Path(d) / "layers" / "s1"
            r = subprocess.run([sys.executable, str(KIT / "scripts" / "layers.py"), "import", str(dest), str(Path(d) / "downloads")],
                               capture_output=True, text=True)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("--plate", r.stderr)
            self.assertFalse((dest / "layers.json").exists())                            # nothing half-imported
            down = Path(d) / "downloads"
            self.run_tool("import", dest, down, "--plate", down / "Gemini_Generated_Image_bbb.jpeg",
                          "--source", down / "Gemini_Generated_Image_aaa.jpeg")
            man = json.loads((dest / "layers.json").read_text())["layers"]
            self.assertEqual([e["role"] for e in man], ["background", "sky", "object"])  # the third picture is left out

    def test_sheet_shows_the_depth_map_next_to_the_layers(self):
        with tempfile.TemporaryDirectory() as d:
            _, dest, _ = self.imported(d)
            self.run_tool("sheet", dest)
            with_depth = picture(dest / "sheet.jpg").size
            (dest / "depth.png").unlink()
            self.run_tool("analyze", dest)
            self.run_tool("sheet", dest)
            without = picture(dest / "sheet.jpg").size
            self.assertGreater(with_depth[1], without[1])                                # a fourth tile opens a second row

    def test_object_on_the_ground_gets_its_contact_point_and_the_depth_found_there(self):
        with tempfile.TemporaryDirectory() as d:
            _, _, man = self.imported(d)
            house = man[2]
            self.assertAlmostEqual(house["ground"][0], 225 / 320, delta=0.01)          # middle of its base
            self.assertAlmostEqual(house["ground"][1], 148 / 180, delta=0.02)          # just above its lowest row
            # the depth map is about 0.55 there; its white stands for depth 0.85
            self.assertAlmostEqual(house["depth"], 0.85 * 0.55, delta=0.05)

    def test_object_with_only_sky_under_it_floats(self):
        with tempfile.TemporaryDirectory() as d:
            _, _, man = self.imported(d)
            bird = man[1]
            self.assertNotIn("ground", bird)
            self.assertTrue(0.25 <= bird["depth"] <= 0.5, bird["depth"])

    def test_cutout_that_fills_the_bottom_of_the_frame_is_foreground(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            Image.new("RGB", (320, 180), (90, 140, 200)).save(folder / "layer_00.png")
            near = Image.new("RGBA", (320, 180), (0, 0, 0, 0))
            ImageDraw.Draw(near).rectangle([180, 60, 319, 179], fill=(40, 60, 30, 255))  # a slope with a tree, bottom right
            near.save(folder / "layer_01.png")
            self.run_tool("analyze", folder)
            e = json.loads((folder / "layers.json").read_text())["layers"][1]
            self.assertEqual(e["role"], "foreground")
            self.assertTrue(0.85 <= e["depth"] <= 0.95, e["depth"])

    def test_scene_puts_the_relief_on_the_plate_and_objects_on_the_ground(self):
        with tempfile.TemporaryDirectory() as d:
            _, dest, _ = self.imported(d)
            scene = dest.parent.parent / "scene.json"
            self.run_tool("scene", scene, "--shot", "s1", "--layers", dest)
            plate, bird, house = json.loads(scene.read_text())["shots"][0]["layers"]
            self.assertEqual((plate["src"], plate["depthMap"], plate["relief"]), ("layers/s1/layer_00.jpg", "layers/s1/depth.png", 0.85))
            self.assertEqual(house["ground"], [round(v, 4) for v in house["ground"]])
            self.assertNotIn("ground", bird)
            self.assertEqual([m["type"] for m in bird["motion"]], ["float"])           # things in the sky bob
            self.assertEqual(house["motion"], [])                                      # things on the ground stand still

    def test_groundplane_draws_a_depth_map_for_a_picture_without_one(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            Image.new("RGB", (320, 180), (90, 140, 200)).save(folder / "layer_00.png")
            self.run_tool("groundplane", folder, "--horizon", "0.5")
            depth = picture(folder / "depth.png")
            column = [depth.getpixel((depth.width // 2, round(v * (depth.height - 1)))) for v in (0.0, 0.45, 0.75, 1.0)]
            self.assertEqual(column[:2], [0, 0])                                       # nothing above the horizon
            self.assertTrue(100 < column[2] < 160, column)                             # halfway down the ground
            self.assertEqual(column[3], 255)
            self.assertEqual(json.loads((folder / "layers.json").read_text())["layers"][0]["depthMap"], "depth.png")

    def test_svg_split_keeps_positions_and_text(self):
        with tempfile.TemporaryDirectory() as d:
            svg = Path(d) / "source.svg"
            svg.write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 400 200">
  <g id="background"><image x="0" y="0" width="400" height="200" xlink:href="data:image/png;base64,{png_b64(400, 200, (10, 20, 30, 255))}"/></g>
  <g id="cat"><image x="300" y="120" width="50" height="80" href="data:image/png;base64,{png_b64(50, 80, (200, 100, 0, 255))}"/></g>
  <text id="headline" x="200" y="40" font-size="20" fill="#ffcc00" text-anchor="middle">MERHABA</text>
</svg>''')
            self.run_tool("svg", str(svg))
            man = json.loads((Path(d) / "layers.json").read_text())["layers"]
            names = [e["name"] for e in man]
            self.assertEqual(names, ["background", "cat", "headline"])
            cat = picture(Path(d) / man[1]["file"])
            self.assertEqual(cat.size, (400, 200))             # full canvas, object kept in place
            self.assertEqual(cat.getpixel((310, 130))[3], 255)
            self.assertEqual(cat.getpixel((10, 10))[3], 0)
            t = man[2]
            self.assertEqual((t["text"], t["align"], t["x"], t["y"]), ("MERHABA", "center", 0.5, 0.2))
            self.assertEqual(man[0]["depth"], 0.0)
            self.assertGreater(man[1]["depth"], 0.0)


class Pieces(unittest.TestCase):
    """Full-canvas layers and pose sheets become cut-out pieces that remember where they sat."""

    def setUp(self):
        import pieces
        self.pieces = pieces
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_trim_cuts_every_layer_to_its_box_and_remembers_where_it_was(self):
        src = self.dir / "layers"; src.mkdir()
        box = Image.new("RGBA", (200, 100), (0, 0, 0, 0)); ImageDraw.Draw(box).rectangle([40, 20, 79, 59], fill=(200, 30, 30, 255)); box.save(src / "02_box.png")
        sea = Image.new("RGBA", (200, 100), (0, 0, 0, 0)); ImageDraw.Draw(sea).rectangle([0, 70, 199, 99], fill=(30, 80, 120, 255)); sea.save(src / "03_sea.png")
        Image.new("RGB", (200, 100), (240, 230, 210)).save(src / "01_sky.png")
        with contextlib.redirect_stdout(io.StringIO()):
            self.pieces.trim(src, self.dir / "art", pad=2, fmt="png")
        m = json.loads((self.dir / "art" / "pieces.json").read_text())
        self.assertEqual(m["canvas"], [200, 100])
        self.assertEqual(m["pieces"]["box"], {"src": "box.png", "box": [38, 18, 44, 44]})
        self.assertEqual(m["pieces"]["sea"]["box"], [0, 68, 200, 32], "the padding stops at the edge of the canvas")
        self.assertEqual(m["pieces"]["sky"]["box"], [0, 0, 200, 100], "a picture without transparency is kept whole")
        self.assertEqual(list(m["pieces"]), ["sky", "box", "sea"], "pieces keep the order of the layers, far to near")
        cut = picture(self.dir / "art" / "box.png")
        self.assertEqual(cut.size, (44, 44))
        self.assertEqual(cut.getpixel((2, 2)), (200, 30, 30, 255))
        self.assertEqual(cut.getpixel((1, 1))[3], 0, "a transparent rim stays around the piece")

    def sheet(self):
        im = Image.new("RGBA", (300, 120), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        d.ellipse([10, 20, 89, 99], fill=(200, 30, 30, 255))            # figure one ...
        d.rectangle([91, 45, 96, 50], fill=(200, 30, 30, 255))          # ... with a loose bit three pixels away
        d.polygon([(80, 110), (150, 12), (150, 110)], fill=(30, 160, 60, 255))   # figure two leans into the box of figure one
        d.rectangle([200, 40, 279, 89], fill=(30, 60, 200, 255))        # figure three
        return im

    def test_split_cuts_a_pose_sheet_into_its_figures_left_to_right(self):
        self.sheet().save(self.dir / "sheet.png")
        with contextlib.redirect_stdout(io.StringIO()):
            self.pieces.split(self.dir / "sheet.png", self.dir / "gull", ["stand", "look", "grab"], pad=2, fmt="png", join=8)
        m = json.loads((self.dir / "gull" / "pieces.json").read_text())
        self.assertEqual(m["canvas"], [300, 120])
        self.assertEqual(list(m["pieces"]), ["stand", "look", "grab"])
        self.assertEqual(m["pieces"]["stand"]["box"], [8, 18, 91, 84], "the loose bit belongs to the figure next to it")
        self.assertEqual(m["pieces"]["grab"]["box"], [198, 38, 84, 54])
        stand = picture(self.dir / "gull" / "stand.png")
        colours = {c[:3] for _, c in stand.getcolors(stand.width * stand.height) if c[3] > 0}
        self.assertEqual(colours, {(200, 30, 30)}, "nothing of the neighbouring figure is in the cut")

    def test_split_notes_where_each_figure_stands_and_where_its_middle_is(self):
        self.sheet().save(self.dir / "sheet.png")
        with contextlib.redirect_stdout(io.StringIO()):
            self.pieces.split(self.dir / "sheet.png", self.dir / "gull", ["stand", "look", "grab"], pad=2, fmt="png", join=8)
        m = json.loads((self.dir / "gull" / "pieces.json").read_text())["pieces"]
        self.assertEqual(m["grab"]["mid"], [0.5, 0.5])
        self.assertEqual(m["grab"]["foot"], [0.5, round(52 / 54, 4)], "the foot: the middle of the lowest part, on its lower edge")
        self.assertAlmostEqual(m["stand"]["foot"][0], (50 - 8) / 91, delta=0.02, msg="the foot is under the body, not in the middle of a box that a loose bit widened")

    def test_split_adds_its_figures_to_the_pieces_already_in_the_folder(self):
        self.sheet().save(self.dir / "sheet.png")
        with contextlib.redirect_stdout(io.StringIO()):
            self.pieces.split(self.dir / "sheet.png", self.dir / "gull", ["stand", "look", "grab"], fmt="png", join=8)
            self.pieces.split(self.dir / "sheet.png", self.dir / "gull", ["up", "mid", "down"], fmt="png", join=8)
        m = json.loads((self.dir / "gull" / "pieces.json").read_text())
        self.assertEqual(list(m["pieces"]), ["stand", "look", "grab", "up", "mid", "down"])
        Image.new("RGBA", (64, 64), (0, 0, 0, 0)).save(self.dir / "other.png")
        other = Image.new("RGBA", (64, 64), (0, 0, 0, 0)); ImageDraw.Draw(other).rectangle([10, 10, 40, 40], fill=(9, 9, 9, 255)); other.save(self.dir / "other.png")
        with self.assertRaises(SystemExit) as e:
            self.pieces.split(self.dir / "other.png", self.dir / "gull", ["x"], fmt="png")
        self.assertIn("300x120", str(e.exception))

    def test_split_says_how_many_figures_it_found_when_the_names_do_not_fit(self):
        self.sheet().save(self.dir / "sheet.png")
        with self.assertRaises(SystemExit) as e:
            self.pieces.split(self.dir / "sheet.png", self.dir / "gull", ["a", "b"], join=8)
        self.assertIn("3 figures", str(e.exception))
        self.assertIn("2 names", str(e.exception))

    def test_split_reads_rows_from_top_to_bottom(self):
        im = Image.new("RGBA", (200, 200), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        d.rectangle([120, 10, 170, 60], fill=(1, 1, 1, 255)); d.rectangle([20, 20, 70, 80], fill=(2, 2, 2, 255))      # top row: right one sits a little higher
        d.rectangle([60, 120, 140, 180], fill=(3, 3, 3, 255))                                                         # bottom row
        im.save(self.dir / "sheet.png")
        with contextlib.redirect_stdout(io.StringIO()):
            self.pieces.split(self.dir / "sheet.png", self.dir / "out", ["a", "b", "c"], pad=0, fmt="png", join=4)
        m = json.loads((self.dir / "out" / "pieces.json").read_text())["pieces"]
        self.assertEqual([m[n]["box"][0] for n in "abc"], [20, 120, 60])


class Make(unittest.TestCase):
    def test_final_of_a_new_project_has_motion_blur(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "p"
            subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj)], check=True, capture_output=True)
            scene = json.loads((proj / "scene.json").read_text())
            self.assertIn("shutter=4", make.final_params(None, scene, film=False))        # 4 samples a frame unless the scene asks for another number

    def test_sheets_shows_one_frozen_moment_of_a_film_from_the_side_and_comes_back(self):
        """make.py sheets, a frame each from its start, middle and end (its film is one 5 s shot of the first set)."""
        with tempfile.TemporaryDirectory() as d:
            proj, out = Path(d) / "simit", Path(d) / "frames"
            subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--example", "simit"], check=True, capture_output=True)
            page = ["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html", "--params", "film=../film.js&sheets=5&scale=0.15"]
            info = json.loads(subprocess.run([*page, "--probe"], capture_output=True, encoding="utf-8", check=True).stdout)
            self.assertEqual((info["frames"], [s["id"] for s in info["shots"]]), (5 * info["fps"], ["sheets"]))
            subprocess.run([*page, "--frames", f"0,{info['frames'] // 2},{info['frames'] - 1}", "--out", str(out)], capture_output=True, check=True)
            start, middle, end = (picture(f).convert("L").resize((32, 18), Image.BOX) for f in sorted(out.glob("*.png")))        # without the grain
            apart = lambda a, b: ImageStat.Stat(ImageChops.difference(a, b)).mean[0]
            self.assertGreater(apart(start, middle), 15, "the sheets are seen from the side")
            self.assertLess(apart(start, end), 3, "and the camera comes back to the picture it left")


class EngineMaths(unittest.TestCase):
    def test_node_suite_passes(self):
        r = subprocess.run(["node", "--test", str(KIT / "tests" / "engine.test.mjs")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:])


class EndToEnd(unittest.TestCase):
    def test_demo_renders_deterministically(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "p"
            sh = lambda *a: subprocess.run([sys.executable, *map(str, a)], check=True, capture_output=True)
            sh(KIT / "scripts/init_project.py", proj)
            sh(KIT / "examples/demo/make_layers.py", proj / "layers")
            sh(KIT / "scripts/layers.py", "analyze", proj / "layers/s1")
            sh(KIT / "scripts/layers.py", "scene", proj / "scene.json", "--shot", "s1", "--layers", proj / "layers/s1", "--duration", "2")
            cap = lambda out, frames: subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/index.html",
                                                      "--params", "scale=0.25", "--frames", frames, "--out", str(out)], check=True, capture_output=True)
            cap(proj / "a", "10,40")
            cap(proj / "b", "40,10")                         # other order, fresh page
            for f in ("f00010.png", "f00040.png"):
                self.assertEqual((proj / "a" / f).read_bytes(), (proj / "b" / f).read_bytes(), f)
            self.assertNotEqual((proj / "a/f00010.png").read_bytes(), (proj / "a/f00040.png").read_bytes())

    def test_example_project_is_ready_to_render(self):
        for name in ("valley", "demo"):
            with self.subTest(example=name):
                self.example_is_ready(name)

    def example_is_ready(self, name):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / name
            r = subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--example", name], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            scene = json.loads((proj / "scene.json").read_text())
            self.assertEqual([s["id"] for s in scene["shots"]], ["s1", "s2"])
            needed = [scene["audio"]["music"]] + [f["src"] for f in scene["fonts"]]
            for shot in scene["shots"]:
                for layer in shot["layers"]:
                    needed += [layer[k] for k in ("src", "depthMap") if layer.get(k)]
            for rel in sorted(set(needed)):                    # every file the scene names came along
                self.assertTrue((proj / rel).is_file(), rel)
            used = {layer["font"] for shot in scene["shots"] for layer in shot["layers"] if layer.get("font")}
            self.assertEqual(used, {f["family"] for f in scene["fonts"]})   # no font is left to what a machine happens to have
            self.assertTrue((proj / "engine" / "cinezhann.js").is_file())
            out = proj / "renders" / "check"
            cap = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/index.html",
                                  "--params", "scale=0.25", "--frames", "60", "--out", str(out)], capture_output=True, text=True)
            self.assertEqual(cap.returncode, 0, cap.stderr[-2000:])
            lo, hi = picture(out / "f00060.png").convert("L").getextrema()
            self.assertGreater(hi - lo, 100)                   # a real picture, not a blank frame

    def test_unknown_example_is_refused_before_anything_is_made(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "x"
            r = subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--example", "nope"], capture_output=True, text=True)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("valley", r.stderr)                  # the message lists what exists
            self.assertFalse(proj.exists())



class Init(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)

    def run_(self, script, *args, **env):
        return subprocess.run([sys.executable, str(KIT / "scripts" / script), *map(str, args)], capture_output=True, encoding="utf-8",
                              cwd=self.dir, env={**os.environ, **env})

    def test_an_example_says_that_it_comes_with_its_own_frame_and_title(self):
        for name, option in (("simit", ("--format", "9:16")), ("valley", ("--title", "Vadi")), ("simit", ("--fps", "24")), ("simit", ("--style", "ebru"))):
            with self.subTest(option):
                r = self.run_("init_project.py", self.dir / "p", "--example", name, *option)
                self.assertNotEqual(r.returncode, 0, "the option would have been dropped without a word")
                self.assertIn(option[0], r.stderr)
                self.assertFalse((self.dir / "p").exists())
        self.assertIn("make.py", self.run_("init_project.py", self.dir / "p", "--example", "simit", "--format", "9:16").stderr, "how to get the other frame")

    def test_a_place_without_a_style_is_not_dropped_without_a_word(self):
        r = self.run_("init_project.py", self.dir / "p", "--film", "--place", "a harbour")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("--style", r.stderr)

    def test_a_folder_under_the_home_folder_can_be_written_with_a_tilde(self):
        """A shell does not open a ~ in quotes, and Windows never does: without this a folder called "~" is made."""
        home = self.dir / "home"
        home.mkdir()
        env = {"HOME": str(home), "USERPROFILE": str(home)}
        self.assertEqual(self.run_("init_project.py", "~/My film", "--film", **env).returncode, 0)
        self.assertTrue((home / "My film" / "film.js").is_file())
        (home / "My film" / "art" / "plan.json").write_text('{"style": "ebru", "props": {"cup": "a cup"}}', encoding="utf-8")
        for args in (("styles.py", "apply", "ebru", "~/My film"), ("art.py", "status", "~/My film"), ("art.py", "prompts", "~/My film"),
                     ("formats.py", "save", "Mine", "--project", "~/My film")):
            with self.subTest(args):
                r = self.run_(*args, **env, CINEZHANN_FONTS_URL="http://127.0.0.1:9")
                self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual([f.name for f in self.dir.iterdir()], ["home"])
        self.assertRegex((home / "My film" / "art" / "PROMPTS.md").read_text(encoding="utf-8"), r'art\.py take ".*/My film" props PICTURE', "ready to paste")


class Labels(unittest.TestCase):
    def test_a_label_is_as_large_on_a_computer_without_dejavu(self):
        """A Mac or Windows has no DejaVu: Pillow's own font stands in for it, and that is 10 pixels high unless a size is asked for."""
        import art

        truetype = ImageFont.truetype

        def without_dejavu(font=None, *a, **k):
            if str(font).startswith("DejaVu"):
                raise OSError("cannot open resource")
            return truetype(font, *a, **k)
        with mock.patch.object(ImageFont, "truetype", without_dejavu):
            im = Image.new("L", (900, 450))
            art._label(ImageDraw.Draw(im), (0, 0, 900, 450), "HOOK", 255)
        left, top, right, bottom = im.getbbox()
        self.assertGreater(bottom - top, 40)


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,duration:format=duration", "-of", "json", str(path)],
                       capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def loudness(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "loudnorm=print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True)
    return json.loads(r.stderr[r.stderr.rindex("{"):r.stderr.rindex("}") + 1])


TINY_FILM = """export default { title: 'Tiny film', size: [320, 180], fps: 10, look: { backdrop: '#336699' },
  sets: { s: { pieces: {} } },
  shots: [{ id: 'a', set: 's', from: 0, to: 1.5 }],
  sound(S) { S.tone({ at: 0, dur: 1.5, f: 220, gain: -20 }); S.noise({ at: 0.7, dur: 0.05, seed: 1, gain: -1 }); } };"""


class FilmProjects(unittest.TestCase):
    def test_master_brings_a_mix_to_minus_14_lufs_under_a_true_peak_ceiling(self):
        with tempfile.TemporaryDirectory() as d:
            raw, out = Path(d) / "raw.wav", Path(d) / "master.wav"
            # a bed with loud hits in it, like a film: gain alone would push the hits over the ceiling
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=f=220:d=6:sample_rate=48000", "-f", "lavfi",
                            "-i", "aevalsrc='0.95*sin(2*PI*90*t)*exp(-20*mod(t,1.5))':d=6:s=48000", "-filter_complex",
                            "[0]volume=-17dB[a];[a][1]amix=inputs=2:normalize=0", "-ac", "2", str(raw)], check=True)
            r = subprocess.run([sys.executable, str(KIT / "scripts/audio.py"), "master", str(raw), str(out)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr[-2000:])
            m = loudness(out)
            self.assertAlmostEqual(float(m["input_i"]), -14, delta=0.5)
            self.assertLessEqual(float(m["input_tp"]), -0.9)
            self.assertIn("linear", r.stdout, "the film's own dynamics are kept: the gain is one number")

    def test_the_peaks_stay_under_the_ceiling_in_the_video(self):
        """An AAC encoder that puts noise of its own in the place of noisy hits makes them peak over the master's ceiling."""
        with tempfile.TemporaryDirectory() as d:
            raw, out, silent, video = (Path(d) / n for n in ("raw.wav", "master.wav", "silent.mp4", "video.mp4"))
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=f=220:d=4:sample_rate=48000", "-f", "lavfi",
                            "-i", "aevalsrc='0.8*(2*random(0)-1)*exp(-20*mod(t,0.5))':d=4:s=48000", "-filter_complex",
                            "[1]lowpass=f=16000,lowpass=f=16000[b];[0][b]amix=inputs=2:normalize=0", "-ac", "2", str(raw)], check=True)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=s=64x36:d=4", str(silent)], check=True)
            subprocess.run([sys.executable, str(KIT / "scripts/audio.py"), "master", str(raw), str(out)], capture_output=True, check=True)
            make.mux(silent, out, video)
            m = loudness(video)
            self.assertLessEqual(float(m["input_tp"]), -0.9)
            self.assertAlmostEqual(float(m["input_i"]), -14, delta=1)

    def test_a_sound_with_nothing_to_level_is_kept_as_it_is(self):
        """A film whose sound() is still empty, a quiet shot rendered alone, a hit shorter than ffmpeg can measure: the video is made."""
        with tempfile.TemporaryDirectory() as d:
            for name, source, secs in (("silent", "anullsrc=r=48000:cl=stereo", 2), ("short", "sine=f=330:r=48000,volume=-20dB", 0.2)):
                with self.subTest(name):
                    raw, out = Path(d) / f"{name}.raw.wav", Path(d) / f"{name}.wav"
                    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", source, "-t", str(secs), str(raw)], check=True)
                    r = subprocess.run([sys.executable, str(KIT / "scripts/audio.py"), "master", str(raw), str(out)], capture_output=True, text=True)
                    self.assertEqual(r.returncode, 0, r.stderr[-2000:])
                    self.assertIn("nothing to level", r.stdout)
                    self.assertAlmostEqual(float(probe(out)["format"]["duration"]), secs, delta=0.02)
                    self.assertEqual(sorted(f.name for f in Path(d).glob(f"{name}*")), sorted([raw.name, out.name]), "nothing is left lying around")

    def test_draft_of_a_film_project_has_its_picture_and_its_sound(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "tiny"
            r = subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--film"], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertTrue((proj / "film.js").is_file(), "a film project starts from a film.js")
            (proj / "film.js").write_text(TINY_FILM)
            r = subprocess.run([sys.executable, str(KIT / "scripts/make.py"), "draft", str(proj)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, (r.stdout + r.stderr)[-3000:])
            info = probe(proj / "renders" / "draft-v1.mp4")
            self.assertEqual(sorted(s["codec_type"] for s in info["streams"]), ["audio", "video"])
            self.assertAlmostEqual(float(info["format"]["duration"]), 1.5, delta=0.1)
            self.assertIn("[qc] FAIL hook", r.stdout, "the draft is checked against the film's shots (this one never moves)")

    def test_a_new_film_passes_its_own_checks(self):
        """It is the first thing a person sees of the kit: a title that lands on frame 1, not one that is told off for barely moving."""
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "my film"
            subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--film", "--title", "The last ferry of\nthe longest winter"], check=True, capture_output=True)
            r = subprocess.run([sys.executable, str(KIT / "scripts/make.py"), "draft", str(proj)], capture_output=True, text=True)
            said = r.stdout + r.stderr
            self.assertIn("[qc] passed", said, said[-3000:])
            self.assertNotIn("WARNING", said)
            self.assertNotIn("check:", said)
            still = Path(d) / "wide.png"                           # the wide shot, when the word stands: two lines, both inside the frame
            subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", "1.2", "-i", str(proj / "renders" / "draft-v1.mp4"), "-frames:v", "1", "-pix_fmt", "gray", str(still)], check=True)
            from PIL import Image
            with Image.open(still) as im:
                x0, _, x1, _ = im.convert("L").point(lambda v: 255 * (v > 150)).getbbox()
            self.assertGreater(x0, 0.05 * im.width)
            self.assertLess(x1, 0.95 * im.width)
            self.assertGreater(x1 - x0, 0.6 * im.width, "and as large as the frame has room for")

    def test_stills_of_a_film_come_from_its_own_page(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "tiny"
            subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--film"], check=True, capture_output=True)
            (proj / "film.js").write_text(TINY_FILM)
            r = subprocess.run([sys.executable, str(KIT / "scripts/make.py"), "stills", str(proj), "--times", "0.2,1.2"], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, (r.stdout + r.stderr)[-3000:])
            stills = sorted((proj / "renders" / "stills").glob("f*.jpg"))
            self.assertEqual(len(stills), 2)
            from PIL import Image
            im = Image.open(stills[0]).convert("RGB")
            self.assertEqual(im.size, (160, 90), "half size")
            for got, want in zip(im.getpixel((80, 45)), (51, 102, 153)):
                self.assertAlmostEqual(got, want, delta=12, msg="the film's backdrop")

    def test_an_animatic_holds_a_pose_per_beat_with_the_shot_named_and_the_film_s_sound(self):
        moving = """export default { title: 'Moving', size: [320, 180], fps: 10,
  look: { grain: 0, vignette: 0, paper: 0, backdrop: '#336699' },
  sets: { s: { pieces: { dot: { text: 'H', font: '700 100px sans-serif', fill: '#ffffff', at: [0, 0], h: 0.6, depth: 0.5,
    shadow: false } } } },
  shots: [{ id: 'a', set: 's', from: 0, to: 1, size: 'wide', move: 'push in', act($, cam, t) { $.dot.x = -0.6 + 1.2 * t; } },
          { id: 'b', set: 's', from: 1, to: 2, size: 'close', move: 'pull out', act($, cam, t) { $.dot.x = 0.6 - 1.2 * t; } }],
  sound(S) { S.tone({ at: 0, dur: 2, f: 220, gain: -20 }); } };"""
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "moving"
            subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--film"], check=True, capture_output=True)
            (proj / "film.js").write_text(moving)
            r = subprocess.run([sys.executable, str(KIT / "scripts/make.py"), "animatic", str(proj), "--every", "0.5"],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, (r.stdout + r.stderr)[-3000:])
            out = proj / "renders" / "animatic-v1.mp4"
            info = probe(out)
            self.assertEqual(sorted(s["codec_type"] for s in info["streams"]), ["audio", "video"])
            self.assertAlmostEqual(float(info["format"]["duration"]), 2.0, delta=0.1)
            self.assertIn("a  0.0-1.0 s  wide, push in", r.stdout, "the shots it holds, named")

            def frame(t):
                from PIL import Image
                png = Path(d) / f"f{t}.png"
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", str(out), "-frames:v", "1", str(png)], check=True)
                return Image.open(png).convert("L")

            def diff(a, b):
                return sum(abs(x - y) for x, y in zip(a.tobytes(), b.tobytes())) / (a.width * a.height)
            self.assertLess(diff(frame(0.1), frame(0.4)), 1.5, "a pose is held for its beat")
            self.assertGreater(diff(frame(0.4), frame(0.6)), 3, "and the next beat has the next pose")
            low = frame(1.2)
            band = [low.getpixel((x, y)) for x in range(0, low.width, 4) for y in range(low.height - 6, low.height)]
            self.assertLess(sum(band) / len(band), 60, "a dark band carries the shot's name and time")

    def test_a_new_film_starts_inside_its_own_rules(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "fresh"
            subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--film"], check=True, capture_output=True)
            r = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html",
                                "--params", "film=../film.js&scale=0.25", "--probe"], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr[-2000:])
            self.assertNotIn("check:", r.stderr, "the template is what people copy: it shows the rules kept")

    def test_a_draft_can_leave_the_captions_out(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "cap"
            subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--film"], check=True, capture_output=True)
            (proj / "film.js").write_text(TINY_FILM.replace("look: {", "captions: { h: 0.2, fill: '#ffffff', y: 0, by: 'cue', "
                                                            "cues: [{ start: 0, end: 1.5, lines: ['WWWW'] }] }, look: {"))
            from PIL import Image
            whites = {}
            for flag in ([], ["--no-captions"]):
                r = subprocess.run([sys.executable, str(KIT / "scripts/make.py"), "stills", str(proj), "--times", "0.5", *flag],
                                   capture_output=True, text=True)
                self.assertEqual(r.returncode, 0, (r.stdout + r.stderr)[-3000:])
                im = Image.open(sorted((proj / "renders" / "stills").glob("f*.jpg"))[0]).convert("RGB")
                pixels = im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()
                whites[bool(flag)] = sum(1 for px in pixels if min(px) > 200)
            self.assertGreater(whites[False], 200)
            self.assertEqual(whites[True], 0)

    def test_the_film_starter_plays_as_it_is(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "first"
            r = subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--film", "--format", "9:16"],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            cap = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html",
                                  "--params", "film=../film.js&scale=0.25", "--probe"], capture_output=True, text=True)
            self.assertEqual(cap.returncode, 0, cap.stderr[-2000:])
            self.assertIn("page: 270x480", cap.stderr, "the starter takes the format asked for")
            self.assertIn("## Beat sheet", (proj / "STATE.md").read_text(), "a film's state starts with its beat sheet")
            again = subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--film"], capture_output=True, text=True)
            self.assertNotEqual(again.returncode, 0, "a second init must not overwrite the film")
            self.assertIn("EXISTS", again.stdout + again.stderr)

    def test_the_simit_film_comes_ready_to_render(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "simit"
            r = subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--example", "simit"], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertTrue((proj / "engine" / "film.html").is_file())
            cap = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html",
                                  "--params", "film=../film.js&scale=0.25", "--probe"], capture_output=True, text=True)
            self.assertEqual(cap.returncode, 0, cap.stderr[-2000:])   # every picture and font the film names loaded
            self.assertIn("630 frames @ 30 fps", cap.stderr)

    def test_the_sinek_film_comes_ready_to_render(self):
        with tempfile.TemporaryDirectory() as d:
            proj = Path(d) / "sinek"
            r = subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--example", "sinek"], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            cap = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html",
                                  "--params", "film=../film.js&scale=0.25", "--probe"], capture_output=True, text=True)
            self.assertEqual(cap.returncode, 0, cap.stderr[-2000:])   # every picture and font the film names loaded
            self.assertIn("609 frames @ 30 fps", cap.stderr)
            st = subprocess.run([sys.executable, str(KIT / "scripts/art.py"), "status", str(proj)], capture_output=True, text=True)
            self.assertIn("every picture is in and cut", st.stdout + st.stderr)   # real art, no stand-ins left

    def test_the_short_films_come_ready_to_render(self):
        # Kirpi (storybook), Turna (origami), Dondurma (risograph), Lale (minyatür), Gece (neon-night), Gölge (noir-comic)
        for name, frames in (("kirpi", 485), ("turna", 514), ("dondurma", 488), ("lale", 500), ("gece", 216), ("golge", 231)):
            with self.subTest(name), tempfile.TemporaryDirectory() as d:
                proj = Path(d) / name
                r = subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(proj), "--example", name],
                                   capture_output=True, text=True)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                cap = subprocess.run(["node", str(KIT / "scripts/capture.mjs"), "--root", str(proj), "--page", "engine/film.html",
                                      "--params", "film=../film.js&scale=0.25", "--probe"], capture_output=True, text=True)
                self.assertEqual(cap.returncode, 0, cap.stderr[-2000:])   # every picture and font the film names loaded
                self.assertIn(f"{frames} frames @ 30 fps", cap.stderr)
                st = subprocess.run([sys.executable, str(KIT / "scripts/art.py"), "status", str(proj)], capture_output=True, text=True)
                self.assertIn("every picture is in and cut", st.stdout + st.stderr)
                self.assertTrue((KIT / "examples" / name / "README.md").is_file(), "each example says where its pictures come from")


def clip(path, video, audio=None, secs=4):
    """A small test video from lavfi sources: `video` is a filter graph ending in [v]; `audio` an optional one ending in [a]."""
    graph = video + (";" + audio if audio else "")
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-filter_complex", graph, "-map", "[v]"] + (["-map", "[a]", "-c:a", "aac"] if audio else []) + \
          ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-t", str(secs), str(path)]
    subprocess.run(cmd, check=True)
    return path


MOVING = "testsrc2=s=160x90:r=30:d={d}"
STILL = "color=c=gray:s=160x90:r=30:d={d}"


class FilmQC(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def qc(self, video, *args):
        return subprocess.run([sys.executable, str(KIT / "scripts/qc.py"), str(video), *args], capture_output=True, text=True)

    def test_a_film_that_opens_on_a_still_frame_fails_the_hook(self):
        v = clip(self.tmp / "still.mp4", f"{STILL.format(d=2.5)}[s];{MOVING.format(d=1.5)}[m];[s][m]concat=n=2:v=1[v]")
        r = self.qc(v, "--shots", "a:0-2.5,b:2.5-4")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("FAIL hook", r.stdout)

    def test_film_grain_alone_is_not_motion(self):
        grainy = "color=c=gray:s=160x90:r=30:d={d},noise=alls=8:allf=t"
        v = clip(self.tmp / "grain.mp4", f"{grainy.format(d=2.5)}[s];{MOVING.format(d=1.5)}[m];[s][m]concat=n=2:v=1[v]")
        r = self.qc(v, "--shots", "a:0-2.5,b:2.5-4")
        self.assertIn("FAIL hook", r.stdout, "the engine's grain changes every pixel a little; that is not an action")
        self.assertIn('nothing moves in shot "a"', r.stdout)

    def test_a_film_that_moves_from_frame_one_passes_the_hook(self):
        v = clip(self.tmp / "moving.mp4", f"{MOVING.format(d=4)}[v]")
        r = self.qc(v, "--shots", "a:0-2,b:2-4")
        self.assertNotIn("hook", r.stdout)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_shot_where_nothing_moves_is_named(self):
        v = clip(self.tmp / "mid.mp4", f"{MOVING.format(d=1.5)}[a];{STILL.format(d=1.5)}[b];{MOVING.format(d=1.5)}[c];[a][b][c]concat=n=3:v=1[v]", secs=4.5)
        r = self.qc(v, "--shots", "one:0-1.5,two:1.5-3,three:3-4.5")
        self.assertIn('nothing moves in shot "two"', r.stdout)
        self.assertNotIn('shot "one"', r.stdout)
        self.assertNotIn('shot "three"', r.stdout)

    def test_a_one_frame_flash_is_named(self):
        v = clip(self.tmp / "pop.mp4", "testsrc2=s=160x90:r=30:d=3,drawbox=x=0:y=0:w=iw:h=ih:color=white:t=fill:enable='eq(n,45)'[v]", secs=3)
        r = self.qc(v, "--shots", "a:0-3")
        self.assertIn("one-frame flash at 1.50 s", r.stdout)
        clean = clip(self.tmp / "clean.mp4", f"{MOVING.format(d=3)}[v]", secs=3)
        self.assertNotIn("flash", self.qc(clean, "--shots", "a:0-3").stdout)

    def test_a_black_frame_alone_is_named_in_any_video(self):
        """What a render left when its graphics went away. A dark scene hides it from the look for flashes; a blackout is longer."""
        dim = "testsrc2=s=160x90:r=30:d=3,colorlevels=romax=0.12:gomax=0.12:bomax=0.12,drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='{when}'[v]"
        v = clip(self.tmp / "one.mp4", dim.format(when="eq(n,45)"), secs=3)
        for args in ((), ("--shots", "a:0-3")):
            r = self.qc(v, *args)
            self.assertEqual(re.findall(r"black frame at (\S+) s \(frame (\d+)\)", r.stdout), [("1.50", "45")], r.stdout)
            self.assertNotIn("flash", r.stdout, "said once")
        some = clip(self.tmp / "some.mp4", dim.format(when="between(n,45,49)"), secs=3)
        self.assertNotIn("black frame", self.qc(some).stdout)

    def test_a_dip_to_black_is_no_black_frame(self):
        """Its darkest frame can be a single black one, but the light goes out and comes back over frames."""
        light = "testsrc2=s=160x90:r=30:d=1.5,"
        v = clip(self.tmp / "dip.mp4", f"{light}fade=t=out:s=35:n=9[a];{light}fade=t=in:s=0:n=9,trim=start_frame=1,setpts=PTS-STARTPTS[b];"
                 "[a][b]concat=n=2:v=1[v]", secs=2.9)
        self.assertEqual([i for i, f in enumerate(qc.gray_frames(v)) if max(f) < 8], [44], "one frame is black")
        self.assertNotIn("black frame", self.qc(v).stdout)

    def test_a_shot_far_quieter_than_the_others_is_named(self):
        v = clip(self.tmp / "loud.mp4", f"{MOVING.format(d=6)}[v]",
                 "sine=f=330:d=2:sample_rate=48000,volume=-12dB[x];sine=f=330:d=2:sample_rate=48000,volume=-28dB[y];"
                 "sine=f=330:d=2:sample_rate=48000,volume=-12dB[z];[x][y][z]concat=n=3:v=0:a=1[a]", secs=6)
        r = self.qc(v, "--shots", "a:0-2,b:2-4,c:4-6")
        self.assertRegex(r.stdout, r'shot "b" is 1[5-7]\.\d LU below')
        self.assertNotIn('shot "a" is', r.stdout)

    def test_a_film_that_stops_moving_before_its_end_is_named(self):
        v = clip(self.tmp / "stops.mp4", f"{MOVING.format(d=1.5)}[m];{STILL.format(d=4)}[s];[m][s]concat=n=2:v=1[v]", secs=5.5)
        self.assertRegex(self.qc(v).stdout, r"WARNING still picture 1\.5-5\.5 s")

    def test_every_still_stretch_is_named_with_its_own_end(self):
        v = clip(self.tmp / "twice.mp4", f"{STILL.format(d=3)}[a];{MOVING.format(d=1)}[b];{STILL.format(d=3)}[c];[a][b][c]concat=n=3:v=1[v]", secs=7)
        self.assertEqual(re.findall(r"still picture (\S+) s", self.qc(v).stdout), ["0.0-3.0", "4.0-7.0"])

    def test_a_file_that_is_no_video_is_named(self):
        text, sound = self.tmp / "text.mp4", self.tmp / "sound.wav"
        text.write_text("not a video", encoding="utf-8")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=d=1", str(sound)], check=True)
        for video, why in {self.tmp / "none.mp4": "there is no", text: "no video", sound: "no video"}.items():
            with self.subTest(video.name):
                r = self.qc(video)
                self.assertEqual(r.returncode, 1)
                self.assertNotIn("Traceback", r.stderr)
                self.assertIn(why, r.stderr)
                self.assertIn(video.name, r.stderr)


if __name__ == "__main__":
    unittest.main()
