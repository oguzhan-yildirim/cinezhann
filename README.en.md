# cinelayer

**Open-source kit that turns still pictures into moving video with code.** Nano Banana 3 splits a picture into
layers (background plate, objects, live text); a three.js 2.5D engine moves the camera and every layer as pure
functions of time; headless Chrome captures the frames and ffmpeg writes an MP4 with a -14 LUFS master. Use it as a
skill for Claude Code, Gemini CLI or Cursor, or by hand from the command line.

[Türkçe](README.md)

## Quick start

Needs Node 22+, Python 3.9+, ffmpeg and Google Chrome.

```bash
git clone https://github.com/<account>/cinelayer ~/.claude/skills/cinelayer
pip install -r ~/.claude/skills/cinelayer/requirements.txt
export GEMINI_API_KEY=...        # Nano Banana 3 (paid tier), or GOOGLE_CLOUD_PROJECT + gcloud login

K=~/.claude/skills/cinelayer/scripts
python3 $K/init_project.py mountains && cd mountains
python3 $K/nb3.py generate --prompt "misty mountains, a single pine in front, sunset" --out sources/s1.png
python3 $K/nb3.py decompose --image sources/s1.png --out layers/s1
python3 $K/layers.py analyze layers/s1 && python3 $K/layers.py sheet layers/s1
python3 $K/layers.py scene scene.json --shot s1 --layers layers/s1 --duration 6 --camera push-in
python3 $K/make.py stills . && python3 $K/make.py draft . && python3 $K/make.py final . --format 9:16
```

No key yet? `python3 examples/demo/make_layers.py <project>/layers` draws stand-in layers in the same shape.

Docs: `SKILL.md` (agent workflow), `references/scene-format.md`, `references/motion.md`, `references/nano-banana-3.md`.

## Credits

The workflow, the deterministic render contract (`window.READY` / `window.captureFrame`), -14 LUFS mastering and
"show before you ask" are inspired by Sarp Yıldız's [cinecode](https://github.com/sarpstar/cinecode) (MIT).
The code is written for this project. three.js is MIT licensed (`engine/vendor/THREE-LICENSE`).

## License

MIT
