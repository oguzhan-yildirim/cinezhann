"""What the documents name has to be there: commands with their options, files, examples. python3 -m unittest discover -s tests"""
import functools
import re
import subprocess
import sys
import unittest
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
READMES = [KIT / "README.md", KIT / "README.en.md"]
DOCS = [*READMES, *(KIT / n for n in ("SKILL.md", "AGENTS.md", "GEMINI.md", "CONTRIBUTING.md", "SECURITY.md")),
        *sorted(KIT.glob("references/*.md")), *sorted(KIT.glob("examples/*/README.md"))]
SCRIPTS = {p.name for p in KIT.glob("scripts/*.py")}


@functools.cache
def help_of(*words):
    return subprocess.run([sys.executable, str(KIT / "scripts" / words[0]), *words[1:], "--help"], capture_output=True, encoding="utf-8").stdout


@functools.cache
def parts_of(script):
    """The commands inside a script (make.py stills, make.py draft ...); none for one that has no such words."""
    found = re.search(r"^usage: .*\{([a-z0-9,-]+)\} \.\.\.$", help_of(script), re.M)
    return found[1].split(",") if found else []


def blocks(text):
    """The code blocks of a document: [(language, body)]."""
    return re.findall(r"^```(\w*)\n(.*?)^```$", text, re.S | re.M)


def commands(text):
    """Every command of the kit in a document's shell blocks and `code`: (script, the words after it)."""
    code = [body for language, body in blocks(text) if language in ("bash", "sh")]
    code += re.findall(r"`([^`\n]+)`", re.sub(r"^```.*?^```$", "", text, flags=re.S | re.M))
    for piece in code:
        for m in re.finditer(r"(?:^|[\s/\"])(\w+\.py)((?:[ \t]+[^\s#|;&()`]+)*)", piece.replace("\\\n", " ")):
            if m[1] in SCRIPTS:
                yield m[1], m[2].split()


class Documents(unittest.TestCase):
    def test_every_command_in_them_is_one_the_kit_has(self):
        wrong, seen = [], 0
        for doc in DOCS:
            for script, words in commands(doc.read_text(encoding="utf-8")):
                seen += 1
                parts = parts_of(script)
                part = next((w for w in words[:1] if parts and re.fullmatch(r"[a-z][a-z-]*", w)), None)
                if part and part not in parts:
                    wrong.append(f"{doc.relative_to(KIT)}: {script} {part}")
                    continue
                said = "".join(help_of(script, p) for p in ([part] if part else parts)) + help_of(script)
                wrong += [f"{doc.relative_to(KIT)}: {script} {part or ''} {o[0]}" for w in words
                          if (o := re.match(r"--[a-z][a-z-]*", w.lstrip("["))) and not re.search(rf"{o[0]}\b", said)]
        self.assertGreater(seen, 60, "the search for commands does not find them any more")
        self.assertEqual(wrong, [])

    def test_every_file_they_link_is_there(self):
        gone = []
        for doc in DOCS:
            for link in re.findall(r'(?:\]\(|(?:src|href)=")([^)"#\s]+)', doc.read_text(encoding="utf-8")):
                if not re.match(r"[a-z]+:", link) and not (doc.parent / link).exists():
                    gone.append(f"{doc.relative_to(KIT)}: {link}")
        self.assertEqual(gone, [])

    def test_none_names_a_folder_of_the_machine_it_was_written_on(self):
        named = [f"{doc.relative_to(KIT)}: {m[0]}" for doc in sorted(KIT.glob("**/*.md"))
                 for m in re.finditer(r"/(?:home|Users)/\w+\S*", doc.read_text(encoding="utf-8"))]
        self.assertEqual(named, [])


class Readme(unittest.TestCase):
    """The two READMEs say the same, and all of it."""

    def setUp(self):
        self.said = {p.name: p.read_text(encoding="utf-8") for p in READMES}

    def test_the_layout_names_every_part_of_the_kit(self):
        there = sorted(f"{d}/{p.name}" for d in ("engine", "scripts") for p in (KIT / d).glob("*.*") if p.suffix in (".js", ".mjs", ".py"))
        for name, text in self.said.items():
            layout = max((body for _, body in blocks(text)), key=len)
            says = {line.split()[0]: line for line in layout.splitlines()}
            self.assertEqual([f for f in there if f not in says], [], name)
            self.assertEqual([p for p in parts_of("make.py") if p not in says["scripts/make.py"]], [], name)
            self.assertEqual([p.name for p in KIT.glob("examples/*") if p.is_dir() and p.name not in says["examples/"]], [], name)

    def test_every_font_of_an_example_is_credited(self):
        for film in sorted(KIT.glob("examples/*/film.js")):
            for family in set(re.findall(r"family: '([^']+)'", film.read_text(encoding="utf-8"))):
                for name, text in self.said.items():
                    self.assertTrue(f"{family} ({film.parent.name})" in " ".join(text.split()), f"{name}: {family} ({film.parent.name})")

    def test_both_have_the_same_commands_and_pictures(self):
        same = lambda text: ([[s, *(w for w in words if w.startswith("--"))] for s, words in commands(text)], re.findall(r'src="(docs/[^"]+)"', text))
        self.assertEqual(*map(same, self.said.values()))


if __name__ == "__main__":
    unittest.main()
