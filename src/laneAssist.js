// Lane assist: an optional hand on the wheel that keeps the cart in the lane.
// On, the cart steers itself back towards the middle of the cart path whenever
// it strays towards the lane's edge or points off the way the path runs, so it
// stays on the mown track instead of wandering out into the rough. The driver
// always has the last word: the assist only fills in the part of the turn the
// wheel leaves, and stays off across the dirt shortcut, which leaves the lane
// on purpose (see src/course/shortcut.js).
//
// Off on a fresh device, and kept on the device between sessions; the start
// screen's switch and the L key in a race both turn it on and off.

const STORAGE_KEY = 'golf-cart-race/lane-assist';

/// Whether the lane assist is on: false on a fresh device, so the cart goes
/// wherever the wheel points until the driver asks for the help.
export function loadLaneAssist() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    // Storage refused: lane assist stays off, as a fresh device does.
    return false;
  }
}

/// Remembers the lane assist: true to keep the cart in the lane, false to
/// drive it by hand.
export function saveLaneAssist(on) {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Storage refused: the choice lasts for this session.
  }
}
