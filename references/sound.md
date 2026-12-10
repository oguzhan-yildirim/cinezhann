# Sound written in the film

A film's `sound(S, KIT)` schedules every sound on one offline audio graph (the browser's OfflineAudioContext,
48 kHz stereo). It is code like the picture: written against the same cue constants, rendered the same way every
time, mastered by `make.py`. The mixing and loudness rules follow the sound rules of Sarp Yıldız's
[cinecode](https://github.com/sarpstar/cinecode) (MIT).

## Where it goes

```
film.js sound(S) ─► capture.mjs --audio audio/film.raw.wav ─► audio.py master ─► audio/film.wav ─► muxed by make.py
```

`make.py draft` and `final` do all of it. To hear the sound alone while writing it:

```bash
node KIT/scripts/capture.mjs --root . --page engine/film.html --params "film=../film.js" --audio audio/try.wav
python3 KIT/scripts/audio.py master audio/try.wav audio/try.master.wav
```

## The calls

| call | what it makes |
|---|---|
| `S.tone({ at, dur, f, wave, gain, env, pan, space, filter, detune })` | an oscillator: `wave` sine, triangle, square, sawtooth; `f` in Hz or a glide `[[t, hz], ...]` |
| `S.noise({ at, dur, color, seed, gain, env, pan, space, filter })` | white, pink or brown noise, seeded: wind, water, engine, breath, paper, a whoosh |
| `S.pluck({ at, f, dur, ring, bright, gain, pan, space, seed })` | a plucked string (Karplus-Strong): saz, pizzicato, a ticking glass |
| `S.sample({ src, at, from, dur, gain, env, pan, space, filter })` | a recording (wav, mp3, ogg) relative to film.js: `from` seconds into the file, `dur` seconds of it; resampled to 48 kHz; a missing file stops the render with its name |
| `S.instrument(def)` | a player for recorded takes (`sounds.py get` writes `def` in `audio/samples/index.json`): `play(at, { note, vel, dur, gain, pan, space, ... })`; a note comes from the nearest take re-pitched, a hit from the loudest take at or under `vel` (0..1), turning among that loudness's takes |
| `S.voice({ src, at, gain, pan, space, filter })` | a line of narration (a take from `voice.py`); every sound marked `duck: true` steps back under it |
| `S.duck({ depth, attack, release })` | how far (dB, default -9) and how fast (s, 0.12 and 0.4) the ducked sounds step back |
| `S.room({ decay, tone, gain, pre, seed })` | the one shared space; every `space` send goes there |
| `S.limit({ ceiling, release })` | a limiter on the master bus, dB |
| `S.hz('D4')`, `S.db(-6)` | a note's frequency; a level in dB as a factor |

`at` is film seconds, `dur` seconds, `gain` dB. `env` is `[[t, level], ...]` with t from `at` and level 0..1,
joined by straight ramps (without one a sound gets 5 ms fades). `pan` -1..1. `space` 0..1 is the room send.
`duck: true` on any sound (the music, a bed) puts it on the bus that makes room for the voice. `filter` is `{ type: 'lowpass' | 'highpass' | 'bandpass' | 'peaking' | 'notch', f, q, gain }` or a list of them, and
its `f` may glide too. Write small instruments as functions (`cry(at)`, `flap(at)`, `thud(at, size)`) and call them
from the same constants the picture uses, so a retimed cue moves its sound with it.

## Rules

1. **Sound from version 1.** The first draft the user sees has its beds, its effects and its music.
2. **Picture-locked.** Every contact on screen (a landing, a slap, a bite, a paper flick, a letter of the title) has
   its sound on the same frame, from the same constant. Wing beats come from the same function that draws the
   wings.
3. **Beds per place, crossing the cuts.** Each set has its ambience (water, engine, wind, city); start it a little
   before the cut and let the old one tail after (J and L cuts), so a cut never drops the world.
4. **One shared room.** Everything that lives in the same place goes to the same `S.room`; dry sounds feel pasted on.
5. **A hook sound on frame 1**, like the picture.
6. **Silence before the biggest moment.** Stop the music and most of the bed a beat before the peak, then hit the
   peak on its frame. The stop is what makes the hit land.
7. **Music on the cut grid.** Pick a tempo whose beat is a whole number of frames (Simit: 9/8, a quaver = 7 frames
   at 30 fps) and put the cuts and cues on it.
8. **A diegetic sound can be the score's spine**: the ferry horn's notes became the film's key.
9. **Whooshes are low swells**: the body under 150 Hz, the air about 20 dB lower; at most two in 30 seconds.
10. **Seeded everything.** Every noise has a `seed`; nothing uses `Math.random()`.

## Mix and master

- `S.limit({ ceiling: -2 })` on the raw mix keeps sudden peaks from clipping before mastering.
- `audio.py master` measures the mix, limits it in passes until one gain can bring it to **-14 LUFS integrated
  with true peak at most -1 dBTP**, then applies that gain (linear mode: the film keeps its own dynamics). It
  prints the result; `linear` in that line means no dynamic squashing happened.
- **Scenes within 3 LU of each other** (the median of the shots' integrated loudness), or the exception is named in
  `STATE.md` with its reason (Simit's creep is quieter on purpose: the gull is tiptoeing). Measure per shot:
  `ffmpeg -ss FROM -t DUR -i audio/film.wav -af ebur128 -f null -`.
- **Check a phone speaker too**: high-pass the master at about 280 Hz and measure again. A scene that only lives in
  the bass will vanish on a phone.

## You cannot hear it

You can measure loudness, peaks and spectra; you cannot hear the mix. Every draft goes to the user with the
seconds that matter named and a request to listen on headphones and on a phone speaker.

## Narration

The voice is the user's choice, by ear, and never the raw text-to-speech: it gets the film's own treatment.

```bash
python3 KIT/scripts/voice.py audition --voices Kore,Sulafat,Charon,Achernar --text "the film's first line" --out audio/audition
# the user listens and picks; then every line, in the picked voice and delivery:
python3 KIT/scripts/voice.py say --lines audio/lines.json --out audio/vo --voice Sulafat --style "warm, unhurried, a smile in it"
python3 KIT/scripts/voice.py list                     # media (close, radio, phone, tape, megaphone) and spaces
python3 KIT/scripts/voice.py treat audio/vo/*.wav --medium close --space room --out audio/vo-t
python3 KIT/scripts/voice.py captions --lines audio/lines.json --vo audio/vo-t --out audio/captions.json
python3 KIT/scripts/voice.py srt --lines audio/lines.json --vo audio/vo-t --out film.srt     # for the upload
```

`audio/lines.json` holds every line with the second it starts (`{"lines": [{"id": "VO1", "at": 2.1, "text": ...}]}`),
`say` names, as `check:` lines, a dash or a phrase that reads as machine-written in a line, and a take that runs
into the next line's start; fix the line or its `at` and say it again (only the changed lines are asked for).
film.js reads the same file, so the picture, the voice and the captions share one clock:

```js
import script from './audio/lines.json' with { type: 'json' };
import captions from './audio/captions.json' with { type: 'json' };
// in the film: captions: { ...captions, h: 0.055, fill: '#fff6e6', stroke: '#151a21', y: -0.38, by: 'word' }
sound(S) {
  for (const line of script.lines) S.voice({ src: `audio/vo-t/${line.id}.wav`, at: line.at });
  S.tone({ ..., duck: true });                        // the music makes room for every line
}
```

- Leave room: a line lands in a pause of the action or on a held shot, never on top of the biggest sound.
- A treated line sits at -20 LUFS, so lines match; the master brings the whole film to -14.
- The same line, voice and delivery are never asked for twice (`--force` for a new take of `--only VO3`).

## Recordings first

Real recordings of water, birds, engines and paper beat synthesis. Put the user's own recordings or open-licence
ones in `audio/`, log each with its licence in `STATE.md`, and play them from `sound()` with `S.sample`, on the
same cue constants as everything else. Synthesis (`tone`, `noise`, `pluck`) is for what no recording covers and
the route that always works offline: Simit's sound is all synthesised because no sound library was reachable
where it was made.

## Recorded instruments (CC0)

`scripts/sounds.py` brings real instruments from the Versilian Community Sample Library (CC0, pinned to one
commit): 44 of them, each also found by its Turkish name (`kanun` finds `psaltery`, `def` and `bendir` find
`frame-drum`, `zil` finds `finger-cymbals`, `saz` finds `strumstick`, `dümbelek` finds `darbuka`).

```bash
python3 scripts/sounds.py list --style karagoz      # what the style's sound asks for, best first
python3 scripts/sounds.py list --q kanun
python3 scripts/sounds.py get darbuka frame-drum strumstick --project PROJECT
```

Only a spread of takes comes down: about a dozen notes across a pitched instrument's range (no note re-pitched
by more than two semitones), or two or three takes at each of three loudnesses for a drum, so a roll never plays
one recording twice in a row. Each take is cut to the seconds a score uses, made mono 48 kHz FLAC, cached once in
`~/.cinezhann/cache/vcsl/` for every later film, and listed with its licence and commit in
`audio/samples/LICENSES.csv`. In film.js:

```js
import samples from './audio/samples/index.json' with { type: 'json' };
// in sound(S):
const def = S.instrument(samples['frame-drum']), saz = S.instrument(samples.strumstick);
for (const [i, at] of BEATS.entries()) def(at, { vel: ACCENT.includes(i) ? 1 : 0.5, pan: -0.2 });
saz(beat(9), { note: 'D4', gain: -4, space: 0.3 });
```

Without the network (or where GitHub is closed) `get` says so and changes nothing; the synthesised voices
still play. Put the chosen instruments in `STATE.md` with the rest of the film's sound.
