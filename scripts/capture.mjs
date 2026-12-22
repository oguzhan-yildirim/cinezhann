#!/usr/bin/env node
// Deterministic frame capture with headless Chrome over the DevTools protocol. No npm dependencies (Node 22+).
// Serves --root over a private localhost port (ES modules and textures do not load from file://), opens --page,
// waits for window.READY, then calls window.captureFrame(i) for every frame, on several Chrome workers.
//
//   node capture.mjs --root PROJECT --page engine/index.html --video renders/draft.mp4 [--params "scale=0.5"]
//   node capture.mjs --root PROJECT --page engine/index.html --frames 0,45,90 --out renders/stills
//   node capture.mjs --root PROJECT --page engine/index.html --probe      what the page says about itself, as JSON on stdout
//   node capture.mjs --root PROJECT --page engine/film.html --audio renders/sound.wav   the film's own sound (with or without frames)
// Options: --workers 3  --crf 18  --maxrate 12M  --format png|jpeg  --status renders/x.status.json
//          --patience 30   seconds a frame may take before Chrome counts as stuck and a new one draws it (a slow film gets more)
//          --flags "--use-angle=vulkan"   CHROME_PATH=/path/to/chrome
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, relative, resolve, sep } from 'node:path';
import { nearest } from '../engine/motion.js';

const die = (m) => { console.error(`[capture] ${m}`); process.exit(1); };
const log = (m) => console.error(`[capture] ${m}`);

// ---------------------------------------------------------------- options
// every option and what follows it (nothing after --probe). One that is not here is refused: a mistyped --video would
// otherwise render the whole film and write nothing.
const OPTIONS = { root: 'DIR', page: 'engine/film.html', params: '"film=../film.js&scale=0.5"', video: 'out.mp4', frames: '0,45,90', out: 'DIR',
  audio: 'out.wav', probe: null, workers: '3', crf: '18', maxrate: '12M', format: 'png|jpeg', status: 'x.status.json', patience: '30',
  flags: '"--use-angle=vulkan"' };
const known = (a) => a.startsWith('--') && Object.hasOwn(OPTIONS, a.slice(2).split('=')[0]);
function readOptions(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const [name, ...rest] = argv[i].replace(/^--/, '').split('=');
    if (!argv[i].startsWith('--')) die(`"${argv[i]}" belongs to no option (a value with spaces or & needs quotes)`);
    if (!known(argv[i])) {
      const near = nearest(name, Object.keys(OPTIONS));
      die(`there is no option --${name}${near ? `: did you mean --${near}?` : ` (there are: ${Object.keys(OPTIONS).map((o) => `--${o}`).join(' ')})`}`);
    }
    if (OPTIONS[name] === null) { out[name] = true; continue; }
    const value = rest.length ? rest.join('=') : argv[++i];
    const empty = value === '' && !['params', 'flags'].includes(name);   // no parameters and no flags are fine
    if (value === undefined || empty || (!rest.length && known(value))) die(`--${name} needs a value: --${name} ${OPTIONS[name]}`);
    out[name] = value;
  }
  return out;
}
if (process.argv.slice(2).some((a) => a === '--help' || a === '-h')) {      // the comment at the top of this file
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\nimport ')[0].split('\n').slice(1).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
const args = readOptions(process.argv.slice(2));
if (!args.root || !args.page) die('usage: --root DIR --page engine/index.html (--video out.mp4 | --out DIR | --audio out.wav | --probe)');
if (!args.video && !args.out && !args.audio && !args.probe) die(`nothing to write: add --out DIR for ${args.frames ? 'these frames' : 'frames'}, --video out.mp4, --audio out.wav or --probe`);
if (args.frames && !args.video && !args.out) die('--frames needs --out DIR (or --video out.mp4) to go to');
if (typeof WebSocket === 'undefined') die(`Node 22 or newer is needed (this is ${process.version}): https://nodejs.org`);
if (args.video && spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).error) die('ffmpeg is not installed, or not on the PATH: https://ffmpeg.org/download.html');

