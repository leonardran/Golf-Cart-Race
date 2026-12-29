// The ghost and tilt screen: the ghost of the course's best run turned on or
// off, and the phone's Tilt steering turned on or off, on a card of each —
// the Tilt switch sits beside the Ghost switch. It is one of the setup's
// choices, asked before the series the race is run in: a ghost turned on is
// chased round the course and one turned off is not (a time attack always
// races the ghost and a free drive keeps none, whatever is picked here, see
// src/scenes/PlayScene.js); tilt turned on steers the cart by leaning the
// phone, and off — the default — steers with the stick and the keys (see
// src/tilt.js).
//
// A device without a motion sensor keeps tilt off: its Tilt on card is
// dimmed and unpressable, and the arrow keys step past it. Turning tilt on
// asks the browser for the phone's motion on the first touch; a refused
// permission leaves it off and the screen waits on the choice, so the
// player sees it did not take.

import { ChoiceScreen } from './choiceScreen.js';
import { isTiltAvailable, loadTiltOn } from './tilt.js';
import { hasTouchScreen } from './controls.js';

// The switches in the order the arrow keys step through them: the ghost on
// and off, then tilt on and off.
const OPTIONS = [
  { tilt: false, on: true },
  { tilt: false, on: false },
  { tilt: true, on: true },
  { tilt: true, on: false }
];

export class GhostPicker {
  constructor({ onPick, onNext, onBack, onTilt }) {
    this.onPick = onPick;
    this.onNext = onNext;
    this.onTilt = onTilt;
    this.current = true;
    this.tilt = loadTiltOn();
    this.focused = 0;
    this.cards = new Map();
    this.tiltCards = new Map();

    this.screen = new ChoiceScreen({
      title: 'Ghost & tilt',
      hint: 'Tap a switch to turn it on or off',
      onBack
    });

    this.ghostCard(true, 'Ghost on', 'Chase this course\'s best run');
    this.ghostCard(false, 'Ghost off', 'Race with no ghost to chase');
    this.tiltCard(true, 'Tilt on', isTiltAvailable()
      ? 'Lean your phone left or right to steer'
      : 'No motion sensor on this device');
    this.tiltCard(false, 'Tilt off', hasTouchScreen()
      ? 'Steer with the stick and the keys'
      : 'Steer with the keys');
  }

  ghostCard(on, name, detail) {
    const button = document.createElement('button');
    button.className = 'choice-card';
    button.type = 'button';
    button.setAttribute('aria-label', `${name}: ${detail}`);

    // The chip is the ghost itself — the pale blue of the best line it
    // chases, or a dimmer one while it is off — with its blob in the middle.
    const chip = document.createElement('span');
    chip.className = `choice-card-chip series-chip-${on ? 'ghost-on' : 'ghost-off'}`;
    const blob = document.createElement('span');
    blob.className = 'series-ghost-blob';
    chip.appendChild(blob);

    const title = document.createElement('span');
    title.className = 'choice-card-name';
    title.textContent = name;

    const line = document.createElement('span');
    line.className = 'choice-card-kind';
    line.textContent = detail;

    button.append(chip, title, line);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.pick(on);
    });

    this.screen.grid.appendChild(button);
    this.cards.set(on, button);
  }

  tiltCard(on, name, detail) {
    const button = document.createElement('button');
    button.className = 'choice-card';
    button.type = 'button';
    button.setAttribute('aria-label', `${name}: ${detail}`);
    // A device without a motion sensor keeps the choice off: its Tilt on
    // card cannot be pressed.
    if (on && !isTiltAvailable()) button.disabled = true;

    // The chip is a phone: leant to one side for the tilt it reads, and
    // standing square and dim while it is off.
    const chip = document.createElement('span');
    chip.className = `choice-card-chip series-chip-${on ? 'tilt-on' : 'tilt-off'}`;
    const phone = document.createElement('span');
    phone.className = 'series-tilt-phone';
    chip.appendChild(phone);

    const title = document.createElement('span');
    title.className = 'choice-card-name';
    title.textContent = name;

    const line = document.createElement('span');
    line.className = 'choice-card-kind';
    line.textContent = detail;

    button.append(chip, title, line);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.pickTilt(on);
    });

    this.screen.grid.appendChild(button);
    this.tiltCards.set(on, button);
  }

  /// A ghost card tapped: the ghost is turned on or off, and the setup goes
  /// on to the choice after it.
  pick(on) {
    this.focused = on ? 0 : 1;
    this.onPick?.(on);
    this.screen.hide();
    this.onNext?.();
  }

  /// A tilt card tapped, or stepped to with the arrow keys: the phone asks
  /// for its motion on the first touch where the browser wants asking.
  /// Taken, the choice is kept and the setup goes on; refused — or a device
  /// without a motion sensor — it stays off and the screen waits on the
  /// switch, so the player sees it did not take.
  async pickTilt(on, stepping = false) {
    const ok = await this.onTilt?.(on);
    this.focused = on ? 2 : 3;
    if (on && ok === false) {
      this.select(this.current, false);
      return false;
    }
    this.select(this.current, on);
    if (!stepping) {
      this.screen.hide();
      this.onNext?.();
    }
    return true;
  }

  /// The arrow keys step through the switches, applying each as it is
  /// reached: the ghost on and off, then tilt on and off — a device with
  /// no motion sensor steps past tilt on.
  step(delta) {
    let index = this.focused;
    for (let n = 0; n < OPTIONS.length; n++) {
      index = (index + delta + OPTIONS.length) % OPTIONS.length;
      const option = OPTIONS[index];
      if (option.tilt && option.on && !isTiltAvailable()) continue;
      this.focused = index;
      if (option.tilt) this.pickTilt(option.on, true);
      else this.onPick?.(option.on);
      return;
    }
  }

  /// Marks the ghost and tilt as they are turned, without opening the
  /// screen.
  select(on, tilt = this.tilt) {
    this.current = Boolean(on);
    this.tilt = Boolean(tilt);
    for (const [key, card] of this.cards) {
      const selected = key === this.current;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
    for (const [key, card] of this.tiltCards) {
      const selected = key === this.tilt;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  }

  /// Opens the screen with the ghost and tilt as they are turned already
  /// ringed.
  show(on, tilt = loadTiltOn()) {
    this.select(on, tilt);
    this.focused = on ? 0 : 1;
    this.screen.show();
  }

  hide() {
    this.screen.hide();
  }

  get isOpen() {
    return this.screen.isOpen;
  }

  dispose() {
    this.screen.dispose();
  }
}
