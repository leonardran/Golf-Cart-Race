// Race records, kept on the device: one record for every course — the best
// time run on that course with the checkpoint splits of that run, and a short
// list of the races recently run on it. A race is only a record when it beats
// the best of the course it was run on, and the start screen reads the
// records of the course the race will run on. Beside the race records each
// course keeps its best drift trial score, which only a better trial beats.
//
// For the records ledger the record also keeps the cart and driver the best
// time was set in, the fastest lap of that run, the splits of the most recent
// race on the course and whether that race set a new best — an older record
// kept before the ledger reads none of them.
//
// The browser gives every page a small key-value store that survives reloads,
// which is exactly the lifetime a record needs. It can be missing (private
// browsing) or full, so every access is guarded: a failure just means the
// records live in memory until the next race.

const STORAGE_KEY = 'golf-cart-race/records-v1';
const MAX_HISTORY = 5; // recent races kept for each course

/// A list of times, or null when the store holds anything else.
function timeList(data) {
  return Array.isArray(data) && data.every((v) => typeof v === 'number') ? data : null;
}

/// A clean record for one course, whatever the store happens to hold.
function cleanRecord(data) {
  const bestTime = typeof data.bestTime === 'number' && data.bestTime > 0 ? data.bestTime : null;
  return {
    bestTime,
    bestSplits: timeList(data.bestSplits),
    history: Array.isArray(data.history)
      ? data.history.filter((entry) => entry && typeof entry.time === 'number').slice(0, MAX_HISTORY)
      : [],
    // Every race finished on the course, for the trophy cabinet's tally: the
    // store before the cabinet kept no count, so an older record reads none.
    races: typeof data.races === 'number' && data.races > 0 ? Math.floor(data.races) : 0,
    // The cart and driver the best time was set in, for the ledger, or null
    // on a record kept before the ledger read them.
    bestSkinId: bestTime !== null && typeof data.bestSkinId === 'string' ? data.bestSkinId : null,
    bestMonkeyId: bestTime !== null && typeof data.bestMonkeyId === 'string' ? data.bestMonkeyId : null,
    // The fastest lap of the best run, which a one-lap race has none of.
    bestFastestLap: bestTime !== null && typeof data.bestFastestLap === 'number' && data.bestFastestLap > 0
      ? data.bestFastestLap
      : null,
    // The splits of the most recent race on the course, for the ledger's
    // gate chart, and whether that race set a new best time.
    lastSplits: timeList(data.lastSplits),
    newBest: bestTime !== null && Boolean(data.newBest),
    // The best drift trial score run on the course, beside its race records,
    // or null on a course no drift trial has scored on yet.
    bestTrial: typeof data.bestTrial === 'number' && data.bestTrial > 0
      ? Math.floor(data.bestTrial)
      : null
  };
}

/// A course never finished: no best time, no splits and no recent races.
function emptyRecord() {
  return {
    bestTime: null,
    bestSplits: null,
    history: [],
    races: 0,
    bestSkinId: null,
    bestMonkeyId: null,
    bestFastestLap: null,
    lastSplits: null,
    newBest: false,
    bestTrial: null
  };
}

/// Every course's record, keyed by the course it was run on. A store written
/// before the courses kept records of their own held one record for the only
/// course there was when records were first kept, so that one is read as
/// Rolling Hills'.
function readAll() {
  const records = {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return records;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return records;
    if (data.courses && typeof data.courses === 'object') {
      for (const key of Object.keys(data.courses)) {
        const entry = data.courses[key];
        if (entry && typeof entry === 'object') records[key] = cleanRecord(entry);
      }
      return records;
    }
    if (typeof data.bestTime === 'number' || Array.isArray(data.history)) {
      records['0'] = cleanRecord(data);
    }
  } catch {
    // No store, or a damaged one: no records yet.
  }
  return records;
}

function write(records) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ courses: records }));
  } catch {
    // No store: the records stay in memory, which is better than a crash.
  }
}

/// One course's records, safe to call from any scene: its best time, the
/// splits of that run, and its recent races. A course never finished on
/// this device has empty records rather than another course's.
export function loadRecords(courseIndex = 0) {
  const records = readAll();
  return records[String(courseIndex)] ?? emptyRecord();
}

/// Records a finished race on the course it was run on and returns what the
/// victory board needs to celebrate it: whether the time beat that course's
/// own best, and the bests after. The other courses' records stay as they
/// were. `run` says the cart and driver the race was driven in and the
/// fastest lap of its laps, for the ledger to read beside the best time.
export function recordRace(courseIndex, time, splits, run = {}) {
  const all = readAll();
  const key = String(courseIndex);
  const records = all[key] ?? emptyRecord();
  const isRecord = records.bestTime === null || time < records.bestTime;
  if (isRecord) {
    records.bestTime = time;
    records.bestSplits = splits.slice();
    records.bestSkinId = typeof run.skinId === 'string' ? run.skinId : null;
    records.bestMonkeyId = typeof run.monkeyId === 'string' ? run.monkeyId : null;
    records.bestFastestLap = typeof run.fastestLap === 'number' && run.fastestLap > 0
      ? run.fastestLap
      : null;
  }
  // The latest race on the course, splits and all, and whether it set the
  // new best the ledger flashes a line beside.
  records.lastSplits = splits.slice();
  records.newBest = isRecord;
  records.history.unshift({ time, date: Date.now() });
  records.history = records.history.slice(0, MAX_HISTORY);
  records.races += 1;
  all[key] = records;
  write(all);
  return {
    isRecord,
    time,
    splits,
    bestTime: records.bestTime,
    bestSplits: records.bestSplits,
    history: records.history,
    races: records.races
  };
}

/// Records a finished drift trial's score on the course it was run on and
/// returns what its victory board needs: the course's best trial score, the
/// score it had to beat and whether this run beat it. The first trial score on
/// a course is its best, a score of nothing is no best at all, and the
/// course's race records stay as they were.
export function recordTrialScore(courseIndex, score) {
  const all = readAll();
  const key = String(courseIndex);
  const records = all[key] ?? emptyRecord();
  const scored = Math.max(0, Math.floor(score));
  const previous = records.bestTrial;
  const isBest = scored > 0 && (previous === null || scored > previous);
  if (isBest) records.bestTrial = scored;
  all[key] = records;
  write(all);
  return { isBest, previous, best: records.bestTrial };
}

/// Seconds as m:ss.hh — the shape a race clock is read in.
export function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(2).padStart(5, '0')}`;
}
