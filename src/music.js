// The game's own music: the club's two recorded racing songs, Tee Time Sprint
// and Full Throttle Fairway, played from the game's own files through the same
// Web Audio chain as the rest of the sound — one after the other in a loop,
// lifted a little with the boost and quietened with the pause card and the
// rest — and Sunday on the Fairway, the clubhouse's own song, played over the
// lobby and the garage where the cart is picked and tuned. Beside them on the
// radio sit the three bright, bouncy club tunes synthesised in Web Audio from
// the one context src/sfx.js keeps: the arcade loop the race has always
// played, and two more in its own style. Each synthesised tune is a bass line,
// off-beat chords, a lead hook and a light drum kit run through a step
// sequencer: each sixteenth of the loop is scheduled a little ahead of the
// audio clock, so the tune keeps time even when a frame runs long, and holds
// its place when the race is paused and the context is suspended.
//
// There is one player for the whole game — the lobby, the garage, every race,
// the pitch, the results board and the replay all ask for it and get the same
// one — and each screen tells it where the music is playing: the lobby plays
// Sunday on the Fairway, and the course and the boards play the racing tune,
// so the music plays on everywhere and changes over with a fade as the player
// moves from the clubhouse out to the course. A tune switch on the start
// screen steps from one racing tune on the radio to the next, and the one
// picked is kept on the device between sessions: it plays every race, lifting
// with the boost and quietening on the pause card as the music always has.
// The mute switch silences the whole of it (see src/sound.js). The context
// starts suspended, so nothing sounds before the player's first gesture has
// started it: start() is called again and again until it can build the tune,
// and does nothing once it has.

import { audioContext, audioOutput } from './sfx.js';

const LOOKAHEAD = 0.2; // seconds ahead of the audio clock steps are scheduled
const MUSIC_LEVEL = 0.3; // the whole tune's gain, under the wind and the motor
const TRACK_LEVEL = 0.35; // the recorded tune's gain at rest, in the same place
const TRACK_LIFT = 0.25; // the share it lifts by while the cart is boosting
const QUIET_CUTOFF = 2100; // the tone filter at rest: soft, in the background
const BRIGHT_CUTOFF = 5200; // and wider open while the cart is boosting
const BAR_STEPS = 16; // sixteenth notes in a bar of four beats

// The arcade loop: eight bars in C major, I–V–vi–IV twice, with the last bar
// turning back to the first. The bass bounces root, octave and passing fifth,
// and the hook climbs the chord of the bar and drops back to its root.
const ARCADE = {
  id: 'arcade',
  name: 'Arcade loop',
  tempo: 132,
  bars: [
    { root: 48, chord: [60, 64, 67] }, // C
    { root: 43, chord: [59, 62, 67] }, // G
    { root: 45, chord: [57, 60, 64] }, // Am
    { root: 41, chord: [57, 60, 65] }, // F
    { root: 48, chord: [60, 64, 67] }, // C
    { root: 43, chord: [59, 62, 67] }, // G
    { root: 41, chord: [57, 60, 65] }, // F
    { root: 43, chord: [59, 62, 67] } // G
  ],
  bass: [0, 0, 12, 0, 7, 0, 12, 7],
  melody: [
    [72, 76, 79, 76, 72, 76, 79, 84], // C
    [74, 79, 83, 79, 74, 79, 83, 79], // G
    [72, 76, 81, 76, 72, 76, 81, 84], // Am
    [72, 77, 81, 77, 72, 77, 81, null], // F
    [72, 76, 79, 76, 72, 76, 79, 84], // C
    [74, 79, 83, 79, 74, 79, 83, 79], // G
    [77, 81, 84, 81, 77, 81, 84, 81], // F
    [74, 79, 83, 79, 79, 74, 71, null] // G
  ],
  groove: 'bounce'
};

