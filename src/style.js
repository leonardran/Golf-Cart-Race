// Drift style points: how quickly a slide fills the style meter, and each
// course's own style record kept on the device — the best drift score run on
// it and the style points its races have banked.
//
// The meter fills only while the cart is sliding, quicker the faster it goes
// and the longer the slide has been held, and empties the moment the slide
// ends or the cart hits something. A full meter pays a style bonus into the
// race's score, and winning the race pays a big bonus on top of the points.
// The records are kept in the browser's own store, guarded the way
// src/records.js guards its own: no store simply means the record lasts for
// this session.

export const STYLE_BONUS = 500; // points a full meter pays into the race
export const WIN_BONUS = 2500; // points a race won pays, on top of drifting
export const STYLE_MIN_SLIP = 0.8; // m/s of rear slide before the meter fills

const FILL_BASE = 0.55; // charge a second from the slide itself
const FILL_SPEED = 0.85; // added at the cart's top speed
const FILL_RAMP = 0.4; // added per second the slide has been held
const FILL_RAMP_CAP = 2; // seconds of slide the ramp stops climbing at

/// How fast the meter fills on a slide, in charge a second: the faster the
/// cart (speedNorm, 0..1 of its top speed) and the longer the slide has been
/// held (slideSeconds), the quicker.
export function styleFillRate(speedNorm, slideSeconds) {
  const speed = Math.min(1, Math.max(0, speedNorm));
  const ramp = 1 + Math.min(slideSeconds, FILL_RAMP_CAP) * FILL_RAMP;
  return (FILL_BASE + FILL_SPEED * speed) * ramp;
}

const STORAGE_KEY = 'golf-cart-race:best-style-score-v1';

/// A course never raced: no best drift score and no style points banked.
function emptyStyle() {
  return { best: 0, banked: 0 };
}

/// One course's style record, whatever the store happens to hold.
function cleanStyle(entry) {
  const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
  return { best: count(entry.best), banked: count(entry.banked) };
}

/// Every course's style record, keyed by the course it was run on. A store
/// written before every course kept its own held one number — the best score
/// on the device — so that one is read as Rolling Hills' best.
function readAll() {
  const styles = {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return styles;
    const data = JSON.parse(raw);
    if (typeof data === 'number') {
      styles['0'] = cleanStyle({ best: data, banked: 0 });
      return styles;
    }
    if (data && typeof data === 'object' && data.courses && typeof data.courses === 'object') {
      for (const key of Object.keys(data.courses)) {
        const entry = data.courses[key];
        if (entry && typeof entry === 'object') styles[key] = cleanStyle(entry);
      }
    }
  } catch {
    // No store, or a damaged one: no style record yet.
  }
  return styles;
}

function write(styles) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ courses: styles }));
  } catch {
    // No store: the record stays for this session only.
  }
}

/// One course's style record, safe to call from any scene: its best drift
/// score and the style points its races have banked. A course never raced
/// has none rather than another course's.
export function loadStyleRecord(courseIndex = 0) {
  return readAll()[String(courseIndex)] ?? emptyStyle();
}

/// Records a finished race's drift score and the style points it banked on the
/// course it was run on — with `bonus` on top, which is what a won race paid,
/// so the points banked carry it while the best stays the best drift score —
/// and returns that course's best and whether this race set it. The other
/// courses' records stay as they were.
export function recordStyleScore(courseIndex, score, bonus = 0) {
  const styles = readAll();
  const key = String(courseIndex);
  const entry = styles[key] ?? emptyStyle();
  const scored = Math.max(0, Math.floor(score));
  const paid = Math.max(0, Math.floor(bonus));
  entry.banked += scored + paid;
  const isBest = scored > entry.best;
  if (isBest) entry.best = scored;
  styles[key] = entry;
  write(styles);
  return { best: entry.best, isBest, banked: entry.banked };
}

/// Points as the HUD and the results read them: 1,500.
export function formatScore(score) {
  return Math.round(Math.max(0, score)).toLocaleString('en-US');
}
