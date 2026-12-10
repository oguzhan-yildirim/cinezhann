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
