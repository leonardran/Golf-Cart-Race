// The club's big numbers: the biggest figures each course has seen on the
// device — the top speed the cart has reached in km/h, the longest ramp jump
// and the longest single drift in metres, and the longest the cart has held
// a slipstream in seconds. Each is set the moment a run beats it, in a race,
// a time attack or a free drive, and kept per course for the Big Numbers
// screen to read.
//
// Guarded the way src/records.js guards its own: no store simply means the
// figures last for this session only.

const STORAGE_KEY = 'golf-cart-race/bignumbers-v1';

/// The four numbers every course keeps, in the order the Big Numbers screen
/// reads them: the key each is stored under, what it is called, the symbol
/// it wears, and the unit and decimals it is written with.
export const BIG_NUMBERS = [
  { key: 'topSpeed', label: 'Top speed', icon: 'gauge', unit: 'km/h', decimals: 0 },
  { key: 'rampJump', label: 'Ramp jump', icon: 'plane-takeoff', unit: 'm', decimals: 1 },
  { key: 'drift', label: 'Drift', icon: 'route', unit: 'm', decimals: 1 },
  { key: 'slipstream', label: 'Slipstream', icon: 'wind', unit: 's', decimals: 1 }
];

/// A course with none of its big numbers set yet.
function emptyNumbers() {
  return { topSpeed: 0, rampJump: 0, drift: 0, slipstream: 0 };
}

/// One course's numbers, whatever the store happens to hold.
function cleanNumbers(entry) {
  const numbers = emptyNumbers();
  if (!entry || typeof entry !== 'object') return numbers;
  for (const { key } of BIG_NUMBERS) {
    const value = entry[key];
    if (Number.isFinite(value) && value > 0) numbers[key] = Math.round(value * 100) / 100;
  }
  return numbers;
}

/// Every course's big numbers, keyed by the course they were set on.
function readAll() {
  const numbers = {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return numbers;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return numbers;
    if (data.courses && typeof data.courses === 'object') {
      for (const key of Object.keys(data.courses)) {
        const entry = data.courses[key];
        if (entry && typeof entry === 'object') numbers[key] = cleanNumbers(entry);
      }
    }
  } catch {
    // No store, or a damaged one: no big numbers yet.
  }
  return numbers;
}

function write(numbers) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ courses: numbers }));
  } catch {
    // No store: the figures last for this session only.
  }
}

/// One course's big numbers, safe to call from any scene: zeros where the
/// course has none yet.
export function loadBigNumbers(courseIndex = 0) {
  return readAll()[String(courseIndex)] ?? emptyNumbers();
}

/// A figure that beats one of a course's big numbers: the number is written
/// down on the device and the course's numbers come back as they now stand.
/// A figure that beats nothing leaves them as they were.
export function recordBigNumber(courseIndex, key, value) {
  const numbers = readAll();
  const entry = numbers[String(courseIndex)] ?? emptyNumbers();
  if (!(key in entry)) return entry;
  const best = Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  if (best > entry[key]) {
    entry[key] = best;
    numbers[String(courseIndex)] = entry;
    write(numbers);
  }
  return entry;
}

/// One of the four numbers as the Big Numbers screen writes it — its value
/// in its own unit, or a dash where the course has none yet.
export function formatBigNumber(def, value) {
  if (!Number.isFinite(value) || value <= 0) return '—';
  return `${value.toFixed(def.decimals)} ${def.unit}`;
}
