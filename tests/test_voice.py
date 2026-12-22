"""voice.py: narration lines through a text-to-speech service (a local stand-in here), voice treatments, subtitles."""
import base64
import http.server
import json
import math
import os
import re
import struct
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
VOICE = KIT / "scripts" / "voice.py"
KEY = "test-key-7f3a9c2e51"


def tone_pcm(seconds=0.5, hz=440, rate=24000, amp=0.4):
    n = int(seconds * rate)
    return struct.pack(f"<{n}h", *(int(amp * 32767 * math.sin(2 * math.pi * hz * i / rate)) for i in range(n)))


class FakeService:
    """A stand-in for the Gemini Interactions API and ElevenLabs: records every request, answers with a tone."""

    def __init__(self):
        self.requests, self.fail_next = [], 0
        owner = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_POST(self):
                body = self.rfile.read(int(self.headers["Content-Length"]))
                owner.requests.append({"path": self.path, "headers": {k.lower(): v for k, v in self.headers.items()},
                                       "body": json.loads(body)})
                if owner.fail_next:
                    owner.fail_next -= 1
                    self.send_response(500); self.end_headers(); self.wfile.write(b'{"error": "text tokens instead of audio"}')
                    return
                if self.path.startswith("/eleven/"):
                    mp3 = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "sine=f=330:d=0.7", "-f", "mp3", "-"],
                                         capture_output=True, check=True).stdout
                    self.send_response(200); self.send_header("Content-Type", "audio/mpeg"); self.end_headers(); self.wfile.write(mp3)
                    return
                out = {"id": "x", "steps": [{"type": "model_output", "content": [
                    {"type": "audio", "mime_type": "audio/L16;codec=pcm;rate=24000", "data": base64.b64encode(tone_pcm()).decode()}]}]}
                data = json.dumps(out).encode()
                self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(data)

        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"

    def close(self):
        self.server.shutdown()
        self.server.server_close()


def duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=sample_rate,channels", "-of", "json", str(path)],
                       capture_output=True, text=True, check=True)
    j = json.loads(r.stdout)
    return float(j["format"]["duration"]), int(j["streams"][0]["sample_rate"]), int(j["streams"][0]["channels"])


