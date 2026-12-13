# The art of this film: Ottoman miniature

Send these in one Gemini chat (image tool on, 16:9), in this order. After every answer, save its pictures and
run the command under it: it files them and cuts them into pieces. `art.py status` says what is next.

## 1. test

> Create a 16:9 key frame in this style: Ottoman court miniature painting in opaque gouache and shell gold on
> burnished paper: flat bright colours, no cast shadows, no single vanishing point, space shown by stacking things
> up the page, buildings drawn in clean outlined planes, trees as stylised rounded crowns, water as silver lines,
> hills as pastel rounded mounds outlined in darker tone, fine black contour lines, small precise figures in
> patterned robes. The place: a palace garden seen as a miniature page: a gold sky at the top, a small domed kiosk
> with tiled walls at the upper left, two tall dark cypress trees, an octagonal white marble fountain in the middle
> of the page, rows of flowerbeds stacked upward behind it, and a low patterned garden wall along the bottom edge.
> In it: a stout old palace gardener with a long white beard, a tall white felt cap, a green robe with an orange
> sash, carrying a brass watering can, in the middle of an action. Colours: burnished paper #efe2c2, contour black
> #1c1a17, vermilion #b8202a, lapis blue #2a4f9e, shell gold #c9a13b, malachite green #4d8b52. No text, letters,
> logos, borders or watermarks.

Look at it with the user before anything else: a wrong style is cheap to fix now.

    python3 /home/user/cinezhann/scripts/art.py take lale test PICTURE

## 2. set:bahce

> Ottoman court miniature painting in opaque gouache and shell gold on burnished paper: flat bright colours, no cast
> shadows, no single vanishing point, space shown by stacking things up the page, buildings drawn in clean outlined
> planes, trees as stylised rounded crowns, water as silver lines, hills as pastel rounded mounds outlined in darker
> tone, fine black contour lines, small precise figures in patterned robes. A wide 16:9 picture of a palace garden
> seen as a miniature page: a gold sky at the top, a small domed kiosk with tiled walls at the upper left, two tall
> dark cypress trees, an octagonal white marble fountain in the middle of the page, rows of flowerbeds stacked
> upward behind it, and a low patterned garden wall along the bottom edge. It is an empty stage: no people and no
> animals, they will be added later as separate cut-outs. Build it in clear planes from far to near (the far
> background, the middle ground where the action happens, a near foreground edge), with open space in the middle
> ground for the characters. Colours: burnished paper #efe2c2, contour black #1c1a17, vermilion #b8202a, lapis blue
> #2a4f9e, shell gold #c9a13b, malachite green #4d8b52. Leave a band of open gold or lapis sky at the top and a wide
> open courtyard or meadow in the middle. No text, letters, signs with writing, logos, borders or watermarks.

    python3 /home/user/cinezhann/scripts/art.py take lale set:bahce PICTURE

## 3. layers:bahce

> Decompose the layers in this image. Return the clean background plate first (with the area behind every object
> filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest. Keep every
> layer at the full canvas size of the input, aligned to it, and keep the style of every layer exactly as it is in
> the picture.

Save every picture of the answer, in order, into one empty folder.

    python3 /home/user/cinezhann/scripts/art.py take lale layers:bahce FOLDER

## 4. sheet:gardener/poses

> A character sheet of a stout old palace gardener with a long white beard, a tall white felt cap, a green robe with
> an orange sash, carrying a brass watering can, in exactly the same style: Ottoman court miniature painting in
> opaque gouache and shell gold on burnished paper: flat bright colours, no cast shadows, no single vanishing point,
> space shown by stacking things up the page, buildings drawn in clean outlined planes, trees as stylised rounded
> crowns, water as silver lines, hills as pastel rounded mounds outlined in darker tone, fine black contour lines,
> small precise figures in patterned robes. 6 separate poses side by side in one row, the same size and the same
> light, not touching each other: 1) facing right, tipping the watering can forward to pour, 2) facing right, hands
> clasped at his chest, eyes closed, smiling, 3) facing right, leaning back in shock, eyes wide, pointing ahead, 4)
> running to the right, robe flying, the watering can swinging, 5) kneeling, facing right, both hands open in
> despair, 6) kneeling, facing right, arms raised in joy. Full body, nothing cropped, every pose a clean cut-out
> shape. Figures in three-quarter view with calm faces, the gesture carried by the hands and the sleeves. Colours:
> burnished paper #efe2c2, contour black #1c1a17, vermilion #b8202a, lapis blue #2a4f9e, shell gold #c9a13b,
> malachite green #4d8b52. On a fully transparent background (a real alpha channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take lale sheet:gardener/poses PICTURE

## 5. sheet:goat/poses

> A character sheet of a shaggy black-and-white goat with curved horns and a little pointed beard, in exactly the
> same style: Ottoman court miniature painting in opaque gouache and shell gold on burnished paper: flat bright
> colours, no cast shadows, no single vanishing point, space shown by stacking things up the page, buildings drawn
> in clean outlined planes, trees as stylised rounded crowns, water as silver lines, hills as pastel rounded mounds
> outlined in darker tone, fine black contour lines, small precise figures in patterned robes. 4 separate poses side
> by side in one row, the same size and the same light, not touching each other: 1) facing left, creeping forward
> low, head down, on tiptoe, 2) facing left, standing, chewing with a red flower sticking out of its mouth, eyes
> half closed, 3) facing right, leaping high through the air, legs tucked, 4) facing right, trotting away, tail up.
> Full body, nothing cropped, every pose a clean cut-out shape. Figures in three-quarter view with calm faces, the
> gesture carried by the hands and the sleeves. Colours: burnished paper #efe2c2, contour black #1c1a17, vermilion
> #b8202a, lapis blue #2a4f9e, shell gold #c9a13b, malachite green #4d8b52. On a fully transparent background (a
> real alpha channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take lale sheet:goat/poses PICTURE

## 6. props

> A prop sheet in exactly the same style: a single closed red tulip bud on a straight green stem with two leaves,
> the same tulip in full bloom: pointed red petals open like a star, on its stem with two leaves, the same tulip's
> bare green stem and two leaves, the flower gone, a few drops of water falling, a tiny new green sprout with a
> little red bud, one pointed red tulip petal, each one separate and not touching, at a size that matches the
> character sheet. Colours: burnished paper #efe2c2, contour black #1c1a17, vermilion #b8202a, lapis blue #2a4f9e,
> shell gold #c9a13b, malachite green #4d8b52. On a fully transparent background (a real alpha channel), no ground,
> no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take lale props PICTURE
