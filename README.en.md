<p align="center">
  <img src="docs/media/lockup.png" alt="cinezhann" width="560">
</p>

<p align="center">
  <b>Cut-paper films made with code from Nano Banana 3 pictures.</b><br>
  The model draws each place and splits it into layers, draws pose sheets of the characters and sheets of props. An
  AI coding agent cuts the pieces out, plays them shot by shot in three.js, writes the sound in the same file and
  hands you a finished MP4.
</p>

<p align="center">
  <a href="https://oguzhan-yildirim.github.io/cinezhann/"><b>▶ Live 3D Stage Demo</b></a> ·
  <a href="README.md">Türkçe</a> ·
  <a href="#example-films">Example films</a> ·
  <a href="#install">Install</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#faq">FAQ</a>
</p>

<p align="center">
  <a href="https://github.com/oguzhan-yildirim/cinezhann/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/oguzhan-yildirim/cinezhann/tests.yml?branch=main&label=tests&style=flat-square" alt="tests"></a>
  <a href="https://github.com/oguzhan-yildirim/cinezhann/releases"><img src="https://img.shields.io/github/v/release/oguzhan-yildirim/cinezhann?style=flat-square&color=C37232" alt="release"></a>
  <img src="https://img.shields.io/badge/license-MIT-C37232?style=flat-square" alt="license: MIT">
  <img src="https://img.shields.io/badge/pictures-Nano%20Banana%203-1a1a1a?style=flat-square" alt="pictures: Nano Banana 3">
  <img src="https://img.shields.io/badge/agents-Claude%20Code%20%C2%B7%20Gemini%20CLI%20%C2%B7%20Cursor%20%C2%B7%20Codex-1a1a1a?style=flat-square" alt="agents: Claude Code, Gemini CLI, Cursor, Codex">
  <img src="https://img.shields.io/badge/render-three.js%20%C2%B7%20ffmpeg-1a1a1a?style=flat-square" alt="render: three.js, ffmpeg">
  <a href="https://github.com/sponsors/oguzhan-yildirim"><img src="https://img.shields.io/badge/sponsor-GitHub%20Sponsors-ea4aaa?style=flat-square&logo=githubsponsors&logoColor=white" alt="Sponsor"></a>
</p>

<p align="center">
  <a href="https://oguzhan-yildirim.github.io/cinezhann/"><img src="https://img.shields.io/badge/%E2%96%B6%20Try%20Live%203D%20WebGL2%20Stage-No%20Install%20%C2%B7%20Orbit%20Layers-C37232?style=for-the-badge" alt="Try Live 3D WebGL2 Stage"></a>
</p>

<p align="center">
  <a href="https://oguzhan-yildirim.github.io/cinezhann/"><img src="docs/media/reel.webp" alt="Moments from eight films made with cinezhann plus the 3D sheet-stack view: Simit, Gece (Neon Night), Gölge (Noir Comic), Sinek, Dondurma, Lale, Turna and Kirpi" width="100%"></a>
</p>
<p align="center"><sub>Moments from eight films made with cinezhann plus the 3D sheet-stack view. Every picture is Nano Banana 3, every frame is code in headless Chrome.</sub></p>

It runs on your own computer: best in **Claude Code** (desktop app, VS Code extension, terminal), also in agents
such as Gemini CLI, Cursor and Codex, or by hand. No API key is needed: you have Nano Banana 3 draw the pictures in
the Gemini app, the kit gives you the prompts in order, then cuts every answer and puts it in place.

## Example films

All eight are in `examples/` with their pictures and sound, ready to render: `init_project.py myfilm --example gece`.

