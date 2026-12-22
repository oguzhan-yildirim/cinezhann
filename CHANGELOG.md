# Changelog

All notable changes to **cinezhann** are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.8.0] - 2026-12-22

An audit of the whole kit. The engine draws the eight films of 0.7.0 as before: 1,219 of their frames (every third one) compared pixel by pixel, all of them the same. What changed is what went wrong around it.

### Added
- **`make.py sheets`** (#6): a clip of how a set is built. One moment stands still, the camera steps back and swings round the stack of sheets, always in the frame, and comes back. `--at`, `--set`, `--seconds`, `--format`.
- **`make.py doctor`**: one line for each thing the kit needs (Node, ffmpeg, Pillow, Chrome, graphics) and where to get what is missing.
- **A live preview that plays** (`make.py serve`): the film's sound, one frame or one shot at a time, around one shot, and a saved change shows by itself at the same second. It draws exactly the frames the render makes.
- **A new film plays at once**: `init_project.py --film --style ... --place ... --character ...` writes a first scene (an entrance, a poke, the title) on the tempo and scale of the style, acted by labelled stand-ins until the pictures come. Tried in all 36 styles, and in 16:9, 9:16, 1:1 and 4:5.
- **`maxWidth` and `maxHeight`** on text pieces: a title that is larger than its room is set smaller, whatever the frame.
- **Mistakes are said with their place**: an error in `film.js` with its shot, second and line; a field that nothing reads with the one that was probably meant; all missing pictures at once; a file the film imports that is missing or broken; `NaN` stops the render instead of hiding a piece.
- **Motion blur for films**: `look.shutter` or `make.py final --shutter 4`.
- **Outlined and neon letters**: `stroke`, `strokeWidth` and `fill: 'none'` on text pieces.
- `seen(cam, [x, y], depth)`: where a point of a sheet shows in the frame.
- `nb3.py` and `art.py make` find the Gemini key in `~/.cinezhann/keys.env` too, like `voice.py`.
- Tests for `capture.mjs`, `make.py`, the preview, what the kit says about mistakes, and the documents (every command, option, link and font they name has to exist).

### Changed
- **`examples/gece`** made again (7.2 s): a walk with planted feet, a blackout, a neon GECE that catches letter by letter, a 9:16 layout.
- **`examples/golge`** made again (7.7 s): a shadow that grows on the wall step by step, a lightning flash with nobody there, a last page printed in ink, paper and red, a 9:16 layout.
- README reel and gallery stills with the new films; the quick start for one's own film now runs as written.

### Fixed
- **Colours of every video**: frames were stored as BT.601 and played as BT.709, so reds and greens shifted. Videos are now encoded and tagged as BT.709. The animatic had the same fault.
- **Renders that failed silently or without a reason**: an encoder that stops, a Chrome that crashes or stops answering (a new one takes over, up to three times), a frame that is never finished, a missing `ffmpeg`, Chrome, Node or page.
- **A black frame in the video when Chrome's graphics process died during a render.** The page hears of it late, and the frame went out as it was. It is found now and drawn again by a new Chrome, and so is a page that got no graphics at its start. A render may lose any number of them, as long as it gets on.
- A render with several workers could stop at its very last frame, after two of them had waited for a slow one.
- **The sound of a video peaked above its master**, by up to 1.2 dB: ffmpeg's AAC encoder put noise of its own in the place of noisy sounds.
- Every render left folders of Chrome's in the temporary folder.
- **A new film failed the kit's own checks**: its title hardly moved, and a long one ran out of the frame.
- `art.py take` deleted the pieces that were there before it knew that the new layers could be cut; a preview that was open showed an error until it was done. The new ones take their place all at once now.
- Stand-ins were black on a dark ground in ten styles; the titles and the board of the `dossier` style could not be read either, and `styles.py check` looks for that now.
- **Mistyped options** of `capture.mjs` (`--vidoe`) rendered a whole film and wrote nothing; they are refused with the nearest one.
- `--shots` and `--shutter` were ignored for films.
- Wipes in picture mode ran backwards: they began on the new shot and ended on the old one.
- Ducked music kept its full echo under the narration.
- The film check let through two shots with one id, a shot that ends before it starts, unknown transitions and a piece that is its own parent.
- `qc.py` missed an ending that stands still and a single black frame, and gave a traceback for a file that is missing or is no video.
- A silent or very short sound stopped the render.
- `make.py serve` said nothing about a folder that is no project, or a port in use.
- `fonts.py`: a second font family erased the licence of the first.
- `voice.py treat` made short takes too loud.
- `formats.py save` lost a part of a camera move that has a comma in it.
- `init_project.py` dropped options that did not fit together without a word.
- Pictures whose names have `%`, `#` or `?` in them (`%50 indirim.png`).
- Turkish letters in project files on Windows; `~` inside quoted paths; tiny labels on machines without DejaVu.
- A project with an older copy of the engine is told so, and how to update it.
- The commands in the prompts of the examples (`art/PROMPTS.md`) work on every machine.
- The security policy now names every command that uses the network. CI runs with read-only permission.

## [0.7.0] - 2026-12-20

### Added
- **Two new playable example films (8 total):**
  - **`examples/gece` (`neon-night`):** A 7.2-second cyberpunk neon-rain courier film with parallax rain overlays, camera push-in & orbit, and a procedural 100 BPM synthwave soundtrack.
  - **`examples/golge` (`noir-comic`):** A 7-second high-contrast monochrome noir detective film with a crimson-dossier turn reveal and a procedural D-minor upright-bass + brushed-snare + piano-sting score.
- **Automated test coverage for the new examples:** Added `gece` and `golge` to both the Node film-rules suite (`tests/film.test.mjs`) and the Python headless Chrome probe + art verification suite (`tests/test_tools.py`).
- **Repository governance & contributor documentation:** Added `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `.github/dependabot.yml`, and GitHub issue templates (bug report & style/example proposal).
- **Updated TR/EN README showcase galleries:** Expanded the featured film gallery from 6 to 8 playable films with `640×360` stills for `Gece` and `Gölge`.

## [0.6.0] - 2026-12-13

### Added
- Initial public MIT release of **cinezhann**: three.js layered cut-paper film engine, 36 curated Nano Banana 3 style recipes (including 9 Turkish traditional styles), 6 complete playable example films (`simit`, `sinek`, `kirpi`, `turna`, `dondurma`, `lale`), procedural WebAudio synthesis + `-14 LUFS` mastering, Gemini TTS / ElevenLabs voiceover + captions, automated film QC, and CI test suite.
