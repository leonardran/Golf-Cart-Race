// The course screen: every course in src/course/layout.js on a card of its
// own, opened from the start screen, so the course a race runs on is chosen
// on a screen made for it.

import { courseList } from './course/layout.js';
import { ChoiceScreen } from './choiceScreen.js';
import { formatTime, loadRecords } from './records.js';

export class CoursePicker {
  constructor({ onPick, onNext, onBack }) {
    this.onPick = onPick;
    this.onNext = onNext;
    this.cards = new Map();
    this.courses = courseList();
    this.current = 0;

    this.screen = new ChoiceScreen({
      title: 'Choose a course',
      hint: 'Tap a course to race on it and go on',
      onBack
    });

    for (let i = 0; i < this.courses.length; i++) {
      this.screen.grid.appendChild(this.card(i));
    }
  }

  card(index) {
    const course = this.courses[index];
    // The course's own record: its best time on this device, or that it has
    // none yet, so each course's best reads on its card before it is picked.
    const best = loadRecords(index).bestTime;
    const record = best === null ? 'no best yet' : `best ${formatTime(best)}`;
    const button = document.createElement('button');
    button.className = 'choice-card';
    button.type = 'button';
    button.setAttribute('aria-label', `${course.name}, ${course.blurb}, ${record}`);

    // The chip is the course's fairway with its rough along the bottom, so
    // the list reads as the courses look from the cart.
    const chip = document.createElement('span');
    chip.className = 'choice-card-chip choice-card-course';
    chip.style.background = course.fairway;

    const band = document.createElement('span');
    band.className = 'choice-card-course-band';
    band.style.background = course.ground;
    chip.appendChild(band);

    const name = document.createElement('span');
    name.className = 'choice-card-name';
    name.textContent = course.name;

    const kind = document.createElement('span');
    kind.className = 'choice-card-kind';
    kind.textContent = course.blurb;

    const bestLine = document.createElement('span');
    bestLine.className = 'choice-card-best' + (best === null ? ' is-empty' : '');
    bestLine.textContent = best === null ? 'No best yet' : `Best  ${formatTime(best)}`;

    button.append(chip, name, kind, bestLine);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.pick(index);
    });

    this.cards.set(index, button);
    return button;
  }

  /// A card tapped: the course becomes the one races run on, and the screen
  /// goes on to the choice after it.
  pick(index) {
    this.onPick?.(index);
    this.screen.hide();
    this.onNext?.();
  }

  /// The arrow keys step through the courses, applying each as it is reached,
  /// so every course's sky can be seen behind the menu in turn.
  step(delta) {
    const count = this.courses.length;
    this.onPick?.((this.current + delta + count) % count);
  }

  /// Marks the course being raced on, without opening the screen.
  select(index) {
    this.current = index;
    for (const [key, card] of this.cards) {
      const selected = key === index;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  }

  /// Opens the screen with the course in use already ringed.
  show(index) {
    this.select(index);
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
