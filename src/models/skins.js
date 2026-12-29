// The carts the player can drive: each is a body style, a paint job and the
// livery that goes on it, plus the colours a monkey wears for that cart (the
// player's own driver is picked in src/models/monkeys.js).
// src/cartPicker.js lists them and src/models/golfCart.js builds them, and
// the carts the clubhouse sells carry an `unlock`: the shop item it takes to
// drive them (see src/shop.js).
//
// The themed carts — the fire tender, the police patrol and the rest of the
// trades — are built by src/models/themedCart.js. The greenkeeper's mower
// cart and the tow truck are the NPCs': they ride in NPC_SKINS, which the
// player's screen never lists, and the rivals drive them.

import { isUnlocked } from '../shop.js';
import { isThemedBody } from './themedCart.js';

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
  },
  // The Club Champion paint: deep club green with gold trim and the club's
  // gold shield on its doors, won by lifting a Club Shield in the pitch
  // knockout rather than bought (see src/knockout.js and src/shop.js).
  {
    id: 'champion',
    name: 'Club Champion',
    body: 'classic',
    paint: '#14532d',
    roof: '#0f3d22',
    trim: '#c99a2e',
    accent: '#f2c14e',
    seat: '#f2e6c4',
    livery: 'shield',
    monkey: { shirt: '#14532d', cap: '#e0b23c', shorts: '#0e2a18' },
    unlock: 'paint-champion'
  },
  // The themed carts: each a trade of its own, built with the body and the
  // fittings of that trade (see src/models/themedCart.js). `label` is the
  // name painted on the doors.
  {
    id: 'fire',
    name: 'Fire Rescue',
    body: 'fire',
    paint: '#c62828',
    roof: '#f3efe6',
    trim: '#3a1a1a',
    accent: '#f4c430',
    seat: '#3a2f2a',
    livery: 'label',
    label: 'FIRE',
    monkey: { shirt: '#26262a', cap: '#f4c430', shorts: '#26262a', hat: 'helmet', stripe: '#f4c430' }
  },
  {
    id: 'police',
    name: 'Police Patrol',
    body: 'police',
    paint: '#2456a6',
    roof: '#f5f7fb',
    trim: '#111a2e',
    accent: '#e9eef8',
    seat: '#2a3550',
    livery: 'label',
    label: 'POLICE',
    monkey: { shirt: '#3a6fb5', cap: '#1f2f5c', shorts: '#1f2f5c', hat: 'peaked' }
  },
  {
    id: 'ambulance',
    name: 'Ambulance',
    body: 'ambulance',
    paint: '#f4f6f3',
    roof: '#f5f5f0',
    trim: '#1f3f38',
    accent: '#2f9e78',
    seat: '#e6e2d6',
    livery: 'label',
    label: 'AMBULANCE',
    monkey: { shirt: '#f4f6f3', cap: '#f4f6f3', shorts: '#2f9e78' }
  },
  {
    id: 'maintenance',
    name: 'Maintenance',
    body: 'maintenance',
    paint: '#e8e6dc',
    roof: '#f4f2e6',
    trim: '#2f3a2f',
    accent: '#f2c230',
    seat: '#d9cba6',
    livery: 'label',
    label: 'UTILITY',
    monkey: { shirt: '#e07a1f', cap: '#f4c430', shorts: '#2f3a46', hat: 'hardhat', stripe: '#f4f4f0' }
  },
  {
    id: 'icecream',
    name: 'Ice Cream Van',
    body: 'icecream',
    paint: '#f6d7e0',
    roof: '#fbf4f4',
    trim: '#3a2a33',
    accent: '#e4578f',
    seat: '#f7f1e8',
    livery: 'label',
    label: 'ICE CREAM',
    monkey: { shirt: '#f2f4f2', cap: '#f2f4f2', shorts: '#e4578f', apron: '#fbf7f7' }
  },
  {
    id: 'ranger',
    name: 'Ranger Jeep',
    body: 'ranger',
    paint: '#5e6b3d',
    roof: '#4f5a2f',
    trim: '#2b2f1f',
    accent: '#c9a66b',
    seat: '#5b4a34',
    livery: 'label',
    label: 'RANGER',
    monkey: { shirt: '#7a7a4a', cap: '#4f5a2b', shorts: '#4f5a2b', hat: 'ranger' }
  },
  {
    id: 'recycling',
    name: 'Recycling Cart',
    body: 'recycling',
    paint: '#2f6b45',
    roof: '#f4f2e6',
    trim: '#1f2f24',
    accent: '#e07a1f',
    seat: '#d9cba6',
    livery: 'label',
    label: 'RECYCLING',
    monkey: { shirt: '#e07a1f', cap: '#2f6b45', shorts: '#2f3a2a', stripe: '#f4f4f0' }
  },
  {
    id: 'mail',
    name: 'Post & Mail',
    body: 'mail',
    paint: '#f2c230',
    roof: '#fdfaf0',
    trim: '#2a2f3a',
    accent: '#2f6fb8',
    seat: '#e6d9b8',
    livery: 'label',
    label: 'POST / MAIL',
    monkey: { shirt: '#2f6fb8', cap: '#1f3f7a', shorts: '#2b3040', hat: 'peaked' }
  },
  {
    id: 'airport',
    name: 'Airport Tug',
    body: 'airport',
    paint: '#f08a24',
    roof: '#fbf7ee',
    trim: '#2b2f36',
    accent: '#f5f5f2',
    seat: '#d9d2c4',
    livery: 'label',
    label: 'AIRPORT',
    monkey: { shirt: '#2f4a8c', cap: '#2f4a8c', shorts: '#2f3a46', vest: '#f4a62a', stripe: '#f4f4f0' }
  },
  {
    id: 'hotdog',
    name: 'Hotdog Van',
    body: 'hotdog',
    paint: '#f4c430',
    roof: '#f7f2e8',
    trim: '#3a1c1c',
    accent: '#d62828',
    seat: '#e6d2b8',
    livery: 'label',
    label: 'HOTDOG',
    monkey: { shirt: '#d62828', cap: '#f6f6f2', shorts: '#2b2b2e', hat: 'toque', apron: '#f6f6f2' }
  },
  // The movie pack's carts: each is bought on its own once the Movie Pack
  // has been bought in the clubhouse (see src/shop.js), and its driver's
  // costume is unlocked with it (see src/models/monkeys.js).
  {
    id: 'bttf',
    name: 'Back to the Future',
    body: 'bttf',
    paint: '#b8c0c8',
    roof: '#cfd5db',
    trim: '#23272e',
    accent: '#c92a2a',
    seat: '#3a3f47',
    livery: 'label',
    label: 'OUTATIME',
    monkey: { shirt: '#f4f2ea', cap: '#3a3f47', shorts: '#3d6fb5', hat: 'headphones', vest: '#c92a2a' },
    unlock: 'movie-bttf'
  },
  {
    id: 'ghostbusters',
    name: 'Ghostbusters',
    body: 'ghostbusters',
    paint: '#f4f4f0',
    roof: '#fbfbf7',
    trim: '#2b2f36',
    accent: '#c92a2a',
    seat: '#d9d2be',
    livery: 'label',
    label: 'ECTO-1',
    monkey: { shirt: '#d9c8a2', cap: '#d9c8a2', shorts: '#d9c8a2' },
    unlock: 'movie-ghostbusters'
  },
  {
    id: 'batmobile',
    name: 'Batmobile',
    body: 'batmobile',
    paint: '#1b1d22',
    roof: '#1b1d22',
    trim: '#0d0f13',
    accent: '#c92a2a',
    seat: '#23272e',
    livery: 'label',
    label: 'BATMOBILE',
    monkey: { shirt: '#1b1d22', cap: '#14161a', shorts: '#1b1d22', hat: 'cowl' },
    unlock: 'movie-batmobile'
  },
  {
    id: 'mystery',
    name: 'Mystery Machine',
    body: 'mystery',
    paint: '#69bfa8',
    roof: '#8ed0c4',
    trim: '#2b4a4a',
    accent: '#f08a24',
    seat: '#3a4a44',
    livery: 'label',
    label: 'MYSTERY MACHINE',
    monkey: { shirt: '#5aa85a', cap: '#8b5a2b', shorts: '#c9a66b', hat: 'none' },
    unlock: 'movie-mystery'
  },
  {
    id: 'jurassic',
    name: 'Jurassic Park',
    body: 'jurassic',
    paint: '#5a8f3a',
    roof: '#c92a2a',
    trim: '#2b2f1f',
    accent: '#f2c230',
    seat: '#3a4a2a',
    livery: 'label',
    label: 'JURASSIC PARK',
    monkey: { shirt: '#d9c9a0', cap: '#8b6b3a', shorts: '#6b6b4a', hat: 'ranger' },
    unlock: 'movie-jurassic'
  },
  {
    id: 'herbie',
    name: 'Herbie #53',
    body: 'herbie',
    paint: '#f4f2e8',
    roof: '#f7f5ec',
    trim: '#2b2f36',
    accent: '#2f6fb8',
    seat: '#d9d2be',
    livery: 'label',
    label: '53',
    monkey: { shirt: '#f4f2e8', cap: '#f4f2e8', shorts: '#f4f2e8', hat: 'helmet' },
    unlock: 'movie-herbie'
  },
  // The space pack's carts: each is bought on its own once the Space Pack
  // has been bought in the clubhouse (see src/shop.js), and its driver's
  // suit is unlocked with it (see src/models/monkeys.js).
  {
    id: 'lunar',
    name: 'NASA Lunar Rover',
    body: 'lunar',
    paint: '#f2f4f0',
    roof: '#f2f4f0',
    trim: '#3a3f47',
    accent: '#d9a441',
    seat: '#e2d3a4',
    livery: 'label',
    label: 'NASA',
    monkey: {
      shirt: '#f2f4f0', cap: '#f2f4f0', shorts: '#e9ece7', hat: 'astro', stripe: '#d62828'
    },
    unlock: 'space-lunar'
  },
  {
    id: 'mars',
    name: 'Mars Rover',
    body: 'mars',
    paint: '#f1f3ef',
    roof: '#f1f3ef',
    trim: '#2f343b',
    accent: '#d9a441',
    seat: '#dfe3e8',
    livery: 'label',
    label: 'MARS ROVER',
    monkey: { shirt: '#2f5fa8', cap: '#2f3a4a', shorts: '#2f5fa8', hat: 'headphones' },
    unlock: 'space-mars'
  },
  {
    id: 'shuttle',
    name: 'Space Shuttle',
    body: 'shuttle',
    paint: '#f4f5f2',
    roof: '#f4f5f2',
    trim: '#1f2329',
    accent: '#2f4a8c',
    seat: '#e9e4d4',
    livery: 'label',
    label: 'NASA',
    monkey: { shirt: '#f08a24', cap: '#f4f5f2', shorts: '#f08a24', hat: 'astro' },
    unlock: 'space-shuttle'
  },
  {
    id: 'crawler',
    name: 'Crawler Transporter',
    body: 'crawler',
    paint: '#c9712e',
    roof: '#c9712e',
    trim: '#2f3134',
    accent: '#d64535',
    seat: '#3f3f36',
    livery: 'label',
    label: 'NASA',
    monkey: {
      shirt: '#2f5fa8', cap: '#f4c430', shorts: '#3a4a5a', hat: 'hardhat', vest: '#f08a24'
    },
    unlock: 'space-crawler'
  },
  // The brand car pack's carts: each is bought on its own once the Brand
  // Car Pack has been bought in the clubhouse (see src/shop.js). The Tesla
  // and the Lynk & Co are electric — their motor is a quiet, smooth whine
  // in src/ambience.js — and each cart is built with the shape of its
  // marque in src/models/themedCart.js.
  {
    id: 'tesla',
    name: 'Tesla',
    body: 'tesla',
    paint: '#f2f3f0',
    roof: '#1f2830',
    trim: '#1c1f24',
    accent: '#c9ced6',
    seat: '#2a2d33',
    livery: 'label',
    label: 'TESLA',
    electric: true,
    monkey: { shirt: '#1c1f24', cap: '#f2f3f0', shorts: '#2a2d33' },
    unlock: 'brand-tesla'
  },
  {
    id: 'volvo',
    name: 'Volvo',
    body: 'volvo',
    paint: '#2b4a78',
    roof: '#dfe5ea',
    trim: '#1b222e',
    accent: '#cfd4da',
    seat: '#2a2d33',
    livery: 'label',
    label: 'VOLVO',
    monkey: { shirt: '#2b4a78', cap: '#1b222e', shorts: '#1b222e' },
    unlock: 'brand-volvo'
  },
  {
    id: 'lynk',
    name: 'Lynk & Co',
    body: 'lynk',
    paint: '#1fb8c4',
    roof: '#1d232b',
    trim: '#14181e',
    accent: '#f08a24',
    seat: '#22262e',
    livery: 'label',
    label: 'LYNK&CO',
    electric: true,
    monkey: { shirt: '#14181e', cap: '#f08a24', shorts: '#22262e' },
    unlock: 'brand-lynk'
  },
  {
    id: 'jeep',
    name: 'Jeep',
    body: 'jeep',
    paint: '#5a6b3b',
    roof: '#3f4a2a',
    trim: '#23261c',
    accent: '#c2a36b',
    seat: '#8a7550',
    livery: 'label',
    label: 'JEEP',
    monkey: { shirt: '#8a7550', cap: '#23261c', shorts: '#23261c', hat: 'ranger' },
    unlock: 'brand-jeep'
  },
  {
    id: 'ferrari',
    name: 'Ferrari',
    body: 'ferrari',
    paint: '#c8221c',
    roof: '#c8221c',
    trim: '#141414',
    accent: '#f5c518',
    seat: '#1a1a1c',
    livery: 'label',
    label: 'FERRARI',
    monkey: { shirt: '#c8221c', cap: '#f5c518', shorts: '#1a1a1c', hat: 'helmet' },
    unlock: 'brand-ferrari'
  },
  {
    id: 'vw',
    name: 'Volkswagen',
    body: 'vw',
    paint: '#8fc4dc',
    roof: '#f4f6f2',
    trim: '#2b3a46',
    accent: '#f4f6f2',
    seat: '#e6d9c2',
    livery: 'label',
    label: 'VOLKSWAGEN',
    monkey: { shirt: '#f4f0e0', cap: '#8fc4dc', shorts: '#2b3a46' },
    unlock: 'brand-vw'
  }
];