// Sunset strut: a slower strut in D major, I–V–vi–IV twice, turning G and A
// the second time. The bass skips up the octave on every other eighth, and the
// hook turns the chord tones over in a tune of its own.
const SUNSET = {
  id: 'sunset',
  name: 'Sunset strut',
  tempo: 122,
  bars: [
    { root: 50, chord: [62, 66, 69] }, // D
    { root: 45, chord: [61, 64, 69] }, // A
    { root: 47, chord: [59, 62, 66] }, // Bm
    { root: 43, chord: [59, 62, 67] }, // G
    { root: 50, chord: [62, 66, 69] }, // D
    { root: 45, chord: [61, 64, 69] }, // A
    { root: 43, chord: [59, 62, 67] }, // G
    { root: 45, chord: [61, 64, 69] } // A
  ],
  bass: [0, 12, 0, 12, 0, 7, 12, 7],
  melody: [
    [66, 69, 74, 78, 74, 69, 66, 69], // D
    [73, 69, 64, 69, 73, 76, 73, 69], // A
    [71, 74, 78, 74, 71, 78, 74, 71], // Bm
    [67, 71, 74, 71, 67, 71, 74, null], // G
    [66, 69, 74, 78, 74, 69, 66, 69], // D
    [73, 69, 64, 69, 73, 76, 73, 69], // A
    [67, 71, 74, 71, 67, 74, 71, 67], // G
    [69, 73, 76, 73, 69, 64, 61, null] // A
  ],
  groove: 'roll'
};

// Clubhouse boogie: the quickest of the three, a boogie in C major — I–IV–V–IV,
// I–IV–V–I — with the left hand walking root, third, fifth, sixth and back
// up the octave on every eighth, and the right hand jumping the chord an
// octave at a time, its pedal on every beat.
const BOOGIE = {
  id: 'boogie',
  name: 'Clubhouse boogie',
  tempo: 140,
  bars: [
    { root: 48, chord: [60, 64, 67] }, // C
    { root: 41, chord: [57, 60, 65] }, // F
    { root: 43, chord: [59, 62, 67] }, // G
    { root: 41, chord: [57, 60, 65] }, // F
    { root: 48, chord: [60, 64, 67] }, // C
    { root: 41, chord: [57, 60, 65] }, // F
    { root: 43, chord: [59, 62, 67] }, // G
    { root: 48, chord: [60, 64, 67] } // C
  ],
  bass: [0, 4, 7, 9, 12, 9, 7, 4],
  melody: [
    [72, 72, 76, 79, 84, 79, 76, 72], // C
    [65, 65, 69, 72, 77, 72, 69, 65], // F
    [67, 67, 71, 74, 79, 74, 71, 67], // G
    [65, 65, 69, 72, 77, 72, 69, 65], // F
    [72, 72, 76, 79, 84, 79, 76, 72], // C
    [65, 65, 69, 72, 77, 72, 69, 65], // F
    [67, 67, 71, 74, 79, 74, 71, 67], // G
    [72, 72, 76, 79, 84, 79, 76, 72] // C
  ],
  groove: 'stomp'
};

// Tee Time Sprint and Full Throttle Fairway: the club's own songs, two recorded
// tracks kept with the game's own files. They play one after the other in a
// loop — Tee Time Sprint, then Full Throttle Fairway, then round to the first
// again — through the music's output chain as the synthesised tunes do, and
// the pair is what the radio starts on.
const CLUB_TRACKS = [
  { title: 'Tee Time Sprint', file: 'assets/music/tee-time-sprint.mp3' },
  { title: 'Full Throttle Fairway', file: 'assets/music/full-throttle-fairway.mp3' }
];

const TEE_TIME = {
  id: 'tee-time',
  name: 'Club soundtrack',
  tracks: CLUB_TRACKS
};

// Sunday on the Fairway: the clubhouse's own song, played over the lobby and
// the garage where the cart is picked and tuned, rather than out on the course
// with the club's racing songs.
const SUNDAY = {
  id: 'sunday',
  name: 'Sunday on the Fairway',
  tracks: [{ title: 'Sunday on the Fairway', file: 'assets/music/sunday-on-the-fairway.mp3' }]
};

