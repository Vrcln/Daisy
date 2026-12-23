// node tools/make-score.js  ->  audio/daisy-143.wav
// Original 28 s instrumental, synthesised from scratch: soft strings, arpeggiated keys, glass bells, gentle pulse.
// D major, 48 beats at 102.86 bpm (beat = 28/48 s) = 12 bars of 4/4, so bars line up with the picture:
//   bar 1  (0.0 s)   bud gathers, a few glass glints
//   bar 2  (2.33 s)  pulse + arpeggio enter, motif stated (bloom starts to open)
//   bar 4  (7.0 s)   motif returns an octave higher as the bloom opens
//   bar 5-8 (9.3-18.7 s) approach: strings and keys swell
//   bar 9-10 (18.7-23.3 s) glide: motif high in bells, the reading pause at 23 s is the crest
//   bar 11-12 (23.3-28 s) pullback: release, final D with a long bell
const fs = require('fs'), path = require('path');
const AMB = process.argv.includes('--ambient');   // --ambient: seamless 8-bar background loop for the explore mode (audio/daisy-143-ambient.wav)
const BEAT = 28 / 48, BAR = BEAT * 4, LOOP_BARS = 8, DUR = AMB ? 3 * LOOP_BARS * BAR : 28, SR = 44100, N = Math.round(SR * DUR), TAU = Math.PI * 2;
const dry = [new Float32Array(N), new Float32Array(N)], send = new Float32Array(N);
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const NOTE = { D: 2, E: 4, F: 6, G: 7, A: 9, B: 11, C: 1 };           // pitch classes in D major: F#=6, C#=1
const lerpPts = (pts, t) => { if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const a = pts[i - 1], b = pts[i], k = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * k; } return pts[pts.length - 1][1]; };
const INTENSITY = AMB ? [[0, .7], [1000, .7]] : [[0, .22], [2.3, .42], [7, .6], [12, .72], [16, .86], [19, .95], [23, 1], [23.6, .92], [26, .74], [28, .55]];
const I = (t) => lerpPts(INTENSITY, t);
let seed = 1234; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function put(t, i, v, pan, wet) {
  const g = Math.cos((pan + 1) * Math.PI / 4), h = Math.sin((pan + 1) * Math.PI / 4);
  dry[0][i] += v * g; dry[1][i] += v * h; send[i] += v * wet;
}
// soft string pad: 3 detuned band-limited saws, slow attack/release
function strings(t0, dur, midi, amp, pan) {
  const f = hz(midi), a = 0.9, r = 1.2, n0 = Math.floor(t0 * SR), len = Math.floor((dur + r) * SR), nh = Math.max(3, Math.min(14, Math.floor(2600 / f)));
  const det = [-0.0045, 0, 0.0052], ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
  for (let k = 0; k < len; k++) {
    const i = n0 + k; if (i >= N) break; const t = k / SR;
    const env = Math.min(1, t / a) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / r)); if (env <= 0) continue;
    const vib = 1 + 0.0018 * Math.sin(TAU * 4.8 * t + 1);
    let s = 0;
    for (let d = 0; d < 3; d++) { const w = TAU * f * (1 + det[d]) * vib / SR; ph[d] += w;
      for (let h = 1; h <= nh; h++) s += Math.sin(ph[d] * h) / h * (1 - h / (nh + 2)); }
    put(0, i, s * env * env * amp * 0.11 * (0.6 + 0.4 * I(t0 + t)), pan, 0.55);
  }
}
// arpeggio key: soft electric-piano-ish tone, quick pluck
function key(t0, midi, amp, pan) {
  const f = hz(midi), n0 = Math.floor(t0 * SR), len = Math.floor(1.6 * SR), ph = rnd() * TAU;
  for (let k = 0; k < len; k++) { const i = n0 + k; if (i >= N) break; const t = k / SR;
    const e1 = Math.exp(-t * 3.2), e2 = Math.exp(-t * 9), e3 = Math.exp(-t * 18);
    const s = Math.sin(TAU * f * t + ph) * e1 + 0.32 * Math.sin(TAU * f * 2 * t) * e2 + 0.12 * Math.sin(TAU * f * 4.01 * t) * e3
      + 0.06 * Math.sin(TAU * f * 3 * t) * e2;
    put(0, i, s * amp * Math.min(1, t * 400) * 0.22, pan, 0.38); }
}
// glass bell: inharmonic partials, long ring
function bell(t0, midi, amp, pan) {
  const f = hz(midi), n0 = Math.floor(t0 * SR), len = Math.floor(3.4 * SR);
  const P = [[1, 1, 1.9], [2.76, 0.5, 2.8], [5.4, 0.28, 4.2], [8.93, 0.14, 6.5], [13.3, 0.06, 9]];
  for (let k = 0; k < len; k++) { const i = n0 + k; if (i >= N) break; const t = k / SR; let s = 0;
    for (const [m, a, dc] of P) { if (f * m > 16000) continue; s += a * Math.sin(TAU * f * m * t) * Math.exp(-t * dc); }
    put(0, i, s * amp * Math.min(1, t * 600) * 0.2, pan, 0.7); }
}
// gentle pulse: soft sub thump
function pulse(t0, amp) {
  const n0 = Math.floor(t0 * SR), len = Math.floor(0.42 * SR); let ph = 0;
  for (let k = 0; k < len; k++) { const i = n0 + k; if (i >= N) break; const t = k / SR, f = 46 + 52 * Math.exp(-t * 26);
    ph += TAU * f / SR; const e = Math.exp(-t * 9) * Math.min(1, t * 300);
    const s = Math.sin(ph) * e + 0.08 * Math.sin(ph * 2) * e * e; put(0, i, s * amp * 0.5, 0, 0.12); }
}

