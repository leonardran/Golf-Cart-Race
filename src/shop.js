// The clubhouse's pro shop: the style points banked in a wallet kept on the
// device, and the things the shop sells for them. A race banks the style
// points it scored as it crosses the line, and buying an item spends its price
// out of the wallet. Cart paints, drivers' caps and horn tones are the
// shelves: a bought item stays owned between sessions, its cart, driver or
// sound opens up straight away and is remembered next time.
//
// Guarded the way src/records.js guards its own: no store simply means the
// wallet and the purchases last for this session only.

const STORAGE_KEY = 'golf-cart-race/shop-v1';

// What the shelves sell, in the order the shop shows them. `cost` is in style
// points: a good drifting race banks a few of these. A cart paint unlocks the
// cart it paints, a driver's cap the driver who wears it, and a horn tone the
// sound the cart's horn blows (see src/models/skins.js, src/models/monkeys.js
// and src/sfx.js).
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
  }
];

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

/// Buys an item out of the wallet: spends its price and keeps it owned.
/// Returns { ok, wallet }: `ok` is false when the item is already owned or the
/// wallet cannot cover its price.
export function buyItem(id) {
  const item = SHOP_ITEMS.find((entry) => entry.id === id);
  const state = loadShop();
  if (!item || state.owned.includes(id) || state.wallet < item.cost) {
    return { ok: false, wallet: state.wallet };
  }
  state.wallet -= item.cost;
  state.owned.push(id);
  saveShop(state);
  return { ok: true, wallet: state.wallet };
}
