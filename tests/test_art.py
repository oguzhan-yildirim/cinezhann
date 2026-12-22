"""art.py: a film's whole art plan, from prompts to cut pieces, through the Gemini app or the API (no key, no network)."""
import base64
import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image, ImageDraw

KIT = Path(__file__).resolve().parent.parent
ART = KIT / "scripts" / "art.py"
sys.path.insert(0, str(KIT / "scripts"))
import art  # noqa: E402
import nb3  # noqa: E402

PLAN = {
    "sets": {"square": {"place": "a village square with a fountain", "layers": ["fountain", "tree"]}},
    "characters": {"barber": {"who": "a sly barber with a long moustache", "sheets": {
        "stand": {"stand": "standing in profile facing right", "point": "pointing ahead", "laugh": "laughing, head back"},
        "walk": {"stepL": "a step with the left foot", "stepR": "a step with the right foot"}}}},
    "props": {"razor": "an open straight razor", "towel": "a folded white towel"},
}
STEPS = ["test", "set:square", "layers:square", "sheet:barber/stand", "sheet:barber/walk", "props"]


def opaque(path, colour=(200, 180, 140), size=(320, 180)):
    Image.new("RGB", size, colour).save(path)
    return path


def layer(path, box, colour, size=(320, 180)):
    im = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(im).rectangle(box, fill=(*colour, 255))
    im.save(path)
    return path


def sheet(path, n, size=(400, 120)):
    """n separate figures on a transparent sheet, left to right."""
    im = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    w = size[0] // n
    for i in range(n):
        d.ellipse([i * w + 10, 20, i * w + w - 10, size[1] - 10], fill=(150, 40, 30, 255))
    im.save(path)
    return path


