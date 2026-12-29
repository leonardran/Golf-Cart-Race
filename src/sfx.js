// Synthesised sound effects. The project ships no audio files, so a whoosh is
// filtered noise and a pickup is a short blip, both built in Web Audio.
//
// The context is created lazily and only sounds while it is running: a browser
// will not start audio before the player has interacted with the page, so
// resumeAudio() is called on the first input.

import { ownsItem } from './shop.js';

let context = null;
let noise = null;
let master = null;
let muted = false;

function ensureContext() {
  if (context) return context;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  context = new Ctor();
  // Every sound the game plays — these effects, the course's ambience and the
  // tune — runs through this one master gain, so the sound switch turns them
  // all down to nothing and back up together (see src/sound.js).
  master = context.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(context.destination);
  return context;
}

/// Turns every sound off, or brings it all back exactly as it was: the loops
/// and the tune keep running through the master gain, so opening it again
/// picks them all up where they are.
export function setAudioMuted(value) {
  muted = Boolean(value);
  if (master) master.gain.value = muted ? 0 : 1;
}

/// The master gain every sound connects to instead of the context's own
/// output, created with the context on first use.
export function audioOutput() {
  const ctx = ensureContext();
  return ctx ? master : null;
}

/// Safe to call from any input handler; does nothing before the first gesture.
export function resumeAudio() {
  const ctx = ensureContext();
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

/// The context every synthesised sound shares, created on first use. It starts
/// suspended until the player's first gesture (see resumeAudio), so a caller
/// builds its nodes and waits for it to run.
export function audioContext() {
  return ensureContext();
}

function noiseBuffer(ctx) {
  if (noise) return noise;
  const length = Math.floor(ctx.sampleRate * 0.6);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  noise = buffer;
  return buffer;
}

/// A rush of air, for launching off a boost pad or starting a boost.
export function whoosh(gain = 0.22, rate = 1) {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const duration = 0.45 / rate;

  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.playbackRate.value = rate;

  // A bandpass swept upward is what reads as a whoosh rather than as hiss.
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(320 * rate, now);
  filter.frequency.exponentialRampToValueAtTime(2400 * rate, now + duration);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(gain, now + duration * 0.25);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  source.connect(filter).connect(amp).connect(master);
  source.start(now);
  source.stop(now + duration + 0.05);
}

/// A bright two-note blip, for picking a battery up.
export function pickupBlip() {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;

  for (const [frequency, offset] of [[660, 0], [990, 0.07]]) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(frequency, now + offset);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now + offset);
    amp.gain.exponentialRampToValueAtTime(0.12, now + offset + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.1);
    osc.connect(amp).connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + 0.12);
  }
}

/// A slot-machine jingle for a luck block being struck: a quick climb of
/// notes with a bright shimmer on top.
export function luckJingle() {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;

  // A short arpeggio up while the camera is still on the block.
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((frequency, i) => {
    const at = now + i * 0.07;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(frequency, at);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.14, at + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
    osc.connect(amp).connect(master);
    osc.start(at);
    osc.stop(at + 0.36);
  });

  // A little bell shimmer at the end, so the pop feels lucky rather than
  // merely loud.
  for (const frequency of [2093, 2637]) {
    const at = now + 0.38;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, at);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.07, at + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    osc.connect(amp).connect(master);
    osc.start(at);
    osc.stop(at + 0.55);
  }
}

/// A golden golf ball found: a bright ringing chime — three bell notes up
/// and a shimmer over them, like the ball catching the light. Kept light so
/// it reads as a find rather than a fanfare.
export function ballChime() {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;

  const notes = [1318.5, 1661.2, 1975.5];
  notes.forEach((frequency, i) => {
    const at = now + i * 0.055;
    for (const [type, level] of [['sine', 0.11], ['triangle', 0.05]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, at);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.exponentialRampToValueAtTime(level, at + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.45);
      osc.connect(amp).connect(master);
      osc.start(at);
      osc.stop(at + 0.5);
    }
  });

  for (const frequency of [2637, 3520]) {
    const at = now + 0.14;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, at);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.05, at + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    osc.connect(amp).connect(master);
    osc.start(at);
    osc.stop(at + 0.45);
  }
}