const ROOT = resolve(args.root);
if (!existsSync(join(ROOT, args.page.split('?')[0]))) die(`there is no ${args.page} in ${ROOT}: a project folder is made by scripts/init_project.py`);
const workers = Math.max(1, +(args.workers || 2));
const patience = +(args.patience || 30);
if (!(patience > 0)) die(`--patience: "${args.patience}" is not a number of seconds`);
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
const lost = new Set();                                               // files the page asked for that are not there
const server = createServer((req, res) => {
  const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!(path === ROOT || path.startsWith(ROOT + sep)) || !existsSync(path) || !statSync(path).isFile()) {
    if (!path.endsWith('favicon.ico')) lost.add(relative(ROOT, path));
    res.writeHead(404); res.end(); return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(path).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(path));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}/`;
const params = new URLSearchParams(args.params || '');
params.set('capture', '1');
if (format === 'jpeg') params.set('format', 'jpeg');
const pageUrl = `${base}${args.page.replace(/^\/+/, '')}?${params}`;

// ---------------------------------------------------------------- errors
// What went wrong, for the person who wrote the film: an Error that the kit throws on purpose says it all, any other one
// keeps its stack. Files are named from the project folder.
const plain = (text) => (/^Error: /.test(text) ? text.slice(7).replace(/\n\s+at [^\n]*/g, '') : text).replaceAll(base, '');
const heard = new Set();
const once = (text) => { if (!heard.has(text)) { heard.add(text); log(text); } };      // every worker's page says the same
// Chrome says that a module has a syntax error but not where; Node does. Looks through a file and what it imports.
function syntaxError(file, seen = new Set()) {
  if (seen.has(file) || !existsSync(file)) return null;
  seen.add(file);
  const code = readFileSync(file, 'utf8');
  const said = spawnSync(process.execPath, ['--check', '--input-type=module', '-'], { input: code, encoding: 'utf8' }).stderr || '';
  const found = /^\[stdin\](:\d+\n[^]*?\nSyntaxError: [^\n]*)/m.exec(said);
  if (found) return `${relative(ROOT, file)}${found[1]}`;
  for (const [, to] of code.matchAll(/\b(?:from|import)\s*\(?\s*['"](\.[^'"]+\.m?js)['"]/g)) {
    const inner = syntaxError(join(dirname(file), to), seen);
    if (inner) return inner;
  }
  return null;
}
const filmFile = () => join(ROOT, decodeURIComponent(new URL(params.get('film') || '../film.js', pageUrl).pathname));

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
const cleanup = () => { for (const p of procs) try { p.kill('SIGKILL'); } catch {} for (const d of profiles) try { rmSync(d, { recursive: true, force: true, maxRetries: 5 }); } catch {} };
process.on('exit', cleanup);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { status.state = 'stopped'; writeStatus(); process.exit(130); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GONE = 'Chrome closed the page (crash or out of memory)';
// Without a GPU Chrome's GPU process may fail to start, or die later. The page then gets no WebGL context, or one that is lost and
// draws black, and whatever it says next is about that and not about the film. A new Chrome has a new GPU process.
const DARK = 'WebGL context lost', RESTARTS = 3;
const within = (promise, seconds, what) => {
  let timer;
  const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(`no answer in ${Math.ceil(seconds)} s: ${what}`)), seconds * 1000); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

// a Chrome of its own with the film loaded: { info: what window.READY says, evaluate, dark: is its context lost?, errors, close }
async function openPage() {
  const profile = mkdtempSync(join(tmpdir(), 'cinezhann-chrome-'));
  profiles.push(profile);
  const flags = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--use-mock-keychain', '--password-store=basic',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps'];   // a render needs no network
  if (process.platform === 'darwin') flags.push('--use-angle=metal');
  if (args.flags) flags.push(...args.flags.split(/\s+/).filter(Boolean));
  const proc = spawn(CHROME, [...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ended = new Promise((ok) => proc.on('exit', ok));
  proc.on('error', (e) => die(`Chrome did not start: ${e.message} (CHROME_PATH=/path/to/chrome says where it is)`));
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
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) })).json()).find((t) => t.type === 'page'); } catch {}
    if (!target) { if (Date.now() > deadline) die('no page target'); await sleep(50); }
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await within(new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error('CDP websocket failed')); }), 30, 'DevTools');
  let id = 0, gone = false; const pending = new Map(); const errors = [];
  const lose = () => { gone = true; for (const p of pending.values()) p.fail(new Error(GONE)); pending.clear(); };
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.method === 'Inspector.targetCrashed') lose();              // the tab alone: Chrome itself lives on and would never answer
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.fail(new Error(msg.error.message)) : p.ok(msg.result); }
    else if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      const text = msg.params.args.map((a) => a.value ?? a.description).join(' ');
      if (msg.params.type === 'error') errors.push(text); else if (/cinezhann/.test(text)) once(text.replace('[cinezhann] ', 'check: '));
    }
  };
  ws.onclose = lose;
  const send = (method, params = {}, seconds = 30, what = method) => within(new Promise((ok, fail) => {
    if (gone) { fail(new Error(GONE)); return; }
    const i = ++id; pending.set(i, { ok, fail }); ws.send(JSON.stringify({ id: i, method, params }));
  }), seconds, what);
  const evaluate = async (expression, seconds = 180) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, seconds, expression.slice(0, 60));
    if (r.exceptionDetails) {
      const text = plain(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      throw new Error([text, ...new Set(errors.map(plain))].filter((e, i) => !i || !text.includes(e)).join('\n'));
    }
    return r.result.value;
  };
  const dark = () => evaluate("!!document.querySelector('canvas')?.getContext('webgl2')?.isContextLost()", 5).catch(() => false);
  // asked to go, Chrome takes its temporary files with it; one that is still there after 2 s is stopped
  const close = async () => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' }));
    await Promise.race([ended, sleep(2000)]);
    proc.kill('SIGKILL');
  };
  try {
    await send('Inspector.enable');
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Page.navigate', { url: pageUrl });
    const t0 = Date.now();
    while (!(await evaluate('typeof window.READY !== "undefined"', 10).catch(() => false))) {
      if (gone) throw new Error(GONE);
      if (Date.now() - t0 > 30000) throw new Error(`page did not define READY\n${errors.join('\n')}`);
      await sleep(100);
    }
    return { info: await evaluate('window.READY'), evaluate, dark, errors, close };
  } catch (e) {
    const none = /WebGL context could not be created(?:[^\n]*?Reason: *([^\n]*))?/.exec(e.message), lost = none || await dark();
    await close();
    throw lost ? Object.assign(new Error(`${DARK} while the page was loading`), { none: none?.[1] || 'it is lost while the page loads' }) : e;
  }
}

// ---------------------------------------------------------------- run
let first;
for (let n = 1; !first; n++) {
  try { first = await openPage(); } catch (e) {
    if ((e.none || e.message === GONE) && n <= RESTARTS) { log(`${e.message}; starting a new Chrome (${n}/${RESTARTS})`); continue; }
    if (e.none) die(`Chrome has no WebGL here (${e.none}): chrome://gpu shows what it has`);
    const where = /^SyntaxError/.test(e.message) && syntaxError(filmFile());
    const gone = [...lost].filter((f) => !e.message.includes(f));
    die((where || e.message) + (gone.length ? `\nnot there: ${gone.join(', ')}` : ''));
  }
}
const { info } = first;
// a project keeps the engine it was made with: one that does not know ?shots= or ?sheets= would draw the whole film instead
const wanted = params.get('sheets') ? ['sheets'] : params.get('shots')?.split(',');
if (wanted && info.shots?.some((s) => !wanted.includes(s.id)))
  die(`this project has an older engine, which has no ${params.get('sheets') ? 'sheets' : 'shots of their own'}: init_project.py PROJECT --update-engine brings the kit's`);
