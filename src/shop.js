// The clubhouse's pro shop: the style points banked in a wallet kept on the
// device, and the things the shop sells for them. A race banks the style
// points it scored as it crosses the line, and buying an item spends its price
// out of the wallet. Cart paints, drivers' caps, horn tones, cart liveries,
// the tune-up parts and the packs — movie, space and brand cars — are the
// shelves: a bought item stays owned between sessions, its cart, driver,
// sound or paintwork opens up straight away and is remembered next time,
// and a bought part tunes the cart it is driven in.
//
// The packs are bought on their own like any item; the carts each holds —
// six movie carts, four space carts, six brand carts — are only for sale
// once the pack is owned (`requires` the pack), and each is then bought on
// its own: a movie or space cart with its driver's costume together, and
// the brand carts as they are.
//
// Guarded the way src/records.js guards its own: no store simply means the
// wallet and the purchases last for this session only.

import { loadKnockout } from './knockout.js';

const STORAGE_KEY = 'golf-cart-race/shop-v1';

// What the shelves sell, in the order the shop shows them. `cost` is in style
// points: a good drifting race banks a few of these. A cart paint unlocks the
// cart it paints, a driver's cap the driver who wears it, a horn tone the
// sound the cart's horn blows, and a cart livery the paintwork it puts over
// the cart's paint (see src/models/skins.js, src/models/monkeys.js, src/sfx.js
// and src/models/liveries.js).
export const SHOP_ITEMS = [
  {
    id: 'paint-gold',
    kind: 'cart',
    skinId: 'gold',
    name: 'Club Gold',
    cost: 2500
  },
  {
    id: 'paint-cherry',
    kind: 'cart',
    skinId: 'cherry',
    name: 'Cherry Racer',
    cost: 3500
  },
  {
    id: 'paint-tropic',
    kind: 'cart',
    skinId: 'tropic',
    name: 'Tropic Teal',
    cost: 4500
  },
  {
    id: 'paint-royal',
    kind: 'cart',
    skinId: 'royal',
    name: 'Royal Purple',
    cost: 6000
  },
  {
    id: 'paint-chief',
    kind: 'cart',
    skinId: 'chief',
    name: 'Fire Chief',
    cost: 8000
  },
  // The Club Champion paint: deep club green with gold trim and the club's
  // gold shield on its doors. It is not bought: its card stays locked until a
  // Club Shield has been lifted in the pitch knockout, and once one has it is
  // claimed for nothing (see src/knockout.js).
  {
    id: 'paint-champion',
    kind: 'cart',
    skinId: 'champion',
    name: 'Club Champion',
    cost: 0,
    shield: true
  },
  {
    id: 'cap-caddie',
    kind: 'cap',
    monkeyId: 'caddie',
    name: 'Caddie Cap',
    cost: 1500
  },
  {
    id: 'cap-skipper',
    kind: 'cap',
    monkeyId: 'skipper',
    name: 'Skipper Cap',
    cost: 2000
  },
  {
    id: 'cap-lifeguard',
    kind: 'cap',
    monkeyId: 'lifeguard',
    name: 'Lifeguard Cap',
    cost: 3000
  },
  {
    id: 'horn-fanfare',
    kind: 'horn',
    name: 'Fanfare Horn',
    cost: 5000
  },
  {
    id: 'horn-ahooga',
    kind: 'horn',
    name: 'Ahooga Horn',
    cost: 7500
  },
  {
    id: 'livery-stripes',
    kind: 'livery',
    liveryId: 'stripes',
    name: 'Racing Stripes',
    cost: 3000
  },
  {
    id: 'livery-number',
    kind: 'livery',
    liveryId: 'number',
    name: 'Roof Number',
    cost: 4500
  },
  {
    id: 'livery-doors',
    kind: 'livery',
    liveryId: 'doors',
    name: 'Door Bands',
    cost: 4000
  },
  // The tune-up parts: each is bolted to the cart it is bought for, and its
  // effect stays with it in every race — the gear set raises its top speed,
  // the suspension firms its body's roll in corners and the frame sharpens
  // its acceleration.
  {
    id: 'part-gears',
    kind: 'part',
    partId: 'gears',
    name: 'High-speed gear set',
    effect: 'Raises the cart\'s top speed',
    cost: 6000
  },
  {
    id: 'part-suspension',
    kind: 'part',
    partId: 'suspension',
    name: 'Sport suspension kit',
    effect: 'Firms the body\'s roll in corners',
    cost: 5000
  },
  {
    id: 'part-frame',
    kind: 'part',
    partId: 'frame',
    name: 'Lightweight frame',
    effect: 'Sharpens the cart\'s acceleration',
    cost: 7000
  },
  // The movie pack: the pack itself unlocks the six movie carts for sale,
  // and each of them is then bought on its own in style points — cart and
  // driver's costume together. A cart whose `requires` names the pack is
  // locked until the pack is owned, whatever the wallet holds.
  {
    id: 'movie-pack',
    kind: 'pack',
    name: 'Movie Pack',
    effect: 'Unlocks six movie carts for sale',
    cost: 10000
  },
  {
    id: 'movie-bttf',
    kind: 'cart',
    skinId: 'bttf',
    name: 'Back to the Future',
    cost: 6500,
    requires: 'movie-pack'
  },
  {
    id: 'movie-ghostbusters',
    kind: 'cart',
    skinId: 'ghostbusters',
    name: 'Ghostbusters',
    cost: 7000,
    requires: 'movie-pack'
  },
  {
    id: 'movie-batmobile',
    kind: 'cart',
    skinId: 'batmobile',
    name: 'Batmobile',
    cost: 8500,
    requires: 'movie-pack'
  },
  {
    id: 'movie-mystery',
    kind: 'cart',
    skinId: 'mystery',
    name: 'Mystery Machine',
    cost: 7000,
    requires: 'movie-pack'
  },
  {
    id: 'movie-jurassic',
    kind: 'cart',
    skinId: 'jurassic',
    name: 'Jurassic Park',
    cost: 8000,
    requires: 'movie-pack'
  },
  {
    id: 'movie-herbie',
    kind: 'cart',
    skinId: 'herbie',
    name: 'Herbie #53',
    cost: 7500,
    requires: 'movie-pack'
  },
  // The space pack: as the movie pack, it unlocks the four space carts for
  // sale, and each is then bought on its own in style points — cart and
  // driver's suit together. A rover, a shuttle or the crawler stays locked
  // until the pack itself has been bought, whatever the wallet holds.
  {
    id: 'space-pack',
    kind: 'pack',
    name: 'Space Pack',
    effect: 'Unlocks four space carts for sale',
    cost: 10000,
    icon: 'rocket',
    plate: 'space'
  },
  {
    id: 'space-lunar',
    kind: 'cart',
    skinId: 'lunar',
    name: 'NASA Lunar Rover',
    cost: 7000,
    requires: 'space-pack'
  },
  {
    id: 'space-mars',
    kind: 'cart',
    skinId: 'mars',
    name: 'Mars Rover',
    cost: 6500,
    requires: 'space-pack'
  },
  {
    id: 'space-shuttle',
    kind: 'cart',
    skinId: 'shuttle',
    name: 'Space Shuttle',
    cost: 8000,
    requires: 'space-pack'
  },
  {
    id: 'space-crawler',
    kind: 'cart',
    skinId: 'crawler',
    name: 'Crawler Transporter',
    cost: 9000,
    requires: 'space-pack'
  },
  // The brand car pack: the pack itself unlocks the six brand carts for
  // sale, and each of them is then bought on its own in style points —
  // from the white electric Tesla to the retro Volkswagen van. A cart whose
  // `requires` names the pack stays locked until the pack is owned,
  // whatever the wallet holds.
  {
    id: 'brand-pack',
    kind: 'pack',
    name: 'Brand Car Pack',
    effect: 'Unlocks six brand carts for sale',
    cost: 10000,
    icon: 'car'
  },
  {
    id: 'brand-tesla',
    kind: 'cart',
    skinId: 'tesla',
    name: 'Tesla',
    cost: 7000,
    requires: 'brand-pack'
  },
  {
    id: 'brand-volvo',
    kind: 'cart',
    skinId: 'volvo',
    name: 'Volvo',
    cost: 6000,
    requires: 'brand-pack'
  },
  {
    id: 'brand-lynk',
    kind: 'cart',
    skinId: 'lynk',
    name: 'Lynk & Co',
    cost: 6500,
    requires: 'brand-pack'
  },
  {
    id: 'brand-jeep',
    kind: 'cart',
    skinId: 'jeep',
    name: 'Jeep',
    cost: 6000,
    requires: 'brand-pack'
  },
  {
    id: 'brand-ferrari',
    kind: 'cart',
    skinId: 'ferrari',
    name: 'Ferrari',
    cost: 8500,
    requires: 'brand-pack'
  },
  {
    id: 'brand-vw',
    kind: 'cart',
    skinId: 'vw',
    name: 'Volkswagen',
    cost: 6000,
    requires: 'brand-pack'
  }
];

