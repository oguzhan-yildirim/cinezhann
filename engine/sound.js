// cinezhann sound: a film's sound(S) schedules every sound of the film on one offline audio graph, so the sound is
// code like the picture: the same film always renders the same sound, and every cue can be written in the same
// seconds (or frames) the picture uses. Rendered with the browser's OfflineAudioContext, 48 kHz stereo.
//
//   S.tone({ at, dur, f, wave, gain, env, pan, space, filter })   an oscillator; f a number or [[t, hz], ...]
//   S.noise({ at, dur, color, seed, gain, env, pan, space, filter })   white | pink | brown noise, seeded
//   S.pluck({ at, f, dur, gain, bright, pan, space, seed })      a plucked string (Karplus-Strong)
//   S.sample({ src, at, from, dur, gain, env, pan, space, filter })   a recording (wav, mp3, ogg next to film.js)
//   S.voice({ src, at, ... })                                    a line of narration: a sample the ducked sounds make room for
//   S.duck({ depth, attack, release })                           how far sounds marked `duck: true` step back under a voice
//   S.room({ decay, tone, gain })                                the one shared space every `space` send goes to
//   S.limit({ ceiling })                                         a limiter on the master (dB)
//   S.hz('D4'), S.db(-6)                                         a note's frequency, a level in dB as a factor
//
// Times are film seconds; `at` is when a sound starts, `dur` how long it lasts. gain is in dB. env is a list of
// [t, level] points (t in seconds from `at`, level 0..1), joined by straight ramps; without one a sound starts and
// stops with 5 ms fades. pan runs from -1 (left) to 1 (right); space (0..1) is how much of it goes to the room.
// filter is { type: 'lowpass' | 'highpass' | 'bandpass' | 'peaking' | 'notch', f, q, gain } or a list of them; f may be
// a list of [t, hz] points too. `duck: true` puts a sound (music, a bed) on the bus that steps back under S.voice lines.
import { fileUrl } from './motion.js';

const NOTE = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
export function hz(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`hz(): "${name}" is not a note like A4, F#3 or Bb2`);
  const semis = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] - 4);
  return 440 * 2 ** (semis / 12);
}
export const db = (x) => 10 ** (x / 20);

// a small fast generator, so that seed n always gives the same noise
function random(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function noiseData(n, color, seed) {
  const r = random(seed), out = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    if (color === 'pink') {                       // Paul Kellet's filter
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    } else if (color === 'brown') {
      last = (last + 0.02 * w) / 1.02; out[i] = last * 3.5;
    } else out[i] = w;
  }
  return out;
}

