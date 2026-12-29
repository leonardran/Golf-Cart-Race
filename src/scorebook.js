// The pitch scorebook: every club knockout match played on the pitch is
// logged on the device — the round, the rival and the colour of their cart,
// the goals for and against, whether it was won or lost, and the Club Shield
// when that match lifted one. The newest match stands first and only the
// last dozen are kept, so an old one falls away as a fresh one goes in. A
// club with no matches yet has an empty book.
//
// Guarded the way src/records.js guards its own: no store simply means the
// book is empty.

const STORAGE_KEY = 'golf-cart-race/scorebook-v1';

// The last dozen matches are kept: a fresh match pushes the oldest off.
export const SCOREBOOK_LIMIT = 12;

/// One match as the book keeps it, whatever the store happens to hold.
function cleanMatch(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const round = typeof entry.round === 'string' ? entry.round.trim().slice(0, 24) : '';
  const rival = typeof entry.rival === 'string' ? entry.rival.trim().slice(0, 24) : '';
  if (!round || !rival) return null;
  return {
    round,
    mark: typeof entry.mark === 'string' && entry.mark.trim() !== ''
      ? entry.mark.trim().slice(0, 3)
      : '•',
    rival,
    color: typeof entry.color === 'string' ? entry.color : '#8a94a3',
    goalsFor: Number.isFinite(entry.goalsFor) ? Math.max(0, Math.round(entry.goalsFor)) : 0,
    goalsAgainst: Number.isFinite(entry.goalsAgainst)
      ? Math.max(0, Math.round(entry.goalsAgainst))
      : 0,
    won: Boolean(entry.won),
    shield: Boolean(entry.shield)
  };
}

/// The matches in the scorebook, newest first.
export function loadScorebook() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.map(cleanMatch).filter(Boolean).slice(0, SCOREBOOK_LIMIT);
  } catch {
    return [];
  }
}

/// Logs a finished knockout match at the front of the book, keeping the last
/// dozen, and returns the book as it now stands.
export function recordPitchMatch(match) {
  const clean = cleanMatch(match);
  if (!clean) return loadScorebook();
  const book = [clean, ...loadScorebook()].slice(0, SCOREBOOK_LIMIT);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(book));
  } catch {
    // No store: the book lives for this session and no further.
  }
  return book;
}

/// The tally over the matches in the book: how many were played and won,
/// the goals scored across them and the Club Shields they lifted.
export function scorebookTally(matches = loadScorebook()) {
  let wins = 0;
  let goals = 0;
  let shields = 0;
  for (const match of matches) {
    if (match.won) wins++;
    goals += match.goalsFor;
    if (match.shield) shields++;
  }
  return { played: matches.length, wins, goals, shields };
}
