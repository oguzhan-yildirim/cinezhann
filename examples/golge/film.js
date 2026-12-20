// Dosya: a 6.8-second Noir Comic graphic-novel micro-film rendered in cinezhann.
import alleyArt from './art/alley/pieces.json' with { type: 'json' };
import detArt from './art/detective-poses/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, TAU, lerp, layers, poses }) => {
  const BEAT = 0.7; // ~85 BPM noir jazz groove
  const CUT = { walk: 0, reveal: 4 * BEAT, end: 10 * BEAT }; // 7.0s
  const twos = (t) => M.hold(t, 12);

  const alley = layers(alleyArt, 'art/alley/');
  const detFrames = poses(detArt, 'art/detective-poses/', { profile: 'foot', stride: 'foot', turn: 'foot' });

  const alleySet = {
    pieces: {
      alley: { ...alley.alley, depth: 0.14, extend: 'mirror', shadow: false },
      rainMid: { src: 'art/fx/rain_mid.png', at: [0, 0], h: 1.45, depth: 0.45, extend: 'repeat', shadow: false, opacity: 0.65 },
      det: { frames: detFrames, at: [-0.36, -0.45], h: 0.65, depth: 0.68, shadow: false },
      rainNear: { src: 'art/fx/rain_near.png', at: [0, 0], h: 2.05, depth: 0.94, extend: 'repeat', shadow: false, opacity: 0.72 },
    },
  };

  function noirRain($, T) {
    $.rainMid.y = ((T * 1.35) % 1.0) * -0.34 + 0.17;
    $.rainMid.x = -((T * 0.35) % 0.45) + 0.22;
    $.rainNear.y = ((T * 2.2) % 1.0) * -0.40 + 0.20;
    $.rainNear.x = -((T * 0.55) % 0.55) + 0.27;
  }

  function shotWalk($, cam, t, T) {
    const k = EASE.inOutSine(M.at(t, 0, CUT.reveal));
    cam.focus = 0.68;
    cam.aperture = 0.4;
    cam.x = lerp(-0.14, 0.05, k);
    cam.y = lerp(-0.02, -0.04, k);
    cam.k = lerp(1.06, 1.30, k);
    cam.roll = lerp(-2.2, 1.5, k);

    const p = twos(t);
    const w = EASE.outCubic(M.at(t, 0, CUT.reveal));
    $.det.x = lerp(-0.42, 0.06, w);
    $.det.y = -0.45 + Math.abs(Math.sin(p * Math.PI * 2.6)) * 0.012;
    $.det.frame = t < 2.3 ? (Math.floor(p * 3.5) % 2 === 0 ? 'stride' : 'profile') : 'profile';
    noirRain($, T);
  }

  function shotReveal($, cam, t, T) {
    const dur = CUT.end - CUT.reveal;
    const k = EASE.outCubic(M.at(t, 0, dur));
    cam.focus = 0.68;
    cam.aperture = 0.68;
    cam.x = lerp(0.04, 0.01, k);
    cam.y = lerp(0.02, 0.08, k);
    cam.k = lerp(1.48, 1.82, k);
    cam.roll = lerp(3.4, 1.8, k);
    cam.orbit = lerp(0, 7, k);

    $.det.x = 0.06;
    $.det.y = -0.45;
    $.det.frame = t < 0.32 ? 'profile' : 'turn';
    const snap = M.pulse(t, 0.34, 0.06, 0.28);
    $.det.scale = 1 + 0.028 * snap;
    noirRain($, T);
  }

  return {
    title: 'Noir Comic',
    size: [1920, 1080],
    fps: 30,
    fonts: [{ family: 'Bangers', src: 'fonts/Bangers-Regular.ttf', weight: 400 }],
    look: {
      backdrop: '#0c0c0c',
      grain: 0.055,
      vignette: 0.42,
      paper: 0.14,
      grade: { contrast: 1.16, saturation: 0.92 },
      shadow: { x: 0, y: 0, blur: 0, opacity: 0 },
    },
    sets: { alley: alleySet },
    shots: [
      { id: 'walk', set: 'alley', from: CUT.walk, to: CUT.reveal, size: 'wide', move: 'push in', act: shotWalk },
      { id: 'reveal', set: 'alley', from: CUT.reveal, to: CUT.end, size: 'close', move: 'orbit', act: shotReveal },
    ],
    sound(S) {
      S.room({ decay: 1.7, tone: 1900, gain: -12, pre: 0.02, seed: 44 });
      S.limit({ ceiling: -2 });

      // Rain bed
      S.noise({
        at: 0, dur: CUT.end, color: 'pink', seed: 202, gain: -20, space: 0.35,
        filter: [{ type: 'highpass', f: 700 }, { type: 'lowpass', f: 4600 }],
        env: [[0, 0.4], [0.4, 1], [CUT.end - 0.4, 1], [CUT.end, 0.3]],
      });

      // Walking upright bass (D minor noir)
      const notes = ['D2', 'F2', 'G2', 'Ab2', 'A2', 'G2', 'F2', 'E2', 'D2', 'A1'];
      notes.forEach((n, i) => {
        S.pluck({ at: i * BEAT, f: S.hz(n), dur: BEAT * 0.92, ring: 0.92, bright: 0.28, gain: -9, space: 0.25, seed: 50 + i });
      });

      // Brushed jazz snare pulse
      for (let i = 0; i < 10; i++) {
        S.noise({
          at: i * BEAT + (i % 2 ? 0.0 : 0.24), dur: 0.16, color: 'white', seed: 400 + i,
          gain: i % 2 ? -15 : -20, space: 0.45,
          filter: { type: 'bandpass', f: 3400, q: 1.2 },
          env: [[0, 0], [0.02, 1], [0.16, 0]],
        });
      }

      // Signature low noir piano sting right on the crimson dossier turn reveal!
      const stingAt = CUT.reveal + 0.32;
      ['D2', 'A2', 'F3', 'Ab3'].forEach((n, idx) => {
        S.tone({
          at: stingAt + idx * 0.02, dur: 2.8, f: S.hz(n), wave: 'triangle',
          gain: idx === 0 ? -9 : -15, pan: (idx - 1.5) * 0.25, space: 0.65,
          filter: { type: 'lowpass', f: [[0, 1400], [1.2, 420]] },
          env: [[0, 0], [0.015, 1], [0.6, 0.42], [2.8, 0]],
        });
      });
    },
  };
};
