# The art of this film: Watercolour storybook

Send these in one Gemini chat (image tool on, 16:9), in this order. After every answer, save its pictures and
run the command under it: it files them and cuts them into pieces. `art.py status` says what is next.

## 1. test

> Create a 16:9 key frame in this style: A children's picture book illustration in loose watercolour: transparent
> washes with soft blooms and pooled edges, lots of white paper left showing, a light scratchy ink pen line
> describing shapes, warm gentle colours, cold-press paper texture. The place: the edge of an autumn wood: a big old
> oak tree on the left with orange leaves, a winding earth path across the middle, a round puddle on the right of
> the path, soft hills and a few birches far away, fallen leaves along the bottom. In it: a small round brown
> hedgehog with soft spines, a pointy pink nose, tiny black eyes and little feet, in the middle of an action.
> Colours: watercolour paper #fbf8f1, pen line #3a3a40, warm red wash #e07a5f, green wash #81b29a, sand wash
> #f2cc8f, blue wash #3d5a80. No text, letters, logos, borders or watermarks.

Look at it with the user before anything else: a wrong style is cheap to fix now.

    python3 /home/user/cinezhann/scripts/art.py take kirpi test PICTURE

## 2. set:orman

> A children's picture book illustration in loose watercolour: transparent washes with soft blooms and pooled edges,
> lots of white paper left showing, a light scratchy ink pen line describing shapes, warm gentle colours, cold-press
> paper texture. A wide 16:9 picture of the edge of an autumn wood: a big old oak tree on the left with orange
> leaves, a winding earth path across the middle, a round puddle on the right of the path, soft hills and a few
> birches far away, fallen leaves along the bottom. It is an empty stage: no people and no animals, they will be
> added later as separate cut-outs. Build it in clear planes from far to near (the far background, the middle ground
> where the action happens, a near foreground edge), with open space in the middle ground for the characters.
> Colours: watercolour paper #fbf8f1, pen line #3a3a40, warm red wash #e07a5f, green wash #81b29a, sand wash
> #f2cc8f, blue wash #3d5a80. No text, letters, signs with writing, logos, borders or watermarks.

    python3 /home/user/cinezhann/scripts/art.py take kirpi set:orman PICTURE

## 3. layers:orman

> Decompose the layers in this image. Return the clean background plate first (with the area behind every object
> filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest. Keep every
> layer at the full canvas size of the input, aligned to it, and keep the style of every layer exactly as it is in
> the picture.

Save every picture of the answer, in order, into one empty folder.

    python3 /home/user/cinezhann/scripts/art.py take kirpi layers:orman FOLDER

## 4. sheet:hedgehog/poses

> A character sheet of a small round brown hedgehog with soft spines, a pointy pink nose, tiny black eyes and little
> feet, in exactly the same style: A children's picture book illustration in loose watercolour: transparent washes
> with soft blooms and pooled edges, lots of white paper left showing, a light scratchy ink pen line describing
> shapes, warm gentle colours, cold-press paper texture. 5 separate poses side by side in one row, the same size and
> the same light, not touching each other: 1) facing right, walking, one foot forward, 2) facing right, leaning
> forward, pushing with its nose, straining, 3) facing right, sitting up on its back legs, eyes wide, spines
> standing up, 4) curled up into a tight round spiky ball, 5) facing left, walking with its nose in the air, eyes
> closed, smiling. Full body, nothing cropped, every pose a clean cut-out shape. Each pose painted in the same loose
> watercolour with a light pen line, friendly expressive shapes. Colours: watercolour paper #fbf8f1, pen line
> #3a3a40, warm red wash #e07a5f, green wash #81b29a, sand wash #f2cc8f, blue wash #3d5a80. On a fully transparent
> background (a real alpha channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take kirpi sheet:hedgehog/poses PICTURE

## 5. props

> A prop sheet in exactly the same style: a shiny round red apple with a small stem and one leaf, a single orange
> oak leaf, a single yellow birch leaf, a curly gust of wind drawn as two loose swirling lines, a splash of muddy
> puddle water with drops flying up, each one separate and not touching, at a size that matches the character sheet.
> Colours: watercolour paper #fbf8f1, pen line #3a3a40, warm red wash #e07a5f, green wash #81b29a, sand wash
> #f2cc8f, blue wash #3d5a80. On a fully transparent background (a real alpha channel), no ground, no shadow, no
> text.

    python3 /home/user/cinezhann/scripts/art.py take kirpi props PICTURE
