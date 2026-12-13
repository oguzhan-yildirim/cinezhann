#!/usr/bin/env node
// Deterministic frame capture with headless Chrome over the DevTools protocol. No npm dependencies (Node 22+).
// Serves --root over a private localhost port (ES modules and textures do not load from file://), opens --page,
// waits for window.READY, then calls window.captureFrame(i) for every frame, on several Chrome workers.
//
//   node capture.mjs --root PROJECT --page engine/index.html --video renders/draft.mp4 [--params "scale=0.5"]
//   node capture.mjs --root PROJECT --page engine/index.html --frames 0,45,90 --out renders/stills
//   node capture.mjs --root PROJECT --page engine/index.html --probe
//   node capture.mjs --root PROJECT --page engine/film.html --audio renders/sound.wav   the film's own sound (with or without frames)
// Options: --workers 3  --crf 18  --maxrate 12M  --format png|jpeg  --status renders/x.status.json
//          --flags "--use-angle=vulkan"   CHROME_PATH=/path/to/chrome
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
const die = (m) => { console.error(`[capture] ${m}`); process.exit(1); };
const log = (m) => console.error(`[capture] ${m}`);
if (!args.root || !args.page) die('usage: --root DIR --page engine/index.html (--video out.mp4 | --out DIR | --probe)');

const ROOT = resolve(args.root);
const workers = Math.max(1, +(args.workers || 2));
const format = args.format === 'jpeg' ? 'jpeg' : 'png';
const statusFile = args.status ? resolve(args.status) : null;
const status = { state: 'starting', started_at: new Date().toISOString(), pid: process.pid };
const writeStatus = () => {
  if (!statusFile) return;
  try { mkdirSync(dirname(statusFile), { recursive: true }); writeFileSync(statusFile + '.part', JSON.stringify(status, null, 2)); renameSync(statusFile + '.part', statusFile); } catch { /* best effort */ }
};

// ---------------------------------------------------------------- static server (root only, no listing)
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const server = createServer((req, res) => {
  const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!(path === ROOT || path.startsWith(ROOT + sep)) || !existsSync(path) || !statSync(path).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[extname(path).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(path));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}/`;
const params = new URLSearchParams(typeof args.params === 'string' ? args.params : '');
params.set('capture', '1');
if (format === 'jpeg') params.set('format', 'jpeg');
const pageUrl = `${base}${args.page.replace(/^\/+/, '')}?${params}`;

// ---------------------------------------------------------------- chrome
function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const c = process.platform === 'darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
    : process.platform === 'win32'
      ? [`${process.env['PROGRAMFILES']}\\Google\\Chrome\\Application\\chrome.exe`, `${process.env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe`, `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`]
      : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'];
  return c.find((p) => p && existsSync(p)) || die('Chrome not found; set CHROME_PATH');
}
const CHROME = findChrome();
const procs = [], profiles = [];
const cleanup = () => { for (const p of procs) try { p.kill('SIGKILL'); } catch {} for (const d of profiles) try { rmSync(d, { recursive: true, force: true }); } catch {} };
process.on('exit', cleanup);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { status.state = 'stopped'; writeStatus(); process.exit(130); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openPage() {
  const profile = mkdtempSync(join(tmpdir(), 'cinezhann-chrome-'));
  profiles.push(profile);
  const flags = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--use-mock-keychain', '--password-store=basic',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps'];   // a render needs no network
  if (process.platform === 'darwin') flags.push('--use-angle=metal');
  if (typeof args.flags === 'string') flags.push(...args.flags.split(/\s+/).filter(Boolean));
  const proc = spawn(CHROME, [...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  procs.push(proc);
  let err = ''; proc.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
  const portFile = join(profile, 'DevToolsActivePort');
  const deadline = Date.now() + 20000;
  let port;
  while (!port) {
    if (Date.now() > deadline || proc.exitCode !== null) die(`Chrome did not start\n${err}`);
    try { port = readFileSync(portFile, 'utf8').split('\n')[0].trim(); } catch { await sleep(50); }
  }
  let target;
  while (!target) {
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!target) { if (Date.now() > deadline) die('no page target'); await sleep(50); }
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error('CDP websocket failed')); });
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.fail(new Error(msg.error.message)) : p.ok(msg.result); }
    else if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      const text = msg.params.args.map((a) => a.value ?? a.description).join(' ');
      if (msg.params.type === 'error') errors.push(text); else if (/cinezhann/.test(text)) log(text);
    }
  };
  ws.onclose = () => { for (const p of pending.values()) p.fail(new Error('Chrome closed the page (crash or out of memory)')); pending.clear(); };
  const send = (method, params = {}) => new Promise((ok, fail) => { const i = ++id; pending.set(i, { ok, fail }); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression, ms = 180000) => {
    const r = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
      sleep(ms).then(() => { throw new Error(`no answer in ${ms / 1000} s: ${expression.slice(0, 60)}`); })]);
    if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\n${errors.join('\n')}`);
    return r.result.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: pageUrl });
  const t0 = Date.now();
  while (!(await evaluate('typeof window.READY !== "undefined"').catch(() => false))) {
    if (Date.now() - t0 > 30000) die(`page did not define READY\n${errors.join('\n')}`);
    await sleep(100);
  }
  return { evaluate, errors, close: () => { try { ws.close(); proc.kill('SIGKILL'); } catch {} } };
}

