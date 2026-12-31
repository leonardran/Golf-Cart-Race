// The wildlife guide: the creatures that live round each course — the ducks
// and herons at the ponds, the geese and pheasants in the grass, the sheep in
// their field, the rabbits in the rough, the butterflies over the fringes,
// the buzzard wheeling overhead and the birds roosting in the trees — with
// the ones the player has driven close to ticked off, course by course, on
// the device.
//
// A sighting is the race's own: the guide only reads what has been noted
// (see src/scenes/PlayScene.js). Guarded the way src/records.js guards its
// own: no store simply means the sightings last for this session only.

const STORAGE_KEY = 'golf-cart-race/wildlife-v1';

/// The creatures every course keeps, in the order the guide lists them, with
/// how near the cart has to drive to spot one: metres to the creature itself,
/// or to the tree the birds roost in.
export const WILDLIFE = [
  { id: 'ducks', name: 'Ducks', reach: 18 },
  { id: 'geese', name: 'Geese', reach: 12 },
  { id: 'sheep', name: 'Sheep', reach: 10 },
  { id: 'butterflies', name: 'Butterflies', reach: 9 },
  { id: 'buzzard', name: 'Buzzard', reach: 25 },
  { id: 'birds', name: 'Birds', reach: 12 },
  { id: 'rabbits', name: 'Rabbits', reach: 10 },
  { id: 'herons', name: 'Herons', reach: 18 },
  { id: 'pheasants', name: 'Pheasants', reach: 12 }
];

export const WILDLIFE_COUNT = WILDLIFE.length;

const IDS = new Set(WILDLIFE.map((creature) => creature.id));

/// One course's sightings, whatever the store happens to hold: the known
/// creatures spotted, once each.
function cleanSightings(entry) {
  if (!Array.isArray(entry)) return [];
  const spotted = [];
  for (const id of entry) {
    if (IDS.has(id) && !spotted.includes(id)) spotted.push(id);
  }
  return spotted;
}

/// Every course's sightings, keyed by the course they were made on.
function readAll() {
  const all = {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return all;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return all;
    if (data.courses && typeof data.courses === 'object') {
      for (const key of Object.keys(data.courses)) {
        const entry = data.courses[key];
        if (Array.isArray(entry)) all[key] = cleanSightings(entry);
      }
    }
  } catch {
    // No store, or a damaged one: no sightings yet.
  }
  return all;
}

function write(all) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ courses: all }));
  } catch {
    // No store: the sightings last for this session only.
  }
}

/// The creatures spotted so far on one course, as the guide reads them: none
/// at all on a course the player has not yet met anything on.
export function loadSightings(courseIndex = 0) {
  return readAll()[String(courseIndex)] ?? [];
}

/// Notes a creature the player has driven close to on a course. A sighting
/// already kept is left as it was; a fresh one is written on the device and
/// makes this return true.
export function recordSighting(courseIndex, id) {
  if (!IDS.has(id)) return false;
  const all = readAll();
  const key = String(courseIndex);
  const spotted = all[key] ?? [];
  if (spotted.includes(id)) return false;
  spotted.push(id);
  all[key] = spotted;
  write(all);
  return true;
}
