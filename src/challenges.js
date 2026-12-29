// The challenge board: three challenges the noticeboard by the clubhouse
// offers at a time, kept on the device between sessions. Each asks for
// something done out on the course — drift bonuses banked in one race, ramp
// jumps landed, a race finished without hitting a tree, checkpoints passed
// without going into a pond — or out on the pitch, where a knockout match
// asks for a win, a clean sheet, three goals in one match or the Club Shield
// lifted — and pays its reward in style points straight into the wallet the
// moment it is done.
//
// A race reads the board as it is driven: every race challenge still to do
// has its progress kept from the green light to the finish line, and the
// moment a goal is met its reward is banked and the challenge is done. A
// free drive is no race — no clock, no gates counting and no finish line — so
// it reads none of them. A knockout match on the pitch reads the pitch ones
// the same way: each goal is reported as it goes in and the final whistle
// settles the match's challenges. The board shows a challenge just done
// green with a tick, dimmed, until a fresh one takes its place as the board
// is put away, so a done one is seen before it is replaced and the board is
// never short of three.
//
// Guarded the way src/records.js guards its own: no store simply means the
// board lasts for this session only.

import { bankStylePoints } from './shop.js';

const STORAGE_KEY = 'golf-cart-race/challenges-v1';
export const BOARD_SIZE = 3;

// What the board's challenges ask for: the goal in the player's words, the
// number it takes, the style points it pays when it is done and the badge
// that stands for it. A challenge marked `pitch` is done out on the football
// pitch in the club knockout rather than on the course, and wears its own
// football badge.
const CATALOG = [
  {
    kind: 'drift',
    goal: 'Bank 3 drift bonuses in one race',
    target: 3,
    reward: 1500,
    badge: 'flame'
  },
  {
    kind: 'ramps',
    goal: 'Land 2 ramp jumps in a race',
    target: 2,
    reward: 1200,
    badge: 'chevrons-up'
  },
  {
    kind: 'clean',
    goal: 'Finish a race without hitting a tree',
    target: 1,
    reward: 2000,
    badge: 'tree-pine'
  },
  {
    kind: 'ponds',
    goal: 'Pass 8 checkpoints without going into a pond',
    target: 8,
    reward: 1800,
    badge: 'droplets'
  },
  {
    kind: 'wheelies',
    goal: 'Bank 2 wheelie bonuses in one race',
    target: 2,
    reward: 1600,
    badge: 'arrow-big-up'
  },
  {
    kind: 'gates',
    goal: 'Pass 10 checkpoints in a race',
    target: 10,
    reward: 1000,
    badge: 'flag'
  },
  {
    kind: 'pitchWin',
    goal: 'Win a knockout match',
    target: 1,
    reward: 2000,
    badge: 'volleyball',
    pitch: true
  },
  {
    kind: 'pitchClean',
    goal: 'Win a match without conceding a goal',
    target: 1,
    reward: 3000,
    badge: 'shield-check',
    pitch: true
  },
  {
    kind: 'pitchGoals',
    goal: 'Score three goals in one match',
    target: 3,
    reward: 2500,
    badge: 'goal',
    pitch: true
  },
  {
    kind: 'pitchShield',
    goal: 'Lift the Club Shield',
    target: 1,
    reward: 4000,
    badge: 'shield',
    pitch: true
  }
];

// The badges every challenge on the shelves wears, for the board to
// register them as symbols once at startup.
export const CHALLENGE_BADGES = CATALOG.map((challenge) => challenge.badge);

// The board of a session with no store at all: it lives in memory, so a
// browser that refuses storage still has three challenges to do.
let memory = null;

/// The challenge a kind stands for, or undefined for a kind not on the
/// shelves.
export function challengeByKind(kind) {
  return CATALOG.find((challenge) => challenge.kind === kind);
}

/// One challenge cleaned to what the board reads: the kind it is, how far
/// it has got, whether it is done and whether the race broke it. A kind not
/// on the shelves is dropped.
function clean(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const challenge = challengeByKind(entry.kind);
  if (!challenge) return null;
  const done = Boolean(entry.done);
  const progress = typeof entry.progress === 'number' && Number.isFinite(entry.progress)
    ? Math.min(challenge.target, Math.max(0, Math.floor(entry.progress)))
    : 0;
  return {
    kind: challenge.kind,
    progress: done ? challenge.target : progress,
    done,
    failed: !done && Boolean(entry.failed)
  };
}