const TUNES = [TEE_TIME, ARCADE, SUNSET, BOOGIE];

// The tunes the radio held before the club's own songs joined it, in the order
// the places saved back then pointed at, so a tune picked then still finds
// itself.
const EARLIER_TUNES = ['arcade', 'sunset', 'boogie'];

const STORAGE_KEY = 'golf-cart-race:tune';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const frequency = (midi) => 440 * 2 ** ((midi - 69) / 12);

/// The place in the tunes of the one played last, or Tee Time Sprint on a
/// first visit, as it is kept on the device.
export function loadTuneIndex() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved !== null && saved !== '') {
      // A place saved before Tee Time Sprint took the first seat names one of
      // the synthesised tunes by the number it stood at back then; a place
      // saved since names its tune outright.
      const earlier = EARLIER_TUNES[Number(saved)];
      const id = earlier ?? saved;
      const found = TUNES.findIndex((entry) => entry.id === id);
      if (found >= 0) return found;
    }
  } catch {
    // No store: Tee Time Sprint plays, which is better than no tune at all.
  }
  return 0;
}

export function saveTuneIndex(index) {
  try {
    const tune = TUNES[clamp(index | 0, 0, TUNES.length - 1)];
    window.localStorage.setItem(STORAGE_KEY, tune.id);
  } catch {
    // The choice simply is not remembered next time.
  }
}

/// The tune at a place in the list, by its name: "Club soundtrack", "Arcade
/// loop", "Sunset strut" or "Clubhouse boogie".
export function tuneName(index = loadTuneIndex()) {
  return TUNES[clamp(index | 0, 0, TUNES.length - 1)].name;
}

export const TUNE_COUNT = TUNES.length;

// The one player the whole game shares: every scene asks for the music and
// gets this, so the tune carries on from the lobby into a race and out to the
// results board without stopping or starting again.
let shared = null;

export function createMusic() {
  if (!shared) shared = makeMusic();
  return shared;
}

