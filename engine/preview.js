// The live preview of a film or a scene (make.py serve): play it with its sound, scrub, step from frame to frame and
// from shot to shot, go around one shot while you work on it, and see a saved change at once.
//
//   startPreview({ canvas, draw, total, fps, width, height, shots, sound })
//     draw(t)   draws time t of the video (seconds)      shots   [{ id, start, end }] in the same seconds
//     sound()   resolves to the film's sound (an AudioBuffer, or null); made once, after the first picture is up
//   watch()     loads the page again when a file of the project changed (make.py serve says so)
import { clamp } from './motion.js';

const HELP = 'space: play or stop · left, right: one frame · up, down: the shot before or after · L: around this shot · M: sound';
const CSS = `
  body.preview { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #111; }
  #ui { display: flex; gap: 12px; align-items: center; height: 56px; color: #ddd; font: 13px system-ui, sans-serif; width: min(1100px, 96vw); }
  #ui button { background: #2c2c2e; color: #fff; border: 0; min-width: 34px; height: 30px; border-radius: 6px; cursor: pointer; font-size: 14px; }
  #ui button[aria-pressed="true"] { background: #c37232; }
  #ui button:focus-visible, #ui input:focus-visible { outline: 2px solid #c37232; outline-offset: 2px; }
  #track { flex: 1; position: relative; height: 34px; }
  #track input { position: absolute; inset: 0 0 auto 0; width: 100%; margin: 0; height: 16px; accent-color: #c37232; }
  #shots { position: absolute; inset: 18px 0 0 0; }
  #shots span { position: absolute; box-sizing: border-box; height: 14px; padding: 0 4px; border-left: 2px solid #555; color: #888; font-size: 11px; line-height: 14px; overflow: hidden; white-space: nowrap; cursor: pointer; }
  #shots span.on { border-color: #c37232; color: #fff; }
  #time { min-width: 150px; text-align: right; font-variant-numeric: tabular-nums; }`;

// The playhead: a time that runs with a clock (`now`, in seconds) while it plays, and goes around inside [a, b).
export function playhead(total) {
  let at = 0, since = null, a = 0, b = total;            // since: when it began to run from `at`; null while it stands
  const here = (now) => (since === null ? at : at + Math.max(0, now - since));
  const head = {
    get running() { return since !== null; },
    // the time to show, and whether it has just gone around (the sound has to start over with it)
    look(now) {
      const t = here(now);
      if (since === null || t < b) return { t, around: false };
      at = a; since = now;
      return { t: a, around: true };
    },
    run(now) { at = here(now); if (at < a || at >= b) at = a; since = now; },
    stand(now) { at = Math.min(here(now), b); since = null; },
    seek(t, now) { at = clamp(t, 0, total); if (since !== null) since = now; },
    // around [from, to) only; without them around the whole video again
    within(now, from = 0, to = total) { a = from; b = to; const t = here(now); if (t < a || t >= b) head.seek(a, now); },
  };
  return head;
}