/// A fresh challenge for a slot: a kind not already on the board, picked at
/// random from the shelves, with nothing of it done yet.
function freshSlot(slots) {
  const taken = new Set(slots.map((slot) => slot.kind));
  const open = CATALOG.filter((challenge) => !taken.has(challenge.kind));
  const pool = open.length > 0 ? open : CATALOG;
  const challenge = pool[Math.floor(Math.random() * pool.length)];
  return { kind: challenge.kind, progress: 0, done: false, failed: false };
}

function readSaved() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return null;
    return data.map(clean).filter(Boolean);
  } catch {
    // No store, or a damaged one: the board falls back to the session's.
    return null;
  }
}

function saveBoard(board) {
  memory = board.slots.slice();
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(board.slots));
  } catch {
    // No store: the board simply lasts for this session only.
  }
}

/// The board as it stands on the device: three challenges, each the kind it
/// is, how far it has got and whether it is done. A board never kept, or
/// one short of three distinct challenges, is filled out with fresh ones,
/// so the board always offers three.
export function loadBoard() {
  const saved = readSaved() ?? (memory ? memory.map(clean).filter(Boolean) : []);
  const slots = [];
  const kinds = new Set();
  for (const slot of saved) {
    if (kinds.has(slot.kind)) continue;
    kinds.add(slot.kind);
    slots.push(slot);
    if (slots.length >= BOARD_SIZE) break;
  }
  const filled = slots.length < BOARD_SIZE;
  while (slots.length < BOARD_SIZE) slots.push(freshSlot(slots));
  const board = { slots };
  if (filled) saveBoard(board);
  return board;
}

/// Starts a race on the board: every race challenge still to do has its
/// progress cleared and its broken run forgiven, so a fresh race is a fresh
/// chance at each of them. A pitch challenge is left as it stands — a race
/// reads none of them, and a knockout match starts its own. A free drive is
/// no race, so it calls nothing here.
export function startChallengeRace() {
  const board = loadBoard();
  let changed = false;
  for (const slot of board.slots) {
    if (slot.done) continue;
    const challenge = challengeByKind(slot.kind);
    if (!challenge || challenge.pitch) continue;
    if (slot.progress === 0 && !slot.failed) continue;
    slot.progress = 0;
    slot.failed = false;
    changed = true;
  }
  if (changed) saveBoard(board);
  return board;
}

/// Starts a knockout match on the board: every pitch challenge still to do
/// has its progress cleared and its clean sheet given back, so a fresh match
/// is a fresh chance at each of them — as a race start does for the race
/// ones. The race challenges are left untouched.
export function startChallengeMatch() {
  const board = loadBoard();
  let changed = false;
  for (const slot of board.slots) {
    if (slot.done) continue;
    const challenge = challengeByKind(slot.kind);
    if (!challenge || !challenge.pitch) continue;
    if (slot.progress === 0 && !slot.failed) continue;
    slot.progress = 0;
    slot.failed = false;
    changed = true;
  }
  if (changed) saveBoard(board);
  return board;
}

/// One thing done out on the course, read by every challenge still to do:
/// `driftBonus` a drift bonus banked, `rampLanding` a ramp jump landed,
/// `wheelieBonus` a wheelie bonus banked, `gatePassed` a checkpoint
/// passed, `pondEntered` the cart driven into a pond, `treeHit` the cart
/// crashed into a tree, and `raceFinished` the finish line crossed.
/// Returns the style points paid out by the challenges it finished.
export function challengeEvent(event) {
  const board = loadBoard();
  let changed = false;
  let paid = 0;
  for (const slot of board.slots) {
    if (slot.done) continue;
    const challenge = challengeByKind(slot.kind);
    if (!challenge || challenge.pitch) continue;

    if (event === 'pondEntered' && slot.kind === 'ponds') {
      // Driven into a pond: the checkpoints behind the cart no longer
      // count, so the pond's goal waits for another race.
      if (!slot.failed || slot.progress !== 0) {
        slot.failed = true;
        slot.progress = 0;
        changed = true;
      }
      continue;
    }
    if (event === 'treeHit' && slot.kind === 'clean') {
      // Into a tree: this race is the clean one no more.
      if (!slot.failed) {
        slot.failed = true;
        slot.progress = 0;
        changed = true;
      }
      continue;
    }
    if (event === 'raceFinished' && slot.kind === 'clean') {
      // Across the line without a tree hit: the clean race is done.
      if (slot.failed) continue;
      if (!slot.done) {
        slot.progress = challenge.target;
        slot.done = true;
        paid += challenge.reward;
        changed = true;
      }
      continue;
    }

    let step = 0;
    if (event === 'driftBonus' && slot.kind === 'drift') step = 1;
    else if (event === 'rampLanding' && slot.kind === 'ramps') step = 1;
    else if (event === 'wheelieBonus' && slot.kind === 'wheelies') step = 1;
    else if (event === 'gatePassed' && (slot.kind === 'gates' || slot.kind === 'ponds')) step = 1;
    if (step === 0) continue;
    if (slot.kind === 'ponds' && slot.failed) continue;
    slot.progress = Math.min(challenge.target, slot.progress + step);
    changed = true;
    if (slot.progress >= challenge.target) {
      slot.done = true;
      paid += challenge.reward;
    }
  }
  if (paid > 0) bankStylePoints(paid);
  if (changed) saveBoard(board);
  return paid;
}

