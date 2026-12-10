# The art of this film: Karagöz shadow play

Send these in one Gemini chat (image tool on, 16:9), in this order. After every answer, save its pictures and
run the command under it: it files them and cuts them into pieces. `art.py status` says what is next.

## 1. test

> Create a 16:9 key frame in this style: Traditional Turkish Karagöz shadow puppetry: flat figures cut from
> translucent camel hide, painted in glowing transparent dyes, with fine pierced dot patterns for clothing and
> ornament, seen from the audience side through a stretched white cloth screen lit warmly from behind by an oil
> lamp. Black outlines from the hide's cut edges, visible round pin joints at the neck, shoulders, elbows, waist and
> knees. The screen is softly hot in the centre and falls off to warm brown at the edges. The place: a small wooden
> landing stage by the water: on the left a pierced painted hide panel of a little two-storey waterside house with a
> latticed bay window and a red-tiled roof, on the right a pierced hide panel of a cypress tree and a mooring post,
> along the bottom a strip of wooden planks with a coiled rope, and the bare glowing screen above and between them.
> In it: a stout, sleepy boatman: round body, a short round black beard, a big curved nose, a tall red felt cap, a
> teal vest dotted with pierced patterns over a saffron shirt, baggy dark trousers, bare feet, in the middle of an
> action. Colours: lamp-lit screen #ecd5a0, hide outline #2b1a10, madder red #c0392b, indigo-teal dye #1f6f78,
> saffron dye #e0a526, leaf green dye #6b8e23. No text, letters, logos, borders or watermarks.

Look at it with the user before anything else: a wrong style is cheap to fix now.

    python3 /home/user/cinezhann/scripts/art.py take . test PICTURE

## 2. set:iskele

> Traditional Turkish Karagöz shadow puppetry: flat figures cut from translucent camel hide, painted in glowing
> transparent dyes, with fine pierced dot patterns for clothing and ornament, seen from the audience side through a
> stretched white cloth screen lit warmly from behind by an oil lamp. Black outlines from the hide's cut edges,
> visible round pin joints at the neck, shoulders, elbows, waist and knees. The screen is softly hot in the centre
> and falls off to warm brown at the edges. A wide 16:9 picture of a small wooden landing stage by the water: on the
> left a pierced painted hide panel of a little two-storey waterside house with a latticed bay window and a
> red-tiled roof, on the right a pierced hide panel of a cypress tree and a mooring post, along the bottom a strip
> of wooden planks with a coiled rope, and the bare glowing screen above and between them. It is an empty stage: no
> people and no animals, they will be added later as separate cut-outs. Build it in clear planes from far to near
> (the far background, the middle ground where the action happens, a near foreground edge), with open space in the
> middle ground for the characters. Colours: lamp-lit screen #ecd5a0, hide outline #2b1a10, madder red #c0392b,
> indigo-teal dye #1f6f78, saffron dye #e0a526, leaf green dye #6b8e23. The place is drawn as a single pierced,
> painted hide panel standing against the screen (a house, a tree, a mosque courtyard, a boat), with the bare
> glowing screen around it. No text, letters, signs with writing, logos, borders or watermarks.

    python3 /home/user/cinezhann/scripts/art.py take . set:iskele PICTURE

## 3. layers:iskele

