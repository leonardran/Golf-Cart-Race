// The course's own sound: wind over the fairways, birdsong that comes and
// goes across them, the cart's motor humming louder as it climbs in speed, a
// splash when the cart drives into a pond, and the thunder of a storm
// rolling out over the hills. An electric cart — the Tesla and the Lynk & Co
// of the brand pack — has no rumbling engine: it is near silent at a
// standstill and only its smooth electric whine rises with the speed.
// Everything is synthesised in Web Audio from the one context src/sfx.js
// keeps, so nothing is loaded.
//
// The context starts suspended, so nothing sounds before the player's first
// gesture has started it: start() is called again and again until it can build
// the sound, and does nothing once it has.

import { audioContext, audioOutput } from './sfx.js';

const WIND_LEVEL = 0.05; // the wind's own gain, at the middle of its swell
const WIND_SWAY = 0.55; // the share of that gain the swell takes away and adds
const BIRD_FIRST = 1.6; // seconds until the first bird
const BIRD_GAP_MIN = 2.6; // seconds between calls, at their most frequent
const BIRD_GAP_MAX = 7.5;
const MOTOR_IDLE = 0.012; // the hum at a standstill, only just there
const MOTOR_TOP = 0.05; // what the speed adds to it
const WHINE_TOP = 0.016; // and what it adds to the electric whine
const EV_HUM_IDLE = 0.002; // the quiet low hum of an electric cart at rest
const EV_HUM_TOP = 0.008; // what the speed adds to it
const EV_IDLE = 0.005; // the electric whine at a standstill
const EV_TOP = 0.03; // and what the speed adds to the whine

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// A few seconds of noise, long enough that its loop is not heard as a loop.
let noise = null;

/// The noise every sound here is cut from: air for the wind, spray for the
/// splash. It is smoothed, which reads as air rather than as hiss.
function noiseBuffer(ctx) {
  if (noise) return noise;
  const length = Math.floor(ctx.sampleRate * 4);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.94 + white * 0.06;
    data[i] = clamp(last * 6, -1, 1);
  }
  noise = buffer;
  return buffer;
}

