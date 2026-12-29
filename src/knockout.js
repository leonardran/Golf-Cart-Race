// The club knockout on the pitch: three rounds in a row, each against a
// rival quicker and sharper than the one before. Winning a match moves the
// run up to the next round; winning the last one lifts the Club Shield — a
// gold shield plaque for the trophy cabinet — and starts a fresh run at the
// first round. A loss ends the run at the first round too, keeping every
// shield already won.
//
// The round the run stands at and the number of shields lifted are kept on
// the device, guarded the way src/records.js guards its own: no store simply
// means the run and the shields last for this session only.

const STORAGE_KEY = 'golf-cart-race/knockout-v1';

// The rounds of the knockout, in the order they are played. Every rival is
// quicker and sharper than the one before it: a higher top speed, a stronger
// push off the line, a tighter turn with a readier nose, a finer aim at the
// ball and less easing off into a turn. Each still tops out under the
// player's own cart, so the player has the run of the pitch to score with.
export const KNOCKOUT_ROUNDS = [
  {
    name: 'Quarter-final',
    mark: 'QF', // the round's short badge in the scorebook
    rival: 'Cherry Racer',
    skin: 'cherry',
    speed: 8.6, // m/s the rival tops out at
    accel: 6.9, // m/s² its throttle pushes it off at
    turn: 1.44, // rad/s its wheels turn it at the most
    steer: 9.5, // 1/s its nose answers the wheel at
    aim: 1.6, // how hard it swings towards the mark behind the ball
    ease: 0.42 // share of its throttle it keeps while its nose is off the mark
  },
  {
    name: 'Semi-final',
    mark: 'SF',
    rival: 'Royal Purple',
    skin: 'royal',
    speed: 9.1,
    accel: 7.3,
    turn: 1.52,
    steer: 10.2,
    aim: 1.72,
    ease: 0.45
  },
  {
    name: 'The Final',
    mark: 'F',
    rival: 'Club Gold',
    skin: 'gold',
    speed: 9.8,
    accel: 7.9,
    turn: 1.62,
    steer: 10.8,
    aim: 1.78,
    ease: 0.46
  }
];

export const KNOCKOUT_ROUND_COUNT = KNOCKOUT_ROUNDS.length;

/// The knockout run before its first match: the first round, no shields.
function emptyRun() {
  return { round: 0, shields: 0 };
}

/// One run as the store holds it, whatever the store happens to hold.
function cleanRun(entry) {
  if (!entry || typeof entry !== 'object') return emptyRun();
  const round = Number.isInteger(entry.round)
    ? Math.min(Math.max(entry.round, 0), KNOCKOUT_ROUND_COUNT - 1)
    : 0;
  const shields = Number.isFinite(entry.shields) && entry.shields > 0
    ? Math.floor(entry.shields)
    : 0;
  return { round, shields };
}

/// The knockout run kept on the device: the round it stands at and how many
/// shields it has lifted.
export function loadKnockout() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyRun();
    return cleanRun(JSON.parse(raw));
  } catch {
    return emptyRun();
  }
}

function write(run) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(run));
  } catch {
    // No store: the run and the shields last for this session only.
  }
}

/// A finished match in the club knockout. A win moves the run on to the next
/// round; winning the last round lifts the Club Shield — a shield is added to
/// the tally and a fresh run starts at the first round. A loss ends the run
/// at the first round and keeps the shields already won. Returns the run as
/// it now stands — its round, its shields, whether this match lifted one,
/// and whether the match was won.
export function recordKnockoutMatch(won) {
  const before = loadKnockout();
  const run = { round: before.round, shields: before.shields };
  let shield = false;
  if (won) {
    if (run.round >= KNOCKOUT_ROUND_COUNT - 1) {
      run.shields += 1;
      run.round = 0;
      shield = true;
    } else {
      run.round += 1;
    }
  } else {
    run.round = 0;
  }
  write(run);
  return { round: run.round, shields: run.shields, shield, won: Boolean(won) };
}

/// The round of the knockout a run stands at.
export function knockoutRound(run = loadKnockout()) {
  return KNOCKOUT_ROUNDS[cleanRun(run).round];
}