function makeMusic() {
  let ctx = null;
  let tone = null;
  let out = null;
  let noise = null;
  let running = false;
  let step = 0;
  let nextTime = 0;
  let energy = 0;
  // The tune picked on the start screen, read when the music starts, and the
  // length of its sixteenth note and of its loop.
  let tune = ARCADE;
  let stepTime = 0;
  let totalSteps = 0;
  // Where the music is playing — 'lobby' over the clubhouse screens, 'race'
  // everywhere on the course and the boards — and the tune that place plays,
  // kept so a change of place changes the tune with a fade.
  let place = 'race';
  let current = null;
  // The club's recorded songs: whether the songs are what is playing rather
  // than a synthesised tune, the songs once they have decoded, the song the
  // next source starts, when the last one queued ends on the audio clock, and
  // the sources still to stop with the music.
  let recorded = false;
  let playlist = [];
  let sources = [];
  let nextSong = 0;
  let songEnd = 0;
  let queued = false;

  /// A second of white noise for the snare and the hats.
  function noiseBuffer(context) {
    const length = Math.floor(context.sampleRate);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /// Builds the synthesised chain for one tune: everything the voices play
  /// into passes one filter and one compressor — the filter shuts the tune
  /// down to a soft background at rest and opens while the cart boosts, and
  /// the compressor keeps the drums and the stabs from stacking into a clip.
  function buildSynth(entry) {
    tune = entry;
    stepTime = 60 / tune.tempo / 4;
    totalSteps = tune.bars.length * BAR_STEPS;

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

  /// Builds the chain for the club's recorded songs and fetches them from the
  /// game's own files: each song plays through the gain, under the same
  /// compressor and out to the rest of the sound. A song that will not load is
  /// left out so the other can still play, and if neither can, the arcade loop
  /// takes the music's place rather than leaving silence.
  function buildTrack(entry) {
    recorded = true;
    tune = entry;
    out = ctx.createGain();
    out.gain.value = TRACK_LEVEL;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;

    out.connect(comp).connect(audioOutput());

    const context = ctx;
    Promise.allSettled(entry.tracks.map((track) => fetch(track.file)
      .then((response) => {
        if (!response.ok) throw new Error(`music ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data))
    )).then((results) => {
      if (!running || ctx !== context) return;
      playlist = results.filter((result) => result.status === 'fulfilled').map((result) => result.value);
      if (playlist.length === 0) {
        // Nothing would play: the arcade loop takes the music's place.
        recorded = false;
        noise = noiseBuffer(ctx);
        buildSynth(ARCADE);
      }
    });
  }

  /// Keeps the club's songs running one after another: the first starts a
  /// moment from now, and each next one is queued for the moment the one
  /// playing ends — on the audio clock, so the songs run on without a gap —
  /// round to the first again after the last.
  function queueSongs(now) {
    if (!ctx || playlist.length === 0) return;
    if (!queued) {
      queued = true;
      nextSong = 0;
      songEnd = now + 0.05;
    }
    // A frame that fell well behind the clock (a hidden tab, say) picks the
    // songs up from here instead of stacking every one it missed at once.
    if (songEnd < now - 0.1) songEnd = now + 0.05;
    while (songEnd < now + 0.25) {
      const buffer = playlist[nextSong];
      const song = ctx.createBufferSource();
      song.buffer = buffer;
      song.connect(out);
      song.start(songEnd);
      sources.push(song);
      song.onended = () => {
        const at = sources.indexOf(song);
        if (at >= 0) sources.splice(at, 1);
      };
      songEnd += buffer.duration;
      nextSong = (nextSong + 1) % playlist.length;
    }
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
    amp.gain.exponentialRampToValueAtTime(level, at + (options.attack ?? stepTime * 0.07));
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
    amp.gain.exponentialRampToValueAtTime(level, at + stepTime * 0.035);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);

    source.connect(filter).connect(amp).connect(tone);
    source.start(at, Math.random() * 0.3);
    source.stop(at + length + 0.02);
  }

  /// The drums on one sixteenth: a kick, a snare and a soft hat, set in the
  /// groove of the tune — a bounce, a rollicking roll or a stomp on every beat.
  function playDrums(s, at) {
    const kick = () => note('sine', 150, at, stepTime * 1.4, 0.14, {
      to: 46,
      attack: stepTime * 0.035
    });
    const snare = (level) => hiss(at, stepTime, level, 'bandpass', 1700, 0.8);
    const hat = (level) => hiss(at, stepTime * 0.3, level, 'highpass', 6800, 0.7);

    if (tune.groove === 'stomp') {
      // Every beat gets the kick, the second and fourth a snare, and the hat
      // on the off-beat eighths between them.
      if (s % 4 === 0) kick();
      if (s === 4 || s === 12) snare(0.05);
      if (s % 4 === 2) hat(0.024);
      return;
    }

    if (tune.groove === 'roll') {
      // The kick bounces in before and on the beat, the snare lands on the
      // second and the fourth, and the hat ticks on the eighths.
      if (s === 0 || s === 6 || s === 8) kick();
      if (s === 4 || s === 12) snare(0.045);
      if (s % 4 === 0) hat(0.02);
      else if (s % 4 === 2) hat(0.012);
      return;
    }

    // The arcade bounce: a kick on the first and third beats with a bounce
    // between, a snare on the second and fourth, and a soft hat on every eighth.
    if (s === 0 || s === 8 || s === 10) kick();
    if (s === 4 || s === 12) snare(0.05);
    if (s % 2 === 0) hat(s % 4 === 2 ? 0.022 : 0.013);
  }

  /// Plays one sixteenth of the loop at `at`: whatever the drums, the bass,
  /// the hook and the chords of the tune have on that step.
  function playStep(index, at) {
    const barIndex = Math.floor(index / BAR_STEPS);
    const s = index % BAR_STEPS;
    const bar = tune.bars[barIndex];

    playDrums(s, at);

    // Lead: the hook on the eighth notes, a triangle with a quiet square on
    // top so it has a chiptune bite without getting shrill.
    if (s % 2 === 0) {
      const hz = tune.melody[barIndex][s / 2];
      if (hz !== null) {
        const length = stepTime * 1.7;
        note('triangle', frequency(hz), at, length, 0.05);
        note('square', frequency(hz), at, length * 0.7, 0.012);
      }
    }

    // Bass: the bounce on every eighth, a saw through a low filter so it
    // carries on a phone's own speaker as well as it does on headphones.
    if (s % 2 === 0) {
      note('sawtooth', frequency(bar.root + tune.bass[s / 2]), at, stepTime * 1.9, 0.075, {
        cutoff: 640,
        attack: stepTime * 0.053
      });
    }

    // Chords: the skank on the off-beat eighths — each chord tone on a
    // triangle with a slightly detuned saw beside it, so the stab reads as a
    // chord rather than a beep.
    if (s === 2 || s === 6 || s === 10 || s === 14) {
      for (const midi of bar.chord) {
        const hz = frequency(midi);
        note('triangle', hz, at, stepTime * 1.15, 0.02, { cutoff: 1700 });
        note('sawtooth', hz, at, stepTime * 0.9, 0.01, { detune: 7, cutoff: 1500 });
      }
    }
  }

  /// The tune a place plays: Sunday on the Fairway over the lobby and the
  /// garage, and the racing tune picked on the radio out on the course.
  function pickTune(where) {
    return where === 'lobby' ? SUNDAY : TUNES[loadTuneIndex()];
  }

  function start(where = 'race') {
    if (running) return;
    const context = audioContext();
    if (!context || context.state !== 'running') return;
    ctx = context;
    running = true;
    place = where;
    step = 0;
    nextTime = ctx.currentTime + 0.08;
    energy = 0;
    recorded = false;
    playlist = [];
    sources = [];
    nextSong = 0;
    songEnd = 0;
    queued = false;
    current = pickTune(place);
    if (current.tracks) {
      buildTrack(current);
    } else {
      noise = noiseBuffer(ctx);
      buildSynth(current);
    }
  }

  /// Schedules the loop a little ahead of the audio clock and opens the
  /// filter while the cart is boosting — or, on the recorded songs, keeps
  /// them coming one after another and lifts their gain a little:
  /// `excitement` is 0..1. `where` is the place the music is for: 'lobby'
  /// over the clubhouse screens, 'race' everywhere else.
  function update(dt, excitement = 0, where = 'race') {
    if (!running) start(where);
    if (!running) return;
    place = where;
    const want = pickTune(place);
    if (want !== current) {
      // The player has moved between the clubhouse and the course, or picked
      // another racing tune: the old tune fades out and the new one starts
      // from its beginning.
      stop();
      start(place);
      if (!running) return;
    }
    const now = ctx.currentTime;
    energy += (clamp(excitement, 0, 1) - energy) * (1 - Math.exp(-dt * 3));
    if (recorded) {
      if (out) out.gain.setTargetAtTime(TRACK_LEVEL * (1 + energy * TRACK_LIFT), now, 0.2);
      queueSongs(now);
      return;
    }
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
      nextTime += stepTime;
      step = (step + 1) % totalSteps;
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
    for (const song of sources) {
      try {
        song.stop(at + 0.35);
      } catch {
        // Already over, or stopped before it started.
      }
    }
    tone = null;
    out = null;
    noise = null;
    sources = [];
    playlist = [];
    queued = false;
    current = null;
    ctx = null;
  }

  return { start, update, stop };
}
