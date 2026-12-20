# The art of this film: Neon night

Send these in one Gemini chat (image tool on, 16:9), in this order. After every answer, save its pictures and
run the command under it: it files them and cuts them into pieces. `art.py status` says what is next.

## 1. test

> Create a 16:9 key frame in this style: A rainy city at night lit by neon signs: glowing magenta, cyan and amber
> tubes with soft bloom, dark silhouettes of buildings, wet reflective street with coloured reflections, light rain
> streaks and haze, deep blue-black shadows. The place: a wet neon cyberpunk city street at night with glowing
> magenta, cyan and sodium-amber sign silhouettes, dark apartment fire escapes on both sides, a wet reflective road
> vanishing into violet haze, and light diagonal rain. In it: a slender hooded cyberpunk courier in a dark matte
> coat with magenta rim-light, carrying a translucent glowing cyan umbrella, in the middle of an action. Colours:
> night #0b0a1a, deep black #05050a, neon magenta #ff2fb1, neon cyan #1de9f6, sodium amber #ffb000, haze violet
> #3a2a7a. No text, letters, logos, borders or watermarks.

Look at it with the user before anything else: a wrong style is cheap to fix now.

    python3 /Users/oguzhanyildirim/.gemini/antigravity/scratch/cinezhann/scripts/art.py take /Users/oguzhanyildirim/.gemini/antigravity/scratch/cinezhann/examples/gece test PICTURE

## 2. set:street

> A rainy city at night lit by neon signs: glowing magenta, cyan and amber tubes with soft bloom, dark silhouettes
> of buildings, wet reflective street with coloured reflections, light rain streaks and haze, deep blue-black
> shadows. A wide 16:9 picture of a wet neon cyberpunk city street at night with glowing magenta, cyan and
> sodium-amber sign silhouettes, dark apartment fire escapes on both sides, a wet reflective road vanishing into
> violet haze, and light diagonal rain. It is an empty stage: no people and no animals, they will be added later as
> separate cut-outs. Build it in clear planes from far to near (the far background, the middle ground where the
> action happens, a near foreground edge), with open space in the middle ground for the characters. Colours: night
> #0b0a1a, deep black #05050a, neon magenta #ff2fb1, neon cyan #1de9f6, sodium amber #ffb000, haze violet #3a2a7a.
> Signs show shapes and symbols, no readable words. No text, letters, signs with writing, logos, borders or
> watermarks.

    python3 /Users/oguzhanyildirim/.gemini/antigravity/scratch/cinezhann/scripts/art.py take /Users/oguzhanyildirim/.gemini/antigravity/scratch/cinezhann/examples/gece set:street PICTURE

## 3. layers:street

> Decompose the layers in this image. Return the clean background plate first (with the area behind every object
> filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest. Keep every
> layer at the full canvas size of the input, aligned to it, and keep the style of every layer exactly as it is in
> the picture.

Save every picture of the answer, in order, into one empty folder.

    python3 /Users/oguzhanyildirim/.gemini/antigravity/scratch/cinezhann/scripts/art.py take /Users/oguzhanyildirim/.gemini/antigravity/scratch/cinezhann/examples/gece layers:street FOLDER

## 4. sheet:courier/poses

> A character sheet of a slender hooded cyberpunk courier in a dark matte coat with magenta rim-light, carrying a
> translucent glowing cyan umbrella, in exactly the same style: A rainy city at night lit by neon signs: glowing
> magenta, cyan and amber tubes with soft bloom, dark silhouettes of buildings, wet reflective street with coloured
> reflections, light rain streaks and haze, deep blue-black shadows. 3 separate poses side by side in one row, the
> same size and the same light, not touching each other: 1) standing straight in the rain, holding the glowing cyan
> umbrella over one shoulder, facing right, 2) mid-stride walking right through the neon rain, coat tail flaring
> slightly, umbrella tilted forward, 3) standing still with head tilted up toward the sky, neon light illuminating
> the chin under the hood and cyan umbrella. Full body, nothing cropped, every pose a clean cut-out shape. Each pose
> a dark silhouette figure rim-lit in magenta and cyan. Colours: night #0b0a1a, deep black #05050a, neon magenta
> #ff2fb1, neon cyan #1de9f6, sodium amber #ffb000, haze violet #3a2a7a. On a fully transparent background (a real
> alpha channel), no ground, no shadow, no text.

    python3 /Users/oguzhanyildirim/.gemini/antigravity/scratch/cinezhann/scripts/art.py take /Users/oguzhanyildirim/.gemini/antigravity/scratch/cinezhann/examples/gece sheet:courier/poses PICTURE
