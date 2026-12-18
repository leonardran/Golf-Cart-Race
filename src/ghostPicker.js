// The ghost screen: the ghost of the course's best run turned on or off, on a
// card of each. It is one of the setup's choices, asked before the series
// the race is run in: a ghost turned on is chased round the course, and one
// turned off is not. A time attack always races the ghost and a free drive
// keeps none, whatever is picked here (see src/scenes/PlayScene.js).

import { ChoiceScreen } from './choiceScreen.js';

export class GhostPicker {
  constructor({ onPick, onNext, onBack }) {
    this.onPick = onPick;
    this.onNext = onNext;
    this.current = true;
    this.cards = new Map();

    this.screen = new ChoiceScreen({
      title: 'Ghost',
      hint: 'Tap to turn the ghost on or off',
      onBack
    });

    this.card(true, 'Ghost on', 'Chase this course\'s best run');
    this.card(false, 'Ghost off', 'Race with no ghost to chase');
  }

  card(on, name, detail) {
    const button = document.createElement('button');
    button.className = 'choice-card';
    button.type = 'button';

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

  /// A card tapped: the ghost is turned on or off, and the setup goes on to
  /// the choice after it.
  pick(on) {
    this.onPick?.(on);
    this.screen.hide();
    this.onNext?.();
  }

  /// The arrow keys step between on and off, applying each as it is reached:
  /// either arrow turns the ghost the other way.
  step() {
    this.onPick?.(!this.current);
  }

  /// Marks the ghost as it is turned, without opening the screen.
  select(on) {
    this.current = Boolean(on);
    for (const [key, card] of this.cards) {
      const selected = key === this.current;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  }

  /// Opens the screen with the ghost as it is turned already ringed.
  show(on) {
    this.select(on);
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
