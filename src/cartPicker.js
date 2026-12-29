// The cart screen: every cart in src/models/skins.js on a card of its own,
// opened from the start screen, so what the player drives is chosen on a
// screen made for it rather than in a strip under the title. A cart the
// clubhouse still keeps locked (see src/shop.js) is left out until it is
// bought.
//
// A mouse passing over a card shows its cart on the pad at once, before
// anything is clicked (`onPreview`), and the cart picked comes back when the
// mouse leaves the cards (`onPreviewEnd`). A touch screen has no hover, so
// there a tap alone chooses.

import { CART_SKINS, BODY_LABELS } from './models/skins.js';
import { isUnlocked } from './shop.js';
import { ChoiceScreen } from './choiceScreen.js';

export class CartPicker {
  constructor({ onPick, onNext, onBack, onPreview, onPreviewEnd }) {
    this.onPick = onPick;
    this.onNext = onNext;
    this.onPreview = onPreview;
    this.onPreviewEnd = onPreviewEnd;
    this.cards = new Map();
    this.current = null;
    this.shown = '';

    this.screen = new ChoiceScreen({
      title: 'Choose your cart',
      hint: 'Tap a cart to drive it and go on',
      onBack
    });

    this.refresh();
  }

  /// Puts a card on the screen for every cart the player can drive now. The
  /// cards are built again only when that set has changed — a cart just
  /// bought appears on the next open — so opening the screen touches no DOM
  /// on an ordinary visit.
  refresh() {
    const key = CART_SKINS.map((skin) => (isUnlocked(skin.unlock) ? '1' : '0')).join('');
    if (key === this.shown) return;
    this.shown = key;
    this.cards.clear();
    this.screen.grid.replaceChildren();
    for (const skin of CART_SKINS) {
      if (isUnlocked(skin.unlock)) this.screen.grid.appendChild(this.card(skin));
    }
  }

  card(skin) {
    const button = document.createElement('button');
    button.className = 'choice-card';
    button.type = 'button';
    const kind = BODY_LABELS[skin.body] ?? 'Cart';
    button.setAttribute('aria-label', `${skin.name}, ${kind}`);

    // The chip is the cart in its own colours: the roof over the body, with
    // the livery band along the bottom, so the list reads as the carts look
    // on the course.
    const chip = document.createElement('span');
    chip.className = 'choice-card-chip';

    const roof = document.createElement('span');
    roof.className = 'choice-card-roof';
    roof.style.background = skin.roof;

    const paint = document.createElement('span');
    paint.className = 'choice-card-body';
    paint.style.background = skin.paint;

    const band = document.createElement('span');
    band.className = 'choice-card-band';
    band.style.background = skin.accent;

    chip.append(roof, paint, band);

    const name = document.createElement('span');
    name.className = 'choice-card-name';
    name.textContent = skin.name;

    const label = document.createElement('span');
    label.className = 'choice-card-kind';
    label.textContent = kind;

    button.append(chip, name, label);
    // A mouse over the card shows its cart on the pad straight away, before
    // it is clicked; leaving the card puts the cart picked back on the pad.
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') this.onPreview?.(skin.id);
    });
    button.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse') this.onPreviewEnd?.();
    });
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.pick(skin.id);
    });

    this.cards.set(skin.id, button);
    return button;
  }

  /// A card tapped: the cart becomes the one the player drives, and the
  /// screen goes on to the choice after it.
  pick(id) {
    this.onPick?.(id);
    this.screen.hide();
    this.onNext?.();
  }

  /// The arrow keys step through the carts the player can drive, applying
  /// each as it is reached, so every cart can be seen on the pad in turn.
  step(delta) {
    const list = CART_SKINS.filter((skin) => isUnlocked(skin.unlock));
    const index = list.findIndex((skin) => skin.id === this.current);
    const next = list[(index + delta + list.length) % list.length];
    this.onPick?.(next.id);
  }

  /// Marks the cart being driven, without opening the screen.
  select(id) {
    this.current = id;
    for (const [key, card] of this.cards) {
      const selected = key === id;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  }

  /// Opens the screen with the cart being driven already ringed, and with a
  /// cart just bought in the grid.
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