export function makeSound(duration, rate = 48000, base = location.href) {
  const length = Math.max(1, Math.round(duration * rate));
  const ctx = new OfflineAudioContext(2, length, rate);
  const master = ctx.createGain();
  master.connect(ctx.destination);
  let out = master, roomIn = null;
  const loading = [];                             // recordings still being fetched and decoded; render() waits for them
  const spoken = [];                              // [start, end] of every voice line, for the ducking
  const ducking = { depth: -9, attack: 0.12, release: 0.4 };
  let duckIn = null, duckRoom = null;             // the buses of the sounds marked duck: true (music, beds): what is heard straight, and what goes to the room

  function room({ decay = 1.2, tone = 5000, gain = 0, seed = 7, pre = 0.012 } = {}) {
    const n = Math.round((decay + pre) * rate), ir = ctx.createBuffer(2, n, rate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c), w = noiseData(n, 'white', seed + c), k = Math.exp((-2 * Math.PI * tone) / rate);
      let lp = 0;
      for (let i = Math.round(pre * rate); i < n; i++) {
        const t = i / rate - pre;
        lp = w[i] * (1 - k) + lp * k;             // darker as it goes on: the tone falls with the decay
        d[i] = lp * Math.exp((-6.9 * t) / decay) * (0.6 + 0.4 * Math.exp((-3 * t) / decay));
      }
    }
    const conv = ctx.createConvolver(), level = ctx.createGain();
    conv.normalize = true; conv.buffer = ir;
    level.gain.value = db(gain - 6);
    if (!roomIn) roomIn = ctx.createGain();
    roomIn.disconnect();
    roomIn.connect(conv); conv.connect(level); level.connect(out);
  }
  function limit({ ceiling = -1, release = 0.12 } = {}) {
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = ceiling - 1; lim.knee.value = 1; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = release;
    const trim = ctx.createGain(); trim.gain.value = db(-0.3);
    master.disconnect(); master.connect(lim); lim.connect(trim); trim.connect(ctx.destination);
  }

  // a value or a list of [t, v] points (seconds from `at`) on an AudioParam
  function automate(param, v, at) {
    if (Array.isArray(v)) {
      param.setValueAtTime(v[0][1], at + Math.max(0, v[0][0]));
      for (const [t, x] of v.slice(1)) param.linearRampToValueAtTime(x, at + t);
    } else param.setValueAtTime(v, at);
  }
  function chain(src, o, dur) {
    const at = o.at ?? 0;
    let node = src;
    for (const f of [].concat(o.filter || [])) {
      const bq = ctx.createBiquadFilter();
      bq.type = f.type || 'lowpass';
      automate(bq.frequency, f.f ?? 1000, at);
      bq.Q.value = f.q ?? (bq.type === 'lowpass' || bq.type === 'highpass' ? 0.707 : 1);
      if (f.gain !== undefined) bq.gain.value = f.gain;
      node.connect(bq); node = bq;
    }
    const amp = ctx.createGain(), level = db(o.gain ?? 0);
    amp.gain.value = 0;
    const env = o.env || [[0, 0], [Math.min(0.005, dur / 2), 1], [Math.max(dur - 0.005, dur / 2), 1], [dur, 0]];
    amp.gain.setValueAtTime(0, 0);
    amp.gain.setValueAtTime(env[0][1] * level, at + env[0][0]);
    for (const [t, x] of env.slice(1)) amp.gain.linearRampToValueAtTime(x * level, at + t);
    node.connect(amp);
    const pan = ctx.createStereoPanner();
    automate(pan.pan, o.pan ?? 0, at);
    amp.connect(pan);
    if (o.duck) {
      if (!duckIn) { duckIn = ctx.createGain(); duckIn.connect(out); }
      pan.connect(duckIn);
    } else pan.connect(out);
    if (o.space) {
      if (!roomIn) room();
      const send = ctx.createGain(); send.gain.value = o.space;
      pan.connect(send);
      if (o.duck && !duckRoom) { duckRoom = ctx.createGain(); duckRoom.connect(roomIn); }
      send.connect(o.duck ? duckRoom : roomIn);         // its echo steps back with it
    }
    return at;
  }
  const lasts = (o) => o.dur ?? (o.env ? o.env[o.env.length - 1][0] : 0.5);

  function tone(o) {
    const dur = lasts(o), osc = ctx.createOscillator();
    osc.type = o.wave || 'sine';
    const at = chain(osc, o, dur);
    automate(osc.frequency, o.f ?? 440, at);
    if (o.detune) osc.detune.value = o.detune;
    osc.start(at); osc.stop(at + dur + 0.01);
  }
  function play(data, o, dur) {
    const buf = ctx.createBuffer(1, data.length, rate);
    buf.copyToChannel(data, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (o.rate) automate(src.playbackRate, o.rate, o.at ?? 0);
    const at = chain(src, o, dur);
    src.start(at);
  }
  function noise(o) {
    const dur = lasts(o);
    play(noiseData(Math.ceil((dur + 0.02) * rate), o.color || 'white', o.seed ?? 1), o, dur);
  }
  function pluck(o) {
    const f = o.f ?? 220, dur = o.dur ?? 1.5, n = Math.ceil(dur * rate), data = new Float32Array(n);
    const P = rate / f;
    let N = Math.floor(P - 0.5), d = P - 0.5 - N;
    if (d < 0.1 && N > 2) { N -= 1; d += 1; }
    const C = (1 - d) / (1 + d), loss = 0.001 ** (1 / (f * (o.ring ?? dur)));
    const line = noiseData(N, 'white', o.seed ?? 1), k = 1 - (o.bright ?? 0.5);
    for (let i = 1; i < N; i++) line[i] = line[i] * (1 - k) + line[i - 1] * k;        // a darker pick
    let i = 0, apX = 0, apY = 0;
    for (let s = 0; s < n; s++) {
      const cur = line[i], nxt = line[(i + 1) % N];
      data[s] = cur;
      const avg = 0.5 * (cur + nxt) * loss, y = C * avg + apX - C * apY;
      apX = avg; apY = y; line[i] = y; i = (i + 1) % N;
    }
    const env = o.env || [[0, 1], [Math.max(0.01, dur - 0.03), 1], [dur, 0]];
    play(data, { ...o, env }, dur);
  }

  // a recording: `from` seconds into the file, `dur` seconds of it (to its end by default), resampled to the film's rate
  function sample(o, voice = false) {
    if (!o.src) throw new Error(`S.${voice ? 'voice' : 'sample'}(): needs src, the path of a sound file relative to film.js`);
    const url = fileUrl(o.src, base);
    loading.push((async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`S.sample(): cannot load ${o.src} (HTTP ${res.status})`);
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      const from = o.from ?? 0, rate = o.rate ?? 1, dur = o.dur ?? Math.max(0, buf.duration - from) / rate;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;                  // a take played faster sounds higher: a note from its nearest take
      const at = chain(src, o, dur);
      src.start(at, from, dur * rate + 0.01);
      if (voice) spoken.push([at, at + dur]);
    })());
  }
  const voice = (o) => sample(o, true);

  // instrument(def): a player for recorded takes, as sounds.py writes them in audio/samples/index.json
  // ({ pitched, takes: [{ src, note (MIDI), vel }] }). play(at, { note: 'E5' | 76, vel, dur, gain, pan, space, ... }):
  // a pitched note comes from the nearest take, re-pitched; a hit takes the loudest take at or under `vel` (0..1),
  // turn by turn among the takes of that loudness, so a roll does not repeat one recording.
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = (n) => {
    if (typeof n === 'number') return n;
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
    if (!m) throw new Error(`a note is a MIDI number or a name like 'E5' or 'F#3', not ${JSON.stringify(n)}`);
    return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };
  function instrument(def) {
    const takes = def.takes || [];
    if (!takes.length) throw new Error('S.instrument(): no takes (sounds.py get NAME writes them)');
    const turns = new Map();                         // one turn counter for each loudness
    return (at, o = {}) => {
      if (def.pitched) {
        const want = midi(o.note ?? takes[0].note);
        const take = takes.reduce((a, b) => (Math.abs(b.note - want) < Math.abs(a.note - want) ? b : a));
        sample({ ...o, src: take.src, at, rate: 2 ** ((want - take.note) / 12) });
      } else {
        const vel = o.vel ?? 1, levels = [...new Set(takes.map((k) => k.vel ?? 1))].sort((a, b) => a - b);
        const level = [...levels].reverse().find((l) => l <= vel + 1e-9) ?? levels[0];
        const same = takes.filter((k) => (k.vel ?? 1) === level);
        const n = turns.get(level) ?? 0;
        turns.set(level, n + 1);
        sample({ ...o, src: same[n % same.length].src, at });
      }
    };
  }
  function duck(o = {}) { Object.assign(ducking, o); }

  // the ducked bus steps down `depth` dB `attack` s before each line and back up `release` s after it; lines closer
  // than that share one dip
  function duckAll() {
    if (!duckIn || !spoken.length) return;
    const { depth, attack, release } = ducking, low = db(depth);
    const runs = [];
    for (const [a, b] of [...spoken].sort((x, y) => x[0] - y[0])) {
      const last = runs[runs.length - 1];
      if (last && a - attack <= last[1] + release) last[1] = Math.max(last[1], b);
      else runs.push([a, b]);
    }
    for (const { gain: g } of [duckIn, duckRoom].filter(Boolean)) {
      g.setValueAtTime(1, 0);
      for (const [a, b] of runs) {
        g.setValueAtTime(1, Math.max(0, a - attack)); g.linearRampToValueAtTime(low, Math.max(a, 1e-4));
        g.setValueAtTime(low, b); g.linearRampToValueAtTime(1, b + release);
      }
    }
  }

  return {
    duration, rate, hz, db, tone, noise, pluck, sample, voice, instrument, duck, room, limit,
    render: async () => { await Promise.all(loading); duckAll(); return ctx.startRendering(); },
  };
}

