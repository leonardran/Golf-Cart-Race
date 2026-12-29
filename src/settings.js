// The difficulty level the player picks on the start screen, remembered
// between sessions, and what each level changes about the race.

const STORAGE_KEY = 'golf-cart-race:difficulty';

export const DIFFICULTY_ORDER = ['easy', 'standard', 'pro'];

// One entry per level:
//   maxSpeed      the cart's top speed in m/s
//   steerAssist   0..1 — how hard the cart corners itself towards the next gate
//   steerResponse how quickly the wheels take lock; higher is firmer
//   crashKeep     the fraction of speed kept through a crash with a tree
//   guideArrow    whether the arrow pointing at the next gate shows
//   rivalPace     how hard the AI rivals push: a factor on the pace they
//                 corner and race at, 1 being the player's own speed
export const DIFFICULTY_LEVELS = {
  easy: {
    key: 'easy',
    name: 'Easy',
    maxSpeed: 10,
    steerAssist: 1,
    steerResponse: 9,
    crashKeep: 0.5,
    guideArrow: true,
    rivalPace: 1
  },
  standard: {
    key: 'standard',
    name: 'Standard',
    maxSpeed: 12,
    steerAssist: 0,
    steerResponse: 12,
    crashKeep: 0.3,
    guideArrow: true,
    rivalPace: 1
  },
  pro: {
    key: 'pro',
    name: 'Pro',
    maxSpeed: 14.5,
    steerAssist: 0,
    steerResponse: 17,
    crashKeep: 0.15,
    guideArrow: false,
    rivalPace: 1
  }
};

/// The settings for the level the player last chose. Falls back to Standard
/// when nothing is stored or storage is unavailable (private browsing).
export function getDifficulty() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && DIFFICULTY_LEVELS[saved]) return DIFFICULTY_LEVELS[saved];
  } catch (error) {
    // Storage denied: the choice simply lasts for this session.
  }
  return DIFFICULTY_LEVELS.standard;
}

/// Remembers a level between sessions. An unknown level is ignored.
export function setDifficulty(key) {
  if (!DIFFICULTY_LEVELS[key]) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, key);
  } catch (error) {
    // Storage denied: the picker still works for this session.
  }
}