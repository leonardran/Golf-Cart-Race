// The replay: the last few seconds of a race, kept as it is driven so the
// victory board can play the finish back from the low trackside camera —
// with the player's cart, the rivals and the ghost line. The recorder is
// handed every frame of the race, and it keeps the frames of the last
// REPLAY_SECONDS of it, dropping the oldest as the race runs on, so only
// the end of the race is ever kept. Nothing is written to the device: the
// replay lasts as long as the victory board that offers it.
//
// The line is only ever played back: it drives nothing, bumps into
// nothing and is in no results board. Every cart is set where the
// recording has it, between the two frames the race clock falls between.

import { ghostAt } from './ghost.js';

// How many seconds of the race are kept to play back.
export const REPLAY_SECONDS = 6;

const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/// Keeps the last few seconds of one race: every frame's race clock, the
/// player's cart, each rival's cart and the ghost line as it was driven.
export class ReplayRecorder {
  /// `rivals` is how many rival carts are on the grid, and `ghost` whether
  /// the race has a ghost line to keep — both fixed for the whole race.
  constructor({ rivals = 0, ghost = false } = {}) {
    this.rivals = rivals;
    this.ghost = ghost;
    this.times = [];
    this.xs = [];
    this.zs = [];
    this.headings = [];
    this.speeds = [];
    this.rivalXs = [];
    this.rivalZs = [];
    this.rivalHeadings = [];
    this.rivalSpeeds = [];
    this.rivalLeans = [];
    this.rivalTips = [];
    for (let i = 0; i < rivals; i++) {
      this.rivalXs.push([]);
      this.rivalZs.push([]);
      this.rivalHeadings.push([]);
      this.rivalSpeeds.push([]);
      this.rivalLeans.push([]);
      this.rivalTips.push([]);
    }
    this.ghostXs = ghost ? [] : null;
    this.ghostZs = ghost ? [] : null;
    this.ghostHeadings = ghost ? [] : null;
    this.ghostPos = { x: 0, z: 0, heading: 0 };
  }

  /// One frame of the race: the race clock `time`, the player's cart `player`
  /// (its x, z, heading and speed), the rivals' live carts `racers` and the
  /// ghost's line `ghostLine` (or null without one). Every frame older than
  /// the last REPLAY_SECONDS is dropped from the front of the line, so only
  /// the end of the race stays.
  sample(time, player, racers, ghostLine) {
    this.times.push(time);
    this.xs.push(player.x);
    this.zs.push(player.z);
    this.headings.push(player.heading);
    this.speeds.push(player.speed);
    for (let i = 0; i < this.rivals; i++) {
      const racer = racers ? racers[i] : null;
      this.rivalXs[i].push(racer ? racer.x : 0);
      this.rivalZs[i].push(racer ? racer.z : 0);
      this.rivalHeadings[i].push(racer ? racer.heading : 0);
      this.rivalSpeeds[i].push(racer ? racer.speed : 0);
      this.rivalLeans[i].push(racer ? racer.lean : 0);
      this.rivalTips[i].push(racer ? racer.tip : 0);
    }
    if (this.ghost) {
      if (ghostLine) {
        ghostAt(ghostLine, time, this.ghostPos);
        this.ghostXs.push(this.ghostPos.x);
        this.ghostZs.push(this.ghostPos.z);
        this.ghostHeadings.push(this.ghostPos.heading);
      } else {
        this.ghostXs.push(0);
        this.ghostZs.push(0);
        this.ghostHeadings.push(0);
      }
    }

    // Drop the frames older than the window: the line is the race's own last
    // few seconds, and no more.
    const cut = time - REPLAY_SECONDS;
    let drop = 0;
    while (drop < this.times.length - 2 && this.times[drop] < cut) drop++;
    if (drop === 0) return;
    this.times.splice(0, drop);
    this.xs.splice(0, drop);
    this.zs.splice(0, drop);
    this.headings.splice(0, drop);
    this.speeds.splice(0, drop);
    for (let i = 0; i < this.rivals; i++) {
      this.rivalXs[i].splice(0, drop);
      this.rivalZs[i].splice(0, drop);
      this.rivalHeadings[i].splice(0, drop);
      this.rivalSpeeds[i].splice(0, drop);
      this.rivalLeans[i].splice(0, drop);
      this.rivalTips[i].splice(0, drop);
    }
    if (this.ghost) {
      this.ghostXs.splice(0, drop);
      this.ghostZs.splice(0, drop);
      this.ghostHeadings.splice(0, drop);
    }
  }

