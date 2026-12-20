# Contributing to cinezhann

Thank you for helping grow **cinezhann**! Every style recipe, example film, motion helper, and bug fix makes code-driven cut-paper filmmaking better for everyone.

## Ways to contribute

1. **New visual styles (`styles/<id>.json`)**: Add a curated Nano Banana 3 medium prompt, role-mapped palette, Turkish-character-tested open-licensed font, engine look profile, and sound palette. Validate with `python -W error -m unittest tests/test_styles.py`.
2. **Playable example micro-films (`examples/<name>/`)**: Include `film.js`, `style.json`, `art/` (WebP plates + `pieces.json` + `PROMPTS.md`), `fonts/` (with `OFL.txt` or permissive license), and a `README.md` explaining the shot breakdown and exact asset provenance. Keep total example weight lean (`<= 3.5 MB`).
3. **Engine & tooling improvements (`engine/`, `scripts/`)**: Motion curves, camera presets (e.g., 3D `cam.sheets` reveals, multi-aspect `9:16` / `1:1` framing), WebAudio instruments, or QC checks.
4. **Bug reports & docs**: Clear repro steps or bilingual (`README.md` / `README.en.md`) improvements.

## Local verification before opening a PR

```bash
# 1. Node engine & film-rules tests (fast, no browser required)
node --test tests/engine.test.mjs tests/film.test.mjs

# 2. Full Python tool & headless Chrome probe suite
python3 -W error -m unittest discover -s tests
```

## Guidelines

- Keep `filmWarnings(film)` completely empty (`[]`) on all example films.
- Every font bundled in `examples/*/fonts/` must include its license file (`OFL.txt` / MIT / Apache-2.0) and cover Turkish glyphs (`ç ğ ı İ ö ş ü`).
- Keep changes focused and atomic; include tests for new helpers, styles, or examples.
- All contributions are licensed under the repository's [MIT License](LICENSE).