log(`renderer: ${info.renderer}`);
log(`page: ${info.width}x${info.height}, ${info.frames} frames @ ${info.fps} fps (${(info.frames / info.fps).toFixed(2)} s)`);
for (const w of info.warnings || []) once(`check: ${w}`);
for (const s of info.shots || []) {
  const how = [s.size, s.move].filter(Boolean).join(', ');
  log(`shot ${s.id}: ${s.start.toFixed(2)}-${s.end.toFixed(2)} s${how ? ` (${how})` : ''}${s.overscan === undefined ? '' : `, overscan ${s.overscan}`}`);
}
if (/swiftshader|llvmpipe|software/i.test(info.renderer)) log('note: software rendering (no GPU); renders will be slow');
if (args.probe) {                                                      // the same, for a program
  await first.close();
  process.stdout.write(`${JSON.stringify(info)}\n`, () => process.exit(0));
  await new Promise(() => {});
}
if (args.audio) {
  const b64 = await first.evaluate('window.renderAudio ? window.renderAudio() : null', 600).catch((e) => die(e.message));
  if (b64) {
    mkdirSync(dirname(resolve(args.audio)), { recursive: true });
    writeFileSync(resolve(args.audio), Buffer.from(b64, 'base64'));
    log(`sound -> ${args.audio}`);
  } else log('the film has no sound: no sound file written');
  if (!args.video && !args.out && !args.frames) { await first.close(); process.exit(0); }
}

const asked = args.frames ? args.frames.split(',').map((f) => (/^\s*\d+\s*$/.test(f) ? +f : die(`--frames: "${f}" is not a frame number`))) : [...Array(info.frames).keys()];
const list = asked.filter((f) => f < info.frames);
if (list.length < asked.length) (list.length ? log : die)(`--frames: past the end (frames 0 to ${info.frames - 1}): ${asked.filter((f) => f >= info.frames).join(', ')}`);
const t0 = Date.now();
let done = 0;
Object.assign(status, { state: 'rendering', total: list.length, done: 0 });
writeStatus();