// The NPC carts: the greenkeeper's mower cart and the tow truck are the
// rivals' — the player never picks them, so they are kept out of CART_SKINS
// and the cart screen.
export const NPC_SKINS = [
  {
    id: 'greenkeeper',
    name: 'Greenkeeper',
    body: 'greenkeeper',
    paint: '#3f7a3f',
    roof: '#f2f0e2',
    trim: '#22321f',
    accent: '#d9c24a',
    seat: '#d9cba6',
    livery: 'label',
    label: 'GROUNDS',
    monkey: { shirt: '#3f7a3f', cap: '#d9c24a', shorts: '#2b3a2a', hat: 'hardhat' }
  },
  {
    id: 'tow',
    name: 'Tow Truck',
    body: 'tow',
    paint: '#f0b429',
    roof: '#faf5e6',
    trim: '#2a2c31',
    accent: '#e07a1f',
    seat: '#dcd2be',
    livery: 'label',
    label: 'TOW / SERVICE',
    monkey: { shirt: '#2f5f9c', cap: '#1f3f7a', shorts: '#2f3a46', hat: 'peaked' }
  }
];

export const DEFAULT_SKIN_ID = 'euroclix';

export const BODY_LABELS = {
  classic: 'Two seater',
  racer: 'Racer',
  utility: 'Utility',
  fire: 'Fire tender',
  police: 'Police patrol',
  ambulance: 'Ambulance',
  maintenance: 'Maintenance',
  icecream: 'Ice cream van',
  ranger: 'Ranger jeep',
  recycling: 'Recycling truck',
  mail: 'Mail van',
  airport: 'Airport tug',
  hotdog: 'Hotdog van',
  bttf: 'Time machine',
  ghostbusters: 'Ghost car',
  batmobile: 'Batmobile',
  mystery: 'Mystery van',
  jurassic: 'Tour car',
  herbie: 'Race bug',
  lunar: 'Lunar rover',
  mars: 'Mars rover',
  shuttle: 'Space shuttle',
  crawler: 'Crawler transport',
  tesla: 'Electric crossover',
  volvo: 'Rugged estate',
  lynk: 'Electric fastback',
  jeep: 'Off-road 4x4',
  ferrari: 'Racing cart',
  vw: 'Retro van',
  greenkeeper: 'Greenkeeper',
  tow: 'Tow truck'
};

export function skinById(id) {
  const skin = CART_SKINS.find((entry) => entry.id === id)
    ?? NPC_SKINS.find((entry) => entry.id === id)
    ?? CART_SKINS[0];
  return skin;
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
