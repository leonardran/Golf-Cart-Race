// Race records, kept on the device: one record for every course — the best
// time run on that course with the checkpoint splits of that run, and a short
// list of the races recently run on it. A race is only a record when it beats
// the best of the course it was run on, and the start screen reads the
// records of the course the race will run on.
//
// The browser gives every page a small key-value store that survives reloads,
// which is exactly the lifetime a record needs. It can be missing (private
// browsing) or full, so every access is guarded: a failure just means the
// records live in memory until the next race.

const STORAGE_KEY = 'golf-cart-race/records-v1';
const MAX_HISTORY = 5; // recent races kept for each course

/// A clean record for one course, whatever the store happens to hold.
function cleanRecord(data) {
  return {
    bestTime: typeof data.bestTime === 'number' && data.bestTime > 0 ? data.bestTime : null,
    bestSplits:
      Array.isArray(data.bestSplits) && data.bestSplits.every((v) => typeof v === 'number')
        ? data.bestSplits
        : null,
    history: Array.isArray(data.history)
      ? data.history.filter((entry) => entry && typeof entry.time === 'number').slice(0, MAX_HISTORY)
      : [],
    // Every race finished on the course, for the trophy cabinet's tally: the
    // store before the cabinet kept no count, so an older record reads none.
    races: typeof data.races === 'number' && data.races > 0 ? Math.floor(data.races) : 0
  };
}

/// A course never finished: no best time, no splits and no recent races.
function emptyRecord() {
  return { bestTime: null, bestSplits: null, history: [], races: 0 };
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
/// were.
export function recordRace(courseIndex, time, splits) {
  const all = readAll();
  const key = String(courseIndex);
  const records = all[key] ?? emptyRecord();
  const isRecord = records.bestTime === null || time < records.bestTime;
  if (isRecord) {
    records.bestTime = time;
    records.bestSplits = splits.slice();
  }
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

/// Seconds as m:ss.hh — the shape a race clock is read in.
export function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(2).padStart(5, '0')}`;
}