/// The cart's horn: a cheerful two-tone beep, the second note a major third
/// up from the first — or, once the clubhouse's fanfare horn is bought, a
/// bright three-note call rising up the chord, or once its ahooga horn is, the
/// old klaxon's three-note fall. The dearest tone bought is the one it
/// blows, and every one is kept quiet — a toy for the player to drive with,
/// not a sound that takes over the race.
export function horn() {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;

  // A soft filter takes the edge off the square wave, so it reads as a
  // friendly toy horn rather than a klaxon.
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2200;
  const out = ctx.createGain();
  out.gain.value = 1;
  filter.connect(out).connect(master);

  // Each note is its frequency, when it starts and how long it holds. The
  // tones the shop sells blow over the plain beep: the fanfare rises up the
  // chord, the ahooga is the old klaxon's fall down the scale, and the
  // dearest tone bought is the one the horn blows (see src/shop.js for the
  // horns that unlock them).
  const notes = ownsItem('horn-ahooga')
    ? [[587.33, 0, 0.2], [440, 0.22, 0.18], [349.23, 0.42, 0.34]]
    : ownsItem('horn-fanfare')
      ? [[523.25, 0, 0.17], [659.25, 0.15, 0.17], [783.99, 0.3, 0.26]]
      : [[440, 0, 0.17], [554.37, 0.16, 0.17]];
  for (const [frequency, offset, length] of notes) {
    const at = now + offset;
    for (const [type, ratio, level] of [['triangle', 1, 0.07], ['sawtooth', 1.005, 0.02]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency * ratio, at);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.exponentialRampToValueAtTime(level, at + 0.015);
      amp.gain.setValueAtTime(level, at + length - 0.05);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + length - 0.015);
      osc.connect(amp).connect(filter);
      osc.start(at);
      osc.stop(at + length);
    }
  }
}

/// One beat of the start lights: a soft tick as a lamp lights red, and two
/// notes rising for the green that lets the race go.
export function startTick(go = false) {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const notes = go ? [[520, 0], [780, 0.11]] : [[440, 0]];
  for (const [frequency, offset] of notes) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(frequency, now + offset);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now + offset);
    amp.gain.exponentialRampToValueAtTime(0.06, now + offset + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + offset + (go ? 0.1 : 0.06));
    osc.connect(amp).connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + (go ? 0.12 : 0.08));
  }
}

/// A goose's honk: two short nasal notes, the second a touch higher than the
/// first, a saw through a band-pass so it reads as a bird's call rather than a
/// beep. `pitch` is 0.85..1.15 of a goose's own voice, so a flock does not
/// honk as one.
export function honk(pitch = 1) {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  for (const [offset, rise] of [[0, 1], [0.17, 1.12]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(540 * pitch * rise, now + offset);
    osc.frequency.exponentialRampToValueAtTime(330 * pitch * rise, now + offset + 0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1250 * pitch * rise;
    filter.Q.value = 2.4;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now + offset);
    amp.gain.exponentialRampToValueAtTime(0.06, now + offset + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.15);
    osc.connect(filter).connect(amp).connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + 0.18);
  }
}

// The sounds a burst of fireworks is still making: its crack, its thump and
// the pops of its crackle, kept so a show that stops — the player leaving
// the victory screen — takes the last of it with them.
const bursts = new Set();