// ---------------------------------------------------------------- run
const first = await openPage();
let info;
try { info = await first.evaluate('window.READY'); } catch (e) { die(`READY failed: ${e.message}`); }
log(`renderer: ${info.renderer}`);
log(`page: ${info.width}x${info.height}, ${info.frames} frames @ ${info.fps} fps (${(info.frames / info.fps).toFixed(2)} s)`);
for (const w of info.warnings || []) log(`check: ${w}`);
for (const s of info.shots || []) {
  const how = [s.size, s.move].filter(Boolean).join(', ');
  log(`shot ${s.id}: ${s.start.toFixed(2)}-${s.end.toFixed(2)} s${how ? ` (${how})` : ''}${s.overscan === undefined ? '' : `, overscan ${s.overscan}`}`);
}
if (/swiftshader|llvmpipe|software/i.test(info.renderer)) log('note: software rendering (no GPU); renders will be slow');
if (args.probe) { process.exit(0); }
if (typeof args.audio === 'string') {
  const b64 = await first.evaluate('window.renderAudio ? window.renderAudio() : null', 600000);
  if (b64) {
    mkdirSync(dirname(resolve(args.audio)), { recursive: true });
    writeFileSync(resolve(args.audio), Buffer.from(b64, 'base64'));
    log(`sound -> ${args.audio}`);
  } else log('the film has no sound: no sound file written');
  if (!args.video && !args.out && !args.frames) { server.close(); process.exit(0); }
}

let list = typeof args.frames === 'string' ? args.frames.split(',').map(Number) : [...Array(info.frames).keys()];
list = list.filter((f) => f >= 0 && f < info.frames);
const t0 = Date.now();
let done = 0;
Object.assign(status, { state: 'rendering', total: list.length, done: 0 });
writeStatus();

let ffmpeg = null;
if (args.video) {
  mkdirSync(dirname(resolve(args.video)), { recursive: true });
  const crf = String(args.crf || 18), maxrate = String(args.maxrate || '12M');
  ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(info.fps), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', crf, ...(maxrate !== '0' ? ['-maxrate', maxrate, '-bufsize', maxrate.replace(/\d+/, (n) => String(+n * 2))] : []),
    '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', resolve(args.video)],
  { stdio: ['pipe', 'inherit', 'inherit'] });
}
const outDir = args.out ? resolve(args.out) : null;
if (outDir) mkdirSync(outDir, { recursive: true });

const pages = [first];
for (let i = 1; i < Math.min(workers, list.length); i++) { const p = await openPage(); await p.evaluate('window.READY'); pages.push(p); }

// frames are taken from a shared queue; the video writer receives them strictly in order
let next = 0, writeAt = 0;
const ready = new Map();
let wake = null;
async function flush() {
  while (ready.has(writeAt)) {
    const buf = ready.get(writeAt); ready.delete(writeAt);
    if (ffmpeg && !ffmpeg.stdin.write(buf)) await new Promise((r) => ffmpeg.stdin.once('drain', r));
    writeAt++;
  }
  if (wake) { const w = wake; wake = null; w(); }
}
// A worker whose WebGL context is lost (on machines without a GPU, Chrome's first GPU process can fail to start and take
// the page's context with it) gets a new Chrome and draws the frame again; after RESTARTS it gives up loudly.
const RESTARTS = 3;
async function worker(n) {
  let restarts = 0;
  while (next < list.length) {
    while (ffmpeg && next - writeAt > 24) await new Promise((r) => { const prev = wake; wake = () => { prev?.(); r(); }; });
    const k = next++;
    const f = list[k];
    let url;
    for (;;) {
      try { url = await pages[n].evaluate(`window.captureFrame(${f})`); break; } catch (e) {
        if (!/WebGL context lost/.test(e.message) || restarts >= RESTARTS) throw e;
        restarts++;
        log(`worker ${n + 1}: WebGL context lost at frame ${f}; starting a new Chrome (${restarts}/${RESTARTS})`);
        pages[n].close();
        pages[n] = await openPage();
        await pages[n].evaluate('window.READY');
      }
    }
    const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    if (outDir) writeFileSync(join(outDir, `f${String(f).padStart(5, '0')}.${format === 'jpeg' ? 'jpg' : 'png'}`), buf);
    ready.set(k, ffmpeg ? buf : true);
    await flush();
    done++;
    if (done % 15 === 0 || done === list.length) {
      const el = (Date.now() - t0) / 1000, eta = (el / done) * (list.length - done);
      Object.assign(status, { done, fps_render: +(done / el).toFixed(2), eta_s: Math.round(eta) }); writeStatus();
      process.stderr.write(`\r[capture] ${done}/${list.length} frames, ${(done / el).toFixed(1)} fps, ~${Math.round(eta)} s left   `);
    }
  }
}
try {
  await Promise.all(pages.map((_, n) => worker(n)));
} catch (e) { status.state = 'failed'; status.error = e.message; writeStatus(); die(e.message); }
process.stderr.write('\n');
if (ffmpeg) { ffmpeg.stdin.end(); await new Promise((r) => ffmpeg.on('close', r)); if (ffmpeg.exitCode) die('ffmpeg failed'); }
for (const p of pages) if (p.errors.length) log(`page errors: ${p.errors.slice(0, 5).join(' | ')}`);
Object.assign(status, { state: 'done', done, seconds: Math.round((Date.now() - t0) / 1000) }); writeStatus();
log(`done: ${done} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s${args.video ? ` -> ${args.video}` : ''}${outDir ? ` -> ${outDir}` : ''}`);
server.close();
process.exit(0);
