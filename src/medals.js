// The medals the player has won, kept on the device for the trophy cabinet
// to read: a gold cup for each championship won, and a small trophy for every
// podium finish. Both are kept per course — a gold cup on the course the
// championship was decided on, its last race, and a trophy on the course a
// race was finished on the podium of, third or better with rivals out there.
//
// Nothing is earned in the cabinet itself: the races hand the medals in, and
// the cabinet only reads them. Guarded the way src/records.js guards its own:
// no store simply means the medals last for this session only.

const STORAGE_KEY = 'golf-cart-race/medals-v1';

/// A course never raced or never won on: an empty shelf.
function emptyMedals() {
  return { cups: 0, trophies: 0 };
}

/// One course's medals, whatever the store happens to hold.
function cleanMedals(entry) {
  const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
  return { cups: count(entry.cups), trophies: count(entry.trophies) };
}

/// Every course's medals, keyed by the course they were won on.
function readAll() {
  const medals = {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return medals;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return medals;
    if (data.courses && typeof data.courses === 'object') {
      for (const key of Object.keys(data.courses)) {
        const entry = data.courses[key];
        if (entry && typeof entry === 'object') medals[key] = cleanMedals(entry);
      }
    }
  } catch {
    // No store, or a damaged one: no medals yet.
  }
  return medals;
}

function write(medals) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ courses: medals }));
  } catch {
    // No store: the medals last for this session only.
  }
}

/// One course's medals, safe to call from any scene. A course never raced or
/// never won on shows an empty shelf rather than another course's medals.
export function loadMedals(courseIndex = 0) {
  return readAll()[String(courseIndex)] ?? emptyMedals();
}

/// Every medal the player has won on the device, all courses together, for
/// the tallies the start screen and the cabinet read.
export function totalMedals() {
  const total = emptyMedals();
  for (const entry of Object.values(readAll())) {
    total.cups += entry.cups;
    total.trophies += entry.trophies;
  }
  return total;
}

/// Hands out the medals one finished race earned: a small trophy for a podium
/// finish — third or better in a race with rivals out there — and a gold cup
/// for the championship whose last race crowns the player champion. Returns
/// the course's medals after them. A race that earned neither leaves the
/// shelf as it was.
export function awardMedals(courseIndex, { podium = false, champion = false } = {}) {
  const medals = readAll();
  const key = String(courseIndex);
  const entry = medals[key] ?? emptyMedals();
  if (podium) entry.trophies += 1;
  if (champion) entry.cups += 1;
  if (podium || champion) {
    medals[key] = entry;
    write(medals);
  }
  return entry;
}

/// A medal tally as the start screen reads it: "2 cups · 5 medals", or that
/// there are none yet.
export function medalTally({ cups = 0, trophies = 0 } = {}) {
  if (cups === 0 && trophies === 0) return 'No medals yet';
  const parts = [];
  if (cups > 0) parts.push(`${cups} ${cups === 1 ? 'cup' : 'cups'}`);
  if (trophies > 0) parts.push(`${trophies} ${trophies === 1 ? 'medal' : 'medals'}`);
  return parts.join(' · ');
}
