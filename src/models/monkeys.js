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
  },
  // The costumes: drivers in the clothes and the headgear of the themed
  // carts' trades — a firefighter's helmet, a hard hat, a chef's toque, a
  // ranger's campaign hat, a peaked cap, a hi-vis vest and an apron (see
  // src/models/monkey.js).
  {
    id: 'blaze',
    name: 'Blaze',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#26262a',
    cap: '#f4c430',
    shorts: '#26262a',
    hat: 'helmet',
    stripe: '#f4c430'
  },
  {
    id: 'cooper',
    name: 'Cooper',
    fur: '#6b4526',
    skin: '#e8c299',
    shirt: '#3a6fb5',
    cap: '#1f2f5c',
    shorts: '#1f2f5c',
    hat: 'peaked'
  },
  {
    id: 'doc',
    name: 'Doc',
    fur: '#a9703f',
    skin: '#f0cba6',
    shirt: '#f4f6f3',
    cap: '#f4f6f3',
    shorts: '#2f9e78'
  },
  {
    id: 'handy',
    name: 'Handy',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#e07a1f',
    cap: '#f4c430',
    shorts: '#2f3a46',
    hat: 'hardhat',
    stripe: '#f4f4f0'
  },
  {
    id: 'scoop',
    name: 'Scoop',
    fur: '#a9703f',
    skin: '#f0cba6',
    shirt: '#f6d7e0',
    cap: '#f2f4f2',
    shorts: '#e4578f',
    apron: '#fbf7f7'
  },
  {
    id: 'flint',
    name: 'Flint',
    fur: '#6b4526',
    skin: '#e8c299',
    shirt: '#7a7a4a',
    cap: '#4f5a2b',
    shorts: '#4f5a2b',
    hat: 'ranger'
  },
  {
    id: 'skip',
    name: 'Skip',
    fur: '#7a5230',
    skin: '#eac596',
    shirt: '#e07a1f',
    cap: '#2f6b45',
    shorts: '#2f3a2a',
    stripe: '#f4f4f0'
  },
  {
    id: 'posty',
    name: 'Posty',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#2f6fb8',
    cap: '#1f3f7a',
    shorts: '#2b3040',
    hat: 'peaked'
  },
  {
    id: 'jet',
    name: 'Jet',
    fur: '#a9703f',
    skin: '#f0cba6',
    shirt: '#2f4a8c',
    cap: '#2f4a8c',
    shorts: '#2f3a46',
    vest: '#f4a62a',
    stripe: '#f4f4f0'
  },
  {
    id: 'frank',
    name: 'Frank',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#d62828',
    cap: '#f6f6f2',
    shorts: '#2b2b2e',
    hat: 'toque',
    apron: '#f6f6f2'
  },
  // The movie pack's drivers: each wears the costume of the movie cart it
  // comes with, and is unlocked with that cart bought in the clubhouse.
  {
    id: 'marty',
    name: 'Marty',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#f4f2ea',
    cap: '#3a3f47',
    shorts: '#3d6fb5',
    hat: 'headphones',
    vest: '#c92a2a',
    unlock: 'movie-bttf'
  },
  {
    id: 'egon',
    name: 'Egon',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#d9c8a2',
    cap: '#d9c8a2',
    shorts: '#d9c8a2',
    unlock: 'movie-ghostbusters'
  },
  {
    id: 'bruce',
    name: 'Bruce',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#1b1d22',
    cap: '#14161a',
    shorts: '#1b1d22',
    hat: 'cowl',
    unlock: 'movie-batmobile'
  },
  {
    id: 'shaggy',
    name: 'Shaggy',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#5aa85a',
    cap: '#8b5a2b',
    shorts: '#c9a66b',
    hat: 'none',
    unlock: 'movie-mystery'
  },
  {
    id: 'grant',
    name: 'Grant',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#d9c9a0',
    cap: '#8b6b3a',
    shorts: '#6b6b4a',
    hat: 'ranger',
    unlock: 'movie-jurassic'
  },
  {
    id: 'dash',
    name: 'Dash',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#f4f2e8',
    cap: '#f4f2e8',
    shorts: '#f4f2e8',
    hat: 'helmet',
    unlock: 'movie-herbie'
  },
  // The space pack's drivers: each wears the suit of the space cart they
  // come with, and is unlocked with that cart bought in the clubhouse.
  {
    id: 'orbit',
    name: 'Orbit',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#f2f4f0',
    cap: '#f2f4f0',
    shorts: '#e9ece7',
    hat: 'astro',
    stripe: '#d62828',
    unlock: 'space-lunar'
  },
  {
    id: 'dusty',
    name: 'Dusty',
    fur: '#6b4526',
    skin: '#e8c299',
    shirt: '#2f5fa8',
    cap: '#2f3a4a',
    shorts: '#2f5fa8',
    hat: 'headphones',
    unlock: 'space-mars'
  },
  {
    id: 'comet',
    name: 'Comet',
    fur: '#a9703f',
    skin: '#f0cba6',
    shirt: '#f08a24',
    cap: '#f4f5f2',
    shorts: '#f08a24',
    hat: 'astro',
    unlock: 'space-shuttle'
  },
  {
    id: 'rig',
    name: 'Rig',
    fur: '#8b5a2b',
    skin: '#eac596',
    shirt: '#2f5fa8',
    cap: '#f4c430',
    shorts: '#3a4a5a',
    hat: 'hardhat',
    vest: '#f08a24',
    unlock: 'space-crawler'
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