export function startPreview({ canvas, draw, total, fps, width, height, shots, sound }) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  document.body.classList.add('preview');
  const ui = Object.assign(document.createElement('div'), { id: 'ui' });
  ui.innerHTML = `<button id="play" title="play or stop (space)">▶</button>
    <div id="track"><input id="scrub" type="range" min="0" max="${total}" step="${1 / fps}" value="0" aria-label="time"><div id="shots"></div></div>
    <span id="time"></span><button id="around" title="around this shot (L)" aria-pressed="false">↻</button><button id="sound" title="sound (M)" data-state="none">♪</button>`;
  ui.title = HELP;
  document.body.append(ui);
  const [play, scrub, strip, time, round, tone] = ['play', 'scrub', 'shots', 'time', 'around', 'sound'].map((id) => ui.querySelector(`#${id}`));
  const names = shots.map((s) => {
    const el = Object.assign(document.createElement('span'), { textContent: s.id, title: `${s.id}: ${s.start.toFixed(2)} to ${s.end.toFixed(2)} s` });
    el.style.left = `${(100 * s.start) / total}%`; el.style.width = `${(100 * (s.end - s.start)) / total}%`;
    el.onclick = () => go(s.start);
    strip.append(el);
    return el;
  });
  const fit = () => { const k = Math.min(innerWidth / width, (innerHeight - 56) / height); canvas.style.width = `${width * k}px`; canvas.style.height = `${height * k}px`; };
  addEventListener('resize', fit); fit();

  const clock = () => performance.now() / 1000, head = playhead(total), last = total - 1 / fps;
  let audio = null, buffer = null, source = null, on = true, loop = false, wrong = false, drawn = -1;
  const shotAt = (t) => Math.max(0, shots.findLastIndex((s) => t >= s.start - 1e-6));
  // the sound from the playhead on, or silence while it stands; the picture waits for the time the speakers need
  function cue() {
    source?.stop(); source = null;
    const now = clock(), { t } = head.look(now);
    if (!head.running || !on || !buffer || !audio || t >= buffer.duration) return;
    source = audio.createBufferSource();
    source.buffer = buffer; source.connect(audio.destination); source.start(0, t);
    head.seek(t, now + (audio.baseLatency || 0) + (audio.outputLatency || 0));
  }
  function show() {
    const { t, around } = head.look(clock());
    if (around) cue();
    const frame = Math.floor(Math.min(t, last) * fps + 1e-3), at = frame / fps, n = shotAt(at);      // the frames the render makes, each drawn once
    if (frame === drawn) return;
    drawn = frame;
    try {
      draw(at);
      if (wrong) delete document.body.dataset.error;
      wrong = false;
    } catch (e) { wrong = true; document.body.dataset.error = e.message; }       // one frame's mistake: the others still play
    scrub.value = at;
    names.forEach((el, i) => el.classList.toggle('on', i === n));
    time.textContent = `${at.toFixed(2)} / ${total.toFixed(2)} s · ${frame}`;
    try { sessionStorage.setItem('cinezhann:t', at); } catch { /* a page without storage starts at 0 after a reload */ }
  }
  const run = () => { if (!head.running) return; show(); requestAnimationFrame(run); };
  function toggle() {
    if (head.running) { head.stand(clock()); cue(); } else {
      audio ??= new AudioContext();                       // a browser lets a page make sound only after a click or a key
      audio.resume();
      if (head.look(clock()).t >= last) head.seek(loop ? shots[shotAt(last)].start : 0, clock());
      head.run(clock()); cue(); requestAnimationFrame(run);
    }
    play.textContent = head.running ? '❚❚' : '▶';
  }
  function go(t) { head.seek(clamp(t, 0, last), clock()); cue(); show(); }
  function circle() {
    loop = !loop;
    const s = shots[shotAt(head.look(clock()).t)];
    head.within(clock(), ...(loop ? [s.start, s.end] : []));
    round.setAttribute('aria-pressed', loop);
  }
  function hush() { on = !on; tone.style.opacity = on ? 1 : 0.4; cue(); }
  function step(frames) { if (head.running) toggle(); go((drawn + frames) / fps); }
  function jump(by) {
    if (loop) circle();
    const t = head.look(clock()).t, n = shotAt(t);
    go(shots[clamp(by < 0 && t > shots[n].start + 0.3 ? n : n + by, 0, shots.length - 1)].start);
  }

  play.onclick = toggle; round.onclick = circle; tone.onclick = hush;
  scrub.oninput = () => { if (head.running) toggle(); go(+scrub.value); };
  const keys = { Space: toggle, ArrowLeft: () => step(-1), ArrowRight: () => step(1), ArrowUp: () => jump(-1), ArrowDown: () => jump(1), KeyL: circle, KeyM: hush };
  addEventListener('keydown', (e) => { if (keys[e.code] && !e.metaKey && !e.ctrlKey) { e.preventDefault(); keys[e.code](); } });

  // the graphics card can go away (sleep, a driver that starts again): the page loads again and stands where it was
  const again = () => setTimeout(() => location.reload(), 500);
  canvas.addEventListener('webglcontextlost', again);
  if (canvas.getContext('webgl2')?.isContextLost()) again();

  let start = 0;
  try { start = +sessionStorage.getItem('cinezhann:t') || 0; } catch { /* starts at 0 */ }
  go(start);
  if (sound) {
    tone.dataset.state = 'coming';
    setTimeout(async () => {
      try {
        const made = await sound();
        if (made) {
          buffer = made instanceof AudioBuffer ? made : new AudioBuffer({ length: made.length, numberOfChannels: made.numberOfChannels, sampleRate: made.sampleRate });
          if (buffer !== made) for (let c = 0; c < made.numberOfChannels; c++) buffer.copyToChannel(made.getChannelData(c), c);
          cue();
        }
        tone.dataset.state = made ? 'ready' : 'none';
      } catch (e) { tone.dataset.state = 'failed'; document.body.dataset.error = `the sound: ${e.message || e}`; }
    }, 50);
  }
}

// Tells when a change is complete: the stamp is another one than at the start, and the same twice in a row. A file that is
// still being written, or a set of pictures that is still being cut, is left to finish. No stamp (null) says nothing.
export function settled(first) {
  let last = first;
  return (now) => {
    if (now === null) return false;
    const rests = now === last;
    last = now;
    return rests && now !== first;
  };
}

export async function watch(every = 300) {
  const stamp = async () => { try { const r = await fetch('/__stamp', { cache: 'no-store' }); return r.ok ? await r.text() : null; } catch { return null; } };
  const first = await stamp();
  if (first === null) return;                             // another server: it does not say when a file changes
  const changed = settled(first);
  setInterval(async () => { if (changed(await stamp())) location.reload(); }, every);
}
