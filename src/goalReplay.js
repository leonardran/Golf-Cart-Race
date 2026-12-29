// The goal replay on the pitch: the last few seconds of the play are kept in
// a ring of frames and run back from just outside the goal the ball went in
// at. A goal the player scores is shown again; Space or a tap on the screen
// cuts it short for the kickoff (see that in src/scenes/PitchScene.js).
//
// Each frame holds where the ball and both carts were, how fast and which way
// they were going, and how far the steering was over. Sampling a time between
// two frames blends them, so the replay runs smoothly whatever the frame rate
// the play was recorded at.

const WINDOW = 3.6; // s of the play kept to show again
const CAPACITY = 720; // frames the ring holds — the window at 200 a second
const STRIDE = 17; // values in a frame

const F_TIME = 0;
const F_BX = 1;
const F_BY = 2;
const F_BZ = 3;
const F_BVX = 4;
const F_BVY = 5;
const F_BVZ = 6;
const F_PX = 7;
const F_PZ = 8;
const F_PH = 9;
const F_PS = 10;
const F_PST = 11;
const F_RX = 12;
const F_RZ = 13;
const F_RH = 14;
const F_RS = 15;
const F_RST = 16;

/// An angle partway from one heading to another, the short way round.
const turn = (from, to, t) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;

export class GoalReplay {
  constructor() {
    this.frames = new Float32Array(CAPACITY * STRIDE);
    this.start = 0; // the slot of the oldest frame kept
    this.size = 0; // how many frames are kept
    this.clock = 0; // s of play recorded so far
    this.time = 0; // s into the replay played back so far
    this.duration = 0; // s of play the replay runs over
    // Where the recording is sampled for the frame being drawn, reused every
    // frame so the replay never allocates while it plays.
    this.sample = {
      bx: 0,
      by: 0,
      bz: 0,
      bvx: 0,
      bvy: 0,
      bvz: 0,
      px: 0,
      pz: 0,
      ph: 0,
      ps: 0,
      pst: 0,
      rx: 0,
      rz: 0,
      rh: 0,
      rs: 0,
      rst: 0
    };
  }

  /// Empties the ring: a kickoff starts a fresh recording.
  clear() {
    this.start = 0;
    this.size = 0;
    this.clock = 0;
    this.time = 0;
    this.duration = 0;
  }

  /// Writes this frame of the play into the ring and drops whatever has
  /// fallen out of the window behind it.
  record(dt, ball, player, rival) {
    this.clock += dt;
    if (this.size === CAPACITY) {
      this.start = (this.start + 1) % CAPACITY;
    } else {
      this.size++;
    }
    const f = this.frames;
    const at = ((this.start + this.size - 1) % CAPACITY) * STRIDE;
    f[at + F_TIME] = this.clock;
    f[at + F_BX] = ball.x;
    f[at + F_BY] = ball.y;
    f[at + F_BZ] = ball.z;
    f[at + F_BVX] = ball.vx;
    f[at + F_BVY] = ball.vy;
    f[at + F_BVZ] = ball.vz;
    f[at + F_PX] = player.x;
    f[at + F_PZ] = player.z;
    f[at + F_PH] = player.heading;
    f[at + F_PS] = player.speed;
    f[at + F_PST] = player.steer;
    f[at + F_RX] = rival.x;
    f[at + F_RZ] = rival.z;
    f[at + F_RH] = rival.heading;
    f[at + F_RS] = rival.speed;
    f[at + F_RST] = rival.steer;
    const oldest = this.clock - WINDOW;
    while (this.size > 2 && f[this.start * STRIDE] < oldest) {
      this.start = (this.start + 1) % CAPACITY;
      this.size--;
    }
  }

  /// Arms the replay over the frames kept: `time` runs from zero to
  /// `duration` as it plays back, ending on the goal.
  begin() {
    this.time = 0;
    this.duration = this.size > 1 ? this.timeAt(this.size - 1) - this.timeAt(0) : 0;
  }

  timeAt(i) {
    return this.frames[((this.start + i) % CAPACITY) * STRIDE + F_TIME];
  }

  /// Samples the recording at a time into it, blending the two frames either
  /// side of it, into `this.sample`.
  seek(time) {
    const out = this.sample;
    if (this.size === 0) return out;
    if (this.size === 1) return this.read(this.start, out);
    const at = this.timeAt(0) + time;
    let lo = 0;
    let hi = this.size - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.timeAt(mid) <= at) lo = mid;
      else hi = mid - 1;
    }
    const aSlot = (this.start + lo) % CAPACITY;
    const bSlot = (this.start + Math.min(lo + 1, this.size - 1)) % CAPACITY;
    const f = this.frames;
    const a = aSlot * STRIDE;
    const b = bSlot * STRIDE;
    const ta = f[a + F_TIME];
    const span = f[b + F_TIME] - ta;
    const t = span > 1e-6 ? Math.min(1, Math.max(0, (at - ta) / span)) : 0;
    out.bx = f[a + F_BX] + (f[b + F_BX] - f[a + F_BX]) * t;
    out.by = f[a + F_BY] + (f[b + F_BY] - f[a + F_BY]) * t;
    out.bz = f[a + F_BZ] + (f[b + F_BZ] - f[a + F_BZ]) * t;
    out.bvx = f[a + F_BVX] + (f[b + F_BVX] - f[a + F_BVX]) * t;
    out.bvy = f[a + F_BVY] + (f[b + F_BVY] - f[a + F_BVY]) * t;
    out.bvz = f[a + F_BVZ] + (f[b + F_BVZ] - f[a + F_BVZ]) * t;
    out.px = f[a + F_PX] + (f[b + F_PX] - f[a + F_PX]) * t;
    out.pz = f[a + F_PZ] + (f[b + F_PZ] - f[a + F_PZ]) * t;
    out.ph = turn(f[a + F_PH], f[b + F_PH], t);
    out.ps = f[a + F_PS] + (f[b + F_PS] - f[a + F_PS]) * t;
    out.pst = f[a + F_PST] + (f[b + F_PST] - f[a + F_PST]) * t;
    out.rx = f[a + F_RX] + (f[b + F_RX] - f[a + F_RX]) * t;
    out.rz = f[a + F_RZ] + (f[b + F_RZ] - f[a + F_RZ]) * t;
    out.rh = turn(f[a + F_RH], f[b + F_RH], t);
    out.rs = f[a + F_RS] + (f[b + F_RS] - f[a + F_RS]) * t;
    out.rst = f[a + F_RST] + (f[b + F_RST] - f[a + F_RST]) * t;
    return out;
  }

  /// Reads one frame whole into the sample, for the last frame of a replay
  /// with none after it to blend towards.
  read(slot, out) {
    const f = this.frames;
    const at = slot * STRIDE;
    out.bx = f[at + F_BX];
    out.by = f[at + F_BY];
    out.bz = f[at + F_BZ];
    out.bvx = f[at + F_BVX];
    out.bvy = f[at + F_BVY];
    out.bvz = f[at + F_BVZ];
    out.px = f[at + F_PX];
    out.pz = f[at + F_PZ];
    out.ph = f[at + F_PH];
    out.ps = f[at + F_PS];
    out.pst = f[at + F_PST];
    out.rx = f[at + F_RX];
    out.rz = f[at + F_RZ];
    out.rh = f[at + F_RH];
    out.rs = f[at + F_RS];
    out.rst = f[at + F_RST];
    return out;
  }
}
