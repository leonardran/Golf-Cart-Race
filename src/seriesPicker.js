// The series screen: one race on the course the player picks, a
// championship over every course in turn, a time attack against the
// course's best line, or a free drive to learn the course with no clock.
// The last choice of the setup, so picking it starts the race. Built from
// DOM like the rest of the HUD — a series is a card, not a raycast.

import { ChoiceScreen } from './choiceScreen.js';
import { COURSE_COUNT, courseName } from './course/layout.js';
import { loadCup } from './cup.js';

const SERIES = ['single', 'cup', 'time', 'free'];

const SERIES_NAMES = {
  single: 'Single race',
  cup: 'Championship',
  time: 'Time attack',
  free: 'Free drive'
};

export class SeriesPicker {
  constructor({ onPick, onNext, onBack }) {
    this.onPick = onPick;
    this.onNext = onNext;
    this.current = 'single';
    this.cards = new Map();

    this.screen = new ChoiceScreen({
      title: 'Choose your series',
      hint: 'Tap a series to race at it',
      onBack
    });

    this.card('single', 'Single race');
    this.card('cup', 'Championship');
    this.card('time', 'Time attack');
    this.card('free', 'Free drive');
  }

  card(key, name) {
    const button = document.createElement('button');
    button.className = 'choice-card';
    button.type = 'button';

    // The chip says which series it is before the words do: a single race
    // under the chequered flag, a championship in the cup's gold with its
    // ribbon along the bottom, a time attack in the ghost's pale blue with
    // the line it chases along the bottom, a free drive in an open sunset
    // with the road's own dashed line along the bottom.
    const chip = document.createElement('span');
    chip.className = `choice-card-chip series-chip-${key}`;
    if (key === 'cup') {
      const ribbon = document.createElement('span');
      ribbon.className = 'series-cup-ribbon';
      chip.appendChild(ribbon);
    } else if (key === 'time') {
      const trail = document.createElement('span');
      trail.className = 'series-time-trail';
      chip.appendChild(trail);
    } else if (key === 'free') {
      const road = document.createElement('span');
      road.className = 'series-free-road';
      chip.appendChild(road);
    }

    const title = document.createElement('span');
    title.className = 'choice-card-name';
    title.textContent = name;

    const detail = document.createElement('span');
    detail.className = 'choice-card-kind';

    button.append(chip, title, detail);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.pick(key);
    });

    this.screen.grid.appendChild(button);
    this.cards.set(key, { button, detail });
  }

  /// The championship's own line under its name: where the cup stands, or
  /// what a fresh one is raced over.
  cupDetail() {
    const cup = loadCup();
    if (cup.race > 0 && cup.race < COURSE_COUNT) {
      return `Race ${cup.race + 1} of ${COURSE_COUNT} · ${courseName(cup.race)}`;
    }
    if (cup.race >= COURSE_COUNT) return `All ${COURSE_COUNT} courses · new cup`;
    return `All ${COURSE_COUNT} courses · 4 points for the win`;
  }

  /// A card tapped: the series becomes the one the race is started in, and
  /// the setup goes on — the series is its last choice, so the race starts.
  pick(key) {
    this.onPick?.(key);
    this.screen.hide();
    this.onNext?.();
  }

  /// The arrow keys step through the series, applying each as it is
  /// reached.
  step(delta) {
    const index = SERIES.indexOf(this.current);
    this.onPick?.(SERIES[(index + delta + SERIES.length) % SERIES.length]);
  }

  /// Marks the series in force, without opening the screen.
  select(key) {
    this.current = key;
    const details = {
      single: 'One race on the course you pick',
      cup: this.cupDetail(),
      time: 'Your own best line · no rivals',
      free: 'Learn the course · no clock'
    };
    for (const [k, card] of this.cards) {
      const selected = k === key;
      card.button.classList.toggle('is-selected', selected);
      card.button.setAttribute('aria-pressed', String(selected));
      card.detail.textContent = details[k];
      card.button.setAttribute('aria-label', `${SERIES_NAMES[k]}: ${details[k]}`);
    }
  }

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
