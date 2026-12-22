// node tests/page.mjs URL      a page in headless Chrome for the tests that press its keys. Reads one JSON object a line
// from stdin and answers each with one: { "js": "expression" } its value, { "until": "expression" } once it is true,
// { "key": "Space" } a real key press.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const profile = mkdtempSync(join(tmpdir(), 'cinezhann-page-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--mute-audio', '--ignore-gpu-blocklist',
  '--enable-unsafe-swiftshader', '--window-size=900,640', 'about:blank'], { stdio: 'ignore' });
const gone = new Promise((ok) => chrome.on('exit', ok));
process.on('exit', () => { chrome.kill('SIGKILL'); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* a temporary folder */ } });
let ws, id = 0;
// the tests end this program with SIGTERM: without this its Chrome would go on running
const leave = async () => { ws?.send(JSON.stringify({ id: ++id, method: 'Browser.close' })); await Promise.race([gone, sleep(2000)]); process.exit(0); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, leave);
let port;
for (let n = 0; !port && n < 400; n++) try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { await sleep(50); }
let tab;
while (!tab) { tab = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); if (!tab) await sleep(50); }
ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((ok) => { ws.onopen = ok; });
const waiting = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); waiting.get(msg.id)?.(msg); waiting.delete(msg.id); };
const send = (method, params = {}) => new Promise((ok) => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
const value = async (expression) => {
  const { result, error } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (error || result.exceptionDetails) throw new Error(error?.message || result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
};
const KEYS = { Space: [' ', 32], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40], KeyL: ['l', 76], KeyM: ['m', 77] };
async function press(code) {
  const [key, windowsVirtualKeyCode] = KEYS[code];
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode, ...(type === 'keyDown' && key.length === 1 ? { text: key } : {}) });
}
async function until(expression) {
  for (let n = 0; n < 300; n++) { try { if (await value(expression)) return true; } catch { /* the page is loading */ } await sleep(50); }
  throw new Error(`never came true: ${expression}`);
}
// Without a GPU Chrome's graphics process may die at the start, and the preview then loads itself again in the middle of a test: the
// page is opened once a picture has lasted
const lasts = `(async () => { const gl = document.createElement('canvas').getContext('webgl2'); await new Promise((r) => setTimeout(r, 400)); return !!gl && !gl.isContextLost(); })()`;
for (let n = 0; n < 20 && !await value(lasts); n++);
await send('Page.navigate', { url: process.argv[2] });
for await (const line of createInterface({ input: process.stdin })) {
  const ask = JSON.parse(line);
  try { console.log(JSON.stringify({ ok: ask.key ? await press(ask.key) ?? null : ask.until ? await until(ask.until) : await value(ask.js) ?? null })); } catch (e) { console.log(JSON.stringify({ error: e.message })); }
}
await leave();
