// Gece: a 7.2-second Neon Night cyberpunk micro-film rendered in cinezhann.
import streetArt from './art/street/pieces.json' with { type: 'json' };
import courierArt from './art/courier-poses/pieces.json' with { type: 'json' };

export default ({ MOTION: M, EASE, TAU, lerp, layers, poses }) => {
  const BEAT = 0.6; // 100 BPM
  const CUT = { stride: 0, lookup: 5 * BEAT, end: 12 * BEAT }; // 7.2s
  const twos = (t) => M.hold(t, 12);

  const street = layers(streetArt, 'art/street/');
  const courierFrames = poses(courierArt, 'art/courier-poses/', { stand: 'foot', stride: 'foot', lookup: 'foot' });

  const streetSet = {
    pieces: {
      street: { ...street.street, depth: 0.14, extend: 'mirror', shadow: false },
      rainMid: { src: 'art/fx/rain_mid.png', at: [0, 0], h: 1.55, depth: 0.56, extend: 'repeat', shadow: false, opacity: 0.55 },
      courier: { frames: courierFrames, at: [-0.45, -0.44], h: 0.62, depth: 0.66, shadow: false },
      rainNear: { src: 'art/fx/rain_near.png', at: [0, 0], h: 1.65, depth: 0.74, extend: 'repeat', shadow: false, opacity: 0.48 },
    },
  };

  function cityRain($, T) {
    $.rainMid.y = ((T * 1.35) % 1.0) * -0.34 + 0.17;
    $.rainMid.x = -((T * 0.28) % 0.4) + 0.2;
    $.rainNear.y = ((T * 2.2) % 1.0) * -0.40 + 0.20;
    $.rainNear.x = -((T * 0.46) % 0.5) + 0.25;
  }

  function shotStride($, cam, t, T) {
    const k = EASE.inOutSine(M.at(t, 0, CUT.lookup));
    cam.focus = 0.66;
    cam.aperture = 0.38;
    cam.x = lerp(-0.16, 0.02, k);
    cam.y = lerp(-0.02, -0.04, k);
    cam.k = lerp(1.06, 1.28, k);
    cam.shake = 0.0022;

    const p = twos(t);
    const walk = EASE.outCubic(M.at(t, 0, CUT.lookup));
    $.courier.x = lerp(-0.48, 0.03, walk);
    $.courier.y = -0.43 + Math.abs(Math.sin(p * Math.PI * 3.2)) * 0.014;
    $.courier.frame = t < 2.55 ? (Math.floor(p * 4) % 2 === 0 ? 'stride' : 'stand') : 'stand';
    $.courier.rot = lerp(-2.2, 0, walk);
    cityRain($, T);
  }

  function shotLookup($, cam, t, T) {
    const dur = CUT.end - CUT.lookup;
    const k = EASE.outCubic(M.at(t, 0, dur));
    cam.focus = 0.66;
    cam.aperture = 0.72;
    cam.x = lerp(0.02, 0.06, k);
    cam.y = lerp(-0.02, 0.07, k);
    cam.k = lerp(1.52, 1.78, k);
    cam.orbit = lerp(0, -8, k);
    cam.shake = 0.0018;

    $.courier.x = 0.03;
    $.courier.y = -0.43;
    $.courier.frame = t < 0.4 ? 'stand' : 'lookup';
    const turnPulse = M.pulse(t, 0.42, 0.08, 0.3);
    $.courier.scale = 1 + 0.024 * turnPulse;
    $.courier.rot = lerp(0, 2.2, EASE.outBack(M.at(t, 0.4, 0.55)));
    cityRain($, T);
  }

  return {
    title: 'Neon Night',
    size: [1920, 1080],
    fps: 30,
    fonts: [{ family: 'Righteous', src: 'fonts/Righteous-Regular.ttf', weight: 400 }],
    look: {
      backdrop: '#0b0a1a',
      grain: 0.04,
      vignette: 0.36,
      paper: 0,
      grade: { saturation: 1.15, contrast: 1.1 },
      shadow: { x: 0, y: 0, blur: 0, opacity: 0 },
    },
    sets: { street: streetSet },
    shots: [
      { id: 'stride', set: 'street', from: CUT.stride, to: CUT.lookup, size: 'wide', move: 'push in', act: shotStride },
      { id: 'lookup', set: 'street', from: CUT.lookup, to: CUT.end, size: 'close', move: 'orbit', act: shotLookup },
    ],
    sound(S) {
      S.room({ decay: 2.0, tone: 2400, gain: -11, pre: 0.02, seed: 11 });
      S.limit({ ceiling: -2 });

      S.noise({
        at: 0, dur: CUT.end, color: 'pink', seed: 101, gain: -20, space: 0.35,
        filter: [{ type: 'highpass', f: 650 }, { type: 'lowpass', f: 5200 }],
        env: [[0, 0.4], [0.35, 1], [CUT.end - 0.35, 1], [CUT.end, 0.3]],
      });

      const bass = ['C2', 'C2', 'C2', 'G1', 'Ab1', 'Ab1', 'Bb1', 'G1', 'C2', 'C2', 'Eb2', 'G1'];
      bass.forEach((n, i) => {
        const at = i * BEAT;
        S.tone({
          at, dur: BEAT * 0.88, f: S.hz(n), wave: 'sawtooth', gain: -12, space: 0.2,
          filter: { type: 'lowpass', f: [[0, 740], [0.22, 240]], q: 2.4 },
          env: [[0, 0], [0.015, 1], [BEAT * 0.72, 0.55], [BEAT * 0.88, 0]],
        });
        S.tone({
          at, dur: BEAT * 0.9, f: S.hz(n) / 2, wave: 'sine', gain: -11,
          env: [[0, 0], [0.02, 1], [BEAT * 0.85, 0.4], [BEAT * 0.9, 0]],
        });
      });

      ['C4', 'Eb4', 'G4', 'Bb4'].forEach((n, idx) => {
        S.tone({
          at: 0, dur: CUT.end, f: S.hz(n), wave: 'triangle', detune: (idx - 1.5) * 6,
          gain: -23, pan: (idx - 1.5) * 0.35, space: 0.7,
          filter: { type: 'lowpass', f: 1650 },
          env: [[0, 0.15], [1.0, 1], [CUT.end - 0.6, 0.85], [CUT.end, 0]],
        });
      });

      for (let i = 1; i < 12; i += 2) {
        S.noise({
          at: i * BEAT, dur: 0.22, color: 'white', seed: 300 + i, gain: -14, space: 0.55,
          filter: { type: 'bandpass', f: 1800, q: 0.9 },
          env: [[0, 1], [0.09, 0.75], [0.22, 0]],
        });
      }

      S.tone({
        at: CUT.lookup + 0.4, dur: 0.45, f: [[0, 120], [0.08, 240], [0.45, 180]], wave: 'sawtooth', gain: -16, space: 0.4,
        filter: { type: 'bandpass', f: 1500, q: 3 },
        env: [[0, 0], [0.02, 1], [0.12, 0.35], [0.18, 0.9], [0.45, 0]],
      });
    },
  };
};
