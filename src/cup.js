// The championship: the same four racers across every course in turn. Each
// race pays points for the finishing places — four for the win, then three,
// two and one — and the points add up in a table kept on the device between
// races. Once every course has been raced the cup is over, and the top row of
// the table is its champion.
//
// The table and the series the start screen last picked live in the browser's
// small key-value store, guarded like the race records (src/records.js): no
// store just means the cup lives for this session and no further.

import { RACE_COURSE_COUNT } from './course/layout.js';

const STORAGE_KEY = 'golf-cart-race/championship-v1';

// Points for the finishing places: the winner takes the most, and every place
// in a four-cart race takes something home.
export const CUP_POINTS = [4, 3, 2, 1];

// How many races a cup is: every race course once, in the order of the
// course list — the practice ground is not one of them (see
// cupCourseIndex in src/course/layout.js).
export const CUP_RACES = RACE_COURSE_COUNT;

// The series the start screen starts: one race on the course picked, a
// championship over every course in turn, a time attack against the best
// line on the course picked, a free drive around the course with no clock, a
// drift trial scored by the style points its run banks, or the pitch — the
// football mini game played with the carts. The mode saved with the cup is
// the series the player last chose, so a cup left part-way is kept all the
// same.
export const SERIES_MODES = ['single', 'cup', 'time', 'free', 'drift', 'pitch'];

// How many laps a race runs: one, two or three, picked on the series
// screen. Remembered with the series, so the same choice carries into every
// series and between sessions.
export const LAP_OPTIONS = [1, 2, 3];

function cleanMode(mode) {
  return SERIES_MODES.includes(mode) ? mode : 'single';
}

function cleanLaps(laps) {
  return LAP_OPTIONS.includes(laps) ? laps : 1;
}

function emptyCup() {
  return { mode: 'single', laps: 1, race: 0, rows: [] };
}

/// One racer's line in the table, whatever the store happens to hold.
function cleanRow(row) {
  if (!row || typeof row !== 'object' || typeof row.id !== 'string' || row.id === '') return null;
  const count = (value) => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);
  return {
    id: row.id,
    name: typeof row.name === 'string' && row.name !== '' ? row.name : row.id,
    color: typeof row.color === 'string' ? row.color : '#8a94a3',
    points: count(row.points),
    races: count(row.races),
    wins: count(row.wins)
  };
}

/// The standings with the highest points first. Two racers on the same points
/// are split by the races they won, then by their names, so the table always
/// reads the same way round.
function sortRows(rows) {
  return rows.slice().sort((a, b) =>
    b.points - a.points || b.wins - a.wins || a.name.localeCompare(b.name)
  );
}

/// The saved cup, safe to call from any scene: the series last picked, how
/// many of its races are run, and the table they have paid into.
export function loadCup() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyCup();
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return emptyCup();
    const mode = cleanMode(data.mode);
    const laps = cleanLaps(data.laps);
    const race = Number.isInteger(data.race)
      ? Math.min(Math.max(data.race, 0), CUP_RACES)
      : 0;
    const rows = Array.isArray(data.rows) ? data.rows.map(cleanRow).filter(Boolean) : [];
    return { mode, laps, race, rows: sortRows(rows) };
  } catch {
    return emptyCup();
  }
}

function writeCup(cup) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cup));
  } catch {
    // No store: the cup lives in memory, which is better than a crash.
  }
}

/// The course the cup is up to: the next one in turn, or the first when the
/// cup is over and a new one would start there.
export function cupCourse(cup) {
  return cup.race < CUP_RACES ? cup.race : 0;
}

/// Picks the series the start screen starts: a single race, a championship,
/// or a time attack. Kept on the device at once, so the play button starts
/// the series the player last picked.
export function setCupMode(mode) {
  const cup = loadCup();
  cup.mode = cleanMode(mode);
  writeCup(cup);
  return cup;
}

/// The laps every race runs: one, two or three, kept with the series.
export function loadLaps() {
  return loadCup().laps;
}

/// Picks how many laps every race runs. Kept on the device at once, so the
/// track starts the same number of laps every series after it.
export function setCupLaps(laps) {
  const cup = loadCup();
  cup.laps = cleanLaps(laps);
  writeCup(cup);
  return cup;
}

/// Empties the cup for a fresh championship: no races run and no points yet,
/// kept on the device at once so leaving before the first race loses nothing.
export function resetCup() {
  const cup = { mode: 'cup', laps: cleanLaps(loadCup().laps), race: 0, rows: [] };
  writeCup(cup);
  return cup;
}

/// Which racer of the four an entry belongs to: the player themself, or the
/// rival's cart, whose name is the same from race to race.
export function racerId(entry) {
  return entry.isPlayer ? 'you' : entry.name;
}

/// Pays one finished race into the cup: every racer takes the points for the
/// place they finished in, their race is counted, and the table is saved on
/// the device. On the last course the champion is the top row of the table.
/// Returns the cup after the race, and the champion once there is one.
export function recordCupRace(cup, placements) {
  const next = {
    mode: 'cup',
    laps: cleanLaps(cup.laps),
    race: Math.min(CUP_RACES, cup.race + 1),
    rows: cup.rows.map((row) => ({ ...row }))
  };
  for (const entry of placements) {
    const id = racerId(entry);
    let row = next.rows.find((candidate) => candidate.id === id);
    if (!row) {
      row = { id, name: entry.name, color: entry.color, points: 0, races: 0, wins: 0 };
      next.rows.push(row);
    }
    // The name and colour are the ones raced in this time: the player who
    // changed cart is still the same racer, in their new cart's paint.
    row.name = entry.name;
    row.color = entry.color;
    const points = CUP_POINTS[entry.place - 1] ?? 0;
    row.points += points;
    row.races += 1;
    if (entry.place === 1) row.wins += 1;
  }
  next.rows = sortRows(next.rows);
  writeCup(next);
  return {
    cup: next,
    champion: next.race >= CUP_RACES ? next.rows[0] ?? null : null
  };
}

/// Points as they are said: "1 point", "4 points".
export function pointsLabel(points) {
  return `${points} ${points === 1 ? 'point' : 'points'}`;
}
