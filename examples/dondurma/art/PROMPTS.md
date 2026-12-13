# The art of this film: Risograph print

Send these in one Gemini chat (image tool on, 16:9), in this order. After every answer, save its pictures and
run the command under it: it files them and cuts them into pieces. `art.py status` says what is next.

## 1. test

> Create a 16:9 key frame in this style: A risograph print in two inks, fluorescent pink and medium blue,
> overprinting to purple where they meet: grainy stipple and coarse halftone dots instead of smooth tones, slightly
> misaligned registration between the inks, uneven ink coverage with speckles, off-white uncoated paper, bold simple
> shapes. The place: a sunny street corner: in the middle a traditional Turkish ice-cream cart with a striped
> awning, brass lids and a little brass bell, behind it a shop front with a rolled-up shutter and a potted plant, a
> street lamp on the right, and the pavement along the bottom with open space in front of the cart. In it: a tall,
> lanky ice-cream vendor with a big curled black moustache, a red fez, an embroidered waistcoat over a white shirt
> with rolled sleeves, holding a very long thin metal stick, in the middle of an action. Colours: uncoated paper
> #f4efe6, fluorescent pink #ff48b0, riso blue #0078bf, overprint purple #6c3fa0, yellow #ffe800. No text, letters,
> logos, borders or watermarks.

Look at it with the user before anything else: a wrong style is cheap to fix now.

    python3 /home/user/cinezhann/scripts/art.py take dondurma test PICTURE

## 2. set:kose

> A risograph print in two inks, fluorescent pink and medium blue, overprinting to purple where they meet: grainy
> stipple and coarse halftone dots instead of smooth tones, slightly misaligned registration between the inks,
> uneven ink coverage with speckles, off-white uncoated paper, bold simple shapes. A wide 16:9 picture of a sunny
> street corner: in the middle a traditional Turkish ice-cream cart with a striped awning, brass lids and a little
> brass bell, behind it a shop front with a rolled-up shutter and a potted plant, a street lamp on the right, and
> the pavement along the bottom with open space in front of the cart. It is an empty stage: no people and no
> animals, they will be added later as separate cut-outs. Build it in clear planes from far to near (the far
> background, the middle ground where the action happens, a near foreground edge), with open space in the middle
> ground for the characters. Colours: uncoated paper #f4efe6, fluorescent pink #ff48b0, riso blue #0078bf, overprint
> purple #6c3fa0, yellow #ffe800. No text, letters, signs with writing, logos, borders or watermarks.

    python3 /home/user/cinezhann/scripts/art.py take dondurma set:kose PICTURE

## 3. layers:kose

> Decompose the layers in this image. Return the clean background plate first (with the area behind every object
> filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest. Keep every
> layer at the full canvas size of the input, aligned to it, and keep the style of every layer exactly as it is in
> the picture.

Save every picture of the answer, in order, into one empty folder.

    python3 /home/user/cinezhann/scripts/art.py take dondurma layers:kose FOLDER

## 4. sheet:vendor/poses

> A character sheet of a tall, lanky ice-cream vendor with a big curled black moustache, a red fez, an embroidered
> waistcoat over a white shirt with rolled sleeves, holding a very long thin metal stick, in exactly the same style:
> A risograph print in two inks, fluorescent pink and medium blue, overprinting to purple where they meet: grainy
> stipple and coarse halftone dots instead of smooth tones, slightly misaligned registration between the inks,
> uneven ink coverage with speckles, off-white uncoated paper, bold simple shapes. 6 separate poses side by side in
> one row, the same size and the same light, not touching each other: 1) facing right, holding the long stick
> straight out to the right at chest height, a sly grin, 2) facing right, the long stick flicked up high pointing to
> the upper right, laughing, 3) facing right, the long stick swung down low to the lower right, leaning forward,
> eyebrows raised, 4) facing right, head thrown back laughing, the long stick resting on his shoulder, 5) facing
> right, one hand held out flat, palm up, asking for payment, the stick tucked under his other arm, 6) facing right,
> both hands on his cheeks, mouth open in shock, moustache drooping. Full body, nothing cropped, every pose a clean
> cut-out shape. Each pose printed in the same two inks with halftone shading, the two colour layers slightly out of
> register. Colours: uncoated paper #f4efe6, fluorescent pink #ff48b0, riso blue #0078bf, overprint purple #6c3fa0,
> yellow #ffe800. On a fully transparent background (a real alpha channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take dondurma sheet:vendor/poses PICTURE

## 5. sheet:girl/poses

> A character sheet of a small girl of about six with two bunches tied with yellow ribbons, a striped T-shirt, blue
> shorts and white sneakers, in exactly the same style: A risograph print in two inks, fluorescent pink and medium
> blue, overprinting to purple where they meet: grainy stipple and coarse halftone dots instead of smooth tones,
> slightly misaligned registration between the inks, uneven ink coverage with speckles, off-white uncoated paper,
> bold simple shapes. 6 separate poses side by side in one row, the same size and the same light, not touching each
> other: 1) facing left, on tiptoe, both arms stretched up to the upper left, reaching, 2) facing left, jumping high
> off the ground, both arms up, 3) facing left, arms crossed, frowning, cheeks puffed, 4) facing left, holding one
> closed fist up in front of her mouth as if holding a cone, eyes closed, happy, 5) facing left, one arm raised high
> with two fingers pinched as if holding a small coin, sticking out her tongue, winking, 6) facing right, skipping
> away happily, one knee up, arms swinging. Full body, nothing cropped, every pose a clean cut-out shape. Each pose
> printed in the same two inks with halftone shading, the two colour layers slightly out of register. Colours:
> uncoated paper #f4efe6, fluorescent pink #ff48b0, riso blue #0078bf, overprint purple #6c3fa0, yellow #ffe800. On
> a fully transparent background (a real alpha channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take dondurma sheet:girl/poses PICTURE

## 6. props

> A prop sheet in exactly the same style: a crisp waffle ice-cream cone with a tall stretchy swirl of pink and white
> ice cream, a single shiny gold coin, a little brass hand bell, three cartoon sweat drops, a small four-pointed
> sparkle burst, each one separate and not touching, at a size that matches the character sheet. Colours: uncoated
> paper #f4efe6, fluorescent pink #ff48b0, riso blue #0078bf, overprint purple #6c3fa0, yellow #ffe800. On a fully
> transparent background (a real alpha channel), no ground, no shadow, no text.

    python3 /home/user/cinezhann/scripts/art.py take dondurma props PICTURE