<table>
  <tr>
    <td width="25%"><a href="examples/simit"><img src="docs/media/stills/simit.jpg" alt="Simit: a gull snatching a simit next to a tea glass on a ferry"></a><br><sub><b>Simit</b> · cut paper · 21 s<br>On the morning ferry a gull steals a passenger's simit.</sub></td>
    <td width="25%"><a href="examples/sinek"><img src="docs/media/stills/sinek.jpg" alt="Sinek: on a Karagöz screen a neighbour swats at the fly on a sleeping boatman's nose"></a><br><sub><b>Sinek</b> · Karagöz · 20 s<br>Chasing a fly, the neighbour smacks the boatman and gets head-butted.</sub></td>
    <td width="25%"><a href="examples/kirpi"><img src="docs/media/stills/kirpi.jpg" alt="Kirpi: a hedgehog looking at its apple by a pond in a watercolour forest"></a><br><sub><b>Kirpi</b> · watercolour storybook · 16 s<br>The wind blows the apple into the pond; the hedgehog curls up and rolls after it.</sub></td>
    <td width="25%"><a href="examples/turna"><img src="docs/media/stills/turna.jpg" alt="Turna: a paper crane on a desk looking out of an open window at the city"></a><br><sub><b>Turna</b> · origami · 17 s<br>A paper crane that cannot fly folds itself into a plane and flies out of the window.</sub></td>
  </tr>
  <tr>
    <td width="25%"><a href="examples/dondurma"><img src="docs/media/stills/dondurma.jpg" alt="Dondurma: on a risograph street an ice-cream vendor teases a girl with the cone on a long paddle"></a><br><sub><b>Dondurma</b> · risograph · 16 s<br>A Maraş ice-cream vendor plays his tricks; the girl flips the coin into his fez.</sub></td>
    <td width="25%"><a href="examples/lale"><img src="docs/media/stills/lale.jpg" alt="Lale: in a miniature palace garden a goat eats the tulip while the gardener clasps his hands"></a><br><sub><b>Lale</b> · Ottoman miniature · 17 s<br>A goat eats the gardener's only tulip; a tear brings up a new bud.</sub></td>
    <td width="25%"><a href="examples/gece"><img src="docs/media/stills/gece.jpg" alt="Gece: a courier under an umbrella in a rainy street, the neon sign GECE lit above"></a><br><sub><b>Gece</b> · neon night · 7 s<br>The power goes as a courier passes; the sign catches again letter by letter.</sub></td>
    <td width="25%"><a href="examples/golge"><img src="docs/media/stills/golge.jpg" alt="Gölge: a detective in an alley lit by one yellow lamp, a giant shadow closing in on the wall behind"></a><br><sub><b>Gölge</b> · noir comic · 8 s<br>The shadow on the wall grows step by step; lightning strikes and nobody is there.</sub></td>
  </tr>
</table>

To watch one with sound, render it on your computer: `make.py final` gives a 1080p MP4 in a few minutes. Every
example's README lists its shots second by second and where every picture, font and sound comes from.

## How it works

```
brief ─► beat sheet ─► Nano Banana 3: places split into layers, pose sheets, prop sheets
      ─► pieces.py (cut-outs that remember where they sat) ─► film.js (sets, shots, act(), sound())
      ─► make.py stills ─► make.py animatic ─► make.py draft ─► make.py final [--format 9:16]
```

1. **All the pictures from one plan.** `art/plan.json` lists the places, the characters (each pose by name and
   description) and the props. `art.py` gives the prompts in the order that keeps them consistent: style test, place,
   layers, pose sheets, props. `art.py take` puts each answer from Gemini in place, cuts it and names the pieces as
   the plan does.
2. **Pieces know where they belong.** Every layer of a place rests where it was in the picture, on its own sheet.
   Every pose cut from a sheet knows its feet or its middle, so a character does not jump when the pose changes.
3. **A film is one file.** `film.js` sets every piece and the camera as a pure function of time: anticipation,
   springs, poses on twos, paths, camera moves. The sound is written against the same cue constants. Every frame
   renders alone, and the same film always gives the same video.