> Decompose the layers in this image. Return the clean background plate first (with the area behind every object
> filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest. Keep every
> layer at the full canvas size of the input, aligned to it, and keep the style of every layer exactly as it is in
> the picture.

Save every picture of the answer, in order, into one empty folder.

    python3 /home/user/cinezhann/scripts/art.py take . layers:iskele FOLDER

## 4. sheet:boatman/poses

> A character sheet of a stout, sleepy boatman: round body, a short round black beard, a big curved nose, a tall red
> felt cap, a teal vest dotted with pierced patterns over a saffron shirt, baggy dark trousers, bare feet, in
> exactly the same style: Traditional Turkish Karagöz shadow puppetry: flat figures cut from translucent camel hide,
> painted in glowing transparent dyes, with fine pierced dot patterns for clothing and ornament, seen from the
> audience side through a stretched white cloth screen lit warmly from behind by an oil lamp. Black outlines from
> the hide's cut edges, visible round pin joints at the neck, shoulders, elbows, waist and knees. The screen is
> softly hot in the centre and falls off to warm brown at the edges. 5 separate poses side by side in one row, the
> same size and the same light, not touching each other: 1) sitting on the planks, facing right, eyes closed, head
> sunk on his chest, hands on his belly, snoring, 2) sitting, facing right, jolted awake: eyes wide, cap tilted,
> arms flung out, 3) standing, facing right, fists on hips, scowling, 4) lunging forward to the right, head down,
> delivering a head-butt, one foot off the ground, 5) sitting, facing right, arms folded, chin up, satisfied grin.
> Full body, nothing cropped, every pose a clean cut-out shape. Each figure in strict profile, pressed flat against
> the screen, the limbs drawn as separate pieces held by visible round pin joints so they can be turned. Colours:
> lamp-lit screen #ecd5a0, hide outline #2b1a10, madder red #c0392b, indigo-teal dye #1f6f78, saffron dye #e0a526,
> leaf green dye #6b8e23. On a fully transparent background (a real alpha channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take . sheet:boatman/poses PICTURE

## 5. sheet:neighbour/poses

> A character sheet of a thin, fussy neighbour: tall and narrow, a long pointed white beard, a huge round white
> turban, a long madder-red robe with a saffron sash and pierced star patterns, pointed slippers, holding a
> horsehair fly whisk, in exactly the same style: Traditional Turkish Karagöz shadow puppetry: flat figures cut from
> translucent camel hide, painted in glowing transparent dyes, with fine pierced dot patterns for clothing and
> ornament, seen from the audience side through a stretched white cloth screen lit warmly from behind by an oil
> lamp. Black outlines from the hide's cut edges, visible round pin joints at the neck, shoulders, elbows, waist and
> knees. The screen is softly hot in the centre and falls off to warm brown at the edges. 5 separate poses side by
> side in one row, the same size and the same light, not touching each other: 1) walking on tiptoe, facing left,
> whisk held up behind him, finger to his lips, 2) standing on tiptoe, facing left, both hands raising the whisk
> high over his head, eyes fixed down, 3) the whisk swung down hard to the left, body bent forward, eyes squeezed
> shut, 4) standing, facing left, shoulders up, palms out, an innocent smile, the whisk dangling from one hand, 5)
> flung through the air head over heels, turban flying off, limbs spread. Full body, nothing cropped, every pose a
> clean cut-out shape. Each figure in strict profile, pressed flat against the screen, the limbs drawn as separate
> pieces held by visible round pin joints so they can be turned. Colours: lamp-lit screen #ecd5a0, hide outline
> #2b1a10, madder red #c0392b, indigo-teal dye #1f6f78, saffron dye #e0a526, leaf green dye #6b8e23. On a fully
> transparent background (a real alpha channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take . sheet:neighbour/poses PICTURE

## 6. props

> A prop sheet in exactly the same style: a fat housefly seen from the side, wings raised, the same fly, wings
> lowered, a jagged impact star, saffron with a red centre, three small letter-free snore puffs, curly smoke shapes,
> the neighbour's huge round white turban on its own, each one separate and not touching, at a size that matches the
> character sheet. Each prop is a small pierced, painted hide cut-out with a visible hole where the rod is attached.
> Colours: lamp-lit screen #ecd5a0, hide outline #2b1a10, madder red #c0392b, indigo-teal dye #1f6f78, saffron dye
> #e0a526, leaf green dye #6b8e23. On a fully transparent background (a real alpha channel), no ground, no shadow,
> no text.

    python3 /home/user/cinezhann/scripts/art.py take . props PICTURE
