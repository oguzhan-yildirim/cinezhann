# Changelog

All notable changes to **cinezhann** are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.7.0] - 2026-12-20

### Added
- **Two new playable example films (8 total):**
  - **`examples/gece` (`neon-night`):** A 7.2-second cyberpunk neon-rain courier film with parallax rain overlays, camera push-in & orbit, and a procedural 100 BPM synthwave soundtrack.
  - **`examples/golge` (`noir-comic`):** A 7.2-second high-contrast monochrome noir detective film with a crimson-dossier turn reveal and a procedural D-minor upright-bass + brushed-snare + piano-sting score.
- **Automated test coverage for the new examples:** Added `gece` and `golge` to both the Node film-rules suite (`tests/film.test.mjs`) and the Python headless Chrome probe + art verification suite (`tests/test_tools.py`).
- **Repository governance & contributor documentation:** Added `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `.github/dependabot.yml`, and GitHub issue templates (bug report & style/example proposal).
- **Updated TR/EN README showcase galleries:** Expanded the featured film gallery from 6 to 8 playable films with `640×360` stills for `Gece` and `Gölge`.

## [0.6.0] - 2026-12-13

### Added
- Initial public MIT release of **cinezhann**: three.js layered cut-paper film engine, 36 curated Nano Banana 3 style recipes (including 9 Turkish traditional styles), 6 complete playable example films (`simit`, `sinek`, `kirpi`, `turna`, `dondurma`, `lale`), procedural WebAudio synthesis + `-14 LUFS` mastering, Gemini TTS / ElevenLabs voiceover + captions, automated film QC, and CI test suite.
