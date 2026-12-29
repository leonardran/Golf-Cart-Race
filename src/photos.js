// The photo finishes kept on this device: the closest finishes the player
// has been in, a snapshot of the two racers and their margin on the course
// it was run on. The closest PHOTO_LIMIT finishes are kept — one further
// off than the rest is dropped — and the gallery is remembered between
// sessions.
//
// A finish only counts as a photo finish when a rival crossed the line
// within half a second of the player (see src/scenes/PlayScene.js), so a
// race settled by a clear margin adds nothing. The store is guarded the way
// src/records.js guards its own: no store simply means the gallery lasts
// for this session only.

const STORAGE_KEY = 'golf-cart-race/photos-v1';
export const PHOTO_LIMIT = 6;

/// One finish cleaned to what the shelf and the snapshot read: the two
/// racers (their colour, name, time and whether one is the player), their
/// margin and the course it was run on. Anything malformed is dropped.
function clean(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const margin = typeof entry.margin === 'number' && Number.isFinite(entry.margin)
    ? Math.abs(entry.margin)
    : null;
  if (margin === null) return null;
  const course = Number.isInteger(entry.course) && entry.course >= 0 ? entry.course : null;
  if (course === null) return null;
  if (!Array.isArray(entry.racers) || entry.racers.length !== 2) return null;
  const racers = [];
  for (const racer of entry.racers) {
    if (!racer || typeof racer !== 'object') return null;
    if (typeof racer.time !== 'number' || !Number.isFinite(racer.time)) return null;
    racers.push({
      name: typeof racer.name === 'string' && racer.name ? racer.name : 'Racer',
      color: typeof racer.color === 'string' ? racer.color : '#8a94a3',
      time: racer.time,
      isPlayer: Boolean(racer.isPlayer)
    });
  }
  return {
    margin,
    course,
    date: typeof entry.date === 'number' && Number.isFinite(entry.date) ? entry.date : 0,
    racers
  };
}

/// The photo finishes kept on this device, newest first: the closest
/// finishes the races have been in, each with its two racers, its margin
/// and the course it was run on.
export function loadPhotos() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data
      .map((entry) => clean(entry))
      .filter(Boolean)
      .sort((a, b) => b.date - a.date);
  } catch {
    // No store, or a damaged one: no finishes kept yet.
    return [];
  }
}

/// Records a photo finish and returns the snapshot the victory board shows:
/// the two racers, faster one first, and their margin. The closest
/// PHOTO_LIMIT finishes are kept on the device, the rest are dropped.
export function recordPhoto(finish) {
  const entry = clean(finish);
  if (!entry) return null;
  const racers = entry.racers.slice().sort((a, b) => a.time - b.time);
  const kept = [...loadPhotos(), entry]
    .sort((a, b) => a.margin - b.margin)
    .slice(0, PHOTO_LIMIT)
    .sort((a, b) => b.date - a.date);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
  } catch {
    // No store: the snapshot still shows on the board, it is just not kept
    // for the trophy cabinet next time.
  }
  return { margin: entry.margin, racers };
}

/// A margin as the shelf and the snapshot read it: seconds to a hundredth.
export function formatMargin(seconds) {
  return `${Math.max(0, seconds).toFixed(2)}s`;
}
