// The monkeys the player can drive as: the fur and face they were born with,
// and the polo, cap and shorts they race in. Chosen on the start screen and
// remembered between sessions, like the cart.
// src/monkeyPicker.js lists them and src/models/monkey.js builds them, and a
// driver the clubhouse sells carries an `unlock`: the shop item it takes to
// drive as them (see src/shop.js).

import { isUnlocked } from '../shop.js';

export const MONKEYS = [
  {
    id: 'mango',
    name: 'Mango',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#3d8fd6',
    cap: '#d62828',
    shorts: '#d8b77a'
  },
  {
    id: 'coco',
    name: 'Coco',
    fur: '#4a2e1a',
    skin: '#c9976b',
    shirt: '#f4f2e8',
    cap: '#1f6f5c',
    shorts: '#2f3a3f'
  },
  {
    id: 'sunny',
    name: 'Sunny',
    fur: '#c9903f',
    skin: '#f2d3a4',
    shirt: '#f7c948',
    cap: '#e4572e',
    shorts: '#5b4636'
  },
  {
    id: 'pepper',
    name: 'Pepper',
    fur: '#787c86',
    skin: '#dbd2c8',
    shirt: '#262a33',
    cap: '#e9edf5',
    shorts: '#3a3f46'
  },
  {
    id: 'bubbles',
    name: 'Bubbles',
    fur: '#a9703f',
    skin: '#f0cba6',
    shirt: '#bfe8d6',
    cap: '#e070a0',
    shorts: '#2f8f78'
  },
  // The drivers the clubhouse's caps unlock (see src/shop.js): a caddie in a
  // white polo with a royal blue cap, a skipper in navy with a white cap and
  // a lifeguard in red with a yellow one, kept off the list until bought.
  {
    id: 'caddie',
    name: 'Caddie',
    fur: '#6b4526',
    skin: '#e8c299',
    shirt: '#f4f0e4',
    cap: '#2d6cdf',
    shorts: '#2f3a46',
    unlock: 'cap-caddie'
  },
  {
    id: 'skipper',
    name: 'Skipper',
    fur: '#7a5230',
    skin: '#eac596',
    shirt: '#1f4e8c',
    cap: '#f4f2e8',
    shorts: '#e9e2cf',
    unlock: 'cap-skipper'
  },
  {
    id: 'lifeguard',
    name: 'Lifeguard',
    fur: '#a86a3c',
    skin: '#f2d3a4',
    shirt: '#e03b2f',
    cap: '#fbd34d',
    shorts: '#1f3f6e',
    unlock: 'cap-lifeguard'
  }
];

export const DEFAULT_MONKEY_ID = 'mango';

export function monkeyById(id) {
  return MONKEYS.find((monkey) => monkey.id === id) ?? MONKEYS[0];
}

const STORAGE_KEY = 'golfcart.monkey';

/// The monkey the player last chose, or Mango on a first visit. A driver the
/// clubhouse still keeps locked is never handed back, even when their id was
/// left on the device.
export function loadMonkeyId() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && MONKEYS.some((monkey) => monkey.id === saved && isUnlocked(monkey.unlock))) {
      return saved;
    }
  } catch {
    // Private browsing can refuse storage, and a first race is still fine.
  }
  return DEFAULT_MONKEY_ID;
}

export function saveMonkeyId(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // The choice simply is not remembered next time.
  }
}