def project(root):
    """A film project in a style, with the plan above."""
    r = subprocess.run([sys.executable, str(KIT / "scripts/init_project.py"), str(root), "--film"], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    s = json.loads((KIT / "styles" / "cini.json").read_text(encoding="utf-8"))
    (root / "style.json").write_text(json.dumps({"id": "cini", "look": s["look"], "fonts": [], "type": s["type"]}))
    (root / "art" / "plan.json").write_text(json.dumps(PLAN))
    return root


class Plan(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.proj = project(self.tmp / "film")

    def art(self, *args):
        return subprocess.run([sys.executable, str(ART), *args], capture_output=True, text=True)

    def test_the_steps_come_in_the_order_they_must_be_sent(self):
        self.assertEqual([s.id for s in art.steps(PLAN)], STEPS)

    def test_prompts_name_every_step_with_the_command_that_files_its_answer(self):
        r = self.art("prompts", str(self.proj))
        self.assertEqual(r.returncode, 0, r.stderr)
        md = (self.proj / "art" / "PROMPTS.md").read_text()
        at = [md.index(f"art.py take {self.proj} {s} ") for s in STEPS]
        self.assertEqual(at, sorted(at), "in order")
        self.assertIn("a village square with a fountain", md)
        self.assertIn("1) standing in profile facing right", md)
        self.assertIn("exactly the same a sly barber with a long moustache", md.replace("exactly the same\n> ", "exactly the same "),
                      "the second sheet holds on to the first")
        self.assertIn("an open straight razor", md)
        self.assertIn("#1f4fa3", md, "the style's palette is in the prompts")

    def test_a_plan_with_a_sheet_without_poses_is_refused_by_name(self):
        bad = json.loads(json.dumps(PLAN))
        bad["characters"]["barber"]["sheets"]["walk"] = {}
        (self.proj / "art" / "plan.json").write_text(json.dumps(bad))
        r = self.art("prompts", str(self.proj))
        self.assertEqual(r.returncode, 1)
        self.assertIn("barber/walk", r.stderr)

    def test_status_says_what_is_done_and_what_comes_next(self):
        r = self.art("status", str(self.proj))
        self.assertIn("next: test", r.stdout)
        opaque(self.tmp / "frame.png")
        self.assertEqual(self.art("take", str(self.proj), "test", str(self.tmp / "frame.png")).returncode, 0)
        r = self.art("status", str(self.proj))
        self.assertRegex(r.stdout, r"done\s+test")
        self.assertIn("next: set:square", r.stdout)


class StandIns(unittest.TestCase):
    """Labelled stand-in cut-outs from the plan, where take would put the real ones: a film can be timed before any art."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.proj = project(self.tmp / "film")

    def art(self, *args):
        return subprocess.run([sys.executable, str(ART), *map(str, args)], capture_output=True, text=True)

    def test_every_piece_the_plan_names_gets_a_stand_in_where_take_would_put_it(self):
        r = self.art("stand-ins", self.proj)
        self.assertEqual(r.returncode, 0, r.stderr)
        sq = json.loads((self.proj / "art" / "square" / "pieces.json").read_text())
        self.assertTrue(sq["stand_in"])
        self.assertEqual(list(sq["pieces"]), ["plate", "fountain", "tree"])
        W, H = sq["canvas"]
        for name, p in sq["pieces"].items():
            x, y, w, h = p["box"]
            self.assertTrue(0 <= x and 0 <= y and x + w <= W and y + h <= H, name)
            with Image.open(self.proj / "art" / "square" / p["src"]) as im:
                self.assertEqual(im.size, (w, h))
                self.assertEqual(im.mode, "RGBA")
        poses = json.loads((self.proj / "art" / "barber-stand" / "pieces.json").read_text())["pieces"]
        self.assertEqual(list(poses), ["stand", "point", "laugh"])
        self.assertIn("foot", poses["stand"])
        self.assertIn("mid", poses["stand"])
        props = json.loads((self.proj / "art" / "props" / "pieces.json").read_text())["pieces"]
        self.assertEqual(list(props), ["razor", "towel"])

    def test_a_stand_in_faces_the_way_its_pose_says(self):
        self.art("stand-ins", self.proj)
        poses = json.loads((self.proj / "art" / "barber-stand" / "pieces.json").read_text())["pieces"]
        with Image.open(self.proj / "art" / "barber-stand" / poses["stand"]["src"]) as im:   # "facing right"
            a = im.getchannel("A")
            w, h = a.size
            left = sum(a.crop((0, 0, w // 2, h // 3)).tobytes())
            right = sum(a.crop((w // 2, 0, w, h // 3)).tobytes())
        self.assertGreater(right, left * 1.1, "the nose is on the side it faces")

    def test_a_stand_in_can_be_seen_and_its_name_read_in_every_style(self):
        def light(rgb):
            return sum(k * (v / 3294.6 if v <= 10 else ((v / 255 + 0.055) / 1.055) ** 2.4) for k, v in zip((0.2126, 0.7152, 0.0722), rgb))
        (self.proj / "art" / "plan.json").write_text(json.dumps({"characters": {"hero": {"who": "a fox", "sheets": {"s": {"stand": "standing"}}}}}))
        for style in art.styles.load_all().values():
            with self.subTest(style=style["id"]):
                (self.proj / "style.json").write_text(json.dumps({"id": style["id"]}))
                with contextlib.redirect_stdout(io.StringIO()):
                    art.stand_ins(self.proj)
                with Image.open(self.proj / "art" / "hero-s" / "stand.png") as im:
                    body = im.getpixel((im.width // 2, im.height * 9 // 10))[:3]
                ground = next(c["hex"] for c in style["palette"] if c["role"] == "ground")
                a, b = sorted((light(body), light(bytes.fromhex(ground[1:]))))
                self.assertGreater((b + 0.05) / (a + 0.05), 4.5, "the name is written on the body in the colour of the ground")

    def test_stand_ins_are_not_done_and_real_art_replaces_them(self):
        self.art("stand-ins", self.proj)
        r = self.art("status", self.proj)
        self.assertRegex(r.stdout, r"stand-in\s+sheet:barber/stand")
        self.assertIn("next: test", r.stdout)
        r = self.art("take", self.proj, "sheet:barber/stand", sheet(self.tmp / "s.png", 3))
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertNotIn("stand_in", json.loads((self.proj / "art" / "barber-stand" / "pieces.json").read_text()))
        self.assertRegex(self.art("status", self.proj).stdout, r"done\s+sheet:barber/stand")

    def test_real_art_is_never_replaced_by_a_stand_in(self):
        self.art("take", self.proj, "sheet:barber/stand", sheet(self.tmp / "s.png", 3))
        before = (self.proj / "art" / "barber-stand" / "pieces.json").read_text()
        self.art("stand-ins", self.proj)
        self.assertEqual((self.proj / "art" / "barber-stand" / "pieces.json").read_text(), before)


class Take(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.proj = project(self.tmp / "film")

    def take(self, step, *files):
        return subprocess.run([sys.executable, str(ART), "take", str(self.proj), step, *map(str, files)], capture_output=True, text=True)

    def test_a_set_and_its_layers_become_pieces_named_by_the_plan(self):
        self.assertEqual(self.take("set:square", opaque(self.tmp / "set.png")).returncode, 0)
        dl = self.tmp / "answer"
        dl.mkdir()
        opaque(dl / "a.png", (90, 120, 160))
        layer(dl / "b.png", [40, 60, 120, 170], (200, 30, 30))
        layer(dl / "c.png", [200, 20, 300, 170], (30, 160, 60))
        for i, f in enumerate(sorted(dl.iterdir())):
            os.utime(f, ns=(1_000_000_000 * (i + 1),) * 2)          # saved in this order
        r = self.take("layers:square", dl)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        pieces = json.loads((self.proj / "art" / "square" / "pieces.json").read_text())
        self.assertEqual(list(pieces["pieces"]), ["plate", "fountain", "tree"])
        self.assertEqual(pieces["pieces"]["fountain"]["box"][:2], [36, 56], "each piece remembers where it sat (pad 4)")

    def test_layers_that_cannot_be_cut_leave_the_ones_that_are_there(self):
        """The film plays with them, perhaps in a preview that is open: half a set must never stand in their place."""
        dl = self.tmp / "answer"
        dl.mkdir()
        opaque(dl / "a.png")
        layer(dl / "b.png", [40, 60, 120, 170], (200, 30, 30))
        layer(dl / "c.png", [200, 20, 300, 170], (30, 160, 60))
        self.assertEqual(self.take("layers:square", dl).returncode, 0)
        there = lambda: {str(p.relative_to(self.proj / "art")): p.read_bytes() for p in (self.proj / "art").rglob("*") if p.is_file()}
        before = there()
        self.assertIn("square/pieces.json", before)
        layer(dl / "c.png", [20, 20, 30, 40], (30, 160, 60), size=(160, 90))          # a layer of some other picture
        r = self.take("layers:square", dl)
        self.assertNotEqual(r.returncode, 0, r.stdout)
        self.assertIn("layers of one picture share its canvas", r.stderr)
        self.assertEqual(there(), before)

    def test_a_pose_sheet_is_cut_into_the_poses_the_plan_names(self):
        r = self.take("sheet:barber/stand", sheet(self.tmp / "s.png", 3))
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        pieces = json.loads((self.proj / "art" / "barber-stand" / "pieces.json").read_text())
        self.assertEqual(list(pieces["pieces"]), ["stand", "point", "laugh"])
        self.assertIn("foot", pieces["pieces"]["stand"])

    def test_a_sheet_without_transparency_is_sent_back(self):
        r = self.take("sheet:barber/stand", opaque(self.tmp / "flat.png"))
        self.assertEqual(r.returncode, 1)
        self.assertIn("no transparency", r.stderr)
        self.assertFalse((self.proj / "art" / "barber-stand").exists())

    def test_a_sheet_with_the_wrong_number_of_figures_says_how_many_it_found(self):
        r = self.take("sheet:barber/stand", sheet(self.tmp / "two.png", 2))
        self.assertEqual(r.returncode, 1)
        self.assertIn("2 figures", r.stderr)
        self.assertIn("3 poses", r.stderr)

    def test_an_unknown_step_lists_the_steps_of_the_plan(self):
        r = self.take("sheet:barber/run", sheet(self.tmp / "s.png", 3))
        self.assertEqual(r.returncode, 1)
        self.assertIn("sheet:barber/walk", r.stderr)


class Make(unittest.TestCase):
    """The API path: every step asked of Nano Banana 3 in order, each answer cut, with the references that keep it one film."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.proj = project(self.tmp / "film")
        self.sent = []

    def answer(self, **body):
        self.sent.append(body)
        text = [c for c in body["input"] if getattr(c, "kind", None) == "text"][-1].text if isinstance(body["input"], list) else body["input"]
        refs = [c for c in body["input"] if getattr(c, "kind", None) == "image"] if isinstance(body["input"], list) else []
        buf = lambda im: base64.b64encode(_png(im)).decode()
        if text.startswith("Decompose"):
            pics = [Image.new("RGBA", (320, 180), (90, 120, 160, 255))]
            for box, c in (([40, 60, 120, 170], (200, 30, 30)), ([200, 20, 300, 170], (30, 160, 60))):
                im = Image.new("RGBA", (320, 180), (0, 0, 0, 0))
                ImageDraw.Draw(im).rectangle(box, fill=(*c, 255))
                pics.append(im)
        elif "character sheet" in text or "more separate poses" in text or "prop sheet" in text:
            n = 3 if "3 separate poses" in text else 2
            pics = [Image.open(sheet(self.tmp / f"gen{len(self.sent)}.png", n))]
        else:
            pics = [Image.new("RGB", (320, 180), (200, 180, 140))]
        self.refs_of = getattr(self, "refs_of", [])
        self.refs_of.append(len(refs))
        blocks = [types.SimpleNamespace(type="image", data=buf(p), mime_type="image/png") for p in pics]
        return types.SimpleNamespace(output_image=None, steps=[types.SimpleNamespace(type="model_output", content=blocks)])

    def test_every_step_is_asked_in_order_and_cut(self):
        tag = lambda kind: (lambda **k: types.SimpleNamespace(kind=kind, **k))
        api = types.SimpleNamespace(ImageContent=tag("image"), TextContent=tag("text"), ImageResponseFormat=tag("format"),
                                    GenerationConfig=tag("config"))
        out = io.StringIO()
        with mock.patch.object(nb3, "ix", lambda: api), mock.patch.object(nb3, "call", self.answer), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            art.make(self.proj)
        self.assertEqual(len(self.sent), 6, "test, set, layers, two sheets, props")
        self.assertEqual(self.refs_of, [0, 1, 1, 1, 1, 2],
                         "the set and the first sheet see the style test, the second sheet the first, the props both")
        for d, names in (("square", ["plate", "fountain", "tree"]), ("barber-stand", ["stand", "point", "laugh"]),
                         ("barber-walk", ["stepL", "stepR"]), ("props", ["razor", "towel"])):
            self.assertEqual(list(json.loads((self.proj / "art" / d / "pieces.json").read_text())["pieces"]), names)
        with mock.patch.object(nb3, "call", self.answer), contextlib.redirect_stdout(io.StringIO()):
            art.make(self.proj)
        self.assertEqual(len(self.sent), 6, "a finished step is never asked again")

    def test_dry_run_shows_the_requests_and_asks_nothing(self):
        r = subprocess.run([sys.executable, str(ART), "make", str(self.proj), "--dry-run"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(r.stdout.count("generate"), 5)
        self.assertEqual(r.stdout.count("decompose"), 1)
        self.assertIn("refs: art/style-test.png", r.stdout)


def _png(im):
    b = io.BytesIO()
    im.save(b, "PNG")
    return b.getvalue()


if __name__ == "__main__":
    unittest.main()
