// The pause card: the race frozen where it was, with the three ways on — back
// into the race, a fresh one, or back to the menu. Built from DOM like the
// rest of the HUD: Three has no hit-testing on objects, and a choice on a card
// is a button, not a raycast.
//
// The card takes its icons in its own ink rather than through registerIcons(),
// whose white symbols belong to the buttons over the course (see src/icons.js).

import { addButton, addText } from './hud.js';
import { hasTouchScreen } from './controls.js';
import { iconDataURI } from './icons.js';

// The card's own ink, the same paper and pen the choice screen and the
// results board are drawn in, so a pause reads in the game's palette.
const INK = '#141b26';

export class PauseMenu {
  constructor({ onResume, onRestart, onQuit }) {
    this.element = document.createElement('div');
    this.element.className = 'pause-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Paused');

    const panel = document.createElement('div');
    panel.className = 'pause-panel';

    const title = document.createElement('div');
    title.className = 'pause-title';
    title.textContent = 'Paused';
    panel.appendChild(title);

    // The three ways on, each a symbol with its name under it — and the keys
    // that do exactly what they do.
    const actions = document.createElement('div');
    actions.className = 'pause-actions';
    panel.appendChild(actions);
    this.addAction(actions, 'play', 'Resume', onResume);
    this.addAction(actions, 'rotate-ccw', 'Restart race', onRestart);
    this.addAction(actions, 'home', 'Quit to menu', onQuit);

    if (!hasTouchScreen()) {
      const hint = document.createElement('div');
      hint.className = 'pause-hint';
      hint.textContent = 'P or Esc resume · R restart · Q quit';
      panel.appendChild(hint);
    }

    this.element.appendChild(panel);

    // A tap on the dimmed course behind the card is not a resume: the race
    // only comes back by one of the three choices, so a thumb that lands off
    // the card can never set the cart moving again by accident.
    document.getElementById('hud').appendChild(this.element);
  }

  addAction(parent, icon, label, onPress) {
    const action = document.createElement('div');
    action.className = 'pause-action';
    parent.appendChild(action);
    addButton({
      icon,
      label,
      onPress,
      parent: action,
      style: {
        position: 'static',
        backgroundImage: `url("${iconDataURI(icon, INK)}")`
      }
    });
    addText(label, { position: 'static' }, action);
  }

  show() {
    this.element.hidden = false;
  }

  hide() {
    this.element.hidden = true;
  }

  get isOpen() {
    return !this.element.hidden;
  }

  dispose() {
    this.element.remove();
  }
}
