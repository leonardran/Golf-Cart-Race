// The ghost of the fastest race on each course: the line the player's cart took
// on the run that set that course's best time, stored beside the records and
// replayed as a pale see-through cart to chase. Each course keeps its own
// ghost, since another course's line runs over ground this one does not have.
// Whether the ghost shows is the player's choice on the start screen, kept
// between sessions.
//
// The ghost is only ever drawn: it is not among the objects a cart collides
// with and it is not one of the rivals, so nothing bumps into it and it is in
// no results board.

const GHOST_KEY = 'golf-cart-race/ghost-v1';
const TOGGLE_KEY = 'golf-cart-race:ghost';
const STEP = 0.1; // seconds between the points kept on the line
const MAX_POINTS = 3600; // a run of six minutes, which is a long race here

const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/// Records the line of one race as it is driven. Call `sample` every frame
/// with the race clock and the cart's place once the race has started, and
/// `finish` once the last gate is passed: the points are spaced STEP apart
/// whatever the frame rate, and the last is the point the race ended on.
export class GhostRecorder {
  constructor() {
    this.times = [];
    this.xs = [];
    this.zs = [];
    this.headings = [];
    this.next = STEP;
    this.last = null;
    this.full = false;
  }

  sample(time, x, z, heading) {
    const point = { time, x, z, heading };
    if (!this.last) {
      // The line opens at the clock the race did, where the cart was set on
      // its place on the grid: it has not moved yet.
      this.last = { time: 0, x, z, heading };
      this.push(this.last);
    }
    const previous = this.last;
    while (!this.full && this.next <= time) {
      const span = time - previous.time;
      const t = span > 0.0001 ? (this.next - previous.time) / span : 1;
      this.push({
        time: this.next,
        x: previous.x + (x - previous.x) * t,
        z: previous.z + (z - previous.z) * t,
        heading: previous.heading + angleDelta(heading, previous.heading) * t
      });
      this.next += STEP;
    }
    this.last = point;
  }

  push(point) {
    if (this.times.length >= MAX_POINTS) {
      this.full = true;
      return;
    }
    this.times.push(point.time);
    this.xs.push(point.x);
    this.zs.push(point.z);
    this.headings.push(point.heading);
  }

  /// The line as it is stored, ending on the point the race finished at.
  finish(time, x, z, heading) {
    if (this.times.length > 0 && this.times[this.times.length - 1] > time) {
      this.times.pop();
      this.xs.pop();
      this.zs.pop();
      this.headings.pop();
    }
    const last = this.times.length - 1;
    if (last >= 0 && time - this.times[last] < STEP * 0.5) {
      // The last step landed on the finish itself: that point is the one.
      this.times[last] = time;
      this.xs[last] = x;
      this.zs[last] = z;
      this.headings[last] = heading;
    } else {
      this.push({ time, x, z, heading });
    }
    return { times: this.times, xs: this.xs, zs: this.zs, headings: this.headings };
  }
}

/// Where the ghost is on its line at `time`, into `out`: between the two
/// points the time falls between, and standing at the finish once past it.
export function ghostAt(line, time, out) {
  const count = line.times.length;
  if (count === 0) {
    out.x = 0;
    out.z = 0;
    out.heading = 0;
    return out;
  }
  const lastIndex = count - 1;
  if (time >= line.times[lastIndex]) {
    out.x = line.xs[lastIndex];
    out.z = line.zs[lastIndex];
    out.heading = line.headings[lastIndex];
    return out;
  }
  if (time <= line.times[0]) {
    out.x = line.xs[0];
    out.z = line.zs[0];
    out.heading = line.headings[0];
    return out;
  }

  let low = 0;
  let high = lastIndex;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (line.times[mid] <= time) low = mid;
    else high = mid;
  }
  const span = line.times[high] - line.times[low];
  const t = span > 0.0001 ? (time - line.times[low]) / span : 0;
  out.x = line.xs[low] + (line.xs[high] - line.xs[low]) * t;
  out.z = line.zs[low] + (line.zs[high] - line.zs[low]) * t;
  out.heading = line.headings[low] + angleDelta(line.headings[high], line.headings[low]) * t;
  return out;
}

function isList(list) {
  return Array.isArray(list)
    && list.length > 0
    && list.every((value) => typeof value === 'number' && Number.isFinite(value));
}

/// One ghost as it was stored, or null when the stored one is damaged.
function cleanGhost(data) {
  if (!data || typeof data !== 'object' || !data.line) return null;
  if (typeof data.time !== 'number' || !(data.time > 0)) return null;
  const { times, xs, zs, headings } = data.line;
  if (!isList(times) || !isList(xs) || !isList(zs) || !isList(headings)) return null;
  const count = times.length;
  if (count < 2 || xs.length !== count || zs.length !== count || headings.length !== count) {
    return null;
  }
  return {
    time: data.time,
    splits: isList(data.splits) ? data.splits : [],
    skinId: typeof data.skinId === 'string' ? data.skinId : null,
    monkeyId: typeof data.monkeyId === 'string' ? data.monkeyId : null,
    line: { times, xs, zs, headings }
  };
}

/// Every course's ghost, keyed by the course it was set on: the line of that
/// course is only ever drawn over the course it was driven on, since another
/// course's track is somewhere else entirely.
function readAll() {
  try {
    const raw = window.localStorage.getItem(GHOST_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || !data.ghosts || typeof data.ghosts !== 'object') {
      return {};
    }
    const ghosts = {};
    for (const key of Object.keys(data.ghosts)) {
      const ghost = cleanGhost(data.ghosts[key]);
      if (ghost) ghosts[key] = ghost;
    }
    return ghosts;
  } catch {
    // No store, or a damaged one: the race simply has no ghost to chase.
    return {};
  }
}

/// The ghost of one course — its fastest race on this device — or null when
/// that course has no run stored yet.
export function loadGhost(courseIndex = 0) {
  return readAll()[String(courseIndex)] ?? null;
}

/// Saves the line of a race as the ghost to chase on its course: the line
/// already stored stands while it is quicker still, so only the fastest run on
/// each course is kept. Returns whether this line was kept.
export function saveGhost(courseIndex, ghost) {
  try {
    const all = readAll();
    const key = String(courseIndex);
    if (all[key] && all[key].time <= ghost.time) return false;
    const round = (list, digits) => list.map((value) => Number(value.toFixed(digits)));
    all[key] = {
      time: ghost.time,
      splits: ghost.splits,
      skinId: ghost.skinId,
      monkeyId: ghost.monkeyId,
      line: {
        times: round(ghost.line.times, 2),
        xs: round(ghost.line.xs, 2),
        zs: round(ghost.line.zs, 2),
        headings: round(ghost.line.headings, 3)
      }
    };
    window.localStorage.setItem(GHOST_KEY, JSON.stringify({ ghosts: all }));
    return true;
  } catch {
    // No store or no room: the record still stands, just without its ghost.
    return false;
  }
}

/// Whether the ghost shows in a race: the player's choice on the start
/// screen, on until they turn it off.
export function loadGhostOn() {
  try {
    const saved = window.localStorage.getItem(TOGGLE_KEY);
    if (saved === 'off') return false;
    if (saved === 'on') return true;
  } catch {
    // No store: the ghost shows, which is the default.
  }
  return true;
}

export function saveGhostOn(on) {
  try {
    window.localStorage.setItem(TOGGLE_KEY, on ? 'on' : 'off');
  } catch {
    // The choice simply is not remembered next time.
  }
}
