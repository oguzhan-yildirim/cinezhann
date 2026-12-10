# cinezhann

**Open-source kit for short cut-paper films made with code from Nano Banana 3 pictures.** The model draws each
place and splits it into layers, draws pose sheets of the characters and sheets of props. The pieces are cut out,
and one `film.js` poses them shot by shot as pure functions of time on a three.js stack of paper sheets, with the
film's sound written against the same cues. Headless Chrome renders the frames; ffmpeg writes an MP4 mastered to
-14 LUFS. Use it as a skill for Claude Code, Gemini CLI or Cursor, or by hand.

[Türkçe](README.md)

![Simit, the example film](docs/simit.webp)

**Simit** (21 s, `examples/simit`): on a morning Bosphorus ferry a gull steals a passenger's simit. Every picture
in it is a Nano Banana 3 layer or pose; `examples/simit/film.js` is the whole film: two sets, six shots, what every
piece does in each of them, and the sound.

![the six shots](docs/simit-shots.jpg)

**Sinek** (20 s, `examples/sinek`, in the Karagöz style): a fly lands on a sleeping boatman's nose; his neighbour swats
at it, smacks the boatman instead and is head-butted off the screen; the fly lands on the nose again. The set, ten
poses of two characters and the props are Nano Banana 3; the film was written against `art.py stand-ins` first and the
real pictures came in later under the same names.

![the six shots of Sinek](docs/sinek-shots.jpg)

## How a film is made

```
brief ─► beat sheet ─► Nano Banana 3: each place split into layers, pose sheets, prop sheets
      ─► pieces.py (cut-outs that remember where they sat) ─► film.js (sets, shots, act(), sound())
      ─► make.py stills ─► make.py animatic ─► make.py draft ─► make.py final [--format 9:16] ─► formats.py save
```

- **Sets from layers.** A place is one picture split into layers far to near. Every layer becomes a piece that rests
  exactly where it was, on its own sheet of the stack; when the camera moves, the sheets slide past each other.
- **Characters from pose sheets.** "The same gull, three standing poses" and "exactly the same gull, flying, five
  poses" give a cast that keeps its size and feet across pose swaps. Pivots, parents (a hand on an arm, steam on a
  glass), bend and wave meshes, squash and stretch.
- **Shots are code.** `act($, cam, t, T)` sets every piece and the camera as a function of time: anticipation,
  overshoot, springs, characters on twos, paths, seeded noise. Any frame renders alone and the same film always
  renders the same video.
- **A camera that is a camera.** Dolly, zoom, orbit, rise, pan, focus and depth of field, handheld, whip pans and
  dissolves between shots, and the sheet-stack view that steps back to show how the picture is built.
- **Type by unit.** Titles and labels that arrive letter by letter or word by word, in the film's own fonts, on the
  glass (`screen: true`) or in the world.
- **Sound written in the film.** `sound(S)` places tones, seeded noise, plucked strings and recordings
  (`S.sample`) on the same cue constants as the picture, in one shared room; `make.py` renders it with the picture
  and masters it to -14 LUFS / -1 dBTP.
- **Narration and captions.** `voice.py` speaks the script through Gemini TTS (30 voices, delivery in plain
  words) or ElevenLabs, auditions voices for you to pick by ear, gives the voice the film's own treatment (close,
  radio, phone, tape, megaphone; dry, room, hall, street), ducks the music under every line, burns word-by-word
  captions into the film and writes the SRT for the upload.
- **36 styles, written for Nano Banana 3.** `styles.py` gives every style in working order: how the model should
  draw the medium, a palette with roles, an open-licence typeface (fetched with its licence, checked for Turkish
  letters), the engine look (grain, vignette, paper, grade, shadow, and poses held on twos like real cut-out
  animation), camera and motion grammar, a sound palette (tempo, metre, makam or scale, instruments). Nine come from
  Turkish traditions: Karagöz, Ottoman miniature, ebru, İznik tile, kilim, Yeşilçam poster, old postcard,
  coffeehouse folk painting, tezhip. `init_project.py --style` sets a project up in the style and writes the
  prompts to send, in order (style test, set, layers, pose sheets, prop sheet), to `art/PROMPTS.md`.
- **All the art from one plan.** `art/plan.json` lists the sets, the characters (every pose with its name and
  description) and the props; `art.py` asks for them in the order that keeps a film consistent (style test, set,
  layers, pose sheets, props). From the Gemini app, `art.py take` files each answer, cuts it and names the pieces
  from the plan, and sends back a sheet without real transparency or with the wrong number of figures. With a key,
  `art.py make` asks for all of it, each picture sent with the pictures it must match. Before any picture,
  `art.py stand-ins` puts a labelled cut-out wherever the plan's layers, poses and props will go: the film, its
  sound and its animatic are written on day one, and the real art drops into place as it comes.
- **One film, every frame.** A film composed for 16:9 also comes out 9:16: one `keep()` line per shot and the
  camera pans just far enough to hold the actor in the tall frame, steps back when it must, never shows past the
  side of a set; the 16:9 film stays byte for byte the same. Type finds its place with `orient()` and `pin()`. The
  vertical Simit is made this way.
- **Real instruments, open licence.** `sounds.py` brings 44 instruments from the CC0 Versilian library, also found
  by their Turkish names (`kanun`, `def`, `bendir`, `zil`, `saz`, `dümbelek`, `ney`); `list --style karagoz` names
  the ones the style's sound asks for first. Only the takes a score needs come down (a dozen notes across a pitched
  instrument's range, two or three hits at each of three loudnesses for a drum), each with its licence row and
  commit; `S.instrument()` plays a note from its nearest take and turns among the hits so a roll never repeats one.
