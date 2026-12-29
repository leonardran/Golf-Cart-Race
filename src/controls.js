// Driving input from the keyboard and, on a touch screen, a virtual stick. Both
// feed the same intentions: steer (-1 left to 1 right), gas and brake (0 to 1),
// the drift and the wheelie (whether held). A phone with Tilt turned on steers by
// leaning it left or right as well, on top of the stick and the keys.

import { tiltSteer } from './tilt.js';

export const hasTouchScreen = () => window.matchMedia('(any-pointer: coarse)').matches;

// Every key the cart reads while driving. Space and the arrows would otherwise
// scroll the page, and F would open the browser's find.
const DRIVE_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyF'
]);

export class DriveInput {
  constructor() {
    this.held = new Set();
    this.stick = hasTouchScreen() ? new VirtualStick() : null;

    this.onKeyDown = (event) => {
      if (!DRIVE_KEYS.has(event.code)) return;
      // Otherwise Space and the arrow keys also scroll or press on the page.
      event.preventDefault();
      this.held.add(event.code);
    };
    this.onKeyUp = (event) => this.held.delete(event.code);
    // A key held as the page loses the keyboard never sends its keyup.
    this.onBlur = () => this.held.clear();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  has(...codes) {
    return codes.some((code) => this.held.has(code));
  }

  /// Writes the current intentions into `out` and returns it.
  read(out) {
    const keySteer = (this.has('ArrowRight', 'KeyD') ? 1 : 0) - (this.has('ArrowLeft', 'KeyA') ? 1 : 0);
    const keyGas = this.has('ArrowUp', 'KeyW') ? 1 : 0;
    // The brake is S, with the down arrow for the arrow-key layout — Space is
    // the wheelie's own and no longer stops the cart.
    const keyBrake = this.has('ArrowDown', 'KeyS') ? 1 : 0;
    const stick = this.stick;

    // The keys, the stick and a phone leant to one side all steer together,
    // so the keys and the stick still steer while Tilt is turned on.
    out.steer = Math.max(-1, Math.min(1, keySteer + (stick ? stick.x : 0) + tiltSteer()));
    // Up on the stick is gas, down is brake, the same as W and S.
    out.gas = Math.max(keyGas, stick ? Math.max(0, -stick.y) : 0);
    out.brake = Math.max(keyBrake, stick ? Math.max(0, stick.y) : 0);
    // The drift, held on F: only the drift set to hold reads it (see
    // src/driftMode.js); with always drift on the cart slides on every turn.
    out.drift = this.has('KeyF');
    out.wheelie = this.has('Space');
    return out;
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.stick?.dispose();
  }
}

/// A stick on the lower left of the screen. x and y run -1..1, with y positive
/// downwards, as the screen does.
class VirtualStick {
  constructor(parent = document.getElementById('hud')) {
    this.x = 0;
    this.y = 0;
    this.pointerId = null;
    this.maxDistance = 48;

    this.base = document.createElement('div');
    Object.assign(this.base.style, {
      position: 'absolute',
      left: '24px',
      bottom: 'calc(env(safe-area-inset-bottom) + 32px)',
      width: '120px',
      height: '120px',
      borderRadius: '50%',
      background: 'color-mix(in srgb, var(--fg) 14%, transparent)',
      touchAction: 'none'
    });

    this.knob = document.createElement('div');
    Object.assign(this.knob.style, {
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: '52px',
      height: '52px',
      marginLeft: '-26px',
      marginTop: '-26px',
      borderRadius: '50%',
      background: 'color-mix(in srgb, var(--fg) 35%, transparent)'
    });

    this.base.appendChild(this.knob);
    parent.appendChild(this.base);

    this.onDown = (event) => {
      event.preventDefault();
      // Captured and tracked by id, so a thumb that slides off the pad still
      // releases the stick.
      this.pointerId = event.pointerId;
      this.base.setPointerCapture(event.pointerId);
      this.onMove(event);
    };
    this.onMove = (event) => {
      if (event.pointerId !== this.pointerId) return;
      const rect = this.base.getBoundingClientRect();
      let dx = event.clientX - (rect.left + rect.width / 2);
      let dy = event.clientY - (rect.top + rect.height / 2);
      // Clamped to a circle, so diagonals are no faster than the axes.
      const distance = Math.hypot(dx, dy);
      if (distance > this.maxDistance) {
        dx = (dx / distance) * this.maxDistance;
        dy = (dy / distance) * this.maxDistance;
      }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.x = dx / this.maxDistance;
      this.y = dy / this.maxDistance;
    };
    this.onUp = (event) => {
      if (event.pointerId !== this.pointerId) return;
      this.pointerId = null;
      this.knob.style.transform = 'translate(0px, 0px)';
      this.x = 0;
      this.y = 0;
    };

    this.base.addEventListener('pointerdown', this.onDown);
    this.base.addEventListener('pointermove', this.onMove);
    this.base.addEventListener('pointerup', this.onUp);
    this.base.addEventListener('pointercancel', this.onUp);
  }

  dispose() {
    this.base.removeEventListener('pointerdown', this.onDown);
    this.base.removeEventListener('pointermove', this.onMove);
    this.base.removeEventListener('pointerup', this.onUp);
    this.base.removeEventListener('pointercancel', this.onUp);
    this.base.remove();
  }
}
