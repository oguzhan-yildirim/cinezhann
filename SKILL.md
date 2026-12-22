---
name: cinezhann
description: >-
  Makes short cut-paper films with code from Nano Banana 3 (gemini-nano-banana-3) pictures: the model draws each
  place and splits it into layers, draws pose sheets of the characters and sheets of props; the pieces are cut out
  and a film.js poses them shot by shot as pure functions of time on a three.js stack of sheets, with the film's
  sound written against the same cues; headless Chrome renders it and ffmpeg writes an MP4 mastered to -14 LUFS.
  Works with an API key or with pictures saved from the Gemini app. Use when the user says "katmanlı video",
  "görseli hareketlendir", "nano banana katman", "seslendirmeli animasyon", "altyazılı video", "nano banana animasyon", "kesme kağıt animasyon", "cut-out
  animation", "layered video", "animate this picture", "2.5D", "parallax", "cinezhann", "karagöz animasyon",
  "minyatür animasyon", "stil kütüphanesi", or sends pictures and asks
  for a video.
---

# cinezhann

You make a short film with the user. Nano Banana 3 draws the art once (places split into layers, characters as
pose sheets, props); from then on everything is code: who moves where, the camera, the cuts, the type, the sound.
The same `film.js` always renders the same film. Read the finished one before anything else:
`python3 KIT/scripts/init_project.py simit --example simit`, then `examples/simit/film.js` (cut paper, two sets);
`examples/sinek/film.js` is a second one in another style (Karagöz: one plane, two characters, pose swaps on the beat).
The two shortest to read are `examples/gece/film.js` (a walk with planted feet, rain, a blackout, neon letters) and
`examples/golge/film.js` (a shadow that grows step by step, sound words, a last frame printed in three colours).

The bar is a film, not a picture that moves: someone acts from the first frame, every beat changes something,
shots cut and change size, the sound is designed from the first draft. A camera sliding over one picture is a
slide, not a film (`references/film-craft.md` §0).

Reply in the user's language. Project files stay in English. Messages are short: what was made, where, one question,
a recommendation.

## The pipeline

```
brief ─► beat sheet (STATE.md) ─► art: Nano Banana 3 (sets split into layers, pose sheets, prop sheets)
      ─► pieces.py trim / split ─► art/<set>/pieces.json ─► film.js: sets, shots, act(), sound()
      ─► make.py stills (look, fix, show) ─► make.py animatic (timing) ─► make.py draft (show, ask to listen) ─► make.py final [--format 9:16] ─► qc.py
```

KIT = the folder of this file (`scripts/`, `engine/`, `templates/`, `references/`), read only.
PROJECT = one folder per film: `python3 KIT/scripts/init_project.py <name> --film [--format 9:16]`.

## Steps

1. **Brief, one round of questions** (skip what the message already says): what the film is for and where it goes
   (YouTube 16:9, Shorts/Reels 9:16), length, the story in one line, the look (cut paper, paper collage, flat
   print...), words on screen, sound (★ written in the film; the user's own recordings or music; open-licence
   recordings). Write the card in `STATE.md`.
   **Style.** `styles.py list --q "..."` finds recipes by any word, Turkish or English (36: cut paper, Karagöz,
   minyatür, ebru, çini, kilim, Yeşilçam poster, linocut, riso, pixel, noir comic, flat explainer, ...). Offer two
   or three that fit, as a board (`styles.py board a b c --out review/styles.jpg`), and let the user pick by
   number; then `init_project.py NAME --film --style ID --place "..." --character "..."` gives the project the
   style's look, type (fetched with its licence), colours, sound palette and its NB3 prompts in `art/PROMPTS.md`, and a
   first scene in `film.js` that plays at once with stand-ins (an entrance, a poke, the title, on the style's own beat).
   It is there to be rewritten: the beat sheet decides what the film is.
   Send the style test prompt first and show it: a wrong style is cheap to fix before the sets exist.
2. **Beat sheet.** Before any art: the film as beats in `STATE.md`, one row each: time, shot, shot size, who acts
   and what they do, the cue frame, the sound. Frame 1 is an action. Show it; this is the cheapest place to fix
   the film (`references/film-craft.md` §1 and §2).
3. **Art.** For each place one picture without the actors, split into layers far to near; for each character a
   pose sheet (and a second one for another kind of motion, "exactly the same character as in the previous
   sheet"); one sheet of props. Write them all in `art/plan.json` (sets with their places and layer names,
   characters with their sheets and the name and description of every pose, props), then `art.py prompts PROJECT`
   writes every prompt in the order to send it. Without a key: send them in the Gemini app and file each answer with
   `art.py take PROJECT STEP DOWNLOAD` (it files the picture, cuts it, names the pieces from the plan, and sends back
   a sheet without real transparency or with the wrong number of figures); `art.py status` says what is next. With
   a key: `art.py make PROJECT` asks for every step in order, each with the pictures it must match. Otherwise the Gemini app
   and the user's downloads (`references/nano-banana-3.md`, "Art for a film"). Show every picture before cutting it.
   Never ask the model twice for the same thing. Do not wait for the art to write the film: `art.py stand-ins
   PROJECT` puts a labelled cut-out wherever a layer, pose or prop of the plan will go (the same files `take` writes),
   so film.js, the sound and `make.py animatic` run on day one; each `take` replaces its stand-ins with the real art.
4. **Pieces.** `art.py take` and `make` cut them for you; by hand, `pieces.py trim LAYERS art/deck/` for the layers
   of a place (each piece remembers where it sat), `pieces.py split SHEET art/gull/ --names stand,look,grab` for a
   sheet. Check the cut-outs on a contact sheet.
5. **film.js.** Sets from `layers()`, characters from `poses()`, shots whose `act($, cam, t, T)` poses every piece
   as a function of time; cue constants in frames, shared with the sound (`references/film-format.md`,
   `references/film-craft.md` §3 to §5). A mistake stops the render with its place (`film.js:28: ...`); a field that
   nothing reads is named with the one that was meant (`cam.zom does nothing ... zoom`): fix those lines first.
6. **Stills before motion.** `make.py stills PROJECT [--times ...]` makes one contact sheet. Look at it yourself
   (a piece edge in frame, feet floating above a surface, type cut off, a beat that reads wrong), fix, then show.
   A user at the same computer can keep `make.py serve PROJECT` open: it plays the film with its sound and shows every
   saved change by itself.
7. **Sound** in `sound(S)` from the first draft: beds per place, effects locked to the cues, music on the cut grid,
   silence before the peak (`references/sound.md`). Real instruments for the score from the CC0 library:
   `sounds.py list --style STYLE`, `sounds.py get NAMES --project PROJECT`, then `S.instrument(samples.NAME)`.
   **Narration**, when the film has a narrator: the lines with their start seconds in `audio/lines.json`, an
   audition of three or four voices on the first line (`voice.py audition`), the user picks by ear, then
   `voice.py say`, `voice.py treat` (a medium and a space that fit the story), `S.voice` in `sound()` with the
   music marked `duck: true`, and `voice.py captions` / `voice.py srt` for the words on screen and the upload.
8. **Animatic, then draft.** `make.py animatic PROJECT [--every 0.5]` holds one pose a beat with each shot's name,
   size and move burned in, over the film's own mastered sound: the whole timing in seconds (Simit: 46 poses in
   35 s on a machine with no GPU). Fix the timing there. Then `make.py draft PROJECT`: half size, with the mastered sound. Show it with the seconds that matter
   named, and ask the user to listen on headphones and on a phone speaker. Notes become numbers in film.js; at most
   two rounds unless the user wants more. After a change to one shot, `--shots ID` renders that shot alone.