- **Animatic and saved formats.** `make.py animatic` holds one pose a beat with the shot's name, size and move, over
  the film's own sound: the whole timing in seconds (Simit: 46 poses in 35 s without a GPU). A film the user likes
  becomes a format with `formats.py save` (look, type and its licence, recorded instruments, frame, each shot's size,
  move and length, the kind of hook and ending); the next film starts in it with `init_project.py --like` and has
  its own story, pictures and music.
- **The film checks itself.** The page states its own rules (shot size and camera move repeated at a cut, the same
  transition twice, dashes and generated phrases on screen); drafts and finals are checked on the video itself:
  FAIL when the first two seconds do not move, and a shot where nothing moves, a one-frame flash or a shot far
  louder or quieter than the others is named.
- **No API key needed.** The art can come from the Gemini app; `references/nano-banana-3.md` has the prompts that
  worked for sets, pose sheets and prop sheets.

## Try it

Needs Node 22+, Python 3.9+, ffmpeg and Google Chrome. No API key.

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann && cd cinezhann
pip install -r requirements.txt
python3 scripts/init_project.py ~/simit --example simit      # the example film
python3 scripts/make.py stills ~/simit                       # one contact sheet of stills
python3 scripts/make.py animatic ~/simit                     # a held pose a beat, shots named, the film's sound (seconds)
python3 scripts/make.py draft ~/simit                        # ~/simit/renders/draft-v1.mp4, half size, with sound
python3 scripts/make.py final ~/simit                        # ~/simit/simit.mp4
```

Then change a number in `~/simit/film.js` (a cue, a camera move, a sound) and render again.
`python3 scripts/make.py serve ~/simit` opens a live preview in the browser. Your own film starts with
`init_project.py my-film --film [--format 9:16]`.

## As an agent skill

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann ~/.claude/skills/cinezhann
pip install -r ~/.claude/skills/cinezhann/requirements.txt
```

Tell the agent what the film is about ("a 20 second cut-paper film: a cat steals a fish at the market"). The
workflow is in `SKILL.md`: brief, beat sheet, art, pieces, stills, sound, draft, final. The agent shows you the
beat sheet, the pictures, the stills and the draft before going on.

## Picture mode

The kit's first mode moves a camera over the layers of one picture, with a depth map for relief
(`examples/valley`, `references/scene-format.md`). It makes a living background or a short loop, not a film:

```bash
python3 scripts/init_project.py ~/valley --example valley && python3 scripts/make.py draft ~/valley
```

## Layout

```
SKILL.md             the agent's workflow; AGENTS.md, GEMINI.md point to it
engine/film.js       the film runtime (three.js): sets of sheets, pieces, poses, camera, cuts, type, look
engine/sound.js      the film's sound: tones, noise, plucks, recordings, room, limiter (OfflineAudioContext)
engine/filmcore.js   the maths of a film without a browser (camera rig, timeline, checks), tested
scripts/pieces.py    cut-outs from layers (trim) and from pose or prop sheets (split)
scripts/voice.py     narration: Gemini TTS or ElevenLabs, auditions, voice treatments, captions, SRT
scripts/art.py       a film's whole art from one plan: prompts in order, file and cut each answer, or all of it through the API
scripts/styles.py    the style library: list, show, board, prompts, apply, check (styles/*.json)
scripts/sounds.py    CC0 recorded instruments (VCSL): list, get; Turkish names, the instruments a style asks for
scripts/fonts.py     whole open-licence fonts from the Google Fonts collection, with their licence
scripts/nb3.py       Nano Banana 3 through the API: generate, decompose, svg, isolate, plate, depth (cached)
scripts/capture.mjs  deterministic frame and sound capture in headless Chrome, then ffmpeg
scripts/make.py      stills / animatic / draft / final / serve
scripts/formats.py   saved formats: a finished film's language (look, type, instruments, frame, rhythm); init_project.py --like
scripts/audio.py     master to -14 LUFS (films), mix and master (picture mode)
scripts/qc.py        checks on the finished file
templates/film.js    the starter film of a new project
examples/            simit (a film), sinek (a film, Karagöz), valley (picture mode), demo (picture mode, drawn layers)
references/          film craft, film format, sound, Nano Banana 3 notes; picture-mode format and motion
tests/               python3 -m unittest discover -s tests; node --test tests/*.test.mjs
```

## About AI pictures

Nano Banana outputs carry an invisible SynthID watermark and, as downloaded, C2PA Content Credentials. Cut-outs
are new files and a rendered video is a new file: label a film made from generated pictures as AI-generated where
the platform asks. Where the pictures of each example come from is written in its README.

## Credits

The craft rules (a hook from frame 1, an actor in every beat, cuts that change shot size, sound from the first
draft, -14 LUFS), the deterministic render contract (`window.READY` / `window.captureFrame`) and "show before you
ask" come from Sarp Yıldız's [cinecode](https://github.com/sarpstar/cinecode) (MIT). The code is written for this
project. three.js is MIT licensed (`engine/vendor/THREE-LICENSE`). Fonts: Fraunces in `examples/simit`, Rozha One in
`examples/sinek` and Inter in `examples/valley`, all under the SIL Open Font License 1.1 (their `fonts/OFL.txt`).

## License

MIT
