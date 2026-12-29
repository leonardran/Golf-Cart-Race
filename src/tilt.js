// Tilt steering: the player turns the cart on a phone by leaning the phone
// left or right, instead of dragging the stick. The Tilt switch on the start
// screen, beside the Ghost switch, turns it on — off by default and kept
// between sessions. Turning it on asks the browser for the phone's motion on
// the first touch, where the browser wants asking.
//
// The lean is read from where gravity pulls across the screen: a phone held
// upright and level steers straight ahead, leaning its right side down
// steers right and leaning its left side down steers left. The angle the
// phone is held at when the race starts is taken as straight ahead, so a
// comfortable grip is the middle; a gentle lean steers a little and a hard
// one steers full lock. A device without a motion sensor keeps the choice
// off, the stick and the keys still steer as well, and the gas and the
// brake are left as they are. Every read is 0 while the switch is off.

const STORAGE_KEY = 'golf-cart-race:tilt';

// The lean: this far off the grip is full lock, and this little around it
// steers nothing, so a hand that is not quite level goes straight on.
const TILT_FULL = 0.4; // rad of lean from the grip to full lock (~23°)
const TILT_DEAD = 0.035; // rad of lean either side of the grip that steers nothing (~2°)

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const hasTouch = () => window.matchMedia('(any-pointer: coarse)').matches;

/// Whether this device can tilt to steer at all: a touch screen that gets
/// the orientation sensor's events. A desktop with a mouse keeps the choice
/// off.
export function isTiltAvailable() {
  return hasTouch() && typeof window.DeviceOrientationEvent !== 'undefined';
}

function readSaved() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    // No store: the switch starts off, as it does for a first visit.
    return false;
  }
}

function writeSaved(value) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? 'on' : 'off');
  } catch {
    // No store: the choice lasts for this session only.
  }
}

/// Whether tilt steering is on now: turned on at the start screen and the
/// device able to tilt. Off by default.
export function loadTiltOn() {
  return readSaved() && isTiltAvailable();
}

let on = loadTiltOn();
let listening = false;
let hasReading = false;
let calibrated = false;
let roll = 0; // rad: how far the screen's right side is tipped down
let neutral = 0; // rad: the grip the phone is held at, taken as straight ahead
let steer = 0;

/// The screen's right-hand way in the device's own frame: the phone's short
/// side in portrait, and its long side in landscape, turning with the
/// screen's own orientation on the panel.
function screenRight() {
  const angle = screen.orientation && typeof screen.orientation.angle === 'number'
    ? screen.orientation.angle
    : typeof window.orientation === 'number'
      ? ((window.orientation % 360) + 360) % 360
      : 0;
  if (angle === 90) return { x: 0, y: -1, z: 0 };
  if (angle === 180) return { x: -1, y: 0, z: 0 };
  if (angle === 270) return { x: 0, y: 1, z: 0 };
  return { x: 1, y: 0, z: 0 };
}

/// How far the screen's right side is tipped down, in radians, from the
/// angles the device is held at: gravity's pull across the screen's right-
/// hand way. The device's frame is carried up into the world's (x east, y
/// north, z up) by a turn about the device's z, then x, then y; the world's
/// up is left where it is by a turn about it, so beta and gamma are the
/// angles it takes. Leaning the right side down makes it positive.
function rollOf(betaDeg, gammaDeg) {
  const b = (betaDeg * Math.PI) / 180;
  const g = (gammaDeg * Math.PI) / 180;
  const r = screenRight();
  // The screen's right-hand way turned about the device's y by gamma.
  const x = Math.cos(g) * r.x + Math.sin(g) * r.z;
  const y = r.y;
  const z = -Math.sin(g) * r.x + Math.cos(g) * r.z;
  // ... and about the device's x by beta: how much of the way still points
  // up, a right side tipped down being below level.
  const up = Math.sin(b) * y + Math.cos(b) * z;
  return Math.asin(clamp(-up, -1, 1));
}

/// The steer the lean from the grip asks for, written into `steer`.
function measure() {
  if (!on || !hasReading) {
    steer = 0;
    return;
  }
  if (!calibrated) {
    neutral = roll;
    calibrated = true;
  }
  let delta = roll - neutral;
  // Keep to the shortest way round, so a phone tipped far over is not read
  // as a hard lean the other way.
  if (delta > Math.PI) delta -= Math.PI * 2;
  else if (delta < -Math.PI) delta += Math.PI * 2;
  const mag = Math.abs(delta);
  if (mag <= TILT_DEAD) {
    steer = 0;
    return;
  }
  const span = TILT_FULL - TILT_DEAD;
  steer = Math.sign(delta) * Math.min(1, (mag - TILT_DEAD) / span);
}

function onOrientation(event) {
  if (typeof event.beta !== 'number' || typeof event.gamma !== 'number') return;
  roll = rollOf(event.beta, event.gamma);
  hasReading = true;
  measure();
}

function startListening() {
  if (listening) return;
  listening = true;
  window.addEventListener('deviceorientation', onOrientation);
}

function stopListening() {
  if (!listening) return;
  listening = false;
  window.removeEventListener('deviceorientation', onOrientation);
  hasReading = false;
  calibrated = false;
  steer = 0;
}

/// Turns tilt steering on or off. Turning it on asks the browser for the
/// phone's motion on the first touch where the browser wants asking, and
/// the choice is kept between sessions. A device without a motion sensor,
/// or a refused permission, stays off. Returns whether the choice took
/// effect.
export async function setTiltOn(next) {
  if (!next) {
    on = false;
    writeSaved(false);
    stopListening();
    return true;
  }
  if (!isTiltAvailable()) {
    on = false;
    writeSaved(false);
    stopListening();
    return false;
  }
  const Motion = window.DeviceOrientationEvent;
  if (Motion && typeof Motion.requestPermission === 'function') {
    try {
      const granted = await Motion.requestPermission();
      if (granted !== 'granted') {
        on = false;
        writeSaved(false);
        stopListening();
        return false;
      }
    } catch {
      on = false;
      writeSaved(false);
      stopListening();
      return false;
    }
  }
  on = true;
  writeSaved(true);
  startListening();
  return true;
}

/// Takes the angle the phone is held at right now as straight ahead: the
/// race calls this as it is let go, so a comfortable grip is the middle and
/// any lean from there steers. Without a reading yet, the first one to
/// arrive becomes the grip.
export function calibrateTilt() {
  steer = 0;
  if (!on) return;
  if (hasReading) {
    neutral = roll;
    calibrated = true;
  } else {
    calibrated = false;
  }
}

/// The steer the tilt asks for: -1 leant left to 1 leant right, and 0 while
/// the switch is off, before the race's start or with the phone level.
export function tiltSteer() {
  return on ? steer : 0;
}

// A tilt turned on in an earlier session listens from the start.
if (on) startListening();