4. **It checks itself.** It names the cut that repeats a shot size or a camera move, a first two seconds that do not
   move, a shot where nothing moves, a one-frame flash, and a shot much louder or quieter than the rest. Sound is
   mastered to -14 LUFS / -1 dBTP.

## What's in it

- **Sets from layers.** A place is one picture split into layers far to near. When the camera moves, the sheets
  slide past each other; the plate is mirrored at its edge, so the camera never shows the edge of the set.
- **Characters from pose sheets.** "The same gull, three standing poses" and "exactly the same gull as in the
  previous sheet, flying, five poses" give a cast that keeps its size and feet. Pivots, parents (a hand on an arm,
  steam on a glass), bend and wave meshes, squash and stretch.
- **A real camera.** Dolly, zoom, orbit, crane, pan, focus and depth of field, handheld, whip pans and transitions
  between shots, motion blur when a film asks for it. `make.py sheets` pulls the camera back and makes a separate video
  of how the picture is built, sheet by sheet.
- **Type that moves.** Titles letter by letter or word by word in the film's own font, on the glass
  (`screen: true`) or inside the world; letters can be a single line like a neon tube, or outlined like a comic's.
- **Sound written inside the film.** `sound(S)` places tones, seeded noise, plucked strings and recordings on the
  same cues as the picture, into one shared room. The examples have a drum machine, kanun, ney, kudüm, marimba and
  guitar, all in code.
- **Voice and captions.** `voice.py` voices a script with Gemini TTS or ElevenLabs, auditions voices, gives the voice
  the film's treatment (close, radio, phone, tape), ducks the music under every line, burns word-by-word captions
  and writes an SRT.
- **36 styles written for Nano Banana 3.** Each style has how the model should draw the medium, a palette with roles,
  an open-licence font checked for Turkish letters, the engine's look (grain, vignette, paper, shadow, on twos),
  camera and motion language, and a sound palette (tempo, rhythm, mode or scale, instruments). Nine come from Turkish
  tradition: Karagöz, miniature, ebru, çini, kilim, Yeşilçam poster, old postcard, coffeehouse painting, tezhip.
- **A film before the pictures.** A film started with a place and a character plays its first scene at once, with its
  sound: a labelled placeholder stands for every layer, pose and prop in the plan, and the real pictures slot in under
  the same names.
- **One film, every frame shape.** A film made at 16:9 also comes out at 9:16: one `keep()` line per shot moves the
  camera just enough to keep the actor in the vertical frame. Titles are placed per frame shape with `orient()` and
  `pin()`.
- **Real instruments, open licence.** `sounds.py` fetches 44 instruments from the CC0 Versilian library, also by
  Turkish names (`kanun`, `def`, `bendir`, `zil`, `saz`, `dümbelek`, `ney`).
- **Animatic and saved formats.** `make.py animatic` holds one pose per beat over the film's sound: the whole timing
  in seconds. A film you like becomes a format with `formats.py save`; the next film starts in that language with
  `init_project.py --like`.
- **Live preview.** `make.py serve` plays the film with its sound in the browser: space plays, the arrows step from frame
  to frame and from shot to shot, `L` goes around one shot. Save the file and the film opens again where you were.
- **It says where a mistake is.** A broken line stops the render with its place, `film.js:28`; a mistyped field or option
  comes with the one that was meant, and missing pictures are listed with the pieces that want them.

## Requirements

- Node 22+, Python 3.9+, ffmpeg, Google Chrome (or Chromium).
- For the pictures: Nano Banana 3 in the Gemini app, or an optional Gemini API key (`art.py make` asks for them all
  itself).
- No graphics card needed: Chrome draws in software. On a four-core machine without one, a half-size draft renders at 4
  to 15 frames per second and a 1080p final at 1 to 5: a 16-second final takes 2 to 10 minutes, depending on how much
  the scene holds.
- Is everything there: `python3 scripts/make.py doctor` looks at each one and says where to get what is missing.

## Install

