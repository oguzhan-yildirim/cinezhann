# Security Policy

## Scope

**cinezhann** runs locally on your machine using Python, Node.js, headless Chrome, and `ffmpeg`. It never ships telemetry or contacts third-party services unless you explicitly configure an optional TTS/API key (`GEMINI_API_KEY` or `ELEVENLABS_API_KEY`) for `scripts/voice.py` or `scripts/nb3.py`.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `0.7.x` | Yes       |
| `< 0.7` | Best-effort |

## Reporting a Vulnerability

If you discover a security issue (for example, path traversal in script inputs, command injection in `ffmpeg` / Chrome invocation, or unintended secret exposure), please report it privately via GitHub Security Advisories:

- `https://github.com/oguzhan-yildirim/cinezhann/security/advisories/new`

Please do not open a public issue for undisclosed vulnerabilities. We aim to acknowledge reports within 72 hours.
