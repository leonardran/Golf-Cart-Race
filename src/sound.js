// The sound switch: one place that keeps whether the game is silent, the
// speaker button every screen has in its corner, and the K key beside it.
// Every sound the game plays — the wind, the birdsong, the motor, the skid,
// the horn, the pickups, the start ticks and the tune — runs through one
// master gain (see src/sfx.js), so turning it down turns them all off, and
// turning it back up brings every one of them back exactly as it was. The
// choice is kept on the device between sessions.

import { addButton } from './hud.js';
import { setAudioMuted } from './sfx.js';

const STORAGE_KEY = 'golf-cart-race:muted';

function loadMuted() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'muted';
  } catch {
    // Storage refused: the sound is on for this session.
    return false;
  }
}

let muted = loadMuted();
// The master gain reads the choice as soon as the context it belongs to exists.
setAudioMuted(muted);

export function isMuted() {
  return muted;
}

/// Turns every sound off, or brings it all back exactly as it was: the master
/// gain is shut or opened, and the choice is kept on the device.
export function toggleMuted() {
  muted = !muted;
  setAudioMuted(muted);
  try {
    window.localStorage.setItem(STORAGE_KEY, muted ? 'muted' : 'on');
  } catch {
    // Storage refused: the choice lasts for this session.
  }
  for (const button of buttons) {
    if (!button.isConnected) {
      buttons.delete(button);
      continue;
    }
    button.style.backgroundImage = `var(--icon-${muted ? 'volume-x' : 'volume-2'})`;
    button.setAttribute('aria-label', muted ? 'Turn the sound on' : 'Turn the sound off');
    button.setAttribute('aria-pressed', String(muted));
  }
  return muted;
}

// The speaker buttons on screen, kept so the key beside one refreshes the
// icon of every other. A scene that is torn down takes its button with it.
const buttons = new Set();

/// A speaker button for the corner of a screen: it turns every sound off and
/// shows a speaker crossed out while the game is silent, and pressing it
/// again brings the sound back. The scene registers `volume-2` and `volume-x`
/// in its own ink alongside its other symbols.
export function addMuteButton(style = {}) {
  const button = addButton({
    icon: muted ? 'volume-x' : 'volume-2',
    label: muted ? 'Turn the sound on' : 'Turn the sound off',
    onPress: () => toggleMuted(),
    style
  });
  button.setAttribute('aria-pressed', String(muted));
  buttons.add(button);
  return button;
}
