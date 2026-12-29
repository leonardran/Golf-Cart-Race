// The hall of champions: every championship that crowns a champion keeps a
// plaque of them on the device — the racer's name, the colour of the cart
// they drove, the points they won the cup with and the course the last race
// was run on. The newest plaque stands first, and only the last dozen are
// kept, so an old one falls off the board as a fresh one goes up. A champion
// who wins again gets a fresh plaque of their own beside the last.
//
// Guarded the way src/records.js guards its own: no store simply means the
// hall is empty.

const STORAGE_KEY = 'golf-cart-race/champions-v1';

// The last dozen champions are kept: a fresh plaque pushes the oldest off.
export const CHAMPION_LIMIT = 12;

/// One plaque as the hall keeps it, whatever the store happens to hold.
function cleanPlaque(plaque) {
  if (!plaque || typeof plaque !== 'object') return null;
  if (typeof plaque.name !== 'string' || plaque.name.trim() === '') return null;
  return {
    name: plaque.name.trim().slice(0, 24),
    color: typeof plaque.color === 'string' ? plaque.color : '#8a94a3',
    points: Number.isFinite(plaque.points) ? Math.max(0, Math.round(plaque.points)) : 0,
    course: Number.isInteger(plaque.course) ? Math.max(0, plaque.course) : 0
  };
}

/// The plaques on the board, newest first.
export function loadChampions() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.map(cleanPlaque).filter(Boolean).slice(0, CHAMPION_LIMIT);
  } catch {
    return [];
  }
}

/// Hangs a fresh plaque on the board: newest first, and the board keeps to
/// the last dozen, so the oldest falls away as a new champion goes up.
/// Returns the board as it now stands.
export function recordChampion(plaque) {
  const clean = cleanPlaque(plaque);
  if (!clean) return loadChampions();
  const hall = [clean, ...loadChampions()].slice(0, CHAMPION_LIMIT);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(hall));
  } catch {
    // No store: the hall lives for this session and no further.
  }
  return hall;
}