/// A goal on the pitch, reported the moment it goes in. The player's goal
/// fills the hat-trick challenge a goal at a time and pays out the moment
/// the third goes in; a goal conceded breaks this match's clean sheet, so
/// the clean-sheet challenge waits for another match. Returns the style
/// points paid out by the goals it finished.
export function challengePitchGoal(byPlayer = true) {
  const board = loadBoard();
  let changed = false;
  let paid = 0;
  for (const slot of board.slots) {
    if (slot.done) continue;
    if (slot.kind === 'pitchGoals' && byPlayer) {
      const challenge = challengeByKind(slot.kind);
      if (!challenge) continue;
      slot.progress = Math.min(challenge.target, slot.progress + 1);
      changed = true;
      if (slot.progress >= challenge.target) {
        slot.done = true;
        paid += challenge.reward;
      }
    } else if (slot.kind === 'pitchClean' && !byPlayer) {
      // Conceded: this match can no longer be won without one.
      if (!slot.failed) {
        slot.failed = true;
        slot.progress = 0;
        changed = true;
      }
    }
  }
  if (paid > 0) bankStylePoints(paid);
  if (changed) saveBoard(board);
  return paid;
}

/// The final whistle of a knockout match, reported with what it ended:
/// `won` whether the player took the match, `goalsAgainst` what the rival
/// scored and `shield` whether the match lifted the Club Shield. A win
/// finishes the win challenge, a win with no goal conceded finishes the
/// clean-sheet challenge, and a lifted shield finishes its own; a hat-trick
/// not reached in this match goes back to nothing for the next one. Returns
/// the style points paid out by the challenges it finished.
export function challengePitchFinished(match = {}) {
  const won = Boolean(match.won);
  const conceded = Number.isFinite(match.goalsAgainst) ? Math.max(0, Math.round(match.goalsAgainst)) : 0;
  const shield = Boolean(match.shield);
  const board = loadBoard();
  let changed = false;
  let paid = 0;
  for (const slot of board.slots) {
    if (slot.kind === 'pitchGoals' && !slot.done) {
      // The match is over and the three were not scored in it: the next
      // match starts the count from nothing again.
      if (slot.progress !== 0 || slot.failed) {
        slot.progress = 0;
        slot.failed = false;
        changed = true;
      }
      continue;
    }
    if (slot.done) continue;
    const challenge = challengeByKind(slot.kind);
    if (!challenge || !challenge.pitch) continue;
    let done = false;
    if (slot.kind === 'pitchWin') done = won;
    else if (slot.kind === 'pitchClean') done = won && conceded === 0 && !slot.failed;
    else if (slot.kind === 'pitchShield') done = shield;
    if (!done) continue;
    slot.progress = challenge.target;
    slot.done = true;
    paid += challenge.reward;
    changed = true;
  }
  if (paid > 0) bankStylePoints(paid);
  if (changed) saveBoard(board);
  return paid;
}

/// Puts the finished challenges away: every challenge that is done is
/// replaced by a fresh one, so the next time the board is opened it offers
/// three still to do. Called as the board is put away — the one just done
/// was seen green with its tick before it went.
export function retireChallenges() {
  const board = loadBoard();
  let changed = false;
  for (let i = 0; i < board.slots.length; i++) {
    if (!board.slots[i].done) continue;
    board.slots[i] = freshSlot(board.slots);
    changed = true;
  }
  if (changed) saveBoard(board);
  return board;
}