// How much a tune-up part changes the cart once it is bought: the share the
// gear set adds to its top speed, the share the suspension takes off its
// body's roll in corners, and the share the frame adds to its acceleration.
const TUNING = { gears: 1.08, suspension: 0.68, frame: 1.2 };

function defaultShop() {
  return { wallet: 0, owned: [] };
}

/// The wallet and the items bought, read from the device.
function loadShop() {
  const state = defaultShop();
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (Number.isFinite(saved.wallet) && saved.wallet > 0) {
        state.wallet = Math.floor(saved.wallet);
      }
      if (Array.isArray(saved.owned)) {
        for (const id of saved.owned) {
          if (SHOP_ITEMS.some((item) => item.id === id) && !state.owned.includes(id)) {
            state.owned.push(id);
          }
        }
      }
    }
  } catch {
    // No store, or a damaged one: an empty wallet and nothing bought yet,
    // which is better than no shop at all.
  }
  return state;
}

function saveShop(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // The wallet and the purchases simply are not remembered next time.
  }
}

/// The style points in the wallet right now.
export function loadWallet() {
  return loadShop().wallet;
}

/// Whether an item has been bought in the clubhouse.
export function ownsItem(id) {
  return loadShop().owned.includes(id);
}

/// Whether an unlock is open: something nothing locks is open from the start,
/// and what the shop sells opens the moment it is bought.
export function isUnlocked(unlock) {
  return !unlock || ownsItem(unlock);
}

