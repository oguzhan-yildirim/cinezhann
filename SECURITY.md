# Security Policy

## Scope

**cinezhann** runs locally on your machine using Python, Node.js, headless Chrome, and `ffmpeg`. It has no telemetry, and rendering needs no network: Chrome loads the project from a server on `127.0.0.1` that lives as long as the render (or until you stop `make.py serve`).

These commands are the only ones that go out, and only when you run them:

| Command | Where to | What is sent |
| ------- | -------- | ------------ |
| `nb3.py`, `art.py make` | Google (Gemini API or Vertex) | the prompts and the pictures of that step, with your key |
| `voice.py say`, `voice.py audition` | Google (Gemini API) or ElevenLabs | the lines to be spoken, with your key |
| `fonts.py get`, `styles.py apply`, `init_project.py --style` | `raw.githubusercontent.com` (google/fonts) | the name of the font family |
| `sounds.py get` | `api.github.com`, `raw.githubusercontent.com` (sgossner/VCSL, one fixed commit) | the names of the recordings |

**Keys** (`GEMINI_API_KEY`, `ELEVENLABS_API_KEY`) are read from the environment or from `~/.cinezhann/keys.env`, are sent to their own service only, and are never printed or written into a project.

**A film is a program.** `film.js` runs in Chrome when it is rendered or previewed. Read a film that somebody else sent you before you render it, like any other code.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `0.7.x` | Yes       |
| `< 0.7` | Best-effort |

## Reporting a Vulnerability

If you discover a security issue (for example, path traversal in script inputs, command injection in `ffmpeg` / Chrome invocation, or unintended secret exposure), please report it privately via GitHub Security Advisories:

- `https://github.com/oguzhan-yildirim/cinezhann/security/advisories/new`

Please do not open a public issue for undisclosed vulnerabilities. We aim to acknowledge reports within 72 hours.
