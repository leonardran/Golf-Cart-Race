// The driver screen: every monkey in src/models/monkeys.js on a card of its
// own, opened from the start screen, so who sits at the wheel is chosen on a
// screen made for it rather than in a strip under the cart's. A driver the
// clubhouse still keeps locked (see src/shop.js) is left out until the item
// that unlocks them is bought.
//
// A mouse passing over a card shows its driver at the wheel of the cart on the
// pad at once, before anything is clicked (`onPreview`), and the driver picked
// comes back when the mouse leaves the cards (`onPreviewEnd`). A touch screen
// has no hover, so there a tap alone chooses.

import { MONKEYS } from './models/monkeys.js';
import { isUnlocked } from './shop.js';
import { ChoiceScreen } from './choiceScreen.js';

export class MonkeyPicker {
  constructor({ onPick, onNext, onBack, onPreview, onPreviewEnd }) {
    this.onPick = onPick;
    this.onNext = onNext;
    this.onBack = onBack;
    this.onPreview = onPreview;
    this.onPreviewEnd = onPreviewEnd;
    this.cards = new Map();
    this.current = null;
    this.shown = '';

    this.screen = new ChoiceScreen({
      title: 'Choose your driver',
      hint: 'Tap a driver to put them at the wheel and go on',
      onBack
    });

    this.refresh();
  }

  /// Puts a card on the screen for every driver the player can race as now.
  /// The cards are built again only when that set has changed — a driver
  /// just unlocked appears on the next open — so opening the screen touches
  /// no DOM on an ordinary visit.
  refresh() {
    const key = MONKEYS.map((monkey) => (isUnlocked(monkey.unlock) ? '1' : '0')).join('');
    if (key === this.shown) return;
    this.shown = key;
    this.cards.clear();
    this.screen.grid.replaceChildren();
    for (const monkey of MONKEYS) {
      if (isUnlocked(monkey.unlock)) this.screen.grid.appendChild(this.card(monkey));
    }
  }

  card(monkey) {
    const button = document.createElement('button');
    button.className = 'choice-card';
    button.type = 'button';
    button.setAttribute('aria-label', monkey.name);

    // The face is the monkey itself: its fur, the cap over its brows and the
    // polo at its chin, so the list reads as who is at the wheel.
    const face = document.createElement('span');
    face.className = 'choice-card-face';
    face.style.background = monkey.fur;

    const cap = document.createElement('span');
    cap.className = 'choice-card-face-cap';
    cap.style.background = monkey.cap;

    const shirt = document.createElement('span');
    shirt.className = 'choice-card-face-shirt';
    shirt.style.background = monkey.shirt;

    face.append(cap, shirt);

    const name = document.createElement('span');
    name.className = 'choice-card-name';
    name.textContent = monkey.name;

    const kind = document.createElement('span');
    kind.className = 'choice-card-kind';
    kind.textContent = 'Driver';

    button.append(face, name, kind);
    // A mouse over the card puts its driver at the wheel of the cart on the
    // pad straight away, before it is clicked; leaving the card puts the
    // driver picked back in the seat.
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') this.onPreview?.(monkey.id);
    });
    button.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse') this.onPreviewEnd?.();
    });
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.pick(monkey.id);
    });

    this.cards.set(monkey.id, button);
    return button;
  }

  /// A card tapped: the driver becomes the monkey at the wheel, and the
  /// screen goes on to the choice after it.
  pick(id) {
    this.onPick?.(id);
    this.screen.hide();
    this.onNext?.();
  }

  /// The arrow keys step through the drivers the player can race as,
  /// applying each as it is reached, so every driver can be seen on the pad
  /// in turn.
  step(delta) {
    const list = MONKEYS.filter((monkey) => isUnlocked(monkey.unlock));
    const index = list.findIndex((monkey) => monkey.id === this.current);
    const next = list[(index + delta + list.length) % list.length];
    this.onPick?.(next.id);
  }

  /// Marks the driver being raced with, without opening the screen.
  select(id) {
    this.current = id;
    for (const [key, card] of this.cards) {
      const selected = key === id;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  }

  /// Opens the screen with the driver at the wheel already ringed, and with
  /// a driver just unlocked in the grid.
  show(id) {
    this.refresh();
    this.select(id);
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
