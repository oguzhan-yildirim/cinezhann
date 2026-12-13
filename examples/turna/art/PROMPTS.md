# The art of this film: Origami world

Send these in one Gemini chat (image tool on, 16:9), in this order. After every answer, save its pictures and
run the command under it: it files them and cuts them into pieces. `art.py status` says what is next.

## 1. test

> Create a 16:9 key frame in this style: An origami world: every object, animal and building folded from coloured
> paper with crisp creases and faceted planes, each facet lit slightly differently by soft directional light,
> visible paper thickness at the edges, clean minimal composition on a plain paper ground. The place: a desk by a
> wide open window: outside a city of folded paper buildings and a paper river under a pale morning sky with paper
> clouds, the white window frame with one casement swung open, a desk lamp on the left, a cup of pencils on the
> right, and the wooden desk top along the bottom with open space in the middle. In it: a small origami crane folded
> from coral-red paper, with a long pointed neck, a pointed tail and crisp creases, in the middle of an action.
> Colours: white paper #f4f1ea, crease shadow #2e3440, coral paper #e76f51, teal paper #2a9d8f, saffron paper
> #e9c46a, deep paper #264653. No text, letters, logos, borders or watermarks.

Look at it with the user before anything else: a wrong style is cheap to fix now.

    python3 /home/user/cinezhann/scripts/art.py take turna test PICTURE

## 2. set:masa

> An origami world: every object, animal and building folded from coloured paper with crisp creases and faceted
> planes, each facet lit slightly differently by soft directional light, visible paper thickness at the edges, clean
> minimal composition on a plain paper ground. A wide 16:9 picture of a desk by a wide open window: outside a city
> of folded paper buildings and a paper river under a pale morning sky with paper clouds, the white window frame
> with one casement swung open, a desk lamp on the left, a cup of pencils on the right, and the wooden desk top
> along the bottom with open space in the middle. It is an empty stage: no people and no animals, they will be added
> later as separate cut-outs. Build it in clear planes from far to near (the far background, the middle ground where
> the action happens, a near foreground edge), with open space in the middle ground for the characters. Colours:
> white paper #f4f1ea, crease shadow #2e3440, coral paper #e76f51, teal paper #2a9d8f, saffron paper #e9c46a, deep
> paper #264653. No text, letters, signs with writing, logos, borders or watermarks.

    python3 /home/user/cinezhann/scripts/art.py take turna set:masa PICTURE

## 3. layers:masa

> Decompose the layers in this image. Return the clean background plate first (with the area behind every object
> filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest. Keep every
> layer at the full canvas size of the input, aligned to it, and keep the style of every layer exactly as it is in
> the picture.

Save every picture of the answer, in order, into one empty folder.

    python3 /home/user/cinezhann/scripts/art.py take turna layers:masa FOLDER

## 4. sheet:crane/poses

> A character sheet of a small origami crane folded from coral-red paper, with a long pointed neck, a pointed tail
> and crisp creases, in exactly the same style: An origami world: every object, animal and building folded from
> coloured paper with crisp creases and faceted planes, each facet lit slightly differently by soft directional
> light, visible paper thickness at the edges, clean minimal composition on a plain paper ground. 6 separate poses
> side by side in one row, the same size and the same light, not touching each other: 1) standing on the ground,
> facing right, wings folded, 2) facing right, flapping, wings raised high, 3) facing right, flapping, wings pushed
> down, 4) fallen flat on its back, crumpled, wings splayed, 5) refolded into a paper aeroplane of the same
> coral-red paper, flying to the right, 6) flying to the right, wings spread wide, neck stretched forward. Full
> body, nothing cropped, every pose a clean cut-out shape. Each pose a folded origami figure with clear facets, same
> paper colours, same light direction. Colours: white paper #f4f1ea, crease shadow #2e3440, coral paper #e76f51,
> teal paper #2a9d8f, saffron paper #e9c46a, deep paper #264653. On a fully transparent background (a real alpha
> channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take turna sheet:crane/poses PICTURE

## 5. props

> A prop sheet in exactly the same style: a paper aeroplane folded from lined white notebook paper, flying to the
> right, a little burst of paper confetti and fold lines, a small cloud folded from white paper, a tiny folded paper
> bird far away, each one separate and not touching, at a size that matches the character sheet. Colours: white
> paper #f4f1ea, crease shadow #2e3440, coral paper #e76f51, teal paper #2a9d8f, saffron paper #e9c46a, deep paper
> #264653. On a fully transparent background (a real alpha channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take turna props PICTURE
