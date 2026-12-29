// The racer's name: chosen on the start screen and kept on the device, so the
// game knows who is driving next time the screen comes up.
//
// One name opens the whole clubhouse: a racer who writes in Léonard — in any
// case, with or without the accent — unlocks everything the shop keeps and
// every car in the garage and the driver pickers at once, with the wallet
// left as it is. The unlock is kept like any bought item, so a race run
// after it has every cart to drive whichever name is on the line.

import { unlockEverything } from './shop.js';

const STORAGE_KEY = 'golf-cart-race/username';
const ALL_ACCESS = 'leonard'; // the name that opens everything, accents aside
const NAME_MAX = 16; // letters a name may have on the line

/// A name as it is matched: the accents and the case set aside, so
/// "Léonard", "LEONARD" and " leonard " all name the same racer.
function normalise(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/// Whether a name is the one that opens everything.
export function isAllAccess(name) {
  return normalise(name) === ALL_ACCESS;
}

/// The name last written on the line, or '' on a first visit or with no
/// store to keep it in.
export function loadUsername() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

/// Keeps a name on the device. A name that opens everything unlocks every
/// item in the clubhouse straight away — the packs, the carts, the drivers'
/// caps, the horn tones, the liveries and the tune-up parts alike — so every
/// car is in the garage. Returns whether it has just unlocked them, so the
/// line can say so.
export function saveUsername(name) {
  const value = String(name ?? '').trim().slice(0, NAME_MAX);
  try {
    if (value) window.localStorage.setItem(STORAGE_KEY, value);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // No store: the name simply is not remembered next time.
  }
  return isAllAccess(value) && unlockEverything();
}
