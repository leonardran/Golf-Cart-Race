// The race's own music: a bright, bouncy arcade loop synthesised in Web
// Audio from the one context src/sfx.js keeps, so nothing is loaded. A bass
// line, off-beat chords, a lead hook and a light drum kit run through a step
// sequencer: each sixteenth of the loop is scheduled a little ahead of the
// audio clock, so the tune keeps time even when a frame runs long, and holds
// its place when the race is paused and the context is suspended.
//
// The context starts suspended, so nothing sounds before the player's first
// gesture has started it: start() is called again and again until it can build
// the tune, and does nothing once it has.

import { audioContext, audioOutput } from './sfx.js';

const TEMPO = 132; // beats per minute
const STEP = 60 / TEMPO / 4; // seconds per sixteenth note
const LOOKAHEAD = 0.2; // seconds ahead of the audio clock steps are scheduled
const MUSIC_LEVEL = 0.3; // the whole tune's gain, under the wind and the motor
const QUIET_CUTOFF = 2100; // the tone filter at rest: soft, in the background
const BRIGHT_CUTOFF = 5200; // and wider open while the cart is boosting
const BAR_STEPS = 16; // sixteenth notes in a bar of four beats

// The chord each bar sits on: the bass root and the three chord tones the
// off-beat stabs are built from, all as MIDI notes. Eight bars in C major,
// I–V–vi–IV twice, with the last bar turning back to the first.
const BARS = [
  { root: 48, chord: [60, 64, 67] }, // C
  { root: 43, chord: [59, 62, 67] }, // G
  { root: 45, chord: [57, 60, 64] }, // Am
  { root: 41, chord: [57, 60, 65] }, // F
  { root: 48, chord: [60, 64, 67] }, // C
  { root: 43, chord: [59, 62, 67] }, // G
  { root: 41, chord: [57, 60, 65] }, // F
  { root: 43, chord: [59, 62, 67] } // G
];

// The bass's bounce, one semitone offset per eighth note of the bar: the
// root, a jump to the octave, and a passing fifth between them.
const BASS_PATTERN = [0, 0, 12, 0, 7, 0, 12, 7];

// The lead hook: one MIDI note per eighth note of the bar, null for a
// breath. It climbs the chord of the bar and drops back to its root, so it
// sits on every chord change and is easy to hum along with.
const MELODY = [
  [72, 76, 79, 76, 72, 76, 79, 84], // C
  [74, 79, 83, 79, 74, 79, 83, 79], // G
  [72, 76, 81, 76, 72, 76, 81, 84], // Am
  [72, 77, 81, 77, 72, 77, 81, null], // F
  [72, 76, 79, 76, 72, 76, 79, 84], // C
  [74, 79, 83, 79, 74, 79, 83, 79], // G
  [77, 81, 84, 81, 77, 81, 84, 81], // F
  [74, 79, 83, 79, 79, 74, 71, null] // G
];

const TOTAL_STEPS = BARS.length * BAR_STEPS;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const frequency = (midi) => 440 * 2 ** ((midi - 69) / 12);

