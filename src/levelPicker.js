// The level screen: Easy, Standard and Pro from src/settings.js on a card of
// each, opened from the start screen, so the level is chosen on a screen
// that has the room to say what each one changes about the race.

import { DIFFICULTY_LEVELS, DIFFICULTY_ORDER } from './settings.js';
import { ChoiceScreen } from './choiceScreen.js';

/// What a level does to the race, in the player's own words: the top speed it
/// gives the cart, how it steers, and how costly a crash is.
function levelDetail(level) {
  const parts = [
    `${level.maxSpeed} m/s top speed`,
    level.steerAssist > 0 ? 'steering assist' : 'firm handling'
  ];
  if (!level.guideArrow) parts.push('no guide arrow');
  if (level.crashKeep >= 0.4) parts.push('gentle crashes');
  else if (level.crashKeep >= 0.25) parts.push('harder crashes');
  else parts.push('hard crashes');
  return parts.join(' · ');
}

export class LevelPicker {
  constructor({ onPick, onNext, onBack }) {
    this.onPick = onPick;
    this.onNext = onNext;
    this.cards = new Map();
    this.current = null;

    this.screen = new ChoiceScreen({
      title: 'Choose your level',
      hint: 'Tap a level to race at it and go on',
      onBack
    });

    for (const key of DIFFICULTY_ORDER) {
      this.screen.grid.appendChild(this.card(DIFFICULTY_LEVELS[key], key));
    }
  }

  card(level, key) {
    const index = DIFFICULTY_ORDER.indexOf(key);
    const button = document.createElement('button');
    button.className = 'choice-card';
    button.type = 'button';
    const detail = levelDetail(level);
    button.setAttribute('aria-label', `${level.name}: ${detail}`);

    // The bars rise with the level, the one raced at filled in gold, so a
    // glance says how hard the level is before the words do.
    const bars = document.createElement('span');
    bars.className = 'choice-card-bars';
    DIFFICULTY_ORDER.forEach((_, i) => {
      const bar = document.createElement('span');
      bar.className = 'choice-card-bar' + (i === index ? ' is-on' : '');
      bars.appendChild(bar);
    });

    const name = document.createElement('span');
    name.className = 'choice-card-name';
    name.textContent = level.name;

    const kind = document.createElement('span');
    kind.className = 'choice-card-kind';
    kind.textContent = detail;

    button.append(bars, name, kind);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.pick(key);
    });

    this.cards.set(key, button);
    return button;
  }

  /// A card tapped: the level becomes the one races are run at, and the
  /// screen goes on to the choice after it.
  pick(key) {
    this.onPick?.(key);
    this.screen.hide();
    this.onNext?.();
  }

  /// The arrow keys step through the levels, applying each as it is reached.
  step(delta) {
    const index = DIFFICULTY_ORDER.indexOf(this.current);
    const count = DIFFICULTY_ORDER.length;
    this.onPick?.(DIFFICULTY_ORDER[(index + delta + count) % count]);
  }

  /// Marks the level being raced at, without opening the screen.
  select(key) {
    this.current = key;
    for (const [level, card] of this.cards) {
      const selected = level === key;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  }

  /// Opens the screen with the level in use already ringed.
  show(key) {
    this.select(key);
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
