"""python3 -m unittest discover -s tests   (no API key, no network)"""
import base64
import io
import json
import subprocess
import sys
import tempfile
import types
import unittest
from pathlib import Path

from PIL import Image

KIT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KIT / "scripts"))
import nb3  # noqa: E402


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


class Layers(unittest.TestCase):
    def run_tool(self, *a):
        r = subprocess.run([sys.executable, str(KIT / "scripts" / "layers.py"), *a], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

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
            cat = Image.open(Path(d) / man[1]["file"])
            self.assertEqual(cat.size, (400, 200))             # full canvas, object kept in place
            self.assertEqual(cat.getpixel((310, 130))[3], 255)
            self.assertEqual(cat.getpixel((10, 10))[3], 0)
            t = man[2]
            self.assertEqual((t["text"], t["align"], t["x"], t["y"]), ("MERHABA", "center", 0.5, 0.2))
            self.assertEqual(man[0]["depth"], 0.0)
            self.assertGreater(man[1]["depth"], 0.0)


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


if __name__ == "__main__":
    unittest.main()