/// How many points an item is still missing: its price less the wallet, never
/// less than nothing.
export function missingPoints(item) {
  return Math.max(0, item.cost - loadWallet());
}

/// Whether a Club Shield has ever been lifted in the pitch knockout: the
/// first one unlocks the Club Champion paint.
export function hasClubShield() {
  return loadKnockout().shields > 0;
}

/// Whether an item is one a Club Shield unlocks that the player has not
/// lifted a shield for yet: its card is dimmed and unpressable until then.
export function shieldLocked(item) {
  return Boolean(item && item.shield) && !hasClubShield() && !ownsItem(item.id);
}

/// The pack an item still needs before it can be bought: the pack it names
/// while that pack is not owned yet, or null when it needs none or already
/// has its pack.
export function missingPack(item) {
  if (!item || !item.requires || ownsItem(item.requires)) return null;
  return SHOP_ITEMS.find((entry) => entry.id === item.requires) ?? null;
}

/// Banks the style points a finished race scored into the wallet, and returns
/// the wallet. A race that scored nothing banks nothing.
export function bankStylePoints(points) {
  const banked = Math.max(0, Math.floor(points));
  const state = loadShop();
  if (banked > 0) {
    state.wallet += banked;
    saveShop(state);
  }
  return state.wallet;
}

/// Spends style points out of the wallet if the wallet covers them, and says
/// whether it did: the tuning garage buys its upgrades with them. A wallet
/// short of the points is left exactly as it was.
export function spendStylePoints(points) {
  const price = Math.max(0, Math.floor(points));
  if (price <= 0) return false;
  const state = loadShop();
  if (state.wallet < price) return false;
  state.wallet -= price;
  saveShop(state);
  return true;
}

/// Buys an item out of the wallet: spends its price and keeps it owned.
/// Returns { ok, wallet }: `ok` is false when the item is already owned, its
/// pack is not bought yet, or the wallet cannot cover its price.
export function buyItem(id) {
  const item = SHOP_ITEMS.find((entry) => entry.id === id);
  const state = loadShop();
  if (
    !item || state.owned.includes(id) || state.wallet < item.cost
    || (item.requires && !state.owned.includes(item.requires))
    || (item.shield && !hasClubShield())
  ) {
    return { ok: false, wallet: state.wallet };
  }
  state.wallet -= item.cost;
  state.owned.push(id);
  saveShop(state);
  return { ok: true, wallet: state.wallet };
}

/// Unlocks everything the clubhouse keeps at once: every pack and every
/// cart, driver's cap, horn tone, livery and tune-up part in the shop is
/// owned, with the wallet left as it is. Returns whether anything was
/// newly unlocked.
export function unlockEverything() {
  const state = loadShop();
  let changed = false;
  for (const item of SHOP_ITEMS) {
    if (!state.owned.includes(item.id)) {
      state.owned.push(item.id);
      changed = true;
    }
  }
  if (changed) saveShop(state);
  return changed;
}

/// How much the parts bought in the clubhouse tune the cart: the share the
/// gear set adds to its top speed, the share the suspension takes off its
/// body's roll in corners, and the share the frame adds to its acceleration.
/// Each is 1 until its part is bought, and stays with the cart in every race
/// — single, championship, time attack and free drive alike.
export function loadTuning() {
  const owned = loadShop().owned;
  const share = (id, factor) => (owned.includes(id) ? factor : 1);
  return {
    topSpeed: share('part-gears', TUNING.gears),
    roll: share('part-suspension', TUNING.suspension),
    accel: share('part-frame', TUNING.frame)
  };
}