class Say(unittest.TestCase):
    def setUp(self):
        self.svc = FakeService()
        self.addCleanup(self.svc.close)
        self.tmp = Path(tempfile.mkdtemp())
        self.lines = self.tmp / "lines.json"
        self.lines.write_text(json.dumps({"lines": [
            {"id": "VO1", "at": 0.5, "text": "Sabah vapuru, yedi kırk iki."},
            {"id": "VO2", "at": 3.0, "text": "Martı simidi gördü.", "style": "a whisper, as if telling a secret"}]}, ensure_ascii=False))
        self.env = {**os.environ, "HOME": str(self.tmp), "GEMINI_API_KEY": KEY, "CINEZHANN_GEMINI_URL": self.svc.url + "/v1beta/interactions",
                    "CINEZHANN_ELEVEN_URL": self.svc.url + "/eleven/{voice}"}

    def run_voice(self, *args, env=None):
        return subprocess.run([sys.executable, str(VOICE), *args], capture_output=True, text=True, env=env or self.env)

    def test_every_line_becomes_a_48k_mono_take_named_by_its_id(self):
        r = self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"), "--voice", "Kore", "--style", "warm, unhurried")
        self.assertEqual(r.returncode, 0, r.stderr)
        for vid in ("VO1", "VO2"):
            d, rate, ch = duration(self.tmp / "vo" / f"{vid}.wav")
            self.assertAlmostEqual(d, 0.5, delta=0.02)
            self.assertEqual((rate, ch), (48000, 1))
        log = json.loads((self.tmp / "vo" / "voice-log.json").read_text())
        self.assertAlmostEqual(log["VO1"]["seconds"], 0.5, delta=0.02)
        self.assertEqual(log["VO1"]["voice"], "Kore")

    def test_words_that_read_as_generated_are_named_before_they_are_spoken(self):
        self.lines.write_text(json.dumps({"lines": [
            {"id": "VO1", "at": 0.5, "text": "Bu bir martı değil, bir hırsız."},
            {"id": "VO2", "at": 3.0, "text": "Vapur adeta uçuyor — sabah."},
            {"id": "VO3", "at": 5.0, "text": "Martı simidi aldı."}]}, ensure_ascii=False))
        r = self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"), "--dry-run")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('check: VO1 "X değil, Y"', r.stdout)
        self.assertIn('check: VO2 "adeta"', r.stdout)
        self.assertIn("check: VO2 a dash", r.stdout)
        self.assertNotIn("check: VO3", r.stdout)

    def test_a_line_that_runs_into_the_next_is_named(self):
        self.lines.write_text(json.dumps({"lines": [
            {"id": "VO1", "at": 0.5, "text": "Sabah vapuru."},
            {"id": "VO2", "at": 0.8, "text": "Martı geldi."},
            {"id": "VO3", "at": 3.0, "text": "Simit gitti."}]}, ensure_ascii=False))
        r = self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("check: VO1 runs to 1.00 s and VO2 starts at 0.80 s", r.stdout)
        self.assertNotIn("check: VO2 runs", r.stdout)

    def test_the_request_carries_the_line_the_voice_and_the_delivery(self):
        self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"), "--voice", "Kore", "--style", "warm, unhurried")
        first, second = self.svc.requests
        self.assertEqual(first["headers"].get("x-goog-api-key"), KEY)
        self.assertEqual(first["body"]["generation_config"]["speech_config"], [{"voice": "Kore"}])
        self.assertEqual(first["body"]["response_format"], {"type": "audio"})
        self.assertIn("Sabah vapuru, yedi kırk iki.", first["body"]["input"])
        self.assertIn("warm, unhurried", first["body"]["input"])
        self.assertIn("a whisper, as if telling a secret", second["body"]["input"], "a line's own style wins")
        self.assertNotIn("warm, unhurried", second["body"]["input"])

    def test_the_key_is_never_printed(self):
        r = self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"))
        self.assertNotIn(KEY, r.stdout + r.stderr)
        self.assertNotIn(KEY, (self.tmp / "vo" / "voice-log.json").read_text())

    def test_a_line_is_never_asked_for_twice(self):
        self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"))
        self.assertEqual(len(self.svc.requests), 2)
        r = self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(len(self.svc.requests), 2, "the same line, voice and delivery come from the cache")
        self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"), "--only", "VO2", "--force")
        self.assertEqual(len(self.svc.requests), 3, "--force asks again, only for the lines named")

    def test_a_failed_answer_is_tried_again(self):
        self.svc.fail_next = 1
        r = self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(len(self.svc.requests), 3)

    def test_dry_run_shows_the_request_and_sends_nothing(self):
        env = {k: v for k, v in self.env.items() if k != "GEMINI_API_KEY"}
        r = self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"), "--dry-run", env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("Martı simidi gördü.", r.stdout)
        self.assertEqual(self.svc.requests, [])

    def test_without_a_key_it_says_where_the_key_goes(self):
        env = {k: v for k, v in self.env.items() if k != "GEMINI_API_KEY"}
        r = self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"), env=env)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("GEMINI_API_KEY", r.stderr)
        self.assertIn("keys.env", r.stderr)
        self.assertEqual(self.svc.requests, [])

    def test_the_key_can_live_in_the_kits_key_file(self):
        env = {k: v for k, v in self.env.items() if k != "GEMINI_API_KEY"}
        (self.tmp / ".cinezhann").mkdir()
        (self.tmp / ".cinezhann" / "keys.env").write_text(f"GEMINI_API_KEY={KEY}\n")
        r = self.run_voice("say", "--lines", str(self.lines), "--out", str(self.tmp / "vo"), env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.svc.requests[0]["headers"].get("x-goog-api-key"), KEY)

    def test_elevenlabs_is_the_other_engine(self):
        env = {**self.env, "ELEVENLABS_API_KEY": "el-key-123456789"}
        r = self.run_voice("say", "--engine", "elevenlabs", "--voice", "v0ice1d", "--lines", str(self.lines), "--out", str(self.tmp / "vo"), env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        req = self.svc.requests[0]
        self.assertEqual(req["path"], "/eleven/v0ice1d")
        self.assertEqual(req["headers"].get("xi-api-key"), "el-key-123456789")
        self.assertEqual(req["body"]["text"].split("] ")[-1], "Sabah vapuru, yedi kırk iki.")
        d, rate, ch = duration(self.tmp / "vo" / "VO1.wav")
        self.assertAlmostEqual(d, 0.7, delta=0.06)
        self.assertEqual((rate, ch), (48000, 1))

    def test_an_audition_is_one_take_per_voice(self):
        r = self.run_voice("audition", "--voices", "Kore,Puck,Charon", "--text", "Martı simidi gördü.", "--out", str(self.tmp / "aud"))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(sorted(p.name for p in (self.tmp / "aud").glob("*.wav")), ["Charon.wav", "Kore.wav", "Puck.wav"])
        self.assertEqual([q["body"]["generation_config"]["speech_config"][0]["voice"] for q in self.svc.requests], ["Kore", "Puck", "Charon"])


def level(path, filt="anull"):
    """Mean level in dB of a file after a filter (volumedetect)."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", f"{filt},volumedetect", "-f", "null", "-"],
                       capture_output=True, text=True)
    return float(r.stderr.split("mean_volume:")[1].split("dB")[0])


def share(path, filt):
    """How many dB of a file's level lie in the band a filter keeps, relative to the whole file."""
    return level(path, filt) - level(path)


LOW = "lowpass=f=250,lowpass=f=250,lowpass=f=250"
HIGH = "highpass=f=5000,highpass=f=5000,highpass=f=5000"


class Treat(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.take = self.tmp / "VO1.wav"        # a voice-like test signal: pink noise shaped by a 4 Hz syllable rhythm
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anoisesrc=c=pink:d=1.5:r=48000:a=0.3:seed=5",
                        "-af", "volume='0.3+0.7*abs(sin(2*PI*4*t))':eval=frame", "-ar", "48000", "-ac", "1", str(self.take)], check=True)

    def treat(self, *args, into="t"):
        r = subprocess.run([sys.executable, str(VOICE), "treat", str(self.take), "--out", str(self.tmp / into), *args], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return self.tmp / into / "VO1.wav"

    def test_radio_keeps_only_the_middle_of_the_voice(self):
        out = self.treat("--medium", "radio", "--space", "dry")
        self.assertLess(share(out, LOW), share(self.take, LOW) - 6, "the lows are gone")
        self.assertLess(share(out, HIGH), share(self.take, HIGH) - 6, "and so are the highs")

    def test_a_space_leaves_a_tail_after_the_line(self):
        dry = self.treat("--medium", "close", "--space", "dry", into="dry")
        hall = self.treat("--medium", "close", "--space", "hall", into="hall")
        self.assertGreater(duration(hall)[0], duration(dry)[0] + 0.8, "the hall rings on after the last word")

    def test_a_treated_line_stays_a_48k_mono_take_at_a_steady_level(self):
        out = self.treat("--medium", "tape", "--space", "room")
        _, rate, ch = duration(out)
        self.assertEqual((rate, ch), (48000, 1))
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(out), "-af", "ebur128=peak=true", "-f", "null", "-"],
                           capture_output=True, text=True)
        loud = float(r.stderr.split("Integrated loudness:")[1].split("I:")[1].split("LUFS")[0])
        self.assertAlmostEqual(loud, -20, delta=1.5, msg="every treated line sits at -20 LUFS, so lines match each other")

    def test_a_star_stands_for_every_take_also_where_the_shell_leaves_it_alone(self):
        """voice.py say ends with "Next: voice.py treat OUT/*.wav": the shell of Windows hands the star over as it is."""
        (self.tmp / "VO2.wav").write_bytes(self.take.read_bytes())
        r = subprocess.run([sys.executable, str(VOICE), "treat", str(self.tmp / "*.wav"), "--out", str(self.tmp / "t")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(sorted(f.name for f in (self.tmp / "t").glob("*.wav")), ["VO1.wav", "VO2.wav"])

    def test_a_word_too_short_to_measure_is_no_louder_than_the_lines_around_it(self):
        """Loudness is measured over 0.4 s: "Hop!" has less, and must not be turned up as if it were silence."""
        level = {}
        for name, secs in (("word", 0.3), ("line", 1.5)):
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=f=330:r=48000,volume=-14dB", "-t", str(secs), str(self.take)], check=True)
            r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(self.treat("--medium", "clean", into=name)), "-af", "volumedetect", "-f", "null", "-"],
                               capture_output=True, text=True)
            level[name] = float(re.search(r"mean_volume: (-?[\d.]+)", r.stderr).group(1))
        self.assertAlmostEqual(level["word"], level["line"], delta=3)

    def test_the_media_and_spaces_are_listed_with_when_each_fits(self):
        r = subprocess.run([sys.executable, str(VOICE), "list"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        for word in ("radio", "phone", "tape", "close", "megaphone", "dry", "room", "hall", "street"):
            self.assertIn(word, r.stdout)


class Subtitles(unittest.TestCase):
    def test_srt_from_the_lines_and_their_takes(self):
        tmp = Path(tempfile.mkdtemp())
        lines = tmp / "lines.json"
        lines.write_text(json.dumps({"lines": [
            {"id": "VO1", "at": 0.5, "text": "Sabah vapuru, yedi kırk iki."},
            {"id": "VO2", "at": 3.25, "text": "Martı simidi gördü ve hiç beklemeden kanatlarını açıp korkuluğun üstünden yürümeye başladı."}]},
            ensure_ascii=False))
        (tmp / "vo").mkdir()
        (tmp / "vo" / "voice-log.json").write_text(json.dumps({"VO1": {"seconds": 1.6}, "VO2": {"seconds": 5.0}}))
        r = subprocess.run([sys.executable, str(VOICE), "srt", "--lines", str(lines), "--vo", str(tmp / "vo"), "--out", str(tmp / "film.srt")],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        srt = (tmp / "film.srt").read_text(encoding="utf-8")
        blocks = [b.splitlines() for b in srt.strip().split("\n\n")]
        self.assertEqual(blocks[0][:3], ["1", "00:00:00,500 --> 00:00:02,100", "Sabah vapuru, yedi kırk iki."])
        self.assertGreater(len(blocks), 2, "a long line is split into readable cues")
        for b in blocks:
            self.assertTrue(all(len(t) <= 42 for t in b[2:]), b)
            self.assertLessEqual(len(b) - 2, 2, "at most two lines per cue")
        self.assertTrue(blocks[1][1].startswith("00:00:03,250"))
        self.assertTrue(blocks[-1][1].endswith("00:00:08,250"))

    def test_captions_for_the_film_share_the_subtitle_timing(self):
        tmp = Path(tempfile.mkdtemp())
        lines = tmp / "lines.json"
        lines.write_text(json.dumps({"lines": [{"id": "VO1", "at": 1.0, "text": "Sabah vapuru, yedi kırk iki."}]}, ensure_ascii=False))
        (tmp / "vo").mkdir()
        (tmp / "vo" / "voice-log.json").write_text(json.dumps({"VO1": {"seconds": 2.0}}))
        r = subprocess.run([sys.executable, str(VOICE), "captions", "--lines", str(lines), "--vo", str(tmp / "vo"), "--out", str(tmp / "cap.json")],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        cap = json.loads((tmp / "cap.json").read_text(encoding="utf-8"))
        self.assertEqual(cap, {"cues": [{"start": 1.0, "end": 3.0, "lines": ["Sabah vapuru, yedi kırk iki."]}]})


if __name__ == "__main__":
    unittest.main()