// ---- arrangement ----
if (!AMB) {
const CH = [  // [root midi (bass), triad semitones above root, name]
  [50, [0, 4, 7]],   // D
  [47, [0, 3, 7]],   // Bm
  [43, [0, 4, 7]],   // G
  [45, [0, 4, 7]],   // A
  [50, [0, 4, 7]], [47, [0, 3, 7]], [43, [0, 4, 7]], [45, [0, 4, 7]],
  [43, [0, 4, 7]],   // G
  [45, [0, 4, 7]],   // A
  [47, [0, 3, 7]],   // Bm
  [50, [0, 4, 7]],   // D (home)
];
for (let b = 0; b < 12; b++) {
  const t0 = b * BAR, [root, tri] = CH[b], last = b === 11, dur = last ? BAR * 1.0 + 1.2 : BAR * 1.02;
  const inten = I(t0 + BAR / 2);
  strings(t0, dur, root, 1.0 * inten, -0.1);                                                    // bass/root
  tri.forEach((s, j) => strings(t0 + 0.02 * j, dur, root + 12 + s + (j === 2 ? 0 : 0), 0.85 * inten, -0.5 + 0.5 * j));
  strings(t0, dur, root + 24 + tri[0], 0.55 * inten, 0.5);
  if (b >= 3) strings(t0, dur, root + 24 + tri[1], 0.4 * inten, -0.4);                          // fuller strings once the bloom opens
  // arpeggiated keys, eighth notes, from bar 2; second octave doubling after the bloom starts to open
  if (b >= 1) {
    const pat = [0, 1, 2, 3, 2, 1, 2, 1], tones = [root + 12 + tri[0], root + 12 + tri[1], root + 12 + tri[2], root + 24 + tri[0]];
    for (let e = 0; e < 8; e++) { const t = t0 + e * BEAT / 2, m = tones[pat[e]] + 12, v = (e % 2 ? 0.55 : 0.8) * (0.4 + 0.6 * I(t));
      key(t, m, v, -0.35 + 0.7 * (e / 7));
      if (t > 7.0 && e % 2 === 0) key(t + 0.004, m + 12, v * 0.35, 0.3 - 0.6 * (e / 7)); }
  }
  // pulse: quarter-note heartbeat from bar 2, stronger on 1 and 3, swelling with the picture
  if (b >= 1) for (let q = 0; q < 4; q++) { const t = t0 + q * BEAT; pulse(t, (q % 2 ? 0.28 : 0.5) * (0.35 + 0.65 * I(t))); }
}
// motif (D major): A4 D5 F#5 E5 D5. First statement at bar 2, then an octave higher as the bloom opens, then at the crest.
const MOTIF = [[0, 69, 1], [1, 74, 1], [2, 78, 1.5], [3.5, 76, 0.5], [4, 74, 3]];
function motif(t0, shift, amp, withKey) { MOTIF.forEach(([b, m, d], i) => { const t = t0 + b * BEAT; bell(t, m + shift, amp * (i === 4 ? 1.15 : 1), -0.15 + 0.07 * i);
  if (withKey) key(t + 0.01, m + shift - 12, amp * 0.8, 0.2); }); }
motif(1 * BAR, 0, 0.9, true);          // 2.33 s  bud forms, bloom begins
motif(3 * BAR, 12, 0.95, true);        // 7.0 s   an octave higher as the bloom opens
motif(5 * BAR + 0.0, 12, 0.7, false);  // 11.7 s  bloom complete, the push begins
motif(7 * BAR, 12, 0.85, true);        // 16.3 s  approach swells
motif(8 * BAR, 12, 1.0, true);         // 18.7 s  glide begins
motif(9 * BAR, 0, 1.0, true);          // 21.0 s  low then the crest while the three phrases are read
bell(22.95, 86, 0.9, -0.2); bell(23.05, 81, 0.8, 0.2); bell(23.15, 78, 0.85, 0);
// pullback: descending glass bells, then a long final D
[[23.9, 86], [24.5, 81], [25.1, 78], [25.7, 74], [26.3, 78], [26.9, 81]].forEach(([t, m], i) => bell(t, m, 0.6 - i * 0.04, -0.3 + 0.12 * i));
bell(DUR - BEAT * 2.4, 74, 0.9, 0); bell(DUR - BEAT * 2.4, 86, 0.5, 0.1);
// intro glints
[[0.35, 98], [0.95, 91], [1.55, 95], [1.95, 86]].forEach(([t, m], i) => bell(t, m, 0.16 + 0.04 * i, -0.5 + 0.35 * i));

}
if (AMB) {   // three passes of the same 8 bars; the middle pass is cut out so reverb tails wrap seamlessly
  const CHA = [[50, [0, 4, 7]], [47, [0, 3, 7]], [43, [0, 4, 7]], [45, [0, 4, 7]], [50, [0, 4, 7]], [47, [0, 3, 7]], [43, [0, 4, 7]], [45, [0, 4, 7]]];
  for (let b = 0; b < 3 * LOOP_BARS; b++) {
    const t0 = b * BAR, [root, tri] = CHA[b % LOOP_BARS], dur = BAR * 1.04, bl = b % LOOP_BARS;
    strings(t0, dur, root, 0.9, -0.1);
    tri.forEach((s2, j) => strings(t0 + 0.02 * j, dur, root + 12 + s2, 0.8, -0.5 + 0.5 * j));
    strings(t0, dur, root + 24 + tri[0], 0.5, 0.5);
    const tones = [root + 12 + tri[0], root + 12 + tri[1], root + 12 + tri[2], root + 24 + tri[0]], pat = [0, 1, 2, 3, 2, 1, 2, 1];
    for (let e = 0; e < 8; e++) key(t0 + e * BEAT / 2, tones[pat[e]] + 12, (e % 2 ? 0.4 : 0.6) * 0.8, -0.35 + 0.7 * (e / 7));
    for (let q = 0; q < 4; q += 2) pulse(t0 + q * BEAT, 0.16);
    if (bl === 0 || bl === 4) { [[0, 81], [2, 78], [3.5, 76], [4, 74]].forEach(([bt, m], i) => bell(t0 + bt * BEAT, m + (bl === 4 ? 0 : 12) - 12 + 12, 0.45, -0.2 + 0.1 * i)); }
    if (bl === 2 || bl === 6) bell(t0 + BEAT * 2, 86, 0.3, 0.25);
  }
}
// ---- reverb (Freeverb-style, stereo) ----
function reverb(input, spread) {
  const ctune = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map(x => x + spread), atune = [556, 441, 341, 225].map(x => x + spread);
  const out = new Float32Array(N), fb = 0.86, damp = 0.28;
  const combs = ctune.map(L => ({ b: new Float32Array(L), i: 0, s: 0 })), aps = atune.map(L => ({ b: new Float32Array(L), i: 0 }));
  for (let n = 0; n < N; n++) {
    const x = input[n] * 0.03; let y = 0;
    for (const c of combs) { const o = c.b[c.i]; c.s = o * (1 - damp) + c.s * damp; c.b[c.i] = x + c.s * fb; if (++c.i >= c.b.length) c.i = 0; y += o; }
    for (const a of aps) { const bo = a.b[a.i], o = -y + bo; a.b[a.i] = y + bo * 0.5; if (++a.i >= a.b.length) a.i = 0; y = o; }
    out[n] = y;
  }
  return out;
}
const rl = reverb(send, 0), rr = reverb(send, 23);
const wetGain = 0.9;
const outL = new Float32Array(N), outR = new Float32Array(N);
for (let n = 0; n < N; n++) { outL[n] = dry[0][n] + rl[n] * wetGain; outR[n] = dry[1][n] + rr[n] * wetGain; }
// gentle master: swell fade in, long fade out, soft clip, normalise
let peak = 0;
const START = AMB ? Math.round(LOOP_BARS * BAR * SR) : 0, LEN = AMB ? Math.round(LOOP_BARS * BAR * SR) : N;
for (let n = 0; n < N; n++) { const t = n / SR, f = AMB ? 1 : Math.min(1, t / 0.08) * Math.min(1, Math.max(0, (DUR - t) / 1.4));
  const e = f * f * (3 - 2 * f); outL[n] = Math.tanh(outL[n] * 1.2 * e); outR[n] = Math.tanh(outR[n] * 1.2 * e); if (n >= START && n < START + LEN) peak = Math.max(peak, Math.abs(outL[n]), Math.abs(outR[n])); }
const norm = 0.89 / peak;
const buf = Buffer.alloc(44 + LEN * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + LEN * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(LEN * 4, 40);
for (let n = 0; n < LEN; n++) { buf.writeInt16LE(Math.round(outL[n + START] * norm * 32767), 44 + n * 4); buf.writeInt16LE(Math.round(outR[n + START] * norm * 32767), 46 + n * 4); }
const out = path.join(__dirname, '..', 'audio', AMB ? 'daisy-143-ambient.wav' : 'daisy-143.wav'); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, buf);
console.log('wrote', out, (buf.length / 1e6).toFixed(2) + ' MB', 'peak before norm', peak.toFixed(3));
