// The clubhouse's tuning garage: permanent upgrades for the cart bought with
// style points, across three tracks — Motor for top speed, Tyres for grip and
// drift, and Springs for landings and bumps. Each track has three levels,
// each level costs more than the last, and what is bought is kept on the
// device between sessions and carried into every race and the pitch. The
// gains are deliberately modest, so the courses still drive as they do.
//
// Guarded the way src/records.js guards its own: no store simply means the
// upgrades last for this session only.

import { loadWallet, spendStylePoints } from './shop.js';

const STORAGE_KEY = 'golf-cart-race/garage-v1';
export const GARAGE_MAX_LEVEL = 3;

// The three tracks of the garage, in the order its cards are shown: what the
// track is called, what it does to the cart, the symbol it is drawn with and
// what each of its three levels costs in style points.
export const GARAGE_TRACKS = [
  {
    id: 'motor',
    name: 'Motor',
    effect: 'Top speed',
    icon: 'cog',
    costs: [1800, 3200, 5000]
  },
  {
    id: 'tyres',
    name: 'Tyres',
    effect: 'Grip and drift',
    icon: 'disc',
    costs: [1500, 2800, 4500]
  },
  {
    id: 'springs',
    name: 'Springs',
    effect: 'Landings and bumps',
    icon: 'waves',
    costs: [1200, 2400, 3800]
  }
];

// The board of a session with no store at all: it lives in memory, so a
// browser that refuses storage still keeps its upgrades for the session.
let memory = null;

/// The track a garage card stands for, or undefined for a track not on the
/// list.
export function garageTrack(id) {
  return GARAGE_TRACKS.find((track) => track.id === id);
}

/// A level cleaned to what the garage reads: a whole number from 0 to the
/// top level.
function cleanLevel(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(GARAGE_MAX_LEVEL, Math.max(0, Math.floor(value)));
}

/// The levels as a board, with every track present whatever the store held.
function cleanBoard(data) {
  const levels = {};
  for (const track of GARAGE_TRACKS) {
    levels[track.id] = cleanLevel(data && data[track.id]);
  }
  return levels;
}

function readSaved() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    return cleanBoard(data);
  } catch {
    // No store, or a damaged one: the upgrades fall back to the session's.
    return null;
  }
}

function saveLevels(levels) {
  memory = { ...levels };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(levels));
  } catch {
    // No store: the upgrades simply last for this session only.
  }
}

/// The upgrades bought on the device: how many levels of each track — motor,
/// tyres and springs — from 0 to GARAGE_MAX_LEVEL.
export function loadGarage() {
  return readSaved() ?? (memory ? cleanBoard(memory) : cleanBoard(null));
}

/// The style points the next level of a track costs, or null when the track
/// is already at its top level.
export function garageCost(trackId) {
  const track = garageTrack(trackId);
  if (!track) return null;
  const level = loadGarage()[track.id];
  return level >= GARAGE_MAX_LEVEL ? null : track.costs[level];
}

/// Buys the next level of a track out of the wallet and returns what came of
/// it: `ok` is false when the track is at its top level or the wallet cannot
/// cover the cost, and `level` is the track's level after the purchase.
export function buyUpgrade(trackId) {
  const track = garageTrack(trackId);
  const levels = loadGarage();
  if (!track) return { ok: false, level: 0, cost: 0, wallet: loadWallet() };
  const level = levels[track.id];
  if (level >= GARAGE_MAX_LEVEL) {
    return { ok: false, level, cost: 0, wallet: loadWallet() };
  }
  const cost = track.costs[level];
  if (!spendStylePoints(cost)) {
    return { ok: false, level, cost, wallet: loadWallet() };
  }
  levels[track.id] = level + 1;
  saveLevels(levels);
  return { ok: true, level: level + 1, cost, wallet: loadWallet() };
}

/// How the upgrades bought in the garage tune the cart, read whenever a race
/// or the pitch is built: the share the motor adds to the top speed, the
/// share the tyres add to the grip and take off the sideways slip of a
/// drift, and the share the springs soften the slam of a landing and the
/// heave of a bump by (also the body's lean on the pitch). Every share is 1
/// at level 0, and stays modest at the top level.
export function loadGarageEffects() {
  const levels = loadGarage();
  const motor = levels.motor;
  const tyres = levels.tyres;
  const springs = levels.springs;
  return {
    topSpeed: 1 + motor * 0.015,
    grip: 1 + tyres * 0.02,
    drift: 1 - tyres * 0.04,
    landing: 1 - springs * 0.12,
    bump: 1 - springs * 0.12,
    lean: 1 - springs * 0.12
  };
}