export function createAmbience() {
  let ctx = null;
  let wind = null;
  let motor = null;
  let birdTimer = BIRD_FIRST;
  let running = false;
  // The thunderclaps on their way, so the finish can take them with the rest
  // of the sound before they have rolled out.
  const pending = new Set();

  function build() {
    // Wind: a long loop of air through a low filter, with a slow swell on its
    // gain and a wandering filter, so it breathes rather than hisses.
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    filter.Q.value = 0.6;

    const gain = ctx.createGain();
    gain.gain.value = WIND_LEVEL * (1 - WIND_SWAY * 0.5);

    source.connect(filter).connect(gain).connect(audioOutput());
    source.start();

    const swell = ctx.createOscillator();
    swell.type = 'sine';
    swell.frequency.value = 0.055;
    const swellGain = ctx.createGain();
    swellGain.gain.value = WIND_LEVEL * WIND_SWAY * 0.5;
    swell.connect(swellGain).connect(gain.gain);
    swell.start();

    const gust = ctx.createOscillator();
    gust.type = 'sine';
    gust.frequency.value = 0.037;
    const gustGain = ctx.createGain();
    gustGain.gain.value = 170;
    gust.connect(gustGain).connect(filter.frequency);
    gust.start();

    wind = { source, gain, filter, oscillators: [swell, gust] };

    // The motor: a saw through a low filter for the hum, and a sine on top of
    // it for the whine a cart's electric motor makes. Both rise with speed.
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 46;

    const whine = ctx.createOscillator();
    whine.type = 'sine';
    whine.frequency.value = 300;

    const motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 260;
    motorFilter.Q.value = 1.1;

    const motorGain = ctx.createGain();
    motorGain.gain.value = 0;
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0;

    hum.connect(motorFilter).connect(motorGain).connect(audioOutput());
    whine.connect(whineGain).connect(audioOutput());
    hum.start();
    whine.start();

    motor = { hum, whine, filter: motorFilter, gain: motorGain, whineGain };
  }

  function start() {
    if (running) return;
    const context = audioContext();
    if (!context || context.state !== 'running') return;
    ctx = context;
    build();
    running = true;
  }

  /// One bird, a couple of notes away, off to one side of the fairway.
  function chirp() {
    const now = ctx.currentTime;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = Math.random() * 1.6 - 0.8;
      pan.connect(audioOutput());
    }
    const out = pan ?? audioOutput();
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = 1900 + Math.random() * 1500;

    for (let i = 0; i < notes; i++) {
      const at = now + i * (0.07 + Math.random() * 0.06);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const from = base * (0.85 + Math.random() * 0.4);
      osc.frequency.setValueAtTime(from, at);
      osc.frequency.exponentialRampToValueAtTime(from * (1.15 + Math.random() * 0.5), at + 0.045);

      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.exponentialRampToValueAtTime(0.035, at + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);

      osc.connect(amp).connect(out);
      osc.start(at);
      osc.stop(at + 0.13);
    }
  }

  /// One frame of the course's sound: the wind rises with the weather's
  /// gusts, the motor follows the cart's speed — the engine's rumble for a
  /// combustion cart, and only a quiet smooth whine for an electric one —
  /// and the birds call now and then.
  function update(dt, speedNorm, windStrength = 0, electric = false) {
    if (!running) start();
    if (!running) return;

    const speed = clamp(speedNorm, 0, 1);
    const blow = clamp(windStrength, 0, 1.6);
    const now = ctx.currentTime;
    // The wind over the fairways rises with the weather's gusts and drops
    // away again as they pass, and its filter opens as it blows harder.
    wind.gain.gain.setTargetAtTime(WIND_LEVEL * (0.42 + blow * 0.7), now, 0.3);
    wind.filter.frequency.setTargetAtTime(460 + blow * 760, now, 0.3);
    // The motor: combustion carts rumble on their sawtooth hum, while an
    // electric cart stays near silent at rest and lets its smooth sine
    // whine rise with the speed, higher and clearer as it gathers pace.
    motor.hum.frequency.setTargetAtTime(electric ? 96 + speed * 260 : 46 + speed * 92, now, 0.12);
    motor.whine.frequency.setTargetAtTime(electric ? 520 + speed * 1150 : 300 + speed * 640, now, 0.12);
    motor.filter.frequency.setTargetAtTime(electric ? 480 + speed * 1500 : 260 + speed * 780, now, 0.12);
    motor.gain.gain.setTargetAtTime(
      electric ? EV_HUM_IDLE + speed * EV_HUM_TOP : MOTOR_IDLE + speed * MOTOR_TOP,
      now,
      electric ? 0.22 : 0.15
    );
    motor.whineGain.gain.setTargetAtTime(
      electric ? EV_IDLE + speed * EV_TOP : 0.003 + speed * WHINE_TOP,
      now,
      0.18
    );

    birdTimer -= dt;
    if (birdTimer > 0) return;
    birdTimer = BIRD_GAP_MIN + Math.random() * (BIRD_GAP_MAX - BIRD_GAP_MIN);
    chirp();
  }

  /// The spray of a cart driving into a pond: a hiss swept down, and the
  /// water's own thump beneath it. `strength` is 0..1, by how fast it went in.
  function splash(strength = 1) {
    if (!running) start();
    if (!running) return;
    const now = ctx.currentTime;
    const amount = clamp(strength, 0.15, 1);

    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    source.playbackRate.value = 1.6;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(360, now + 0.42);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.3 * amount, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    source.connect(filter).connect(gain).connect(audioOutput());
    source.start(now);
    source.stop(now + 0.6);

    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(190, now);
    thump.frequency.exponentialRampToValueAtTime(68, now + 0.24);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.22 * amount, now + 0.015);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    thump.connect(thumpGain).connect(audioOutput());
    thump.start(now);
    thump.stop(now + 0.32);
  }

  /// The thunder of a bolt struck `delay` seconds before it is heard: a
  /// bright crack when the strike was close, and a long roll of low noise
  /// that swells and fades a few times as it passes over the hills —
  /// nearer and louder and longer the closer it struck, and a soft mutter
  /// from far off. The flash has already gone by the time it arrives.
  function thunder(delay = 0, strength = 1) {
    if (!running) start();
    if (!running) return;
    const amount = clamp(strength, 0.05, 1);
    const at = ctx.currentTime + Math.max(0, delay);
    const length = 2.6 + amount * 1.6;

    // The crack: a bright snap of noise through a band that closes down,
    // only on a strike close enough to carry one; far off, only the roll of
    // it arrives.
    if (amount > 0.35) {
      const crack = ctx.createBufferSource();
      crack.buffer = noiseBuffer(ctx);
      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.Q.value = 0.8;
      crackFilter.frequency.setValueAtTime(2000 + amount * 900, at);
      crackFilter.frequency.exponentialRampToValueAtTime(500, at + 0.3);
      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.0001, at);
      crackGain.gain.exponentialRampToValueAtTime(0.5 * amount * amount, at + 0.012);
      crackGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.25 + amount * 0.15);
      crack.connect(crackFilter).connect(crackGain).connect(audioOutput());
      crack.start(at);
      crack.stop(at + 0.5);
      pending.add(crack);
      crack.onended = () => pending.delete(crack);
    }

    // The roll: the air slowed and looped through a low filter that closes
    // as it passes, swelling and fading a few times as it rolls out over
    // the hills, so a near strike booms and a far one only mutters.
    const roll = ctx.createBufferSource();
    roll.buffer = noiseBuffer(ctx);
    roll.loop = true;
    roll.playbackRate.value = 0.55 + amount * 0.35;
    const rollFilter = ctx.createBiquadFilter();
    rollFilter.type = 'lowpass';
    rollFilter.Q.value = 0.7;
    rollFilter.frequency.setValueAtTime(320 + amount * 950, at);
    rollFilter.frequency.exponentialRampToValueAtTime(70, at + length);
    const rollGain = ctx.createGain();
    rollGain.gain.setValueAtTime(0.0001, at);
    rollGain.gain.exponentialRampToValueAtTime(
      0.62 * amount,
      at + 0.04 + (1 - amount) * 0.18
    );
    rollGain.gain.exponentialRampToValueAtTime(0.3 * amount, at + length * 0.3);
    rollGain.gain.exponentialRampToValueAtTime(0.42 * amount, at + length * 0.46);
    rollGain.gain.exponentialRampToValueAtTime(0.18 * amount, at + length * 0.68);
    rollGain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    roll.connect(rollFilter).connect(rollGain).connect(audioOutput());
    roll.start(at);
    roll.stop(at + length + 0.05);
    pending.add(roll);
    roll.onended = () => pending.delete(roll);
  }

  /// The lighthouse's foghorn: one long low note rolling out across the sea
  /// haze — a pair of low reeds a shade apart so the tone beats slowly,
  /// through a low filter, swelling in and fading away over a couple of
  /// seconds, like a horn heard from the cliff top.
  function foghorn() {
    if (!running) start();
    if (!running) return;
    const now = ctx.currentTime;
    const length = 2.8;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, now);
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.3, now + 0.5);
    gain.gain.setValueAtTime(0.3, now + 1.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    filter.connect(gain).connect(audioOutput());

    // The horn's low reeds a little apart, so the note beats as one horn
    // against another far off, and a softer second an octave up gives it the
    // growl of a real foghorn rather than a pure tone.
    for (const [frequency, level, type] of [
      [74, 0.55, 'sawtooth'],
      [74.6, 0.35, 'sawtooth'],
      [148.5, 0.16, 'triangle']
    ]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, now);
      const amp = ctx.createGain();
      amp.gain.value = level;
      osc.connect(amp).connect(filter);
      osc.start(now);
      osc.stop(now + length + 0.05);
      pending.add(osc);
      osc.onended = () => pending.delete(osc);
    }
  }

  /// Fades the course out and stops its loops; safe to call any number of
  /// times, and the scene calls it when it is torn down. A thunderclap
  /// still to arrive goes with the rest of the sound — the finish takes it
  /// with it, and the pause card holds it with the context it is due in.
  function stop() {
    if (!running) return;
    running = false;
    const at = ctx.currentTime;
    for (const node of pending) {
      try {
        // Stopped before it was due to sound, a thunderclap never plays.
        node.stop(at);
      } catch {
        // Already stopped: nothing to do.
      }
    }
    pending.clear();
    wind.gain.gain.setTargetAtTime(0, at, 0.08);
    motor.gain.gain.setTargetAtTime(0, at, 0.08);
    motor.whineGain.gain.setTargetAtTime(0, at, 0.08);
    for (const node of [wind.source, motor.hum, motor.whine, ...wind.oscillators]) {
      try {
        node.stop(at + 0.4);
      } catch {
        // Already stopped: nothing to do.
      }
    }
    wind = null;
    motor = null;
    ctx = null;
  }

  return { start, update, splash, thunder, foghorn, stop };
}