// The video. ffmpeg would turn the frames into video colours with the BT.601 matrix while players read an HD file with BT.709,
// which shifts every red, green and skin tone: the matrix is asked for by name, and the file is tagged with the same one
// (setparams: a newer ffmpeg takes the tags from the frames; the options below: an older one takes them from there).
// The frames' format is named too: ffmpeg cannot guess it from a very small first frame (a fade from black).
let ffmpeg = null, encoded = null, closing = false;
if (args.video) {
  mkdirSync(dirname(resolve(args.video)), { recursive: true });
  const crf = String(args.crf || 18), maxrate = String(args.maxrate || '12M');
  ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', format === 'jpeg' ? 'mjpeg' : 'png', '-framerate', String(info.fps), '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', crf, ...(maxrate !== '0' ? ['-maxrate', maxrate, '-bufsize', maxrate.replace(/\d+/, (n) => String(+n * 2))] : []),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', resolve(args.video)],
  { stdio: ['pipe', 'inherit', 'inherit'] });
  procs.push(ffmpeg);
  ffmpeg.stdin.on('error', () => {});                                  // the pipe of an ffmpeg that stopped; why it stopped is said below
  encoded = new Promise((ok, fail) => {
    ffmpeg.on('error', (e) => fail(new Error(`ffmpeg did not start: ${e.message}`)));
    ffmpeg.on('close', (code, signal) => (code === 0 && closing ? ok() : fail(new Error(`ffmpeg stopped (${signal || `exit ${code}`}) while writing ${args.video}: its own message is above`))));
  });
  encoded.catch(() => {});
}
const outDir = args.out ? resolve(args.out) : null;
if (outDir) mkdirSync(outDir, { recursive: true });

const pages = [first];
for (let i = 1; i < Math.min(workers, list.length); i++) pages.push(null);      // the other workers open theirs when they start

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
// A worker gets a new Chrome and draws the frame again when its WebGL context is lost, when its Chrome crashes and when it stops
// answering; when one frame has cost it RESTARTS of them it gives up loudly. A frame may take ten times as long as the slowest
// one so far. The first frame of a Chrome, with everything still to be compiled and uploaded, may take the longest: if that one
// never comes it is the film.
let slowest = 0;                                                       // seconds
async function worker(n) {
  let drew = false;                                                    // its Chrome has finished a frame
  while (next < list.length) {
    if (ffmpeg && next - writeAt > 24) { await new Promise((r) => { const prev = wake; wake = () => { prev?.(); r(); }; }); continue; }
    const k = next++;
    const f = list[k], draw = `window.captureFrame(${f})`;
    let url, restarts = 0;
    for (;;) {
      try {
        pages[n] ??= await openPage();
        const began = Date.now();
        url = await pages[n].evaluate(draw, drew ? Math.max(patience, 10 * slowest) : 6 * patience);
        slowest = Math.max(slowest, (Date.now() - began) / 1000);
        drew = true;
        break;
      } catch (e) {
        const why = /Chrome closed the page.*|WebGL context lost|^no answer in \d+ s/.exec(e.message)?.[0] ?? (await pages[n]?.dark() ? DARK : undefined);
        if (!drew && e.message === `${why}: ${draw}`) {
          const shot = info.shots?.find((s) => f / info.fps < s.end - 1e-6);
          throw new Error(`frame ${f}${shot ? ` (shot ${shot.id})` : ''} is never finished: ${why}. A loop without an end in act()?`);
        }
        if (!why || restarts >= RESTARTS) throw e;
        restarts++;
        log(`worker ${n + 1}: ${why} at frame ${f}; starting a new Chrome (${restarts}/${RESTARTS})`);
        await pages[n]?.close();
        pages[n] = null; drew = false;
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
  const drawn = Promise.all(pages.map((_, n) => worker(n)));
  await (encoded ? Promise.race([drawn, encoded]) : drawn);            // an encoder that stops ends the render: nothing would take the frames
  process.stderr.write('\n');
  if (ffmpeg) { closing = true; ffmpeg.stdin.end(); await encoded; }
} catch (e) {
  Object.assign(status, { state: 'failed', error: e.message }); writeStatus();
  if (ffmpeg) { ffmpeg.kill('SIGKILL'); rmSync(resolve(args.video), { force: true }); }   // half a video is not a result
  die(e.message);
}
for (const e of [...new Set(pages.flatMap((p) => p.errors.map(plain)))].slice(0, 5)) log(`page error: ${e}`);
Object.assign(status, { state: 'done', done, seconds: Math.round((Date.now() - t0) / 1000) }); writeStatus();
log(`done: ${done} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s${args.video ? ` -> ${args.video}` : ''}${outDir ? ` -> ${outDir}` : ''}`);
await Promise.all(pages.map((p) => p.close()));
process.exit(0);
