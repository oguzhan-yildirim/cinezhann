# Film craft for cut-paper films

The bar is a film, not a moving picture. These rules follow the craft rules of Sarp Yıldız's
[cinecode](https://github.com/sarpstar/cinecode) (MIT), put into the terms of pieces cut from Nano Banana 3 layers,
plus what making `examples/simit` taught. Read them before writing the beat sheet and again before the first draft.

## 0. What failed first

cinezhann 0.2 slid a camera over one layered picture for eight seconds. It looked like a slide in a presentation,
and its first viewer said so. Parallax is a finish, not a subject. If nothing in the frame decides to do something,
there is no film yet, however good the depth looks.

## 1. The beat sheet comes before any art

Write the film as beats in `STATE.md` before asking for a single picture:

```
| t (s) | shot  | size   | who acts, what they do          | cue (frame) | sound                    |
| 0     | hook  | medium | gull drops in, lands by the tea | 21 touch    | cry, wing beats, thud    |
| 2.1   | strait| wide   | ferry horn, gulls scatter       | 91 horn     | horn, flock, water       |
```

- **The hook is the first two seconds** and starts moving on frame 1 with an action: something enters, lands,
  falls, is grabbed. No fade from black, no title card, no still frame waiting for the music.
- **Every beat has someone doing something.** A camera move alone is not a beat. A beat that changes nothing the
  viewer sees or hears is cut, or given a job.
- **One lead per moment.** The eye goes to one place; everything else holds still or supports it.
- **Cause before effect.** The hand reaches before the gull flinches; the horn blows before the gulls scatter.
- **Counts follow the length.** About one shot every two to four seconds for a short film; Simit has six shots in
  21 s, one of them 6 s long because it holds the reveal.

## 2. Shots and cuts

- **Adjacent shots change size**: wide, medium, close. Two mediums in a row read as a jump. Give each shot its
  `size` and `move` in film.js and the kit holds you to this rule and the next.
- **Never the same camera move twice in a row**, and never the same designed transition twice in a row. A plain
  cut is the default joint; a whip or a dissolve is a choice with a reason (Simit whips once, into the creep).
- **Cut on action.** Cut while something moves, and let the motion carry across the cut.
- **Something new every few seconds** for the eye or the ear: a new shot, a new piece, a new sound, the type.
- **One identity.** One look, one palette, one type family, a signature that comes back changed (Simit's ferry
  horn blows in the wide shot and comes back under the name at the end).

## 3. Cut-out acting

A piece cut from a picture is stiff. It comes alive from the way it moves, so:

- **Pose sheets, not one picture.** A character needs a few poses (stand, look, grab; wings up, mid, down,
  glide) on one sheet, so swaps keep its size and feet. `pieces.py split` cuts them; `poses()` stands each one on
  its own pivot (feet, wing root).
- **Pivots where the body turns**: feet for a standing bird, the wing root for a flying one, the wrist for a hand.
  `put(u, v, x, y)` lands a point of a piece exactly somewhere (a beak on the simit, feet on the rail).
- **Characters on twos, the world on ones.** Pose and position of a character step 15 times a second
  (`M.hold(t, 15)`), the camera, sea and smoke move every frame. That contrast is what reads as hand animation.
- **Nothing living moves linearly.** Ease every move; anticipate a big one (`M.anticipate`), overshoot a landing
  (`M.back`), let a hit ring out (`M.spring`), let parts follow late (a head, a tail, steam: `t - lag`).
- **Squash and stretch through `sx`, `sy`** on a landing or a take-off, keeping the area about the same.
- **Bend and wave** (`grid` + `bend`/`wave`) for paper, steam, cloth; small amounts.
- **Landings on the cue.** Every contact (feet on the rail, a hand slap, a beak on bread) is a frame number shared
  with the sound, written once as a constant and used by both.
- **Secondary life everywhere**: the sea scrolls, steam rises, the far flock drifts, a sleeve shakes after a slap.
  Small, slow, seeded.

## 4. Space

- **Depths from the picture.** Layers of one picture rest where they were; give them depths far to near (sky 0,
  hills 0.1, sea strips 0.2 to 0.55, the rail 0.8). Pieces that touch share a depth.
- **Extend what the camera can run past** (`extend: 'mirror'`), so no move finds an edge.
- **Depth of field is a tool**: `focus` on the actor, `aperture` small; a near piece passing the lens blurs.
- **The sheet stack (`cam.sheets`)** shows how the film is made: keep it for a reveal, not for the whole film.

## 5. Type

- On screen only when it says something the picture cannot (a time, a place, the name). Few words.
- It arrives on a beat, unit by unit (`by: 'letter' | 'word'`, `reveal`), and leaves on one.
- Readable at phone size: cap height of at least 0.04 of the frame for a label, 0.1 for a title.
- Keeps its diacritics (İ, ş, ğ); the font has an open licence and sits in `fonts/` with its licence file.
- Titles that must stay put are `screen: true`; type that lives in the world is not.

## 6. Sound is half the film

From the first draft, not the last: `references/sound.md`.

## 7. Look before you show

- `make.py stills` after every change of staging; look at the sheet yourself: a piece edge in frame, a pose that
  floats above the rail, type cut off, a beat that reads wrong. Fix, then show.
- Contact sheets of the frames around each cue (`--times`) check that landings land.
- The draft goes to the user with the seconds that matter named, and a request to listen on headphones and on a
  phone speaker. You can measure sound; you cannot hear it.