/// A firework bursting: a bright crack over a low thump, and a crackle of
/// little pops running away after it. `pitch` 0.85..1.2 is the burst's own
/// height, so no two of a show sound alike, and it is kept quiet — the
/// ceremony's own cheer is louder than it.
export function fireworkBurst(pitch = 1) {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;

  for (const voice of bursts) {
    if (voice.at < now - 0.8) bursts.delete(voice);
  }

  // The crack: a breath of noise through a highpass falling away behind
  // it, over in a moment.
  const crack = ctx.createBufferSource();
  crack.buffer = noiseBuffer(ctx);
  crack.playbackRate.value = 1.3 * pitch;
  const crackFilter = ctx.createBiquadFilter();
  crackFilter.type = 'highpass';
  crackFilter.frequency.setValueAtTime(1100 * pitch, now);
  crackFilter.frequency.exponentialRampToValueAtTime(340 * pitch, now + 0.16);
  const crackGain = ctx.createGain();
  crackGain.gain.setValueAtTime(0.0001, now);
  crackGain.gain.exponentialRampToValueAtTime(0.17, now + 0.008);
  crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  crack.connect(crackFilter).connect(crackGain).connect(master);
  crack.start(now);
  crack.stop(now + 0.24);
  bursts.add({ source: crack, gain: crackGain, at: now + 0.24 });

  // The thump underneath: a low sine falling away, so the crack has a body.
  const thump = ctx.createOscillator();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(120 * pitch, now);
  thump.frequency.exponentialRampToValueAtTime(52 * pitch, now + 0.24);
  const thumpGain = ctx.createGain();
  thumpGain.gain.setValueAtTime(0.0001, now);
  thumpGain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
  thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  thump.connect(thumpGain).connect(master);
  thump.start(now);
  thump.stop(now + 0.32);
  bursts.add({ source: thump, gain: thumpGain, at: now + 0.32 });

  // The crackle: a spray of tiny pops running out after the burst, each
  // one its own little hiss.
  for (let i = 0; i < 8; i++) {
    const at = now + 0.08 + Math.random() * 0.34;
    const pop = ctx.createBufferSource();
    pop.buffer = noiseBuffer(ctx);
    pop.playbackRate.value = 1.6 + Math.random() * 1.2;
    const popFilter = ctx.createBiquadFilter();
    popFilter.type = 'bandpass';
    popFilter.frequency.value = 1800 + Math.random() * 2200;
    popFilter.Q.value = 3;
    const popGain = ctx.createGain();
    popGain.gain.setValueAtTime(0.0001, at);
    popGain.gain.exponentialRampToValueAtTime(0.025 + Math.random() * 0.03, at + 0.004);
    popGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    pop.connect(popFilter).connect(popGain).connect(master);
    pop.start(at);
    pop.stop(at + 0.07);
    bursts.add({ source: pop, gain: popGain, at: at + 0.07 });
  }
}

/// A camera shutter: two quick clicks, the mirror flipping up and the shutter
/// closing behind it, each a short tick of noise through a sharp band-pass so
/// it reads as a camera rather than as a gate, and kept quiet under the race.
export function shutter() {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  for (const [offset, pitch, level] of [[0, 1, 0.14], [0.07, 0.72, 0.1]]) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    source.playbackRate.value = 2.4 * pitch;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200 * pitch;
    filter.Q.value = 2.8;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now + offset);
    amp.gain.exponentialRampToValueAtTime(level, now + offset + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.05);
    source.connect(filter).connect(amp).connect(master);
    source.start(now + offset);
    source.stop(now + offset + 0.06);
  }
}

/// Silences a show at once: the bursts still ringing and the pops still
/// to come are cut short, so the player leaving the victory screen takes
/// the last of the fireworks with them.
export function stopFireworkBursts() {
  if (bursts.size === 0) return;
  const now = context ? context.currentTime : 0;
  for (const voice of bursts) {
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(0, now, 0.01);
      voice.source.stop(now);
    } catch {
      // Already stopped: nothing to do.
    }
  }
  bursts.clear();
}

// A looping band-passed noise whose gain the game raises while the cart
// drifts. Created lazily on the first audible skid and faded, never started
// before the audio context is running.
let skid = null;

/// `level` 0 (silent) to 1 (full skid); `speedNorm` 0..1 lifts the whine.
export function setSkid(level, speedNorm = 0) {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  if (!skid) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    skid = { ctx, source, filter, gain };
  }
  const amount = Math.min(1, Math.max(0, level));
  const now = ctx.currentTime;
  skid.gain.gain.setTargetAtTime(amount * 0.09, now, 0.07);
  const lift = Math.min(1, Math.max(0, speedNorm));
  skid.filter.frequency.setTargetAtTime(750 + 650 * lift, now, 0.1);
}

/// Fades the skid out and stops its loop; safe to call any number of times.
export function stopSkid() {
  if (!skid) return;
  const { ctx, source, gain } = skid;
  skid = null;
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  try {
    source.stop(ctx.currentTime + 0.2);
  } catch {
    // Already stopped: nothing to do.
  }
}

/// A duck's quack: two short nasal quacks, each a sawtooth through a sharp
/// band-pass falling away behind it, so it reads as a duck rather than as a
/// goose. `pitch` 0.85..1.15 is the duck's own voice, so a pond of them does
/// not quack as one, and it is kept quiet under the race.
export function quack(pitch = 1) {
  const ctx = ensureContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  for (const [offset, rise] of [[0, 1], [0.15, 0.9]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(440 * pitch * rise, now + offset);
    osc.frequency.exponentialRampToValueAtTime(250 * pitch * rise, now + offset + 0.11);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1020 * pitch * rise;
    filter.Q.value = 3.2;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now + offset);
    amp.gain.exponentialRampToValueAtTime(0.05, now + offset + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.12);
    osc.connect(filter).connect(amp).connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + 0.14);
  }
}