### Claude Code (recommended)

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann ~/.claude/skills/cinezhann
pip install -r ~/.claude/skills/cinezhann/requirements.txt
```

Tell Claude Code what the film is about: "a 20-second cut-paper film: a cat steals a fish at the market". The
workflow is in `SKILL.md`: brief, beat sheet, pictures, pieces, stills, sound, draft, final. The agent shows you the
beat sheet, the pictures, the stills and the draft before it moves on.

### Gemini CLI, Cursor, Codex

Clone the repo and open the agent in its folder. `AGENTS.md` and `GEMINI.md` point the agent to `SKILL.md`.

### By hand

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann && cd cinezhann
pip install -r requirements.txt
```

## Quick start

```bash
python3 scripts/init_project.py ~/dondurma --example dondurma   # an example film: pictures, font, sound
python3 scripts/make.py stills ~/dondurma                       # one contact sheet of stills
python3 scripts/make.py animatic ~/dondurma                     # one pose per beat, shot names, the film's sound
python3 scripts/make.py draft ~/dondurma                        # renders/draft-v1.mp4, half size, with sound, checked
python3 scripts/make.py final ~/dondurma                        # dondurma.mp4, 1080p
python3 scripts/make.py final ~/dondurma --format 9:16          # the same film, vertical
python3 scripts/make.py sheets ~/dondurma                       # how the picture is built: its sheets in 3D
```

Then open the live preview with `python3 scripts/make.py serve ~/dondurma`, change a number in `~/dondurma/film.js` (a
cue, a camera move, a note) and save: the film plays with it. A draft can take just the shots you are working on:
`--shots toss,fez`. Your own film starts like this:

```bash
python3 scripts/init_project.py ~/myfilm --film --style minyatur --place "a palace garden" --character "an old gardener"
python3 scripts/make.py serve ~/myfilm                             # the film plays already: its first scene, with labelled placeholders
python3 scripts/art.py status ~/myfilm                             # which picture comes next; the prompts are in art/PROMPTS.md
python3 scripts/art.py take ~/myfilm test ~/Downloads/test.png     # every answer from Gemini, under the name of its step
```

<img src="docs/media/first-scene.webp" alt="The same first scene twice: with labelled placeholders above, with a drawn gardener, garden and hand below; he walks in, the hand pokes him, he starts, the title falls">

Above, a film that has just been started; below, the same film once its pictures are in (these come from the examples Lale
and Simit). Leave the preview open: every picture given to `take` shows up by itself, in the place of its placeholder. Where
the floor is and where the hand lands are set by eye in `film.js`. The places, characters, poses and props are written in
`art/plan.json`. After a change to the plan `art.py prompts` writes the prompts again and `art.py stand-ins` the placeholders.

## FAQ

**Do I need an API key?** No. Nano Banana 3 draws the pictures in the Gemini app and the rest runs on your computer.
If you have a key, `art.py make` asks for the pictures itself.

**Will the pictures come out different each time? Does a character stay the same?** They are asked for in one chat,
with the style test and the first pose sheet as reference ("exactly the same gull as in the previous sheet").
`references/nano-banana-3.md` lists prompts that work; `art.py take` sends back a sheet without transparency or with
the wrong number of poses before cutting it.

**Can I use my own drawings?** Yes. A layered PNG, or a pose sheet on a transparent background, is enough;
`pieces.py trim` and `pieces.py split` cut them.

**Vertical video?** `make.py final --format 9:16`. The film is not rewritten: the `keep()` line in each shot moves the
camera in the vertical frame to keep the actor in it.

**Does an update of the kit break my older films?** No. Every project runs on its own copy of the engine and goes on giving
the same frames. To move one to the new engine: `init_project.py ~/myfilm --update-engine`.

**Where do the music and effects come from?** In the examples everything is written in code inside `film.js` (tones,
noise, plucked strings). `sounds.py` can fetch CC0 recorded instruments, and `S.sample` plays your own recording.

