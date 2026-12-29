// The drift mode: whether the cart drifts every time it is steered at speed
// ("always drift", the default), or only while the drift is held — F on a
// keyboard, or the Drift button on a touch screen. Kept on the device between
// sessions; the start screen's switch and the G key in a race both turn it on
// and off.
//
// Guarded the way the other settings guard their store: no store simply means
// the choice lasts for this session only.

const STORAGE_KEY = 'golf-cart-race/drift-always';

/// Whether the cart drifts on every turn: true for always drift, false when
/// the drift has to be held.
export function loadDriftAlways() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'hold';
  } catch {
    // Storage refused: always drift, as a fresh device does.
    return true;
  }
}

/// Remembers the drift mode: true for always drift, false for holding it.
export function saveDriftAlways(on) {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? 'always' : 'hold');
  } catch {
    // Storage refused: the choice lasts for this session.
  }
}