  /// The line as it is kept for the victory board's replay: `course` is the
  /// course it was run on, `splits` the checkpoints the race passed, `rivals`
  /// the skins of the rival carts to drive them and `ghost` the cart and
  /// driver of the ghost line (or null without one). Returns null when the
  /// race kept too little to play back.
  finish({ course, splits = [], rivals = [], ghost = null }) {
    if (this.times.length < 2) return null;
    const last = this.times.length - 1;
    return {
      course,
      from: this.times[0],
      to: this.times[last],
      times: this.times,
      xs: this.xs,
      zs: this.zs,
      headings: this.headings,
      speeds: this.speeds,
      rivalXs: this.rivalXs,
      rivalZs: this.rivalZs,
      rivalHeadings: this.rivalHeadings,
      rivalSpeeds: this.rivalSpeeds,
      rivalLeans: this.rivalLeans,
      rivalTips: this.rivalTips,
      rivalSkins: rivals,
      ghost: this.ghost ? {
        xs: this.ghostXs,
        zs: this.ghostZs,
        headings: this.ghostHeadings
      } : null,
      ghostSkin: this.ghost ? ghost : null,
      splits
    };
  }
}

/// Where the replay is at the race clock `time`, into `out`: the player's
/// cart, every rival's cart and the ghost line, between the two frames the
/// clock falls between. The time is held to the replay's own span, so
/// nothing is ever read outside the line that was kept.
export function replayAt(replay, time, out) {
  const times = replay.times;
  const count = times.length;
  const last = count - 1;
  const t = Math.min(times[last], Math.max(times[0], time));
  out.time = t;

  let low = 0;
  let high = last;
  if (t >= times[last]) {
    low = last;
    high = last;
  } else if (t > times[0]) {
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (times[mid] <= t) low = mid;
      else high = mid;
    }
  }
  const span = times[high] - times[low];
  const k = span > 0.0001 ? Math.min(1, Math.max(0, (t - times[low]) / span)) : 0;

  out.x = replay.xs[low] + (replay.xs[high] - replay.xs[low]) * k;
  out.z = replay.zs[low] + (replay.zs[high] - replay.zs[low]) * k;
  out.heading = replay.headings[low] + angleDelta(replay.headings[high], replay.headings[low]) * k;
  out.speed = replay.speeds[low] + (replay.speeds[high] - replay.speeds[low]) * k;

  for (let i = 0; i < out.rivals.length; i++) {
    const rival = out.rivals[i];
    const xs = replay.rivalXs[i];
    const zs = replay.rivalZs[i];
    const headings = replay.rivalHeadings[i];
    const speeds = replay.rivalSpeeds[i];
    const leans = replay.rivalLeans[i];
    const tips = replay.rivalTips[i];
    rival.x = xs[low] + (xs[high] - xs[low]) * k;
    rival.z = zs[low] + (zs[high] - zs[low]) * k;
    rival.heading = headings[low] + angleDelta(headings[high], headings[low]) * k;
    rival.speed = speeds[low] + (speeds[high] - speeds[low]) * k;
    rival.lean = leans[low] + (leans[high] - leans[low]) * k;
    rival.tip = tips[low] + (tips[high] - tips[low]) * k;
  }

  if (out.ghost && replay.ghost) {
    const gx = replay.ghost.xs;
    const gz = replay.ghost.zs;
    const gh = replay.ghost.headings;
    out.ghost.x = gx[low] + (gx[high] - gx[low]) * k;
    out.ghost.z = gz[low] + (gz[high] - gz[low]) * k;
    out.ghost.heading = gh[low] + angleDelta(gh[high], gh[low]) * k;
  }
  return out;
}

/// Where along the timeline the checkpoints the race passed fall, as shares
/// of its length from 0 to 1: every split within the recorded window, the
/// finish itself on its far end. Nothing outside the window is a mark.
export function replayMarks(replay) {
  const span = replay.to - replay.from;
  if (!(span > 0)) return [];
  const marks = [];
  replay.splits.forEach((split, gate) => {
    if (typeof split !== 'number') return;
    if (split < replay.from || split > replay.to) return;
    marks.push({ gate: gate + 1, time: split, at: (split - replay.from) / span });
  });
  return marks;
}

/// How many checkpoints the race had passed by the race clock `time`: the
/// splits it had banked, which is what the gates' glow reads on the replays.
export function replayPassed(replay, time) {
  let passed = 0;
  for (const split of replay.splits) {
    if (typeof split === 'number' && split <= time) passed++;
  }
  return passed;
}