**What about AI pictures?** Nano Banana output carries an invisible SynthID watermark and, as downloaded, C2PA content
credentials. Label a film made from generated pictures as AI-generated wherever the platform asks. Each example's
README says where its pictures come from.

**Why cut paper?** Nano Banana 3 can split a place into its layers and draws the same character the same way across
sheets. Those two are exactly what cut-paper animation needs: flat sheets that move and poses that change. Code makes
every frame repeatable and everything fixable with a number.

## Layout

```
SKILL.md             the agent's workflow; AGENTS.md and GEMINI.md point to it
engine/film.js       the film engine (three.js): layer sets, pieces, poses, camera, cuts, type, look
engine/sound.js      the film's sound: tone, noise, pluck, samples, room, limiter (OfflineAudioContext)
engine/filmcore.js   film maths that needs no browser (camera layout, timeline, checks), tested
engine/motion.js     motion maths: easing, springs, anticipation, on twos, paths, seeded noise
engine/preview.js    the live preview: sound, keys, around one shot, a saved change shows by itself
engine/grab.js       hands finished frames to the render; one that a dead graphics process left black is drawn again
engine/cinezhann.js  picture mode: a camera over the layers of a single picture
scripts/init_project.py  a new project: a film, a style, a saved format or an example; --update-engine
scripts/art.py       all of a film's pictures from one plan: prompts in order, take and cut answers, API automation
scripts/pieces.py    cut pieces from layers (trim) and from pose or prop sheets (split)
scripts/make.py      stills / animatic / draft / final / sheets / serve / doctor
scripts/capture.mjs  deterministic frame and sound capture in headless Chrome, then ffmpeg
scripts/qc.py        checks on the finished file
scripts/styles.py    the style library (styles/*.json): list, show, board, prompts, apply, check
scripts/voice.py     voice-over: Gemini TTS or ElevenLabs, voice treatment, captions, SRT
scripts/sounds.py    CC0 recorded instruments (VCSL), with Turkish names
scripts/fonts.py     fonts with their licence from the Google Fonts collection (Turkish letter check)
scripts/nb3.py       Nano Banana 3 by API: generate, decompose, isolate, plate, depth (cached)
scripts/formats.py   saved formats; init_project.py --like
scripts/audio.py     -14 LUFS mastering
scripts/layers.py    picture mode: take in layers, measure them, split an SVG, put them in a scene
templates/film.js    a new project's starting film
examples/            simit, sinek, kirpi, turna, dondurma, lale, gece, golge (films); valley, demo (picture mode)
references/          film craft, film format, sound, Nano Banana 3 notes
tests/               python3 -m unittest discover -s tests; node --test tests/*.test.mjs
```

The kit's first mode is still here: picture mode, which moves the camera over the layers of a single picture
(`examples/valley`, `references/scene-format.md`). It gives a living background or a short loop.

## Tests

```bash
node --test tests/engine.test.mjs tests/film.test.mjs
python3 -W error -m unittest discover -s tests
```

The Python tests really open the example films: they check that every picture and font loads, the frame count, and
that no picture is a placeholder. They run on GitHub Actions on every push.

## Credits

The craft rules (a hook from frame one, an actor in every beat, cuts that change shot size, sound from the first
draft, -14 LUFS), the deterministic render contract (`window.READY` / `window.captureFrame`) and the "show before you
ask" rule come from Sarp Yıldız's [cinecode](https://github.com/sarpstar/cinecode) (MIT). The code was written for
this project. three.js is MIT (`engine/vendor/THREE-LICENSE`). Fonts are under the SIL Open Font License 1.1, each with
its own `fonts/OFL.txt`: Fraunces (simit), Rozha One (sinek), Lora (kirpi), Quicksand (turna), Space Grotesk
(dondurma), Cormorant SC (lale), Righteous (gece), Bangers (golge), Inter (valley). The examples' pictures were made
with Nano Banana 3; their characters were created for these films.

## License

MIT