9. **Final.** `make.py final PROJECT` and, when asked, `--format 9:16` (a vertical film is staged for its frame:
   check its stills: each shot holds its actor with `keep()`, type takes `orient()` and `pin()`, and the 16:9 film
   does not change; `references/film-format.md`, "One film, every frame"). `qc.py` runs at the end; a FAIL is fixed first.
   Draft and final both check the film against its shots: a still opening fails, and a shot where nothing moves, a
   one-frame flash or a shot far off the others' loudness is named. The `check:` lines from the page (sizes, moves,
   transitions, words) are fixed before the draft is shown, or kept with a reason in STATE.md.
   `make.py sheets PROJECT [--at SECONDS]` makes a short clip of how the picture is built (the sheets standing apart in
   3D): offer it for a post beside the film.
10. **Save the format** when the user likes the film and wants more like it: `formats.py save "NAME" --project
   PROJECT --hook "..." --ending "..."` keeps its look, type, instruments, frame and rhythm; the next one starts
   with `init_project.py NEW --film --like NAME` and makes its own story, pictures, words and music.

## Hard rules

- **Hook:** the first two seconds move from frame 1 and lead with an action; no fade from black, no still title.
- **Every beat has an actor doing something.** A camera move alone is not a beat.
- **Cuts change shot size;** adjacent shots never repeat a camera move; a designed transition (whip, dissolve) is
  never used twice in a row; something new reaches the eye or the ear every few seconds.
- **Motion lives:** eased, anticipated, overshooting, parts following late; characters on twos, the world on ones;
  contacts land on their cue frame, the same constant in picture and sound.
- **Everything is a function of time.** No `Math.random()`, `Date.now()` or state carried between frames; seeded
  helpers only. A frame renders the same alone or in sequence.
- **Sound from version 1,** mastered to -14 LUFS with true peak at most -1 dBTP (`make.py` does it); shots within
  3 LU of each other or the exception named. You measure sound but cannot hear it: every draft asks the user to
  listen.
- **The voice is picked by ear,** never by the agent: an audition, then the user's choice; never the raw
  text-to-speech in a film (`voice.py treat`). Keys come from the environment or `~/.cinezhann/keys.env` and are
  never printed or pasted into a chat.
- **Show before you ask.** The beat sheet, the pictures, the stills and the draft are seen before they are approved.
- **Never call the model twice for the same thing.** Nano Banana 3 takes no seed: a second call is a different
  picture. Keep every download and every `nb3.py` result; `--force` only when the user asks for a new version.
- **Licences and origin.** Every picture, font and sound is logged in `STATE.md` with its licence, or as generated
  (by which model), or as the user's own. Fonts carry their licence file. A film made from generated pictures is
  AI-generated: tell the user to label it where the platform asks.

## Picture mode (scene.json)

The kit's first mode moves a camera over the layers of one picture, with a depth map for relief
(`init_project.py NAME` without `--film`, `references/scene-format.md`, `references/motion.md`,
`examples/valley`). Use it for a living background or a quick loop when that is all the user asks for; never as a
film on its own.

## Setup check (silently, first time)

`pip install -r KIT/requirements.txt` (Python ≥ 3.9), then `python3 KIT/scripts/make.py doctor`: it looks at Node (≥ 22),
ffmpeg, Pillow and Chrome, draws a frame, names the GPU and says where to get what is missing. Software rendering works
but is several times slower. For `nb3.py` a key: `GEMINI_API_KEY` (Gemini API, paid tier for Nano Banana 3) in the
environment or in `~/.cinezhann/keys.env`, or `GOOGLE_CLOUD_PROJECT` with gcloud login. Without a key everything but
`nb3.py` works with pictures saved from the Gemini app.