// The parts [from, to] (seconds) of an AudioBuffer, one after another: the sound of a render of some shots. Every cut goes
// through a 3 ms fade, except at the film's own start and end.
export function cutSound(buf, ranges) {
  const rate = buf.sampleRate, fade = Math.max(1, Math.round(0.003 * rate));
  const parts = ranges.map(([a, b]) => [Math.round(a * rate), Math.min(buf.length, Math.round(b * rate))]);
  const length = parts.reduce((n, [a, b]) => n + b - a, 0);
  const chans = [...Array(buf.numberOfChannels).keys()].map((c) => {
    const from = buf.getChannelData(c), to = new Float32Array(length);
    let at = 0;
    for (const [a, b] of parts) {
      to.set(from.subarray(a, b), at);
      if (a > 0) for (let i = 0; i < fade; i++) to[at + i] *= i / fade;
      if (b < buf.length) for (let i = 0; i < fade; i++) to[at + b - a - 1 - i] *= i / fade;
      at += b - a;
    }
    return to;
  });
  return { numberOfChannels: chans.length, length, sampleRate: rate, getChannelData: (c) => chans[c] };
}

// an AudioBuffer as a 32-bit float WAV, base64 (what window.renderAudio() hands to capture.mjs)
export function wavBase64(buf) {
  const ch = buf.numberOfChannels, n = buf.length, bytes = new Uint8Array(44 + n * ch * 4), v = new DataView(bytes.buffer);
  const tag = (o, s) => { for (let i = 0; i < 4; i++) bytes[o + i] = s.charCodeAt(i); };
  tag(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 4, true); tag(8, 'WAVE');
  tag(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, ch, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * 4, true); v.setUint16(32, ch * 4, true); v.setUint16(34, 32, true);
  tag(36, 'data'); v.setUint32(40, n * ch * 4, true);
  const chans = [...Array(ch).keys()].map((c) => buf.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 4) v.setFloat32(o, chans[c][i], true);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
