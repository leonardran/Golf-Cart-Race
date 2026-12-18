// The carts the player can drive: each is a body style, a paint job and the
// livery that goes on it, plus the colours a monkey wears for that cart (the
// player's own driver is picked in src/models/monkeys.js).
// src/cartPicker.js lists them and src/models/golfCart.js builds them, and
// the carts the clubhouse sells carry an `unlock`: the shop item it takes to
// drive them (see src/shop.js).

import { isUnlocked } from '../shop.js';

export const CART_SKINS = [
  {
    id: 'euroclix',
    name: 'EuroClix',
    body: 'classic',
    paint: '#f7941e',
    roof: '#fdfaf3',
    trim: '#211a5b',
    accent: '#211a5b',
    seat: '#f1e3c9',
    livery: 'euroclix',
    monkey: { shirt: '#211a5b', cap: '#f7941e', shorts: '#f3dcae' }
  },
  {
    id: 'classic',
    name: 'Club Classic',
    body: 'classic',
    paint: '#f5f5f2',
    roof: '#efeadb',
    trim: '#1d1f24',
    accent: '#d62828',
    seat: '#e6d9b8',
    livery: 'stripe',
    monkey: { shirt: '#3d8fd6', cap: '#d62828', shorts: '#d8b77a' }
  },
  {
    id: 'sunset',
    name: 'Sunset Tour',
    body: 'classic',
    paint: '#e4572e',
    roof: '#fff3e2',
    trim: '#2a2c31',
    accent: '#f7c948',
    seat: '#f2ddb8',
    livery: 'stripe',
    monkey: { shirt: '#f7c948', cap: '#e4572e', shorts: '#f0d6a6' }
  },
  {
    id: 'groundskeeper',
    name: 'Groundskeeper',
    body: 'utility',
    paint: '#4c9a5a',
    roof: '#f4f2e6',
    trim: '#2f3a2f',
    accent: '#f2c230',
    seat: '#d9cba6',
    livery: 'hazard',
    monkey: { shirt: '#f2c230', cap: '#2f3a2f', shorts: '#4c9a5a' }
  },
  {
    id: 'midnight',
    name: 'Midnight Racer',
    body: 'racer',
    paint: '#232a45',
    roof: '#e9edf5',
    trim: '#0d1018',
    accent: '#e9edf5',
    seat: '#2f3a52',
    livery: 'checker',
    monkey: { shirt: '#e9edf5', cap: '#232a45', shorts: '#2f3a52' }
  },
  {
    id: 'mint',
    name: 'Mint Green',
    body: 'classic',
    paint: '#bfe8d6',
    roof: '#ffffff',
    trim: '#26463f',
    accent: '#2f8f78',
    seat: '#f4efe2',
    livery: 'stripe',
    monkey: { shirt: '#2f8f78', cap: '#e7f5ee', shorts: '#26463f' }
  },
  // The paints the clubhouse sells (see src/shop.js): they stay locked
  // until their item is bought, and are never listed before that.
  {
    id: 'gold',
    name: 'Club Gold',
    body: 'classic',
    paint: '#d9a520',
    roof: '#fff6dd',
    trim: '#3a2a08',
    accent: '#8a5a12',
    seat: '#f1e2b9',
    livery: 'stripe',
    monkey: { shirt: '#3a2a08', cap: '#d9a520', shorts: '#f1e2b9' },
    unlock: 'paint-gold'
  },
  {
    id: 'cherry',
    name: 'Cherry Racer',
    body: 'racer',
    paint: '#c0392b',
    roof: '#fff2ec',
    trim: '#2b1414',
    accent: '#f6ddcf',
    seat: '#3a2520',
    livery: 'checker',
    monkey: { shirt: '#fff2ec', cap: '#c0392b', shorts: '#2b1414' },
    unlock: 'paint-cherry'
  },
  {
    id: 'tropic',
    name: 'Tropic Teal',
    body: 'classic',
    paint: '#0f9d94',
    roof: '#fff6e0',
    trim: '#0b3d3a',
    accent: '#ffb703',
    seat: '#f1e6c8',
    livery: 'stripe',
    monkey: { shirt: '#0b3d3a', cap: '#ffb703', shorts: '#f1e6c8' },
    unlock: 'paint-tropic'
  },
  {
    id: 'royal',
    name: 'Royal Purple',
    body: 'racer',
    paint: '#5b2a86',
    roof: '#f5effa',
    trim: '#1f1030',
    accent: '#f2c14e',
    seat: '#2b1c3a',
    livery: 'checker',
    monkey: { shirt: '#f2c14e', cap: '#5b2a86', shorts: '#1f1030' },
    unlock: 'paint-royal'
  },
  {
    id: 'chief',
    name: 'Fire Chief',
    body: 'utility',
    paint: '#c62828',
    roof: '#f7f4ec',
    trim: '#2b1a1a',
    accent: '#f4c430',
    seat: '#3a2a22',
    livery: 'hazard',
    monkey: { shirt: '#f4c430', cap: '#c62828', shorts: '#2b1a1a' },
    unlock: 'paint-chief'
  }
];

export const DEFAULT_SKIN_ID = 'euroclix';

export const BODY_LABELS = {
  classic: 'Two seater',
  racer: 'Racer',
  utility: 'Utility'
};

export function skinById(id) {
  return CART_SKINS.find((skin) => skin.id === id) ?? CART_SKINS[0];
}

const STORAGE_KEY = 'golfcart.skin';

/// The cart the player last chose, or the EuroClix one on a first visit. A
/// cart the clubhouse still keeps locked is never handed back, even when its
/// id was left on the device.
export function loadSkinId() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && CART_SKINS.some((skin) => skin.id === saved && isUnlocked(skin.unlock))) {
      return saved;
    }
  } catch {
    // Private browsing can refuse storage, and a first race is still fine.
  }
  return DEFAULT_SKIN_ID;
}

export function saveSkinId(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // The choice simply is not remembered next time.
  }
}