export function createMusic() {
  let ctx = null;
  let tone = null;
  let out = null;
  let noise = null;
  let running = false;
  let step = 0;
  let nextTime = 0;
  let energy = 0;

  /// A second of white noise for the snare and the hats.
  function noiseBuffer(context) {
    const length = Math.floor(context.sampleRate);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function build() {
    // Everything the voices play into passes one filter and one compressor:
    // the filter shuts the tune down to a soft background at rest, and the
    // compressor keeps the drums and the stabs from stacking into a clip.
    tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = QUIET_CUTOFF;
    tone.Q.value = 0.7;

    out = ctx.createGain();
    out.gain.value = MUSIC_LEVEL;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;

    tone.connect(out).connect(comp).connect(audioOutput());
  }

  /// One oscillator note: a quick attack, a fall back to silence by the end
  /// of its length, and a stop just after, so the node is freed.
  function note(type, hz, at, length, level, options = {}) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    if (options.to) osc.frequency.exponentialRampToValueAtTime(options.to, at + length);
    if (options.detune) osc.detune.value = options.detune;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(level, at + (options.attack ?? 0.008));
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);

    let tail = amp;
    if (options.cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = options.cutoff;
      filter.Q.value = 0.8;
      amp.connect(filter);
      tail = filter;
    }

    osc.connect(amp);
    tail.connect(tone);
    osc.start(at);
    osc.stop(at + length + 0.03);
  }

  /// A burst of filtered noise, for the snare and the hi-hats.
  function hiss(at, length, level, type, hz, q) {
    const source = ctx.createBufferSource();
    source.buffer = noise;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(level, at + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);

    source.connect(filter).connect(amp).connect(tone);
    source.start(at, Math.random() * 0.3);
    source.stop(at + length + 0.02);
  }

  /// Plays one sixteenth of the loop at `at`: whatever the drums, the bass,
  /// the hook and the chords have on that step.
  function playStep(index, at) {
    const barIndex = Math.floor(index / BAR_STEPS);
    const s = index % BAR_STEPS;
    const bar = BARS[barIndex];

    // Drums: a kick on the first and third beats with a bounce between, a
    // snare on the second and fourth, and a soft hat on every eighth.
    if (s === 0 || s === 8 || s === 10) {
      note('sine', 150, at, 0.16, 0.14, { to: 46, attack: 0.004 });
    }
    if (s === 4 || s === 12) hiss(at, 0.11, 0.05, 'bandpass', 1700, 0.8);
    if (s % 2 === 0) hiss(at, 0.035, s % 4 === 2 ? 0.022 : 0.013, 'highpass', 6800, 0.7);

    // Lead: the hook on the eighth notes, a triangle with a quiet square on
    // top so it has a chiptune bite without getting shrill.
    if (s % 2 === 0) {
      const hz = MELODY[barIndex][s / 2];
      if (hz !== null) {
        const length = STEP * 1.7;
        note('triangle', frequency(hz), at, length, 0.05);
        note('square', frequency(hz), at, length * 0.7, 0.012);
      }
    }

    // Bass: the bounce on every eighth, a saw through a low filter so it
    // carries on a phone's own speaker as well as it does on headphones.
    if (s % 2 === 0) {
      note('sawtooth', frequency(bar.root + BASS_PATTERN[s / 2]), at, STEP * 1.9, 0.075, {
        cutoff: 640,
        attack: 0.006
      });
    }

    // Chords: the skank on the off-beat eighths — each chord tone on a
    // triangle with a slightly detuned saw beside it, so the stab reads as a
    // chord rather than a beep.
    if (s === 2 || s === 6 || s === 10 || s === 14) {
      for (const midi of bar.chord) {
        const hz = frequency(midi);
        note('triangle', hz, at, 0.13, 0.02, { cutoff: 1700 });
        note('sawtooth', hz, at, 0.1, 0.01, { detune: 7, cutoff: 1500 });
      }
    }
  }

  function start() {
    if (running) return;
    const context = audioContext();
    if (!context || context.state !== 'running') return;
    ctx = context;
    noise = noiseBuffer(ctx);
    build();
    running = true;
    step = 0;
    nextTime = ctx.currentTime + 0.08;
    energy = 0;
  }

  /// Schedules the loop a little ahead of the audio clock and opens the
  /// filter while the cart is boosting: `excitement` is 0..1.
  function update(dt, excitement = 0) {
    if (!running) start();
    if (!running) return;
    const now = ctx.currentTime;
    energy += (clamp(excitement, 0, 1) - energy) * (1 - Math.exp(-dt * 3));
    tone.frequency.setTargetAtTime(
      QUIET_CUTOFF + (BRIGHT_CUTOFF - QUIET_CUTOFF) * energy,
      now,
      0.2
    );

    // A frame that fell well behind the clock (a hidden tab, say) picks the
    // tune up from here instead of firing every step it missed at once.
    if (nextTime < now - 0.1) nextTime = now + 0.05;
    while (nextTime < now + LOOKAHEAD) {
      playStep(step, nextTime);
      nextTime += STEP;
      step = (step + 1) % TOTAL_STEPS;
    }
  }

  /// Fades the tune out; safe to call any number of times. The notes already
  /// scheduled fall silent with the fade and the graph goes with the object.
  function stop() {
    if (!running) return;
    running = false;
    const at = ctx.currentTime;
    out.gain.cancelScheduledValues(at);
    out.gain.setTargetAtTime(0, at, 0.05);
    tone = null;
    out = null;
    noise = null;
    ctx = null;
  }

  return { start, update, stop };
}
