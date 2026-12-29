// A screen of its own for one choice: a card over the dimmed course with a
// title, a way back and the grid of choices it holds. Every choice the setup
// asks — cart, driver, course, level, ghost and series — is picked on one of
// these, so they all read and behave the same. Built from DOM like the rest
// of the HUD — Three has no hit-testing on objects, and a choice in a grid is
// a button, not a raycast.
//
// `onBack` is the way back when there is one: the step before this screen is
// shown, and without it the screen simply shuts.

import { hasTouchScreen } from './controls.js';

export class ChoiceScreen {
  constructor({ title, hint = '', onBack = null, extra = null }) {
    this.onBack = onBack;
    this.element = document.createElement('div');
    this.element.className = 'choice-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', title);

    const panel = document.createElement('div');
    panel.className = 'choice-panel';
    this.panel = panel;

    const head = document.createElement('div');
    head.className = 'choice-head';

    const titleText = document.createElement('span');
    titleText.className = 'choice-title';
    titleText.textContent = title;

    const close = document.createElement('button');
    close.className = 'choice-close';
    close.type = 'button';
    close.style.backgroundImage = 'var(--icon-x)';
    close.setAttribute('aria-label', 'Back');
    close.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.back();
    });

    head.append(titleText, close);

    this.grid = document.createElement('div');
    this.grid.className = 'choice-grid';

    panel.append(head, this.grid);

    // A row of its own under the grid, for a screen that has a choice the
    // grid does not hold — the shared laps of every series.
    if (extra) panel.appendChild(extra);

    // The one line under the grid saying how a choice is made, in the words
    // of the input the player has.
    if (hint) {
      const note = document.createElement('div');
      note.className = 'choice-hint';
      note.textContent = hasTouchScreen()
        ? hint
        : 'Arrow keys browse · Enter next · Esc back';
      panel.appendChild(note);
    }

    this.element.appendChild(panel);

    // A tap on the dimmed course behind the card goes back, as the close
    // button and Escape do.
    this.element.addEventListener('pointerdown', (event) => {
      if (event.target === this.element) this.back();
    });

    document.getElementById('hud').appendChild(this.element);
  }

  /// Goes back one step: the step before this screen comes up, or without
  /// one the screen simply shuts.
  back() {
    if (this.onBack) this.onBack();
    else this.hide();
  }

  /// Opens the screen and says so, so the start screen frames its cart in the
  /// room the card leaves it.
  show() {
    if (!this.element.hidden) return;
    this.element.hidden = false;
    window.dispatchEvent(new Event('choice-screen'));
  }

  hide() {
    if (this.element.hidden) return;
    this.element.hidden = true;
    window.dispatchEvent(new Event('choice-screen'));
  }

  get isOpen() {
    return !this.element.hidden;
  }

  dispose() {
    this.element.remove();
  }
}
